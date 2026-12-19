/**
 * VOLT RUSH · 双人擂台模拟。坐标为 1280×720，脚底 y=590，向右/下为正。
 *
 * const game = new Combat({ ai: [false, true] });   // 也支持双人或双 AI
 * game.step(dtSeconds, [pad1, pad2]);             // 暂停时跳过调用
 * pad 的 left/right/up/down/punch/kick/block/special 均为布尔值。
 * 物理固定 60 Hz，step 可任意频率调用。每次调用后立即读取 game.events。
 *
 * game.phase: intro (2.2s) → fight → roundOver (2.7s) → intro 或 matchOver
 * game.phaseTime / phaseLeft: 本阶段经过 / 剩余秒数。time 是整数倒计时。
 * round 从 1 开始，winner 是本局赢家 1/2，0 表示未决或平局。先胜两局获胜。
 * fighters[]: id, x, y, dir(面向 ±1), vx/vy(px/s), hp/energy(0..100),
 *   wins, combo, airborne, crouching, invulnerable, stun(秒), variant,
 *   state, stateTime(秒), progress(0..1), activeStart/activeEnd(0..1)。
 *   state: idle/walk/jump/crouch/punch/kick/block/special/hit/down/ko/win。
 *   variant 只在出招时使用。拳腿请在 activeStart 前伸展，在 activeEnd 后收回。
 *   move.reach 是可击中的最大中心间距。攻击高度见 MOVES 的 height。
 * projectiles[]: {id, owner, x, y, vx, dir, life(存活秒数)}。
 * events[]: {type, player, x, y, dir, ...}。坐标可直接用于特效。
 *   round/fight/jump/land/attack/special/projectile/hit/block/knockdown/
 *   ko/timeout/matchOver。attack 和 special 带 variant。
 *   hit/block 带 target, variant, damage, combo, heavy, special。
 *   player 为出招方，knockdown 是倒地方，结算事件为赢家。
 */

const HZ = 60;
const GROUND = 590;
const EDGE = 83;
const RIGHT = 1280 - EDGE;
const BODY = 104;
const ROUND = 99 * HZ;
const DURATIONS = { intro: 132, fight: ROUND, roundOver: 162, matchOver: 0 };
const EMPTY = Object.freeze({});
const PRESS = ['special', 'kick', 'punch', 'up'];

// All timings below are whole simulation frames. Active windows are [start,end).
// rise = launch speed, drive = forward travel speed, push = hit recoil speed (px/s).
const MOVES = {
  jab:        { state:'punch', frames:18, start:5, end:9,  reach:184, height:146, radius:22, damage:5,  stun:16, push:235, drive:170 },
  cross:      { state:'punch', frames:21, start:6, end:11, reach:194, height:136, radius:32, damage:7,  stun:18, push:285, drive:245 },
  uppercut:   { state:'punch', frames:34, start:9, end:16, reach:175, height:150, radius:89, damage:12, stun:39, push:560, drive:230, rise:740 },
  roundhouse: { state:'kick',  frames:32, start:10,end:16, reach:233, height:134, radius:45, damage:10, stun:18, push:560, drive:172 },
  sweep:      { state:'kick',  frames:36, start:10,end:19, reach:220, height:43,  radius:37, damage:9,  stun:34, push:425, drive:160, rise:330 },
  airPunch:   { state:'punch', frames:20, start:5, end:13, reach:169, height:82,  radius:59, damage:7,  stun:15, push:300 },
  airKick:    { state:'kick',  frames:27, start:7, end:21, reach:215, height:33,  radius:64, damage:10, stun:16, push:440 },
  bolt:       { state:'special', frames:49, start:15, end:25, reach:93,  height:150, radius:24, damage:26, stun:45, push:880, rise:790 },
  blaze:      { state:'special', frames:55, start:14, end:34, reach:197, height:108, radius:84, damage:26, stun:45, push:880, rise:790 }
};

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const approach = (v, goal, amount) => v + clamp(goal - v, -amount, amount);

