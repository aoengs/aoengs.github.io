// Draw combat effects in the same 1280 x 720 world as the fighters.
// Continuous effects follow animation frames, while impacts outlive a pose change.
const TAU = Math.PI * 2
const ice = { dark: '#094cff', mid: '#05cfff', hot: '#afffff' }
const fire = { dark: '#ff1121', mid: '#ff7a09', hot: '#fff1a7' }
const shield = { dark: '#3064fd', mid: '#4adfff', hot: '#edffff' }
const color = id => id === 1 ? ice : fire
const sat = x => Math.max(0, Math.min(1, x))
const fract = n => n - Math.floor(n)
const noise = n => fract(Math.sin(n * 53.19) * 1875.14)
const rand = (low, high) => low + Math.random() * (high - low)

function glow(c, x, y, w, h, tint, intensity = 1) {
  c.save()
  c.translate(x, y)
  c.scale(w, h)
  c.globalAlpha *= intensity
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
  g.addColorStop(0, tint)
  g.addColorStop(.35, tint + '83')
  g.addColorStop(1, tint + '00')
  c.fillStyle = g
  c.fillRect(-1, -1, 2, 2)
  c.restore()
}

function ring(c, x, y, w, h, tint, thickness, start = 0, end = TAU, angle = 0) {
  c.beginPath()
  c.ellipse(x, y, w, h, angle, start, end)
  c.strokeStyle = tint
  c.lineWidth = thickness
  c.stroke()
}

// Tapered streak from (x,y) along vector (dx,dy).
function shard(c, x, y, dx, dy, width, tint) {
  const n = width / (Math.hypot(dx, dy) || 1)
  const px = dy * n, py = -dx * n
  c.beginPath()
  c.moveTo(x + px, y + py)
  c.lineTo(x + dx, y + dy)
  c.lineTo(x - px, y - py)
  c.lineTo(x - .14 * dx, y - .14 * dy)
  c.closePath()
  c.fillStyle = tint
  c.fill()
}

function arcBolt(c, x, y, u, v, seed, kink) {
  // Hold the shape briefly so frame rate doesn't affect the frequency of flicker.
  const dx = u - x, dy = v - y
  const w = kink / (Math.hypot(dx, dy) || 1)
  c.beginPath()
  c.moveTo(x, y)
  for (let i = 1; i < 10; i++) {
    const t = (i + noise(seed + i) - .6) / 10
    const z = (noise(seed * 7 + i) - .5) * w
    const px = x + t * dx + z * dy, py = y + t * dy - z * dx
    c.lineTo(px, py)
    if (i === 5) {
      c.lineTo(px + .09 * dx + .4 * w * dy, py + .09 * dy - .4 * w * dx)
      c.lineTo(px + .24 * dx + .79 * w * dy, py + .24 * dy - .79 * w * dx)
      c.moveTo(px, py)
    }
  }
  c.lineTo(u, v)
  c.lineJoin = 'bevel'
  c.strokeStyle = '#084aff85'
  c.lineWidth = 7
  c.stroke()
  c.strokeStyle = '#22cfff'
  c.lineWidth = 2.7
  c.stroke()
  c.strokeStyle = '#e3ffff'
  c.lineWidth = 1.2
  c.stroke()
}

