import { Peer } from './vendor.js'

export function randomKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

// Only the derived rendezvous ID goes to the signaling service. The invite
// itself stays in the URL fragment and travels over the WebRTC data channel.
export async function roomId(code, key) {
  const data = new TextEncoder().encode(code + '/' + key)
  const hash = await crypto.subtle.digest('SHA-256', data)
  return 'vr-' + Array.from(new Uint8Array(hash, 0, 16), b => b.toString(16).padStart(2, '0')).join('')
}

export function createPeer(id) {
  return new Peer(id, { secure: true, debug: 0 })
}

// The same phone UI drives both the LAN and Pages transports.
export function openPad(code, key) {
  let peer, conn
  const channel = {
    readyState: 0,
    send(data) {
      if (conn?.open) conn.send(JSON.parse(data))
    },
    close() {
      if (channel.readyState === 3) return
      channel.readyState = 3
      peer?.destroy()
      queueMicrotask(() => channel.onclose?.())
    }
  }
  roomId(code, key).then(target => {
    if (channel.readyState === 3) return
    peer = createPeer('vr-pad-' + randomKey())
    peer.on('open', () => {
      if (conn) return
      conn = peer.connect(target, { serialization: 'json', reliable: true })
      if (!conn) return channel.close()
      conn.on('open', () => {
        channel.readyState = 1
        channel.onopen?.()
      })
      conn.on('data', message => channel.onmessage?.({ data: JSON.stringify(message) }))
      conn.on('close', channel.close)
      conn.on('error', channel.close)
    })
    peer.on('close', channel.close)
    peer.on('error', () => {
      if (!conn?.open) channel.close()
    })
    peer.on('connection', other => other.close())
    peer.on('call', call => call.close())
  }).catch(channel.close)
  return channel
}