function pose(p, state, frames = 0, variant = '') {
  p.state = state;
  p.variant = variant;
  p.move = MOVES[variant];
  p.duration = frames;
  p.frames = 0;
  p.connected = false;
  p.confirmed = false;
  p.activeStart = p.move ? p.move.start / frames : 0;
  p.activeEnd = p.move ? p.move.end / frames : 0;
}
function fighter(id, wins) {
  const p = {
    id, x: id === 1 ? 378 : 902, y: GROUND, dir: id === 1 ? 1 : -1,
    vx: 0, vy: 0, hp: 100, energy: 35, combo: 0, wins,
    crouching: false, airborne: false, invulnerable: false, immunity: 0,
    stun: 0, stateTime: 0, progress: 0, blockFrames: 0, comboFrames: 0,
    held: {}, buffer: {}, brain: { delay: 0, cool: 0, pad: EMPTY }
  };
  pose(p, 'idle');
  return p;
}

function fall(p) {
  if (p.vy === 0 && !p.airborne) return false;
  p.vy += 3100 / HZ;
  p.y += p.vy / HZ;
  p.airborne = p.y < GROUND;
  if (p.airborne) return false;
  p.y = GROUND;
  p.vy = 0;
  return true;
}

// Keep the two bodies apart, transferring any unspent displacement at a wall.
function separate(a, b) {
  a.x = clamp(a.x, EDGE, RIGHT);
  b.x = clamp(b.x, EDGE, RIGHT);
  const dy = Math.abs(a.y - b.y);
  if (dy >= 166 || a.state === 'down' || b.state === 'down') return;
  const left = a.x < b.x ? a : b;
  const right = left === a ? b : a;
  const width = BODY * Math.min(1, (166 - dy) / 58);
  if (right.x - left.x >= width) return;
  left.x = clamp((left.x + right.x - width) / 2, EDGE, RIGHT - width);
  right.x = left.x + width;
}

function canHit(target, x, y, dir, move, projectile = false) {
  if (target.invulnerable || target.state === 'down') return false;
  const ahead = (target.x - x) * dir;
  if (ahead < (projectile ? -move.reach : -15) || ahead > move.reach) return false;
  const top = target.y - (target.crouching ? 118 : 205);
  return y + move.radius >= top && y - move.radius <= target.y;
}

// Local bot decisions are deliberately infrequent. A single CPU opponent
// hesitates more, leaving opportunities to try the controls and counterattack.
function botInput(game, p, other) {
  const brain = p.brain;
  const demo = game.ai[0] && game.ai[1];
  const chance = n => game.random() < n;
  const plan = (pad, min, max) => {
    brain.pad = pad;
    brain.delay = min + Math.floor(game.random() * (max - min + 1));
    return pad;
  };
  if (brain.cool > 0) brain.cool--;
  if (p.state === 'down' || p.state === 'hit') {
    return plan(EMPTY, 3, demo ? 8 : 16);
  }
  if (brain.delay-- > 0) return brain.pad;
  const distance = Math.abs(other.x - p.x);
  const toward = other.x > p.x ? 'right' : 'left';
  const away = toward === 'left' ? 'right' : 'left';
  const wave = game.projectiles.some(b => b.owner !== p.id && Math.abs(b.x - p.x) < 500);
  if ((wave || other.state === 'special') && chance(demo ? .6 : .32)) {
    return plan({ block: true }, 18, 32);
  }
  if (brain.cool > 0) {
    if (distance < 205 && chance(.4)) return plan({ [away]:true }, 8, 16);
    if (other.move && distance < 235 && chance(.24)) return plan({ block:true }, 10, 20);
    return plan(EMPTY, 12, 26);
  }
  if (p.energy >= 100 && !p.airborne && chance(demo ? .45 : .28)) {
    return plan({ special: true }, 6, 12);
  }
  if (distance > 250) {
    const jump = distance < 465 && chance(.18);
    return plan({ [toward]: true, up: jump }, 9, 21);
  }
  if (p.airborne) return plan({ [toward]: true, kick: true }, 9, 16);
  if (other.move && chance(demo ? .36 : .14)) return plan({ block: true }, 10, 22);
  if (!demo && chance(.24)) return plan(EMPTY, 10, 23);
  if (chance(.11)) return plan({ [away]: true }, 10, 17);
  if (distance > 207 || (distance > 158 && chance(.43))) {
    return plan({ [toward]: true, up: chance(other.move ? .38 : .1) }, 7, 13);
  }
  if (distance > 177 || chance(.38)) return plan({ kick: true, down: chance(.26) }, 9, 20);
  if (chance(.13)) return plan({ [toward]: true, up: true }, 12, 22);
  return plan({ punch: true, down: chance(.17) }, 7, demo ? 29 : 16);
}