// Quadratic brush paths traced from glove/boot back along the strike.
// Each entry gives contact, curve control, start and brush width in local pixels.
const swipes = {
  jab:        [139, -185,  83,-188,   8,-169, 14],
  cross:      [154, -161,  80,-179, -34,-125, 22],
  uppercut:   [104, -247, 194,-119,  41, -50, 32],
  roundhouse: [182, -199, 206, -69,  12, -18, 38],
  sweep:      [188,  -40,  86,   3, -75, -26, 22],
  airKick:    [152,  -20, 198,-132,  54,-166, 27],
  airPunch:   [130,  -21, 110,-110,   8,-131, 20],
}
function swipe(c, p) {
  let [x, y, cx, cy, tx, ty, width] = swipes[p.variant]
  if (p.id === 2) {
    if (p.variant === 'uppercut') x += 32
    if (p.variant === 'airKick') x += 9
    if (p.variant === 'airPunch') x -= 20
    if (p.variant === 'jab' || p.variant === 'cross') y += 12
    if (p.variant === 'roundhouse') y += 9
  }
  const u = p.progress
  const amount = sat((u / p.activeStart - .78) * 4.55)
  const opacity = sat((p.activeEnd + .11 - u) * 4.1)
  if (!amount || !opacity) return
  const pal = color(p.id)
  c.save()
  c.globalAlpha *= amount * opacity
  c.translate(x, y)
  const length = Math.hypot(x - tx, y - ty)
  const nx = (y - ty) / length, ny = (tx - x) / length
  c.scale(amount, amount)
  const g = c.createLinearGradient(tx - x, ty - y, 0, 0)
  g.addColorStop(0, pal.dark + '00')
  g.addColorStop(.46, pal.dark + '95')
  g.addColorStop(.86, pal.mid + 'ac')
  g.addColorStop(1, pal.hot)
  // Outer wash, white cutting edge, quick stray bristles.
  for (const [offset, size, tint] of [
    [0, 1, g], [.54, .21, pal.mid], [.58, .075, pal.hot],
    [1.2, .047, pal.hot + 'b0'], [-.88, .1, pal.mid + 'c0']
  ]) {
    const outer = width * (offset + size), inner = width * (offset - size)
    const dx = cx - x, dy = cy - y
    c.beginPath()
    c.moveTo(0, 0)
    c.quadraticCurveTo(dx + nx * outer, dy + ny * outer, tx - x, ty - y)
    c.quadraticCurveTo(dx + nx * inner, dy + ny * inner, 0, 0)
    c.fillStyle = tint
    c.fill()
  }
  glow(c, -9, 1, 42, 29, pal.mid, .52)
  for (let i = 0; i < 7; i++) {
    const k = noise(i + 12)
    const dx = (tx - x) * k, dy = (ty - y) * k
    const edge = (noise(i + 16) - .5) * width * 3
    shard(c, dx * .6 + nx * edge, dy * .6 + ny * edge, dx * .63, dy * .63, 1, pal.hot + 'b0')
  }
  c.restore()
}

function guard(c, p, t) {
  c.save()
  c.translate(p.crouching ? 58 : 72, p.crouching ? -86 : -141)
  if (p.crouching) c.scale(.85, .74)
  const bright = p.blockFrames > 0
  c.globalAlpha *= bright ? .92 : .48 + Math.cos(t * 6) * .08
  const edge = c.createLinearGradient(-41, 0, 26, 0)
  edge.addColorStop(0, '#105eff00')
  edge.addColorStop(.8, '#308cff59')
  edge.addColorStop(1, '#b9ffffc0')
  c.beginPath()
  c.moveTo(-38, -109)
  c.bezierCurveTo(48, -64, 48, 64, -38, 109)
  c.fillStyle = edge
  c.fill()
  c.lineWidth = bright ? 4 : 2
  c.strokeStyle = shield.mid
  c.stroke()
  ring(c, 4, 0, 30, 90, shield.hot, 1.7, -.94, .94)
  // A few cells at the rim catch light on block.
  for (let i = -3; i <= 3; i++) {
    const x = 9 - i * i * 2.4, y = i * 17
    c.beginPath()
    for (let k = 0; k < 6; k++) c.lineTo(x + 8 * Math.cos(TAU * k / 6), y + 9 * Math.sin(TAU * k / 6))
    c.closePath()
    c.strokeStyle = '#adffff90'
    c.lineWidth = 1
    c.stroke()
  }
  c.restore()
}

