// The display owns the match. Phones can only control their assigned seat.
const GRACE_MS = 15_000
const HEARTBEAT_MS = 10_000
const RELEASE_MS = 1_600
const PHASES = ['lobby', 'fight', 'pause', 'over']

function newToken(slot) {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return slot + '.' + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

function closeConnection(conn) {
  try { conn.close() } catch {}
}

export class Seats {
  #code
  #key
  #emit
  #timer
  #links = new Map()
  #slots = [null, null]
  #state = { type: 'state', phase: 'lobby' }

  constructor(onMessage, { code, key }) {
    if (!code || typeof code !== 'string' || !key || typeof key !== 'string') {
      throw new TypeError('缺少房间凭证')
    }
    this.#code = code
    this.#key = key
    this.#emit = onMessage
    this.#timer = setInterval(() => this.#tick(), 200)
  }

  get players() {
    return this.#slots.map(p => p && ({ slot: p.slot, connected: !!p.link, ready: p.ready }))
  }

  accept(conn) {
    if (this.#links.has(conn)) return
    if (!this.#emit || this.#links.size >= 16) return closeConnection(conn)
    const link = { conn, lastSeen: Date.now(), ending: false }
    this.#links.set(conn, link)
    conn.on('open', () => {
      if (!this.#links.has(conn)) return closeConnection(conn)
      link.lastSeen = Date.now()
    })
    conn.on('close', () => this.#disconnect(link))
    conn.on('error', () => this.#disconnect(link))
    conn.on('data', msg => {
      if (!link.ending && this.#links.has(conn)) this.#receive(link, msg)
    })
  }

  send(msg) {
    if (!this.#emit) return false
    if (msg.type === 'state' && PHASES.includes(msg.phase)) {
      // Only publish game fields, never the room credentials or peer objects.
      this.#state = { type: 'state', phase: msg.phase }
      for (const field of ['locked', 'round', 'hp', 'energy', 'winner']) {
        if (msg[field] !== undefined) this.#state[field] = msg[field]
      }
      this.#broadcast(this.#state)
      return true
    }
    if (msg.type === 'leave') {
      this.#broadcast({ type: 'error', reason: 'expired', message: '房间已关闭' })
      this.close()
      return true
    }
    if (msg.slot !== 1 && msg.slot !== 2) return false
    const p = this.#slots[msg.slot - 1]
    if (!p) return false
    if (msg.type === 'kick') {
      this.#release(p, true)
      return true
    }
    if (msg.type === 'buzz' && Number.isFinite(msg.ms)) {
      return this.#post(p.link, { type: 'buzz', slot: p.slot, ms: Math.max(0, Math.min(1000, msg.ms)) })
    }
    return false
  }

  close() {
    clearInterval(this.#timer)
    this.#emit = null
    this.#key = ''
    this.#slots.fill(null)
    const connections = [...this.#links.keys()]
    this.#links.clear()
    for (const conn of connections) closeConnection(conn)
  }

  #post(link, msg) {
    if (!link || link.ending) return false
    if (link.conn.open) {
      try {
        link.conn.send(msg)
        return true
      } catch {}
    }
    // A failed write must not interrupt a broadcast with a nested roster update.
    queueMicrotask(() => this.#disconnect(link))
    return false
  }

  #broadcast(msg) {
    for (const p of this.#slots) this.#post(p?.link, msg)
  }

  #sync() {
    const msg = { type: 'players', players: this.players }
    this.#broadcast(msg)
    this.#emit?.(msg)
  }

  #reject(link, reason, message) {
    this.#post(link, { type: 'error', reason, message })
    // Ignore further input immediately but let the data channel flush the error.
    link.ending = true
    link.closeAt = Date.now() + 250
  }

  #join(link, msg) {
    if (msg.type !== 'join' || msg.code !== this.#code || msg.key !== this.#key) {
      return this.#reject(link, 'expired', '邀请已失效，请重新扫描大屏二维码')
    }
    const now = Date.now()
    for (const seat of this.#slots) {
      if (seat && !seat.link && now >= seat.expires) this.#release(seat)
    }
    let p = this.#slots.find(s => s && s.token === msg.token)
    if (p) {
      if (p.link) this.#reject(p.link, 'replaced', '已在另一个页面连接')
      this.#clearInput(p)
    } else {
      let index = this.#slots.indexOf(null)
      if (index < 0) return this.#reject(link, 'full', '两位玩家已就位，房间已满')
      if (this.#state.locked) return this.#reject(link, 'locked', '对战进行中，请等本局结束再加入')
      // After a page refresh a former token is only a preference for a FREE
      // seat. It never grants access to an occupied seat or a locked match.
      if (typeof msg.token === 'string' && /^[12]\.[0-9a-f]{32}$/.test(msg.token)) {
        const preferred = Number(msg.token[0]) - 1
        if (!this.#slots[preferred]) index = preferred
      }
      p = { slot: index + 1, token: newToken(index + 1), keys: 0, ready: false }
      this.#slots[index] = p
    }
    p.link = link
    link.player = p
    link.lastSeen = now
    this.#post(link, { type: 'joined', slot: p.slot, token: p.token, code: this.#code, players: this.players })
    this.#sync()
    this.#post(link, this.#state)
  }

  #receive(link, msg) {
    if (!msg || typeof msg !== 'object' || Array.isArray(msg) || typeof msg.type !== 'string') {
      return this.#reject(link, 'invalid', '消息格式错误')
    }
    // A controller may ping while waiting for the first join response.
    if (msg.type === 'ping' && Number.isFinite(msg.t)) {
      if (link.player) link.lastSeen = Date.now()
      return this.#post(link, { type: 'pong', t: msg.t })
    }
    const p = link.player
    if (!p) return this.#join(link, msg)
    if (p.link !== link) return
    link.lastSeen = Date.now()
    if (msg.type === 'input' && Number.isInteger(msg.keys) && msg.keys >= 0 && msg.keys <= 0xffff) {
      p.keys = msg.keys
      p.inputAt = link.lastSeen
      this.#emit({ type: 'input', slot: p.slot, keys: p.keys })
    } else if (msg.type === 'ready' && typeof msg.ready === 'boolean' && msg.ready !== p.ready) {
      p.ready = msg.ready
      this.#sync()
    } else if (msg.type === 'rematch') {
      this.#emit({ type: 'rematch', slot: p.slot })
    } else if (msg.type === 'leave') {
      this.#release(p)
    }
  }

  #clearInput(p) {
    if (!p.keys) return
    p.keys = 0
    this.#emit?.({ type: 'input', slot: p.slot, keys: 0 })
  }

  #release(p, kicked = false) {
    this.#slots[p.slot - 1] = null
    const link = p.link
    p.link = null
    if (link && kicked) this.#reject(link, 'kicked', '大屏已移除手柄')
    else if (link) this.#disconnect(link)
    this.#clearInput(p)
    this.#sync()
  }

  #disconnect(link) {
    if (!this.#links.delete(link.conn)) return
    const p = link.player
    if (p?.link === link) {
      p.link = null
      p.expires = Date.now() + GRACE_MS
      this.#clearInput(p)
      this.#sync()
    }
    closeConnection(link.conn)
  }

  #tick() {
    const now = Date.now()
    for (const link of this.#links.values()) {
      if (link.ending ? now >= link.closeAt : now - link.lastSeen >= HEARTBEAT_MS) {
        this.#disconnect(link)
      }
    }
    for (const p of this.#slots) {
      if (!p) continue
      if (!p.link && now >= p.expires) this.#release(p)
      else if (p.keys && now - p.inputAt >= RELEASE_MS) this.#clearInput(p)
    }
  }
}