export class Combat {
  constructor({ ai = [false, false], seed = Math.random() * 0x100000000 } = {}) {
    this.ai = [...ai];
    this.seed = seed >>> 0;
    this.bank = 0;
    this.round = 0;
    this.events = [];
    this.projectileId = 0;
    this.startRound();
  }

  random() {
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
    return this.seed / 0x100000000;
  }

  setPhase(phase) {
    this.phase = phase;
    this.phaseFrames = 0;
    this.phaseTime = 0;
    this.phaseLeft = DURATIONS[phase] / HZ;
  }

  startRound() {
    this.round++;
    this.winner = 0;
    this.time = 99;
    this.freeze = 0;
    this.projectiles = [];
    this.fighters = [1, 2].map(id => fighter(id, this.fighters?.[id - 1].wins || 0));
    this.setPhase('intro');
  }

  emit(type, p, extra) {
    this.events.push({
      type, player: p?.id ?? 0, x: p?.x ?? 640, y: p?.y ?? GROUND,
      dir: p?.dir ?? 0, ...extra
    });
  }

  step(seconds, pads = []) {
    this.events = [];
    // Record rising edges even on fast displays and during hit freeze.
    for (const [i, p] of this.fighters.entries()) {
      if (this.ai[i]) continue;
      this.readInput(p, pads[i] || EMPTY);
    }
    if (!(seconds > 0)) return this.events;
    this.bank += Math.min(.25, seconds) * HZ;
    while (this.bank >= 1) {
      this.bank--;
      this.tick();
    }
    return this.events;
  }

  readInput(p, pad) {
    for (const key of PRESS) {
      if (pad[key] && !p.held[key]) p.buffer[key] = 9;
    }
    p.held = { ...pad };
  }

  tick() {
    if (this.freeze > 0) {
      this.freeze--;
      return;
    }
    const phase = this.phase;
    if (phase === 'intro' && this.phaseFrames === 0) this.emit('round', null, { round: this.round });
    this.phaseFrames++;
    this.phaseTime = this.phaseFrames / HZ;
    this.phaseLeft = Math.max(0, DURATIONS[phase] - this.phaseFrames) / HZ;
    const [a, b] = this.fighters;
    if (phase === 'fight') {
      this.time = Math.ceil(this.phaseLeft);
      if (this.ai[0]) this.readInput(a, botInput(this, a, b));
      if (this.ai[1]) this.readInput(b, botInput(this, b, a));
      this.control(a, b);
      this.control(b, a);
      this.motion(a);
      this.motion(b);
      separate(a, b);
      this.resolveHits();
      if (!a.hp || !b.hp || this.time === 0) this.finishRound();
    } else if (phase === 'intro' && this.phaseLeft === 0) {
      this.setPhase('fight');
      this.emit('fight', null, { round: this.round });
    } else if (phase === 'roundOver' || phase === 'matchOver') {
      this.motion(a);
      this.motion(b);
      if (phase === 'roundOver' && this.phaseLeft === 0) {
        const winner = this.fighters[this.winner - 1];
        if (winner?.wins >= 2) {
          this.setPhase('matchOver');
          this.emit('matchOver', winner);
        } else {
          this.startRound();
          return;
        }
      }
    }
    for (const p of this.fighters) {
      for (const key of PRESS) if (p.buffer[key] > 0) p.buffer[key]--;
      p.frames++;
      p.stateTime = p.frames / HZ;
      p.stun = (p.state === 'hit' || p.state === 'down'
        ? Math.max(0, p.duration - p.frames) : p.blockFrames) / HZ;
      p.progress = p.duration ? Math.min(1, p.frames / p.duration) : 0;
    }
  }

