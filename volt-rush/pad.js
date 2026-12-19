import {openPad} from './peer.js'
const byId = id => document.getElementById(id)
const { body } = document
const dialog = document.querySelector('dialog')
const params = new URLSearchParams(location.hash.slice(1))
const code = params.get('room')
const key = params.get('key')
const tokenKey = 'volt-pad-' + code
const ready = byId('ready')
const rematch = byId('rematch')
const stick = byId('stick')
const knob = byId('knob')
const stickArea = byId('stick-area')
const buttons = Array.from(document.querySelectorAll('[data-key]'))
const directions = Array.from(stick.querySelectorAll('[data-dir]'))
const vibration = byId('vibrate')

let token
try { token = sessionStorage.getItem(tokenKey) } catch {}
function remember(value) {
  token = value
  try {
    if (value) sessionStorage.setItem(tokenKey, value)
    else sessionStorage.removeItem(tokenKey)
  } catch {}
}

let socket
let slot = 0
let isReady = false
let retryTimer
let retryDelay = 400
let lastAlive = 0
let stopped = false
let sleeping = false
let wakeLock
let wakePending = false
let vibrate = typeof navigator.vibrate === 'function'

function buzz(ms) {
  if (vibrate && !document.hidden && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate(ms)
}

async function keepAwake() {
  // Screen Wake Lock is available only in supported secure contexts.
  if (!navigator.wakeLock || wakePending || wakeLock || stopped || document.hidden) return
  wakePending = true
  try {
    wakeLock = await navigator.wakeLock.request('screen')
    wakeLock.addEventListener('release', () => { wakeLock = null }, { once: true })
    if (stopped) wakeLock.release()
  } catch {} finally {
    wakePending = false
  }
}

function send(data) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data))
}

// Each action finger owns a button. Moving or lifting a second finger never
// releases another finger's hold. Give very short taps at least two game ticks.
let joystick
let movement = 0
let keys = 0
const fingers = new Map()
const timers = new Map()
function updateInput() {
  let next = movement
  for (const { button } of fingers.values()) next |= Number(button.dataset.key)
  if (next === keys) return
  keys = next
  for (const button of buttons) button.classList.toggle('held', !!(keys & Number(button.dataset.key)))
  for (const arrow of directions) arrow.classList.toggle('held', !!(keys & Number(arrow.dataset.dir)))
  if (body.dataset.phase === 'fight') send({ type: 'input', keys })
}

function releaseStick() {
  joystick = undefined
  movement = 0
  knob.style.transform = ''
  stick.classList.remove('active')
}
function releaseAll() {
  for (const timer of timers.values()) clearTimeout(timer)
  timers.clear()
  fingers.clear()
  releaseStick()
  updateInput()
}
function move(event) {
  if (joystick?.id !== event.pointerId) return
  const dx = event.clientX - joystick.x
  const dy = event.clientY - joystick.y
  const length = Math.hypot(dx, dy)
  const distance = Math.min(1, joystick.size * .21 / Math.max(1, length))
  knob.style.transform = 'translate(' + dx * distance + 'px,' + dy * distance + 'px)'
  let next = 0
  if (length > joystick.size * .085) {
    if (Math.abs(dx) > length * .38) next |= dx > 0 ? 2 : 1
    if (Math.abs(dy) > length * .47) next |= dy > 0 ? 8 : 4
  }
  if (next && next !== movement) buzz(8)
  movement = next
  updateInput()
}
stickArea.addEventListener('pointerdown', event => {
  if (joystick || event.button !== 0) return
  const box = stick.getBoundingClientRect()
  joystick = {
    id: event.pointerId,
    x: box.left + box.width / 2,
    y: box.top + box.height / 2,
    size: box.width
  }
  stick.classList.add('active')
  stickArea.setPointerCapture(event.pointerId)
  move(event)
})
stickArea.addEventListener('pointermove', move)

