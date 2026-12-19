// VOLT RUSH · Web Audio. All patches and the eight-bar score are synthesized here.
const pitch = midi => 440 * 2 ** ((midi - 69) / 12);
const bound = x => Math.max(-1, Math.min(1, x));
const ui = {
  tap: [76], back: [73, 66], join: [66, 73, 78],
  confirm: [66, 78], ready: [69, 73, 81]
};
const roots = [42, 42, 38, 40, 35, 38, 40, 37];
const arp = [78, 73, 81, 73, 76, 73, 69, 73, 74, 69, 78, 73, 76, 71, 68, 73];
const sixteenth = 60 / 126 / 4;

export class Sound {
  constructor() {
    this.enabled = true;
    this.wantsMusic = false;
    this.ctx = null;
  }

  // Call from a click, key or pointer gesture. A browser denying audio must
  // never prevent the game from starting.
  unlock() {
    if (!this.enabled) return;
    try {
      if (!this.ctx) {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!Context) return;
        this.init(new Context({ latencyHint: 'interactive' }));
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      this.syncMusic();
    } catch {
      this.ctx?.close().catch(() => {});
      this.ctx = null;
    }
  }

  init(ctx) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = .75;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.knee.value = 10;
    limiter.ratio.value = 5;
    limiter.attack.value = .003;
    limiter.release.value = .15;
    const cut = ctx.createBiquadFilter();
    cut.type = 'highpass';
    cut.frequency.value = 30;
    this.master.connect(cut).connect(limiter).connect(ctx.destination);