function comet(c, ball, t) {
  c.save()
  c.translate(ball.x, ball.y)
  c.scale(ball.dir, 1)
  const trail = Math.min(270, 50 + ball.life * 1150)
  const blink = Math.floor(t * 24) + ball.id * 23
  glow(c, -35, 0, 164, 105, ice.dark, .83)
  const g = c.createLinearGradient(-trail, 0, 32, 0)
  g.addColorStop(0, '#123af400')
  g.addColorStop(.6, '#003cffe0')
  g.addColorStop(1, '#36eeff')
  c.beginPath()
  c.moveTo(-trail, 0)
  c.bezierCurveTo(1, -34, 12, -87, 39, 0)
  c.bezierCurveTo(24, 81, -65, 24, -trail, 0)
  c.fillStyle = g
  c.fill()
  for (let i = 0; i < 18; i++) {
    const depth = fract(t * 4 + noise(i))
    const y = (noise(i + .6) - .5) * (76 + depth * 72)
    shard(c, -depth * trail, y, -16 - (1 - depth) * 76, -y * .06,
      1 + 2.3 * (1 - depth), i % 3 ? '#00aeff9c' : '#dcffffd0')
  }
  for (let i = -1; i <= 1; i++) {
    arcBolt(c, 21, i * 12, -trail * (.55 + .38 * noise(i + blink)), i * 38, blink + i * 40, 52)
  }
  glow(c, 3, 0, 68, 65, ice.mid)
  glow(c, 12, 0, 41, 34, '#ffffff')
  for (let k = 0; k < 4; k++) {
    const angle = t * (k % 2 ? -14 : 18) + k * 1.4
    ring(c, -6, 0, 52, 29 + k * 5, k < 2 ? ice.hot : ice.mid, k + 1, angle, angle + 3.1, k * .75)
  }
  glow(c, 22, 0, 130, 4, ice.hot)
  c.restore()
}

// Two-tone flame tongues curl above and below the rush. The outer plume
// stays behind the body and a small number of embers cross the foreground.
function blaze(c, p, t, front) {
  const elapsed = p.progress - p.activeStart
  const remain = p.activeEnd - p.progress
  const size = sat(elapsed * 9 + .3) * sat(remain * 6 + .65)
  if (size <= 0) return
  c.save()
  c.globalAlpha *= Math.min(size * 1.8, 1)
  c.translate(68, -107)
  if (!front) {
    glow(c, -79, 0, 250, 163, '#ff2700', .8)
    glow(c, -102, 106, 288, 33, '#ff3909', .6)
  }
  const count = front ? 5 : 21
  for (let i = 0; i < count; i++) {
    const u = fract(noise(i + 1.2) + t * 3)
    const y = front ? (i % 2 ? -63 : 62) + 38 * (u - .5) : (i / count - .5) * 152
    const x = (front ? 55 : -12) - u * 71
    const length = (front ? 155 : 392) * (.55 + noise(i * 4.7) * .54) * size
    const bend = Math.min(100 - y, y * (.75 + noise(i)) - 42 * u)
    const width = (front ? 20 : 51) * (1 - u)
    c.save()
    c.translate(x, y)
    c.globalAlpha *= .95 - u * .65
    for (let j = 0; j < 3; j++) {
      const w = Math.min(107 - y, width * (1 - j * .37)), l = length * (1 - j * .21)
      c.beginPath()
      c.moveTo(34, 0)
      c.bezierCurveTo(-21, -w, -l * .55, bend * .75 - w * 1.4, -l, bend)
      c.quadraticCurveTo(-l * .68, bend + w * .3, -l * .42, bend * .38)
      c.lineTo(-l * .57, bend * .64 + w * .85)
      c.quadraticCurveTo(-l * .28, w, 34, 0)
      c.fillStyle = [fire.dark, fire.mid, fire.hot][j]
      c.fill()
    }
    c.restore()
  }
  if (front) {
    for (let i = 0; i < 32; i++) {
      const age = fract(noise(i) + t * 3)
      const y = (noise(i + .5) - .5) * (125 + age * 217)
      shard(c, 77 - age * size * 436, y, -47 * (1 - age), -y * .057, 2.2 * (1 - age), fire.hot)
    }
    glow(c, 56, -4, 76, 46, fire.mid, .74)
    ring(c, 25, 0, 62, 101, fire.mid, 4, -1.2, .86, -.32)
    ring(c, 25, 0, 56, 98, fire.hot, 2, -.94, 1.03, -.32)
  }
  c.restore()
}