for (const button of buttons) {
  button.addEventListener('pointerdown', event => {
    if (event.button !== 0) return
    const id = event.pointerId
    clearTimeout(timers.get(id))
    timers.delete(id)
    button.setPointerCapture(id)
    fingers.set(id, { button, at: performance.now() })
    buzz(12)
    updateInput()
  })
}
function release(event) {
  const id = event.pointerId
  if (joystick?.id === id) releaseStick()
  if (event.type === 'lostpointercapture' && timers.has(id)) return
  const finger = fingers.get(id)
  if (finger && event.type === 'pointerup') {
    const delay = 40 - (performance.now() - finger.at)
    if (delay > 0) {
      timers.set(id, setTimeout(() => {
        timers.delete(id)
        fingers.delete(id)
        updateInput()
      }, delay))
      return
    }
  }
  fingers.delete(id)
  updateInput()
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  document.addEventListener(type, release)
}
document.addEventListener('contextmenu', event => event.preventDefault())
window.addEventListener('blur', releaseAll)
window.addEventListener('resize', releaseAll)
document.addEventListener('pointerdown', keepAwake, { passive: true })
setInterval(() => {
  if (keys && body.dataset.phase === 'fight' && !document.hidden) send({ type: 'input', keys })
}, 400)

function phase(value) {
  if (body.dataset.phase === value) return
  releaseAll()
  body.dataset.phase = value
  body.removeAttribute('data-full')
  if (value === 'fight') {
    dialog.close()
    buzz(50)
  }
  if (value === 'over') {
    rematch.disabled = false
    rematch.textContent = '再来一局'
  }
}

function roster(players) {
  isReady = !!players[slot - 1]?.ready
  const other = players[2 - slot]
  byId('p1').classList.toggle('connected', !!players[0]?.connected)
  byId('p2').classList.toggle('connected', !!players[1]?.connected)
  ready.setAttribute('aria-pressed', String(isReady))
  ready.querySelector('span').textContent = isReady ? '已准备' : '准备开战'
  ready.setAttribute('aria-label', isReady ? '取消准备' : '准备开战')
  byId('status').textContent =
    !isReady ? '点击准备加入对战' :
    !other ? '等待好友扫码' :
    !other.connected ? '等待对手重新连接' :
    !other.ready ? '等待对手准备' : '等待大屏开战'
}

function gauge(name, value) {
  const amount = Math.max(0, Math.min(100, value))
  byId(name).textContent = Math.ceil(amount)
  byId(name + '-bar').style.transform = 'scaleX(' + amount / 100 + ')'
}
function showGame(msg) {
  phase(msg.phase)
  if (msg.phase === 'fight') {
    const energy = msg.energy?.[slot - 1] ?? 0
    const full = energy >= 100
    if (full && !body.hasAttribute('data-full')) buzz([18, 30, 18])
    body.toggleAttribute('data-full', full)
    byId('round').textContent = '第 ' + (msg.round || 1) + ' 回合'
    byId('power-label').textContent = full ? '必杀就绪' : '能量'
    gauge('hp', msg.hp?.[slot - 1] ?? 100)
    gauge('power', energy)
  } else if (msg.phase === 'over') {
    const won = msg.winner === slot
    byId('result').classList.toggle('win', won)
    byId('result').textContent = won ? '胜利' : msg.winner ? '惜败' : '平局'
  }
}