    this.fx = ctx.createGain();
    this.fx.connect(this.master);
    // A pair of quiet, dark reflections give the hits a sense of space.
    for (const side of [-1, 1]) {
      const echo = ctx.createDelay(.2);
      echo.delayTime.value = side === -1 ? .074 : .123;
      const lp = ctx.createBiquadFilter();
      lp.frequency.value = 1800;
      const wet = ctx.createGain();
      wet.gain.value = side === -1 ? .105 : .069;
      this.fx.connect(echo).connect(lp).connect(wet);
      this.route(wet, this.master, side * .8);
    }
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }

  enable(value) {
    this.enabled = !!value;
    if (!this.ctx && this.enabled) this.unlock();
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(this.enabled ? .75 : 0, this.ctx.currentTime, .009);
    this.syncMusic();
  }

  route(node, bus, pan) {
    if (pan && this.ctx.createStereoPanner) {
      const stereo = this.ctx.createStereoPanner();
      stereo.pan.value = bound(pan);
      node.connect(stereo).connect(bus);
    } else node.connect(bus);
  }

  // For noise voices, from/to sweep a band-pass filter. For tonal ones they
  // sweep the oscillator itself. All start and stop times use the audio clock.
  voice(type, at, duration, from, to, level, pan = 0, attack = .004, bus = this.fx) {
    const c = this.ctx;
    const amp = c.createGain();
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(level, at + attack);
    amp.gain.exponentialRampToValueAtTime(.0001, at + duration);
    this.route(amp, bus, pan);
    let source, hz;
    if (type === 'noise') {
      source = c.createBufferSource();
      source.buffer = this.noise;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = .85;
      source.connect(filter).connect(amp);
      hz = filter.frequency;
    } else {
      source = c.createOscillator();
      source.type = type;
      source.connect(amp);
      hz = source.frequency;
    }
    hz.setValueAtTime(from, at);
    if (from !== to) hz.exponentialRampToValueAtTime(to, at + duration * .68);
    if (type === 'noise') source.start(at, Math.random());
    else source.start(at);
    source.stop(at + duration + .005);
  }

  play(name) {
    if (!this.enabled || !this.ctx || !ui[name]) return;
    const t = this.ctx.currentTime;
    ui[name].forEach((note, i) => {
      const hz = pitch(note);
      this.voice('sine', t + i * .066, name === 'tap' ? .085 : .21,
        hz * 1.025, hz, .135, (i - 1) * .11);
    });
  }

  event(e) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const pan = bound(((e.x ?? 640) - 640) / 920);
    const dir = e.dir || 1;
    const tone = (delay, duration, a, b, vol, type = 'sine', pos = pan, rise = .003) =>
      this.voice(type, t + delay, duration, a, b, vol, pos, rise);
    const air = (delay, duration, a, b, vol, rise = .006, pos = pan) =>
      tone(delay, duration, a, b, vol, 'noise', pos, rise);

    switch (e.type) {
      case 'round':
        tone(0, .38, 370, 370, .13);
        tone(.14, .45, 554, 554, .105);
        break;
      case 'fight':
        tone(0, .35, 165, 39, .42);
        air(0, .31, 1800, 210, .21);
        tone(.03, .39, 370, 369, .14, 'triangle', -.35);
        tone(.03, .37, 555, 554, .12, 'triangle', .35);
        break;
      case 'jump':
        air(0, .20, 320, 1820, .13, .047);
        tone(0, .12, 106, 205, .06);
        break;
      case 'land':
        tone(0, .15, 120, 53, .18);
        air(.005, .14, 720, 240, .15);
        break;
      case 'attack': {
        const kick = ['roundhouse', 'sweep', 'airKick', 'uppercut'].includes(e.variant);
        const wind = kick ? .117 : .057;
        air(0, wind + .12, kick ? 480 : 730, 2350, kick ? .22 : .13, wind, pan - dir * .18);
        air(wind, .13, 1400, 260, .13, .022, pan + dir * .19);
        break;
      }
      case 'special': {
        const electric = e.variant === 'bolt';
        air(0, .34, 180, electric ? 5300 : 1950, .29, .21);
        tone(0, .31, 72, electric ? 550 : 209, .23, 'triangle', pan, .185);
        for (let i = 0; i < 4; i++) {
          const f = pitch((electric ? 61 : 45) + [0, 4, 7, 12][i]);
          tone(i * .053, .14, f, f * 1.02, .10, 'sine', pan + (i % 2 ? .3 : -.3));
        }
        if (!electric) {
          tone(.225, .39, 205, 39, .38);
          air(.22, .56, 960, 165, .35, .048, pan + dir * .32);
        }
        break;
      }
      case 'projectile':
        tone(0, .31, 940, 78, .18, 'triangle');
        air(.02, .42, 3420, 430, .20, .026, pan + dir * .46);
        break;
      case 'block':
        air(0, .13, 2740, 789, .245);
        tone(0, .19, 262, 121, .20);
        tone(0, .22, 1071, 1010, .083);
        tone(.01, .24, 1591, 1560, .046);
        break;
      case 'hit': {
        const weight = e.special ? 1.5 : e.heavy ? 1.18 : .94;
        const shift = 1 + .047 * Math.min(4, e.combo || 1);
        // Short snap, body, sub thump. The later two land a few ms apart.
        air(0, .107, 3200, 670, .31 * weight, .001);
        tone(.002, .112, 317 * shift, 86, .234, 'triangle');
        air(.012, .24 * weight, 940, 141, .38 * weight);
        tone(.009, .265 * weight, 151 / weight, 41, .49 * weight);
        if (e.heavy) air(.036, .31, 1690, 280, .16, .011, pan + dir * .23);
        if (e.special) {
          tone(.045, .7, 82, 35, .43);
          air(.048, .8, 1900, 185, .4, .056, -pan);
          for (let i = 0; i < 5; i++) air(.05 + i * .042, .09, 3630, 970,
            .15 - i * .023, .003, i % 2 ? .45 : -.45);
        }
        break;
      }
      case 'ko':
        tone(.063, .91, 98, 31, .44);
        tone(.10, .73, 370, 47, .22, 'triangle', -pan);
        air(.056, .91, 1170, 95, .36, .072);
        break;
      case 'timeout':
        tone(0, .32, 330, 329, .17, 'triangle');
        tone(.195, .51, 249, 247, .17, 'triangle');
        break;
      case 'matchOver':
        [54, 61, 66, 69, 73, 78].forEach((m, i) => {
          const f = pitch(m);
          tone(i * .088, .84, f, f, .18, 'triangle', i % 2 ? .25 : -.25, .012);
        });
        break;
    }
  }

  music(value) {
    this.wantsMusic = !!value;
    this.syncMusic();
  }

  syncMusic() {
    const c = this.ctx;
    if (!c) return;
    if (!this.enabled || !this.wantsMusic) {
      if (!this.track) return;
      clearInterval(this.timer);
      const old = this.track;
      old.gain.setTargetAtTime(0, c.currentTime, .022);
      setTimeout(() => old.disconnect(), 210);
      this.track = null;
      return;
    }
    if (this.track) return;
    this.track = c.createGain();
    this.track.gain.value = .40;
    this.track.connect(this.master);
    let next = c.currentTime + .02, index = 0;
    const schedule = () => {
      // Skip stale beats if the browser throttled an inactive tab.
      if (next < c.currentTime) next = c.currentTime + .015;
      while (next < c.currentTime + .16) {
        this.beat(next, index++);
        next += sixteenth;
      }
    };
    schedule();
    this.timer = setInterval(schedule, 57);
  }

  beat(t, index) {
    const bar = (index >> 4) % 8;
    const step = index % 16;
    const root = roots[bar];
    const note = (type, len, f, end, gain, pan = 0, rise = .004) =>
      this.voice(type, t, len, f, end, gain, pan, rise, this.track);

    if (step % 4 === 0 || (bar % 2 && step === 11)) {
      note('sine', .24, 110, 43, .34);
      note('noise', .057, 1700, 249, .08);
    }
    if (step === 4 || step === 12) {
      note('noise', .205, 1800, 550, .22, .1);
      note('triangle', .125, 205, 163, .12);
    }
    if (step % 4 === 2 || (step === 15 && bar % 2)) {
      note('noise', step === 14 ? .15 : .081, 5550, 3810, .069, step < 7 ? -.29 : .29);
    }
    if ([0, 3, 6, 8, 10, 14].includes(step)) {
      const bass = pitch(root + (step === 14 ? 7 : step === 6 ? 12 : 0));
      note('triangle', .325, bass, bass, .236, 0, .014);
      note('sine', .32, bass / 2, bass / 2, .16, 0, .016);
    }
    if (step === 0 || step === 8) {
      const f = pitch(root + 12);
      note('triangle', .97, f, f * 1.005, .093, -.47, .137);
      note('triangle', .97, f * 1.5, f * 1.496, .07, .47, .14);
    }
    if (bar >= 4 && [2, 5, 9, 14].includes(step)) {
      const f = pitch(arp[(bar - 4) * 4 + [2, 5, 9, 14].indexOf(step)]);
      note('sine', .48, f, f, .082, step < 8 ? -.27 : .27, .016);
    }
  }
}
