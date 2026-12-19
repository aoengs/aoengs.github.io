import { Combat } from './combat.js'
import { Host } from './host.js'
import { Sound } from './sound.js'
import { lobbyParticles } from './lobby.js'

const $ = selector => document.querySelector(selector)
const $$ = selector => [...document.querySelectorAll(selector)]
const icon = name => '<svg aria-hidden="true"><use href="#i-' + name + '"/></svg>'
const modal = $('#modal'), content = $('#content')
const sound = new Sound()
const host = new Host(receive)
const keyboard = [0,0], mobile = [0,0], edge = [0,0]
let phase = 'lobby', players = [null,null], room = null
let game, renderer, loading, mode, seats, votes, lastTime, lastState, toastTimer
const keys = [['KeyA','KeyD','KeyW','KeyS','KeyJ','KeyK','KeyL','KeyI'],
  ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Digit1','Digit2','Digit3','Digit4']]
const commands = ['left','right','up','down','punch','kick','block','special']
lobbyParticles($('#sparks'))
function load() {
  return loading ??= import('./render.js').then(async module => {
    await module.ready
    renderer = new module.Arena($('#arena'))
  }).catch(err => { loading = null; console.error(err) })
}
window.addEventListener('load',load)
function toast(text){
  const box = $('#toast')
  clearTimeout(toastTimer)
  box.textContent=text
  box.classList.add('visible')
  toastTimer=setTimeout(()=>box.classList.remove('visible'),2400)
}
function displayRoom(){
  document.body.classList.toggle('online',!!room)
  $('#room').textContent=room?.code ?? '------'
  $('#qr').hidden=!room
  $('#connecting').hidden=!!room
  $('#connecting').textContent=host.stopped?'点击重新连接':'正在重连'
  if(room) $('#qr').src=room.qrUrl
  const n=players.filter(p=>p?.connected).length
  const r=players.filter(p=>p?.connected&&p.ready).length
  $('#scan').hidden=n===2
  $('#stageCard').hidden=n!==2
  $('.scanTitle use').setAttribute('href',n===2?'#i-game':'#i-scan')
  $('#invite').disabled=n===2
  $('#scanTitle').textContent=!room?'手柄连接中断':r===2?'双方已准备':n===2?'等待玩家准备':n===1?'好友扫码加入':'扫码连接手柄'
  $('#hint').textContent=!room?'仍可使用键盘对战':r===2?'点击下方按钮，进入擂台':n===2?'请在手机上点击准备':'建议手机与电脑连接同一 Wi-Fi'
  $('#solo').hidden=n===2
  $$('.status').forEach((b,i)=>{
    const p=players[i]
    b.classList.toggle('ready',!!(p?.connected&&p.ready))
    b.querySelector('span').textContent=!p?'等待加入':!p.connected?'重新连接':p.ready?'已准备':'等待准备'
    b.title=p?'管理手柄':'扫码加入'
  })
}
function state(force=false){
  if(!host.ready) return
  const data = {type:'state',phase,locked:phase!=='lobby',round:game?.round||1,
    hp:game?.fighters.map(p=>p.hp),energy:game?.fighters.map(p=>p.energy),winner:game?.winner||0}
  const body=JSON.stringify(data)
  if(force||lastState!==body){host.send(data);lastState=body}
}
function lostPad(){
  return seats?.some((kind,i)=>kind==='pad'&&(!room||!players[i]?.connected))
}
// A keyboard takeover lasts until this match ends. Release the old token, also
// when a suspended host comes back after a local keyboard-only continuation.
function releaseUnusedPads(){
  if(!seats||!room)return
  seats.forEach((kind,i)=>{
    if(kind!=='pad'&&players[i])host.send({type:'kick',slot:i+1})
  })
}
function takeover(){
  seats.forEach((kind,i)=>{
    if(kind==='pad'&&(!room||!players[i]?.connected))seats[i]='keyboard'
  })
  releaseUnusedPads()
  resume()
}
function receive(m){
  switch(m.type){
    case 'room':
      room=m
      players=m.players
      releaseUnusedPads()
      displayRoom()
      state(true)
      break
    case 'offline':
      room=null
      players=players.map(p=>p&&({...p,connected:false}))
      mobile.fill(0)
      displayRoom()
      if(modal.dataset.screen==='invite') modal.close()
      break
    case 'error':toast(m.message);break
    case 'players': {
      const before=players
      players=m.players
      releaseUnusedPads()
      const arriving=players.findIndex((p,i)=>p?.connected&&!before[i]?.connected)
      if(arriving>=0) sound.play('join')
      displayRoom()
      if((modal.dataset.screen==='layout'||modal.dataset.screen==='manage')&&modal.open)modal.close()
      if(players.every(p=>p?.connected)&&modal.dataset.screen==='invite') modal.close()
      break
    }
    case 'input': {
      const slot=m.slot-1
      if(phase==='fight' && seats[slot]==='pad'){
        edge[slot]|=(m.keys & ~mobile[slot])
        mobile[slot]=m.keys
      }
      return
    }
    case 'rematch':
      if(phase==='over'){
        votes.add(m.slot)
        if(seats.every((kind,i)=>kind==='cpu'||(kind==='pad'&&votes.has(i+1)))&&!lostPad()) begin(mode)
        else result()
      }
      return
    default:return
  }
  if(phase==='fight'&&lostPad()) pause()
  else if(phase==='pause' && modal.dataset.screen==='pause') pause()
  else if(phase==='over') result()
}

function screen(which, label, title, body, actions=[], wide=false){
  modal.dataset.screen=which
  modal.classList.toggle('how',wide)
  content.innerHTML='<div class="kicker">'+label+'</div><h2 id="title">'+title+'</h2>'+body
  $('#close').hidden=phase==='over'||(phase==='pause'&&which==='pause'&&lostPad())
  for(const [name,action,style] of actions) {
    const btn=document.createElement('button')
    btn.className=style||'primary'
    btn.innerHTML=name
    btn.onclick=action
    content.append(btn,document.createElement('br'))
  }
  if(!modal.open)modal.showModal()
}
function dismiss(){
  if(phase==='pause'){
    if(modal.dataset.screen!=='pause') pause()
    else if(!lostPad())resume()
  } else if(phase==='lobby') modal.close()
}
$('#close').onclick=dismiss
modal.oncancel=e=>{e.preventDefault();dismiss()}
modal.addEventListener('click',e=>{
  const r=modal.getBoundingClientRect()
  if(e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)) dismiss()
})
function invite(){
  if(!room){host.reconnect();return toast('正在重新连接房间')}
  screen('invite','ROOM   '+room.code,'邀请好友',
    '<p>两台手机依次扫码，横握手机即可出招。<br>建议连接同一 Wi-Fi，并保持大屏开启。</p>'+
    '<img class="bigcode" src="'+room.qrUrl+'" alt="加入房间的二维码"><div id="address" hidden></div>',
    [[icon('copy')+'复制邀请链接',copy]])
}
async function copy(e){
  const button=e.currentTarget, url=room?.joinUrl
  if(!url)return
  try{await navigator.clipboard.writeText(url)}
  catch{
    const address=$('#address')
    address.hidden=false
    address.textContent=url
    const range=document.createRange()
    range.selectNodeContents(address)
    getSelection().removeAllRanges()
    getSelection().addRange(range)
    if(!document.execCommand('copy')){ button.textContent='请复制上方链接';return }
    address.hidden=true
  }
  button.textContent='已复制邀请链接'
  setTimeout(()=>{button.innerHTML=icon('copy')+'复制邀请链接'},2000)
}
$('#invite').onclick=$('#scan').onclick=invite
$$('.status').forEach((btn,i)=>btn.onclick=()=>{
  if(!players[i])return invite()
  screen('manage','PLAYER 0'+(i+1),'管理手柄',
    '<p>移除后，其他玩家可以扫码加入 '+(i+1)+'P。</p>',
    [['移除手柄',()=>{host.send({type:'kick',slot:i+1});modal.close()}],['取消',dismiss,'sub']])
})
function keyTable(){
  return '<table><thead><tr><th>动作</th><th class="cyan">1P 雷隼</th><th class="orange">2P 赤焰</th></tr></thead><tbody>'+
    '<tr><td>移动 / 跳 / 蹲</td><td>A D / W / S</td><td>← → / ↑ / ↓</td></tr>'+
    '<tr><td>拳 / 腿</td><td>J / K</td><td>1 / 2</td></tr>'+
    '<tr><td>防御 / 必杀</td><td>L / I</td><td>3 / 4</td></tr></tbody></table>'
}
function guide(){
  screen('guide','HOW TO PLAY','玩法说明',
    '<section><h3>'+icon('phone')+'手机手柄</h3><p>用手机相机扫描大厅二维码，建议与电脑连接同一 Wi-Fi。第一位是雷隼，第二位是赤焰。横握手机，左手移动，右手出招。</p></section>'+
    '<section><h3>'+icon('keyboard')+'键盘操作</h3>'+keyTable()+'<p>空位可以用键盘补上。按 Esc 暂停或继续。</p></section>'+
    '<section><h3>'+icon('win')+'先赢两回合获胜</h3><p>每回合 99 秒，时间到时血量高的一方获胜。按住拳打三连，蹲下出拳打上勾拳，蹲下出腿能扫倒对手。按住防御可以减伤。</p><p>能量满格后按必杀。雷隼发出远程电光波，赤焰向前突进。解围时优先用跳跃和防御。</p></section>',
    [[phase==='pause'?'返回暂停菜单':'知道了',dismiss]],true)
}
$('#guide').onclick=guide
function chooseMode(){
  if(!canPlay())return
  if(players.every(p=>p?.connected))return begin('duo')
  const missing=players.map((p,i)=>!p?.connected?(i+1)+'P':'').filter(Boolean).join('、')
  screen('layout','VERSUS','双人对战','<p>'+missing+' 还没有连接手柄。<br>可以用键盘加入，也可以邀请好友扫码。</p>'+keyTable(),
    [[icon('keyboard')+'用键盘开始',()=>begin('duo')],[icon('add')+'邀请好友扫码',invite,'sub']])
}
function canPlay(){
  if(players.some(p=>p&&!p.connected)){toast('正在等待手柄重连，可点击玩家状态移除手柄');return false}
  if(players.some(p=>p&&!p.ready)){toast('请在手机手柄上点击准备');return false}
  return true
}
$('#start').onclick=chooseMode
$('#solo').onclick=()=>begin('solo')