  control(p, other) {
    const pad = p.held;
    const pressed = key => pad[key] || p.buffer[key] > 0;
    const axis = (pad.right ? 1 : 0) - (pad.left ? 1 : 0);
    if (p.comboFrames && --p.comboFrames === 0) p.combo = 0;
    if (p.duration && p.frames >= p.duration && (p.state !== 'down' || !p.airborne)) {
      if (p.state === 'down') p.immunity = 14;
      pose(p, 'idle');
    }
    p.invulnerable = p.immunity > 0 ||
      (p.state === 'special' && p.frames >= 3 && p.frames <= p.move.start + 2);
    if (p.immunity) p.immunity--;
    if (p.state === 'hit' || p.state === 'down') return;
    if (p.blockFrames > 0) {
      p.blockFrames--;
      return;
    }

    const canCancel = p.confirmed && p.frames >= p.move.start + 4;
    const chain = canCancel && (p.variant === 'jab' || p.variant === 'cross');
    if (!p.move && Math.abs(other.x - p.x) > 2) p.dir = Math.sign(other.x - p.x);
    if (!p.airborne && !p.move && pad.block) {
      p.crouching = !!pad.down;
      if (p.state !== 'block') pose(p, 'block');
      return;
    }
    if (!p.airborne && p.energy >= 100 && pressed('special') &&
        (!p.move || (canCancel && p.state !== 'special'))) {
      this.attack(p, p.id === 1 ? 'bolt' : 'blaze');
      return;
    }
    if (p.move && !chain) return;
    if (p.buffer.up > 0 && !p.airborne && !p.move) {
      p.buffer.up = 0;
      p.airborne = true;
      p.vy = -1220;
      p.vx = axis * 406;
      this.emit('jump', p);
    }
    if (pressed('kick') || pressed('punch')) {
      let next;
      if (pressed('kick')) next = p.airborne ? 'airKick' : pad.down ? 'sweep' : 'roundhouse';
      else if (p.airborne) next = 'airPunch';
      else if (pad.down || p.variant === 'cross') next = 'uppercut';
      else next = p.variant === 'jab' ? 'cross' : 'jab';
      this.attack(p, next);
      return;
    }
    if (p.move) return;

    p.crouching = !!pad.down && !p.airborne;
    const next = p.airborne ? 'jump' : p.crouching ? 'crouch' : axis ? 'walk' : 'idle';
    if (next !== p.state) pose(p, next);
    if (p.airborne) p.vx = approach(p.vx, axis * 406, axis ? 27 : 8);
    else p.vx = approach(p.vx, axis * (p.crouching ? 108 : 345), 104);
  }

  attack(p, variant) {
    const move = MOVES[variant];
    pose(p, move.state, move.frames, variant);
    p.immunity = 0;
    p.invulnerable = false;
    p.crouching = variant === 'sweep';
    p.buffer = {};
    if (!p.airborne) p.vx = 0;
    if (move.state === 'special') p.energy = 0;
    this.emit(move.state === 'special' ? 'special' : 'attack', p, { variant, y: p.y - move.height });
  }

  motion(p) {
    if (p.move && !p.airborne) {
      const active = p.frames >= p.move.start && p.frames < p.move.end;
      if (p.variant === 'bolt' && p.frames === p.move.start) {
        const ball = {
          id: ++this.projectileId, owner: p.id, x: p.x + p.dir * 78,
          y: p.y - p.move.height, dir: p.dir, vx: p.dir * 1340, life: 0
        };
        this.projectiles.push(ball);
        this.emit('projectile', p, { x: ball.x, y: ball.y, variant: p.variant });
      }
      if (p.variant === 'blaze') p.vx = active && !p.connected ? p.dir * 2860 : 0;
      else p.vx = p.frames < p.move.end && !p.connected ? (p.move.drive || 0) * p.dir : 0;
    } else if (['hit','down','block','win','ko'].includes(p.state)) {
      p.vx = approach(p.vx, 0, p.airborne ? 18 : 46);
    }
    p.x = clamp(p.x + p.vx / HZ, EDGE, RIGHT);
    if (fall(p)) {
      this.emit('land', p);
      if (p.state === 'jump' || p.variant === 'airKick' || p.variant === 'airPunch') {
        pose(p, 'idle');
        p.vx = 0;
      }
    }
  }