function special(c, p, t, front) {
  const pal = color(p.id)
  if (p.progress >= p.activeStart) {
    if (p.variant === 'blaze') blaze(c, p, t, front)
    return
  }
  const u = sat(p.progress / p.activeStart)
  if (!front) {
    glow(c, 0, -117, 190, 187, pal.dark, .7 * u)
    glow(c, 0, -2, 182, 28, pal.mid, .45 * u)
    ring(c, 0, -3, 152 * u, 21 * u, pal.mid, 2)
    return
  }
  c.save()
  c.translate(4, -136)
  c.globalAlpha *= u
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4 + u * .53
    const radius = 18 + 140 * fract(noise(i) - u)
    const x = Math.cos(a), y = Math.sin(a)
    shard(c, x * radius, y * radius, x * 44, y * 44, 2.5, i % 3 ? pal.mid : pal.hot)
  }
  if (p.variant === 'bolt') {
    const blink = Math.floor(t * 25)
    for (let d of [-1, 1]) arcBolt(c, 0, 0, d * 88, 16, blink + d * 9, 46)
  }
  glow(c, 0, 0, 103 * u, 77 * u, pal.mid)
  glow(c, 0, 0, 41 * u, 42 * u, pal.hot)
  glow(c, 0, 0, 163, 5, pal.hot)
  ring(c, 0, 0, 170 - u * 138, 170 - u * 138, pal.hot, 2)
  c.restore()
}

const contactLift = { jab: 26, cross: 20, uppercut: 41, roundhouse: 47, airPunch: -40, blaze: 16 }
function impact(c, event) {
  const { age, pal, type, special: big, heavy, size, seed } = event
  const block = type === 'block'
  const u = age / (big ? .38 : heavy ? .26 : .2)
  if (u >= 1) return
  c.save()
  c.scale(size, size)
  c.globalAlpha *= 1 - u * u
  const radius = 18 + 75 * (1 - (1 - u) ** 3)
  ring(c, 0, 0, radius * .88, radius, pal.mid + '99', 3 * (1 - u), -.72, 1.74, .43)
  ring(c, 0, 0, radius, radius, pal.hot + 'cd', 1.7, 2, 4.5)
  if (big && !block && pal === ice) {
    for (let i = 0; i < 5; i++) {
      const a = seed + i * 1.26
      arcBolt(c, 0, 0, 122 * Math.cos(a), radius * Math.sin(a), Math.floor(age * 20) + i, 42)
    }
  }
  if (block) {
    ring(c, -6, 0, radius * .5, radius * 1.2, pal.hot, 5 * (1 - u), 1.62, 4.5)
  }
  c.globalAlpha *= 1 - u
  glow(c, 0, 0, 125, 92, pal.dark)
  glow(c, 0, 0, 65, 62, pal.mid)
  // Irregular illustrated starburst with a short white centre.
  c.rotate(-.29)
  for (let i = 0; i < 17; i++) {
    const a = i * TAU / 17 + noise(seed + i) * .23
    const power = noise(seed - i) ** 2
    const length = (31 + 94 * power) * (1 - u * .43)
    const dx = Math.cos(a) * length, dy = Math.sin(a) * length
    shard(c, 0, 0, dx, dy, 6 + 11 * power, i % 3 ? pal.mid : pal.hot)
    shard(c, 0, 0, dx * .72, dy * .72, 4 + 7 * power, '#ffffff')
  }
  glow(c, 0, 0, 49, 48, '#ffffff')
  glow(c, 0, 0, 172, 6, pal.hot)
  c.restore()
}

function dust(c, event) {
  const u = event.age / event.life
  const span = 30 + 133 * Math.sqrt(u)
  c.globalAlpha *= (1 - u) ** 1.55
  ring(c, 0, 0, span, .104 * span, '#98c9fb74', 1.6, -.45, 3.74)
  for (let i = 0; i < 10; i++) {
    const side = i % 2 ? 1 : -1
    const n = noise(event.seed + i)
    const x = (35 + span * (.35 + n * .6)) * side, y = -n * u * 32
    glow(c, x, y, 19 + 45 * u, 6 + n * 23, '#b5d9ff', .18)
    shard(c, x, y, (19 + n * 13) * side, -4 * n, 1.5, '#dfecff95')
  }
}