function clearKeys(){[keyboard,mobile,edge].forEach(a=>a.fill(0))}
function changePhase(next){
  phase=next
  document.body.dataset.phase=next
  $('#home').hidden=next!=='lobby'
  $('#play').hidden=next==='lobby'
  $('#inFight').hidden=next!=='fight'
  clearKeys()
  sound.music(next==='fight')
  state(true)
}
let starting=false
async function begin(kind){
  if(starting)return
  starting=true
  sound.unlock()
  if(!renderer){await load()}
  starting=false
  if(!renderer){modal.close();toast('美术资源未加载完成，请刷新重试');return}
  if(phase==='over'&&lostPad())return lobby()
  if(!canPlay())return
  if(kind==='solo'&&players.every(p=>p?.connected))return modal.close()
  seats=players.map(p=>p?.connected?'pad':'keyboard')
  if(kind==='solo')seats[seats[1]==='pad'?0:1]='cpu'
  mode=kind
  votes=new Set()
  game=new Combat({ai:seats.map(k=>k==='cpu')})
  renderer.reset(seats)
  sound.play('confirm')
  modal.close()
  changePhase('fight')
  lastTime=performance.now()
  renderer.draw(game,0)
  requestAnimationFrame(frame)
}
function pause(){
  if(phase==='fight')changePhase('pause')
  if(phase!=='pause')return
  const lost=lostPad()
  if(lost){
    const expired=room&&seats.some((kind,i)=>kind==='pad'&&!players[i])
    screen('pause','DISCONNECTED',expired?'手柄已离开':'等待手柄重连',
      '<p>'+(expired?'连接已超时，请返回大厅重新扫码。':'请在手机上重新打开刚才的手柄页面。')+'<br>也可以改用键盘继续本场对战。</p>'+keyTable(),
      [['改用键盘继续',takeover],['返回大厅',lobby,'sub']])
  }else{
    screen('pause','PAUSE','对战暂停',keyTable(),
      [['继续对战',resume],['查看招式',guide,'sub'],['返回大厅',lobby,'sub']])
  }
}
function resume(){
  if(phase!=='pause'||lostPad())return
  modal.close()
  changePhase('fight')
  lastTime=performance.now()
  requestAnimationFrame(frame)
}
function lobby(){
  game=null;seats=null
  modal.close()
  changePhase('lobby')
  displayRoom()
}
function result(){
  const [a,b]=game.fighters
  const msg=votes.size?[...votes].map(id=>id+'P').join('、')+' 想再来一局':''
  const again=lostPad()?[]:[['再来一局',()=>begin(mode)]]
  screen('over','MATCH RESULT',(game.winner===1?'雷隼':'赤焰')+' 获胜',
    '<div class="score"><span class="cyan">'+a.wins+'</span><small>VS</small><span class="orange">'+b.wins+'</span></div>'+
    (msg?'<p>'+msg+'</p>':''),[...again,['返回大厅',lobby,again.length?'sub':'primary']])
}
$('#pause').onclick=pause
function frame(now){
  if(phase!=='fight')return
  const dt=Math.min(.075,Math.max(0,(now-lastTime)/1000))
  lastTime=now
  const pads=seats.map((kind,i)=>{
    const keys=(kind==='pad'?mobile[i]:keyboard[i])|edge[i]
    edge[i]=0
    return Object.fromEntries(commands.map((key,n)=>[key,!!(keys&(1<<n))]))
  })
  const events=game.step(dt,pads)
  for (const e of events){
    renderer.event(e)
    sound.event(e)
    if(e.target)host.send({type:'buzz',slot:e.target,ms:e.special?100:e.heavy?58:e.type==='block'?14:32})
  }
  renderer.draw(game,dt)
  state()
  if(game.phase==='matchOver'){ changePhase('over'); result(); return }
  requestAnimationFrame(frame)
}
function onKey(e){
  const down=e.type==='keydown'
  if(e.metaKey||e.altKey||e.ctrlKey||modal.open)return
  if(down&&!e.repeat)sound.unlock()
  if(phase==='lobby' && e.code==='Enter' && e.target===document.body&&!e.repeat){e.preventDefault();chooseMode()}
  if(phase!=='fight')return
  if(e.code==='Escape'){ if(down&&!e.repeat){e.preventDefault();pause()}return }
  for(let i=0;i<2;i++){
    if(seats[i]!=='keyboard')continue
    const k=keys[i].indexOf(e.code.replace('Numpad','Digit'))
    if(k<0)continue
    e.preventDefault()
    if(down){keyboard[i]|=1<<k;if(!e.repeat)edge[i]|=1<<k}
    else keyboard[i]&=~(1<<k)
  }
}
window.addEventListener('keydown',onKey)
window.addEventListener('keyup',onKey)
window.addEventListener('blur',()=>{keyboard.fill(0);edge.fill(0)})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&phase==='fight')pause()})
document.addEventListener('pointerdown',()=>sound.unlock(),{passive:true})
document.addEventListener('click',e=>{if(e.target.closest('button'))sound.play('tap')},true)
function audioToggle(value){
  sound.enable(value)
  for(const b of $$('.audio')){
    b.title=value?'静音':'开启声音'
    b.setAttribute('aria-label',b.title)
    b.innerHTML=icon(value?'audio':'mute')
  }
}
try{if(localStorage.getItem('volt-mute')==='1') audioToggle(false)}catch{}
for(const b of $$('.audio'))b.onclick=()=>{
  audioToggle(!sound.enabled)
  try{localStorage.setItem('volt-mute',sound.enabled?'0':'1')}catch{}
}
for(const b of $$('.expand')){
  b.hidden=!document.fullscreenEnabled
  b.onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()}
    catch{toast('请使用浏览器菜单进入全屏')}
  }
}
document.addEventListener('fullscreenchange',()=>{
  for(const b of $$('.expand')){
    b.title=document.fullscreenElement?'退出全屏':'全屏'
    b.setAttribute('aria-label',b.title)
    b.innerHTML=icon(document.fullscreenElement?'contract':'expand')
  }
})