function notice(message, advice, retry = false) {
  phase(stopped ? 'error' : 'connecting')
  byId('message').textContent = message
  byId('advice').textContent = advice
  byId('retry').hidden = !retry
}
function signal(label, quality = '') {
  byId('latency').textContent = label
  byId('signal').className = quality
}
function ping() { send({ type: 'ping', t: Date.now() }) }
function stop(message, advice, retry) {
  stopped = true
  clearTimeout(retryTimer)
  dialog.close()
  wakeLock?.release()
  notice(message, advice, retry)
  signal('未连接')
  socket?.close()
  socket = null
}
function receive(msg) {
  lastAlive = Date.now()
  switch (msg.type) {
    case 'joined': {
      const resumed = token === msg.token
      remember(msg.token)
      slot = msg.slot
      retryDelay = 400
      body.dataset.slot = slot
      byId('player').textContent = slot + 'P'
      byId('fighter').textContent = slot === 1 ? '雷隼' : '赤焰'
      byId('code').textContent = code
      roster(msg.players)
      if (!resumed) send({ type: 'ready', ready: true })
      keepAwake()
      ping()
      break
    }
    case 'players':
      roster(msg.players)
      break
    case 'state':
      showGame(msg)
      break
    case 'buzz':
      if (msg.slot !== slot) break
      buzz(msg.ms)
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        byId('impact').animate([{ opacity: .9 }, { opacity: 0 }], 170)
      }
      break
    case 'pong': {
      const rtt = Math.max(1, Date.now() - msg.t)
      signal(rtt + ' ms', rtt < 90 ? 'good' : 'weak')
      break
    }
    case 'offline':
      notice('大屏暂时离线', '大屏恢复连接后，手柄会自动继续')
      break
    case 'error': {
      const closed = ['expired', 'invalid', 'replaced'].includes(msg.reason)
      if (msg.reason !== 'replaced') remember(null)
      const hint = msg.reason === 'replaced' ? '请使用已连接的手柄页面' :
        closed ? '请扫描当前房间的二维码' :
        msg.reason === 'full' ? '请等候一位玩家退出后再试' : '稍后可重新加入房间'
      stop(msg.message, hint, !closed)
      break
    }
  }
}

function connect() {
  if (sleeping || stopped) return
  if (!window.RTCPeerConnection || !crypto.subtle) return stop('浏览器不支持手柄连接', '请用 Safari 或 Chrome 打开邀请链接', false)
  if (!/^\d{6}$/.test(code) || !/^[0-9a-f]{32}$/.test(key)) return stop('缺少房间信息', '请用手机扫描大屏上的二维码', false)
  clearTimeout(retryTimer)
  socket?.close()
  signal('连接中')
  notice(token ? '正在恢复连接' : '正在连接房间', '请保持大屏在线，建议连接同一 Wi-Fi')
  const ws = openPad(code, key)
  socket = ws
  lastAlive = Date.now()
  ws.onopen = () => {
    if (socket === ws) send({ type: 'join', code, key, token })
  }
  ws.onmessage = event => {
    if (socket === ws) receive(JSON.parse(event.data))
  }
  ws.onclose = () => {
    if (socket !== ws || stopped || sleeping) return
    socket = null
    signal('重连中')
    notice('连接中断，正在重试', '请保持大屏在线，建议连接同一 Wi-Fi')
    retryTimer = setTimeout(connect, retryDelay)
    retryDelay = Math.min(3000, retryDelay * 1.5)
  }
}
setInterval(() => {
  if (document.hidden || !socket || stopped) return
  if (Date.now() - lastAlive > 6500) connect()
  else ping()
}, 2000)

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return releaseAll()
  if (stopped || sleeping) return
  keepAwake()
  if (!socket || Date.now() - lastAlive > 6500) connect()
  else ping()
})
window.addEventListener('pagehide', () => {
  sleeping = true
  releaseAll()
  socket?.close()
  socket = null
})
window.addEventListener('pageshow', () => {
  if (!sleeping) return
  sleeping = false
  connect()
})

ready.onclick = () => send({ type: 'ready', ready: !isReady })
rematch.onclick = () => {
  rematch.disabled = true
  rematch.textContent = '等待大屏开战'
  send({ type: 'rematch' })
}
byId('retry').onclick = () => {
  stopped = false
  connect()
}
byId('settings').onclick = () => {
  releaseAll()
  dialog.showModal()
}
byId('close').onclick = () => dialog.close()
byId('leave').onclick = () => {
  releaseAll()
  send({ type: 'leave' })
  remember(null)
  stop('已退出房间', '手柄席位已释放', true)
}
vibration.hidden = !vibrate
vibration.onclick = () => {
  vibrate = !vibrate
  vibration.setAttribute('aria-pressed', String(vibrate))
  buzz(25)
}
const fullscreen = byId('fullscreen')
fullscreen.hidden = !document.fullscreenEnabled
fullscreen.onclick = async () => {
  dialog.close()
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch { fullscreen.hidden = true }
}
document.addEventListener('fullscreenchange', () => {
  fullscreen.textContent = document.fullscreenElement ? '退出全屏' : '进入全屏'
})
connect()