  resolveHits() {
    // Snapshot all contacts first. Strikes on the same frame trade fairly.
    const hits = [];
    for (const p of this.fighters) {
      const move = p.move;
      if (!move || p.connected || p.variant === 'bolt' ||
          p.frames < move.start || p.frames >= move.end) continue;
      const target = this.fighters[2 - p.id];
      const y = p.y - move.height;
      if (canHit(target, p.x, y, p.dir, move)) {
        p.connected = true;
        p.confirmed = target.state !== 'block';
        hits.push({ p, target, variant: p.variant, y, dir: p.dir });
      }
    }
    this.projectiles = this.projectiles.filter(ball => {
      ball.x += ball.vx / HZ;
      ball.life += 1 / HZ;
      const target = this.fighters[2 - ball.owner];
      if (canHit(target, ball.x, ball.y, ball.dir, MOVES.bolt, true)) {
        hits.push({ p: this.fighters[ball.owner - 1], target, variant:'bolt', y:ball.y, dir:ball.dir });
        return false;
      }
      return ball.x > -65 && ball.x < 1345;
    });
    for (const hit of hits) this.impact(hit);
  }

  impact({ p, target, variant, y, dir }) {
    const move = MOVES[variant];
    const special = move.state === 'special';
    const heavy = !!move.rise || move.state === 'kick';
    const blocked = target.state === 'block';
    const ongoing = target.state === 'hit' && p.comboFrames > 0;
    const combo = blocked ? 0 : ongoing ? p.combo + 1 : 1;
    const chip = special ? 5 : heavy && target.hp > 1 ? 1 : 0;
    const damage = Math.min(target.hp, blocked
      ? chip : Math.round(move.damage * Math.max(.6, 1 - .1 * (combo - 1))));
    target.hp -= damage;
    target.energy = Math.min(100, target.energy + (blocked ? 4 : damage + 3));
    if (!special) p.energy = Math.min(100, p.energy + (blocked ? 4 : move.damage + 4));
    p.combo = combo;
    p.comboFrames = blocked ? 0 : 47;
    // In solo mode leave a real opening after each CPU exchange.
    if (this.ai[p.id - 1] && !this.ai[target.id - 1]) {
      p.brain.cool = 60 + Math.floor(this.random() * 54);
      p.brain.delay = 0;
    }
    this.freeze = Math.max(this.freeze, blocked ? 3 : special ? 10 : heavy ? 6 : 4);

    const wallGap = dir === 1 ? RIGHT - target.x : target.x - EDGE;
    target.vx = dir * move.push * (blocked ? .78 : 1);
    if (wallGap < 30 && Math.abs(target.x - p.x) < 240) {
      p.x = clamp(p.x - dir * (blocked ? 30 : 16), EDGE, RIGHT);
    }
    this.emit(blocked ? 'block' : 'hit', p, {
      dir, target: target.id, x: target.x - dir * 43,
      y: clamp(y, target.y - (target.crouching ? 108 : 183), target.y - 21),
      variant, damage, combo, heavy, special
    });
    if (blocked) {
      target.blockFrames = special ? 20 : heavy ? 12 : 8;
      return;
    }
    target.crouching = false;
    target.blockFrames = 0;
    if (move.rise || target.airborne) {
      pose(target, 'down', Math.max(34, move.stun));
      target.vy = -Math.max(265, move.rise || 0);
      target.airborne = true;
      this.emit('knockdown', target);
    } else {
      pose(target, 'hit', move.stun);
    }
  }

  finishRound() {
    const [a, b] = this.fighters;
    this.setPhase('roundOver');
    this.projectiles = [];
    this.winner = a.hp === b.hp ? 0 : a.hp > b.hp ? 1 : 2;
    for (const p of this.fighters) {
      const won = this.winner === p.id;
      if (won) p.wins++;
      p.crouching = false;
      p.blockFrames = 0;
      p.invulnerable = false;
      p.vx = 0;
      if (won) pose(p, 'win', 42);
      else if (!this.winner && p.hp) pose(p, 'idle');
      else {
        pose(p, 'ko', 38);
        p.vx = -p.dir * 500;
        p.vy = -610;
        p.airborne = true;
      }
    }
    this.emit(a.hp && b.hp ? 'timeout' : 'ko', this.fighters[this.winner - 1], { round: this.round });
  }
}
