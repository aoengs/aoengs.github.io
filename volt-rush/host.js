import { QRCode } from './vendor.js'
import { createPeer, roomId, randomKey } from './peer.js'
import { Seats } from './seats.js'

const storageKey = 'volt-pages-room'

function takeRoom() {
  try {
    const raw = sessionStorage.getItem(storageKey)
    sessionStorage.removeItem(storageKey)
    const room = JSON.parse(raw)
    if (/^\d{6}$/.test(room?.code) && /^[0-9a-f]{32}$/.test(room?.key)) return room
  } catch {}
  const number = crypto.getRandomValues(new Uint32Array(1))[0]
  return { code: String(100000 + number % 900000), key: randomKey() }
}

export class Host {
  constructor(onMessage) {
    this.onMessage = onMessage
    this.room = takeRoom()
    this.delay = 750
    this.generation = 0
    window.addEventListener('pagehide', () => {
      this.suspended = true
      if (!this.stopped) {
        try { sessionStorage.setItem(storageKey, JSON.stringify(this.room)) } catch {}
      }
      this.#close()
    })
    window.addEventListener('pageshow', () => {
      if (!this.suspended || this.stopped) return
      this.suspended = false
      this.room = takeRoom()
      this.reconnect()
    })
    const wake = () => {
      if (!document.hidden && !this.suspended && !this.stopped && !this.peer?.open) this.reconnect()
    }
    window.addEventListener('online', wake)
    document.addEventListener('visibilitychange', wake)
    this.reconnect()
  }

  send(message) {
    const sent = this.seats?.send(message) ?? false
    if (message.type === 'leave') {
      this.stopped = true
      this.#close()
    }
    return sent
  }

  #close() {
    this.generation++
    clearTimeout(this.timer)
    clearTimeout(this.deadline)
    this.ready = false
    this.seats?.close()
    this.seats = null
    this.peer?.destroy()
    this.peer = null
  }

  #retry() {
    clearTimeout(this.timer)
    clearTimeout(this.deadline)
    // Signaling is only needed to add controllers. Keep existing connections
    // alive if the cloud socket briefly loses its network.
    if (!this.ready || this.peer?.destroyed) {
      this.#close()
      this.onMessage({ type: 'offline' })
    }
    this.timer = setTimeout(() => this.reconnect(), this.delay)
    this.delay = Math.min(6000, this.delay * 1.6)
  }

  async reconnect() {
    if (this.suspended || this.stopped) return
    clearTimeout(this.timer)
    if (this.peer && !this.peer.destroyed) {
      if (this.peer.disconnected) {
        try { this.peer.reconnect() } catch { this.#retry() }
      }
      return
    }
    this.#close()
    const generation = this.generation
    const current = () => generation === this.generation
    const {code, key} = this.room
    try {
      const id = await roomId(code, key)
      const url = new URL('./pad.html', location.href)
      url.hash = new URLSearchParams({room: code, key})
      const svg = await QRCode.toString(url.href, {type:'svg', margin:2, errorCorrectionLevel:'M'})
      if (!current()) return
      const qrUrl = 'data:image/svg+xml;base64,' + btoa(svg)
      const peer = this.peer = createPeer(id)
      this.deadline = setTimeout(() => { if (current() && !this.ready) this.#retry() }, 10000)
      peer.on('connection', conn => {
        if (current() && this.seats) this.seats.accept(conn)
        else conn.close()
      })
      peer.on('call', call => call.close())
      peer.on('open', () => {
        if (!current()) return
        clearTimeout(this.deadline)
        clearTimeout(this.timer)
        this.delay = 750
        this.seats ??= new Seats(this.onMessage, this.room)
        this.ready = true
        this.onMessage({type:'room', code, players:this.seats.players, joinUrl:url.href, qrUrl})
      })
      peer.on('disconnected', () => { if (current()) this.#retry() })
      peer.on('close', () => { if (current()) this.#retry() })
      peer.on('error', error => {
        if (!current()) return
        if (!this.ready || peer.destroyed || peer.disconnected) this.#retry()
        if (error.type === 'browser-incompatible') {
          this.stopped = true
          this.#close()
          this.onMessage({type:'offline'})
        }
      })
    } catch {
      if (current()) this.#retry()
    }
  }
}