function particles(c, event) {
  const age = event.age
  const drag = 1 - Math.exp(-age * 5)
  const alpha = c.globalAlpha
  for (const s of event.sparks) {
    const f = 1 - age / s.life
    if (f <= 0) continue
    c.globalAlpha = alpha * sat(f * 2)
    const dy = s.dy * drag + 285 * age * age
    const length = .28 * f * f
    shard(c, s.dx * drag, dy, -s.dx * length, -s.dy * length - 8 * age, s.width * f, s.tint)
  }
}

export class Effects {
  constructor() { this.events = [] }

  add(e) {
    if (e.type === 'round') this.events.length = 0
    const floor = e.type === 'jump' || e.type === 'land'
    const block = e.type === 'block'
    if (!floor && !block && e.type !== 'hit' && e.type !== 'projectile') return
    const pal = block ? shield : color(e.player)
    const size = (block ? .72 : 1) * (e.special ? 1.65 : e.heavy ? 1.13 : .89)
    const life = floor ? .4 : e.special ? .69 : .49
    const y = e.y - (contactLift[e.variant] || 0)
    const sparks = []
    const count = floor ? 0 : block ? 17 : e.special ? 54 : e.heavy ? 34 : 24
    for (let i = 0; i < count; i++) {
      const angle = i % 3 ? rand(-1.29, 1.29) : rand(0, TAU)
      const speed = rand(84, 263) * size
      sparks.push({
        dx: Math.cos(angle) * speed, dy: Math.sin(angle) * speed - 18,
        width: rand(.9, 3.8), life: life * rand(.42, 1),
        tint: i % 4 === 0 ? '#ffffff' : !block && i % 3 === 0 ? '#ffb237' : i % 2 ? pal.hot : pal.mid
      })
    }
    this.events.push({ ...e, y, pal, floor, size, life, age: 0, seed: Math.random() * 163, sparks })
  }

  update(dt) {
    for (let i = this.events.length - 1; i >= 0; i--) {
      const e = this.events[i]
      e.age += dt
      if (e.age >= e.life) this.events.splice(i, 1)
    }
  }

  back(c, game, t) {
    c.save()
    c.globalCompositeOperation = 'lighter'
    for (const p of game.fighters) {
      if (p.state !== 'special') continue
      c.save()
      c.translate(p.x, p.y)
      c.scale(p.dir, 1)
      special(c, p, t, false)
      c.restore()
    }
    for (const ball of game.projectiles) glow(c, ball.x, 591, 155, 26, ice.mid, .42)
    for (const event of this.events) {
      if (!event.floor) continue
      c.save()
      c.translate(event.x, event.y)
      dust(c, event)
      c.restore()
    }
    c.restore()
  }

  front(c, game, t) {
    c.save()
    c.globalCompositeOperation = 'lighter'
    for (const p of game.fighters) {
      c.save()
      c.translate(p.x, p.y)
      c.scale(p.dir, 1)
      if (p.state === 'block') guard(c, p, t)
      else if (p.state === 'special') special(c, p, t, true)
      else if (swipes[p.variant]) swipe(c, p)
      c.restore()
    }
    for (const ball of game.projectiles) comet(c, ball, t)
    for (const event of this.events) {
      if (event.floor) continue
      c.save()
      c.translate(event.x, event.y)
      c.scale(event.dir, 1)
      if (event.type === 'projectile') {
        const a = sat(1 - event.age * 4)
        if (a > 0) {
          ring(c, 25, 0, 42 - a * 24, 99 - a * 42, ice.mid, a * 3)
          glow(c, 12, 0, 59, 88, ice.mid, a)
        }
      } else impact(c, event)
      particles(c, event)
      c.restore()
    }
    c.restore()
  }
}
