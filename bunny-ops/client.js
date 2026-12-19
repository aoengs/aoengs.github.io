import {openLink} from './transport.js'
import {challenge,hint} from './quiz.js'
import {createArt} from './art.js'
import {sound,toggle,muted,unlock} from './audio.js'
import {navigation,radar} from './radar.js'
import {quizSeconds,scopedFov,clamp,bolt,refill,wallDistance,stickAxes,pointFor,wrap,countdown,damageText,pointText} from './rules.js'
const $=id=>document.getElementById(id)
const icons={
 gear:'<circle cx="12" cy="12" r="3"/><path d="m9 4 1-2h4l1 2 2 1 2-.4 2 3.5-1.4 1.8v4.2l1.4 1.8-2 3.5-2-.4-2 1-1 2h-4l-1-2-2-1-2 .4-2-3.5 1.4-1.8V10L3 8l2-3.5L7 5Z"/>',
 bot:'<rect x="3" y="7" width="18" height="14" rx="5"/><path d="M12 7V3m-2 0h4M8 13v2m8-2v2M1 12v4m22-4v4"/>',
 duo:'<circle cx="9" cy="8" r="4"/><path d="M2 20v-1a6 6 0 0 1 6-5h2a6 6 0 0 1 6 5v1ZM16 4a4 4 0 0 1 0 8m2 2q4 1 4 6"/>',
 pause:'<path d="M8 5v14M16 5v14" stroke-width="4"/>',
 vol:'<path d="M3 9h4l5-5v16l-5-5H3ZM16 9q3 3 0 6M19 5q6 7 0 14"/>',
 mute:'<path d="M3 9h4l5-5v16l-5-5H3ZM16 9l6 6m0-6-6 6"/>',
 scope:'<circle cx="12" cy="12" r="8"/><path d="M12 1v7m0 8v7M1 12h7m8 0h7"/>',
 fire:'<path d="M3 16 14 5q3-3 8-3 0 5-3 8L8 21Zm7-7 5 5M2 19l3 3"/>',
 reload:'<path d="M20 9A8.4 8.4 0 1 0 20 15M20 3v6h-6"/>'
}
const icon=id=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[id]+'</svg>'
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon))
const touch=navigator.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches
document.body.classList.toggle('touch',touch)
const levels=['新手','标准','高手']
let level=Number(localStorage.bunnyLevel??1),mode=touch?'Touch':'Mouse'
let sens=Number(localStorage['bunny'+mode]||100),ads=Number(localStorage['ads'+mode]||72)
let ws,seat=null,lobby=null,game=null,modal='',reconnect=0,toastTimer
let aimX=0,aimY=0,zoom=false,magnify=0,move=0,forward=0,lastShot=0,round=0,feedback='',feedbackTo=0
let drag=null,stick=null,keys=new Set(),paused=false,away=false,lastCount=0,queued=false
let draw
const healthUI='<div class="enemyHP" hidden><i></i><b></b></div><div class="ownHP"><span>♥</span><b></b><i></i></div><div class="damage" hidden></div>'
$('hud').insertAdjacentHTML('beforeend',radar+healthUI)
function health(el,anchor,p,o,mine,age,shot){
 const enemy=el.querySelector('.enemyHP'),self=el.querySelector('.ownHP')
 function fill(bar,value){
  if(bar.dataset.hp===String(value))return
  bar.dataset.hp=value
  bar.querySelector('b').textContent=value
  bar.style.setProperty('--life',value+'%')
  bar.classList.toggle('low',value<=35)
 }
 fill(self,p.hp)
 enemy.hidden=!anchor
 if(anchor){
  fill(enemy,o.hp)
  enemy.style.left=anchor.x+'%';enemy.style.top=anchor.y+'%'
 }
 const feedback=el.querySelector('.damage')
 feedback.hidden=!(age<850&&shot?.damage&&p.hp&&o.hp)
 if(!feedback.hidden){
  const text=damageText(shot,mine)
  if(feedback.textContent!==text)feedback.textContent=text
  feedback.classList.toggle('hurt',!mine)
 }
 self.classList.toggle('hurt',!!shot?.damage&&!mine&&age<340)
}

const secondsInput=$('quizSeconds')
let seconds=quizSeconds(Number(localStorage.bunnyQuizSeconds||NaN))
secondsInput.value=seconds
function setSeconds(next){
 seconds=quizSeconds(next)
 secondsInput.value=seconds
 localStorage.bunnyQuizSeconds=seconds
}
secondsInput.onchange=()=>setSeconds(secondsInput.valueAsNumber)
secondsInput.onkeydown=e=>{if(e.key==='Enter')secondsInput.blur()}
bind('shorter',()=>setSeconds(seconds-1))
bind('longer',()=>setSeconds(seconds+1))

let gameMode='duel'
const modes='<div class="row modes"><button id="classic" class="secondary">经典对狙</button><button id="zone" class="secondary">据点争夺</button><button id="sniper" class="secondary">远程狙击</button></div><p id="rule"></p>'
function selectMode(){
 function select(v){
  gameMode=v
  $('classic').classList.toggle('active',v==='duel');$('zone').classList.toggle('active',v==='zone')
  $('sniper').classList.toggle('active',v==='sniper')
  $('rule').textContent=v==='sniper'?'双子码头 · 瞄准头部按开火，'+seconds+' 秒内答对算术题即可爆头。答错对手会逃跑！':v==='zone'?'淘汰对手或独占金圈 3 秒得 1 分，先得 5 分获胜。':'爆头直接淘汰，清空对方血量得 1 分，先得 5 分获胜。'
 }
 bind('classic',()=>select('duel'));bind('zone',()=>select('zone'));bind('sniper',()=>select('sniper'));select(gameMode)
}
const angle=()=>scopedFov(Math.min(73,Math.max(50,47*innerHeight/innerWidth)),magnify,game?.mode==='sniper')
function toast(text){
 $('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTimer)
 toastTimer=setTimeout(()=>$('toast').hidden=true,2650)
}
function show(name,title,content,close=true){
 modal=name
 if(document.pointerLockElement)document.exitPointerLock()
 $('veil').hidden=false;$('close').hidden=!close
 $('content').innerHTML='<h2>'+title+'</h2>'+content
}
function hide(){modal='';$('veil').hidden=true;$('content').replaceChildren()}
const button=(id,label,cls='primary')=>'<button id="'+id+'" class="'+cls+'">'+label+'</button>'
function bind(id,fn){$(id).onclick=fn}
function volume(){$('sound').innerHTML=icon(muted?'mute':'vol')}
volume()
document.addEventListener('pointerdown',e=>{unlock();if(e.target.closest('button')&&!e.target.closest('#touch'))sound('click')},{capture:true})
bind('sound',()=>{toggle();unlock();volume()})
bind('guide',()=>{
 show('guide','怎么对狙？','<p><b>远程狙击</b>　开 8 倍镜找人，瞄准头部按开火才会出题。按 1、2、3 或点选答案，答对才发射子弹。答错或超时，对方自动闪避，2.5 秒内无法再次锁定。答题限时可在首页调整，双人使用房主的设置。</p><p><b>手机手柄</b>　电脑选双人分屏，两部手机连同一 Wi-Fi 扫同一个码，点准备。看电脑屏幕，左手用摇杆跑图和开镜，右手滑动瞄准，点橙色按钮开火。</p><p>可以穿过广场，沿商铺背后的滨海步道绕到对面。每回合 100 血，爆头直接淘汰。躯干扣 65，手臂扣 35，腿部扣 40。淘汰对手得 1 分，先得 5 分获胜。耳朵和枪不算命中。</p><p><b>电脑</b>　WASD 移动，鼠标瞄准，左键开火，右键切换开镜，R 换弹，空格回正。</p><p><b>手机</b>　建议横屏。左手滑动摇杆，右手滑动画面瞄准，点准镜放大，点橙色按钮开火。</p><p>小地图上的青色箭头是你，红点表示看见的对手或其开枪位置。金圈是据点。打空后会自动补弹。</p>'+button('ok','知道了'))
 bind('ok',hide)
})
function settings(inGame=false){
 show(inGame?'pause':'settings',inGame?(seat.bot===null?'对战设置':'训练暂停'):'操作设置',
 '<label>瞄准灵敏度 <output id="sv"></output><input id="sens" type="range" min="35" max="200" step="5"></label><label>开镜灵敏度 <output id="av"></output><input id="ads" type="range" min="25" max="150" step="1"></label><div class="row">'+button('defaults','恢复默认','secondary')+button('audio',muted?'声音已关':'声音已开','secondary')+'</div>'+
 (inGame&&seat.bot===null?'<p>双人对战仍在进行中</p>':'')+button('done',inGame?'继续对战':'完成')+(inGame?button('back','退出对局','link'):''))
 function refresh(){
  $('sens').value=sens;$('ads').value=ads;$('sv').textContent=sens+'%';$('av').textContent=ads+'%'
  localStorage['bunny'+mode]=sens;localStorage['ads'+mode]=ads
 }
 refresh()
 $('sens').oninput=e=>{sens=Number(e.target.value);refresh()}
 $('ads').oninput=e=>{ads=Number(e.target.value);refresh()}
 bind('defaults',()=>{sens=100;ads=72;refresh()})
 bind('audio',()=>{toggle();unlock();volume();$('audio').textContent=muted?'声音已关':'声音已开'})
 bind('done',closeDialog)
 if(inGame)bind('back',home)
}
bind('settings',()=>settings())
bind('solo',()=>{
 show('solo','单人训练',modes+levels.map((n,i)=>'<button class="choice" id="level'+i+'">'+n+'<small>'+['慢速移动 · 适合练习','灵活走位 · 反应适中','快速出枪 · 精准瞄准'][i]+'</small></button>').join('')+button('start','键鼠 / 触屏开始')+button('soloPad','扫码用手机当手柄','secondary'))
 selectMode()
 function select(i){level=i;localStorage.bunnyLevel=i;levels.forEach((_,j)=>$('level'+j).classList.toggle('active',j===i))}
 levels.forEach((_,i)=>bind('level'+i,()=>select(i)));select(level)
 bind('soloPad',()=>send({type:'solo',mode:gameMode,seconds,level,pads:true}))
 bind('start',()=>{if(send({type:'solo',mode:gameMode,seconds,level})){hide();lock()}})
})
bind('duo',()=>{
 show('duo','双人对战',modes+'<p>联网配对 · 建议连接同一 Wi-Fi，保持房主页面打开</p>'+button('board','手机当手柄 · 电脑分屏')+button('create','各自屏幕玩 · 邀请好友','secondary')+button('bycode','输入房间号加入','link'))
 selectMode()
 for(const id of ['create','board'])bind(id,()=>send({type:'create',mode:gameMode,seconds,pads:id==='board'}))
 bind('bycode',()=>{
  show('join','加入房间','<input type="text" inputmode="numeric" id="room" placeholder="6 位房间号" maxlength="6">'+button('join','加入对战'))
  $('room').focus()
  bind('join',()=>join($('room').value))
  $('room').onkeydown=e=>{if(e.key==='Enter')join($('room').value)}
 })
})
function join(code,key){if(/^\d{6}$/.test(code))send({type:'join',code,key});else toast('请输入 6 位房间号')}
function send(data){
 if(ws?.readyState===1){if(['create','join'].includes(data.type)||data.pads)toast('正在连接房间…');ws.send(JSON.stringify(data));return true}
 if(!['input','leave'].includes(data.type))toast('正在连接游戏服务…')
 return false
}
function lock(){
 if(!touch&&$('hud').requestPointerLock&&window.isSecureContext&&!document.pointerLockElement){
  try{$('hud').requestPointerLock()?.catch(()=>{})}catch{}
 }
}
function closeDialog(){
 if(modal==='exitScreen'){hide();return}
 if(modal==='pause'){paused=false;send({type:'pause',on:false});hide();lock()}
 else if(seat)home()
 else hide()
}
bind('close',closeDialog)
function resetInput(){
 keys.clear();drag=stick=null;forward=move=0;zoom=false;$('pad').querySelector('i').style.transform=''
 $('zoom').classList.remove('active')
}
function home(){
 send({type:'leave'});seat=game=lobby=null;round=lastShot=0;away=paused=false;resetInput();hide()
 if(document.pointerLockElement)document.exitPointerLock()
 $('screen').hidden=true;$('hud').hidden=true;$('home').hidden=false;history.replaceState(null,'','./')
}
function ready(){
 if(send({type:'ready'})){
  $('ready').disabled=true;$('ready').textContent='等待对方准备…'
  if(seat.bot!==null||lobby?.seats[1-seat.i]==='ready')lock()
 }
}
function room(){
 if(!seat||!lobby||seat.bot!==null&&!seat.pads)return
 const {code,qr,url,seats}=lobby,board=seat.i<0
 const roster=seats.map((s,i)=>'<div>'+['兔队长','小狐狸'][i]+(board&&seat.bot===null?[' · 左屏',' · 右屏'][i]:seat.i===i?' · 你':'')+'<small>'+({empty:board?'等待扫码':'等待加入',ready:'已准备',joined:board?'手柄已连接':'已加入',away:'正在重连',bot:'AI · '+levels[seat.bot]})[s]+'</small></div>').join('')
 const invite=seats.includes('empty')||board
 const title=board?(seat.bot===null?'双人分屏 · 手机手柄':'单人训练 · 手机手柄'):'房间 <span id="code">'+code+'</span>'
 const tip=board?'<p id="padTip">'+(seat.bot===null?'两部手机依次扫同一个码，先扫的控制左屏。':'用手机相机扫码，控制电脑上的兔队长。')+'<br>连接同一 Wi-Fi，横握手机后点准备。</p>':'<p>同一 Wi-Fi · 用手机相机扫码加入</p>'
 show('room',title,
 (invite?'<div class="invite">'+tip+(qr?'<img id="qr" alt="入场二维码" src="'+qr+'">':'')+'<span id="url">'+url+'</span></div>':'')+
 '<div class="roster"><p>'+(lobby.mode==='sniper'?'远程狙击 · 瞄头开火，'+lobby.seconds+' 秒答题':lobby.mode==='zone'?'据点争夺 · 独占金圈 3 秒或淘汰对手得分':'经典对狙 · 自由跑图')+'</p><div class="row seats">'+roster+'</div>'+
 (board?'房间 <span id="code">'+code+'</span><br>':
 '<p>双方准备后开始，先得 5 分获胜。</p>'+button('ready','准备对战'))+button('exitRoom','离开房间','link')+'</div>')
 bind('exitRoom',home)
 if(!board){bind('ready',ready);if(seats[seat.i]==='ready'){$('ready').disabled=true;$('ready').textContent='等待对方准备…'}}
}
const names=['兔队长','小狐狸'],scopes=[0,0]
bind('exitScreen',()=>{
 show('exitScreen','退出大屏对战？','<p>退出后，已连接的手柄会断开。</p>'+button('resumeBoard','继续对战')+button('endBoard','结束并返回大厅','secondary'))
 bind('resumeBoard',hide);bind('endBoard',home)
})
function boardUpdate(m,previous){
 const split=seat.bot===null
 if(!previous||previous.phase==='end'&&m.phase!=='end'){
  scopes.fill(0);hide();$('screen').hidden=false;$('home').hidden=true;lastShot=lastCount=0
  $('views').innerHTML=names.slice(0,split?2:1).map((name,i)=>'<div class="view"><div class="mask"><div class="lens"><div class="ticks"></div></div></div><div class="cross"></div>'+radar+healthUI+'<div class="viewTop"><span>'+(split?(i+1)+'P · ':'')+name+'</span><b></b><small></small></div><div class="viewMessage"></div><div class="viewBottom"><b></b><span></span></div></div>').join('')
 }
 if(m.quiz&&!previous?.quiz)sound('go')
 if(m.phase==='count'){
  const sec=countdown(m)
  if(sec&&sec!==lastCount){lastCount=sec;sound('tick')}
 }else if(previous?.phase==='count')sound('go')
 if(m.last&&m.last.id!==lastShot){
  lastShot=m.last.id;if(m.last.result!=='zone')sound('pop')
  if(m.last.damage||m.last.result==='zone')sound('hit')
 }
 if(m.phase==='end'&&previous?.phase!=='end'){
  const winner=m.players[0].score===5?0:1
  sound(split||!winner?'win':'lose')
  show('screenEnd',names[winner]+'获胜！','<h2 id="final">'+m.players[0].score+'　:　'+m.players[1].score+'</h2><p>在手机手柄上点「再来一局」即可重新开战。</p>'+button('quit','返回大厅'),false)
  bind('quit',home)
 }
}
function boardFrame(now,dt){
 const {players,phase,last,time,until,round}=game,split=seat.bot===null
 const age=last?time-last.time:1e5,point=phase==='point'||phase==='end'
 for(const [i,el] of [...$('views').children].entries()){
  const p=players[i],o=players[1-i],mine=last?.n===i
  const z=scopes[i]+=((p.zoom&&!p.loading?1:0)-scopes[i])*Math.min(1,dt*16)
  const wait=p.loading?(p.loading-time)/refill:(p.ready-time)/bolt
  navigation(el,game,i,p.yaw)
  const blocked=wallDistance(p,p.yaw,p.pitch)<2.6
  const anchor=draw(now*.001,{split,i,me:p,other:o,conceal:p.sniper&&game.phase==='count',zone:pointFor(game,i),time:game.time,yaw:p.yaw,pitch:p.pitch,zoom:z,recoil:mine?clamp(1-age/270,0,1)**2:0,drop:p.loading?Math.sin(Math.PI*clamp(wait,0,1)):0,fall:point&&mine&&game.last.result!=='zone'?clamp(age/430,0,1):0,fov:scopedFov(split?55:50,z,p.sniper)})
  health(el,anchor,p,o,mine,age,last)
  challenge(el,game,i,null)
  el.querySelector('.mask').style.opacity=z;el.classList.toggle('scoped',z>.8)
  function put(q,v){const node=el.querySelector(q);if(node.textContent!==v)node.textContent=v}
  put('.viewTop b',p.score+' : '+o.score)
  put('.viewTop small','第 '+round+' 回合')
  put('.viewMessage',away?'手柄重连中…':phase==='count'?(countdown(game)||(p.sniper?'找掩体藏好':'自由走位')):point?pointText(last,mine):age<500&&mine&&!last.damage?(last.result==='cover'?'掩体遮挡':'未命中'):'')
  put('.viewBottom b',p.ammo+' / 5')
  put('.viewBottom span',phase==='count'&&p.sniper?'开战后才能看见对方':p.loading?'换弹中…':wait>0?'上膛中…':blocked?'掩体遮挡':hint(game,i)||(p.zoom?'精确瞄准':'自由瞄准'))
 }
}
function finish(){
 const win=game.players[seat.i].score===5
 sound(win?'win':'lose')
 const score=game.players[seat.i].score+'　:　'+game.players[1-seat.i].score
 show('end',win?'胜利！':'再接再厉','<h2 id="final">'+score+'</h2><p>珊瑚湾　·　第 '+game.round+' 回合</p>'+button('ready','再来一局')+button('quit','返回大厅','secondary'),false)
 bind('ready',ready);bind('quit',home)
}
function connect(){
 clearTimeout(reconnect)
 ws=openLink()
 ws.onopen=()=>{
  $('status').textContent='游戏已就绪';$('status').classList.add('ok')
  if(seat?.key&&seat.bot===null)join(seat.code,seat.key)
  else{
   const code=new URLSearchParams(location.search).get('room')
   if(code){history.replaceState(null,'','./');join(code)}
  }
 }
 ws.onclose=()=>{
  $('status').textContent='正在重连';$('status').classList.remove('ok')
  if(seat?.bot===null&&seat.i>=0){away=true;resetInput();toast('网络中断，正在重新连接')}
  else if(seat){home();toast('连接已断开，已返回大厅')}
  reconnect=setTimeout(connect,1000)
 }
 ws.onmessage=e=>{
  const m=JSON.parse(e.data)
  if(m.type==='error'||m.type==='closed'){home();toast(m.message||'房主已关闭房间');return}
  if(m.type==='seat'){
   seat=m;$('toast').hidden=true
   if(m.bot===null&&m.i===1)history.replaceState(null,'','./?room='+m.code)
  }else if(m.type==='lobby'){
   lobby=m;away=m.seats.includes('away')
   if(!m.playing)room()
   else if(away)resetInput()
  }else if(m.type==='left'){
   game=null;round=lastShot=0;resetInput();$('screen').hidden=true;$('hud').hidden=true;$('home').hidden=false;toast('队员已离开，等待新伙伴')
  }else if(m.type==='state'&&seat)update(m)
 }
}
function update(m){
 const previous=game;game=m
 if(seat.i<0)return boardUpdate(m,previous)
 if(!previous||previous.phase==='end'&&m.phase!=='end'){
  hide();paused=false;round=lastShot=0
  $('home').hidden=true;$('hud').hidden=false
 }
 if(m.round!==round){
  round=m.round;aimX=aimY=magnify=0;feedback='';resetInput();lastCount=0
  $('round').textContent='第 '+round+' 回合';$('result').hidden=true
 }
 const i=seat.i,p=m.players[i],o=m.players[1-i]
 if(m.quiz?.id!==previous?.quiz?.id||!previous&&p.sniper){
  keys.clear();drag=stick=null;forward=move=0
  $('pad').querySelector('i').style.transform=''
  aimX=p.yaw;aimY=p.pitch;zoom=p.zoom
  if(m.quiz&&document.pointerLockElement)document.exitPointerLock()
 }
 challenge($('hud'),m,i,submit)
 if($('mine').textContent!==String(p.score))$('mine').textContent=p.score
 if($('theirs').textContent!==String(o.score))$('theirs').textContent=o.score
 if(!previous||previous.players[i].ammo!==p.ammo||!$('ammo').children.length){
  $('bullets').textContent=p.ammo
  $('ammo').innerHTML=Array.from({length:5},(_,k)=>'<i style="opacity:'+(k<p.ammo?1:.22)+'"></i>').join('')
 }
 if(m.quiz&&!previous?.quiz)sound('go')
 if(m.phase==='count'){
  const sec=countdown(m)
  if(sec&&lastCount!==sec){sound('tick');lastCount=sec}
  $('result').textContent=sec||(p.sniper?'找掩体藏好':'自由走位');$('result').hidden=false
 }else if(m.phase==='live'&&previous?.phase==='count'){
  sound('go');$('result').hidden=true;feedback='开战！';feedbackTo=m.time+510
 }
 if(m.last&&lastShot!==m.last.id){
  lastShot=m.last.id
  const mine=m.last.n===i
  if(m.last.result!=='zone')sound(mine?'pop':'other')
  if(m.phase==='point'||m.phase==='end'){
   $('result').textContent=pointText(m.last,mine)
   $('result').hidden=false
   if(mine){sound('hit');burst()}else sound('lose')
  }else if(m.last.damage){
   if(mine)sound('hit')
   feedbackTo=0
  }else{
   feedback=mine?(m.last.result==='cover'?'被掩体挡住了':'未命中'):'对方开火！'
   feedbackTo=m.time+530
  }
 }
 if(p.loading&&!previous?.players[i].loading)sound('reload')
 if(m.phase==='end'&&previous?.phase!=='end')finish()
}
const active=()=>game&&seat?.i>=0&&!modal&&!away&&['count','live'].includes(game.phase)
function packet(type){return {type,yaw:aimX,pitch:aimY,zoom,move,forward}}
function sync(){if(active())send(packet('input'));queued=false}
function change(){if(!queued){queued=true;requestAnimationFrame(sync)}}
function pan(dx,dy){
 if(!active())return
 const scale=(touch?1.28:1.05)*angle()*Math.PI/180/innerHeight*sens*.01*(zoom?ads*.01:1)
 aimX=wrap(aimX+dx*scale*(zoom?1:1.65));aimY=clamp(aimY-dy*scale,-1,1);change()
}
function submit(id,choice){
 if(!modal&&!away&&game?.quiz?.n===seat?.i){
  send({type:'answer',id,choice})
  lock()
 }
}
function fire(){
 if(!active()||game.phase!=='live')return
 const me=game.players[seat.i]
 if(me.ready>game.time||me.loading)return
 send(packet('shoot'))
}
function scope(){
 if(active()){
  zoom=!zoom;$('zoom').classList.toggle('active',zoom);sound('click');sync()
 }
}
function refillGun(){if(active())send({type:'reload'})}
function pause(){
 if(!game||seat?.i<0||modal||game.phase==='end')return
 resetInput();sync();paused=true
 send({type:'pause',on:true});settings(true)
}
bind('pause',pause)
document.oncontextmenu=e=>e.preventDefault()
document.addEventListener('keydown',e=>{
 if(e.repeat)return
 if(e.code==='Escape'){if(modal)closeDialog();else if(seat?.i<0&&game)$('exitScreen').click();else pause();return}
 if(game?.quiz&&!modal&&seat.i===game.quiz.n){
  const digit=/^(Digit|Numpad)([123])$/.exec(e.code)
  if(digit)submit(game.quiz.id,Number(digit[2])-1)
  return
 }
 if(!active())return
 keys.add(e.code)
 if(e.code==='KeyR')refillGun()
 if(e.code==='KeyQ'||e.code==='ShiftLeft')scope()
 if(e.code==='Space'){aimX=aimY=0;change();e.preventDefault()}
 if(e.code==='KeyF')fire()
 if(e.code==='KeyE'){aimX=wrap(aimX+Math.PI);aimY=0;change()}
 motion()
})
document.addEventListener('keyup',e=>{keys.delete(e.code);if(active())motion()})
function motion(){
 forward=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'))
 move=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));sync()
}
window.addEventListener('blur',()=>{if(active()){resetInput();sync();if(seat.bot!==null)pause()}})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active()&&seat.bot!==null)pause()})
document.addEventListener('mousemove',e=>{
 if(!touch&&active()&&!drag)pan(e.movementX,e.movementY)
})
const hud=$('hud')
hud.addEventListener('pointerdown',e=>{
 if(!active()||e.target.closest('button'))return
 if(e.pointerType==='mouse'&&!touch){
  if(e.button===2)scope()
  else if(e.button===0){lock();fire()}
  return
 }
 hud.setPointerCapture(e.pointerId)
 if(e.target.closest('#pad')){stick=e.pointerId;stickMove(e)}
 else if(!drag)drag={id:e.pointerId,x:e.clientX,y:e.clientY}
})
function stickMove(e){
 const rect=$('pad').getBoundingClientRect()
 const axes=stickAxes((e.clientX-rect.x-rect.width/2)/(rect.width*.31),(rect.y+rect.height/2-e.clientY)/(rect.height*.31))
 move=axes[0];forward=axes[1]
 $('pad').querySelector('i').style.transform='translate('+(move*62)+'%,'+(-forward*62)+'%)';change()
}
hud.addEventListener('pointermove',e=>{
 if(e.pointerId===stick)stickMove(e)
 else if(e.pointerId===drag?.id){
  pan(e.clientX-drag.x,e.clientY-drag.y);drag.x=e.clientX;drag.y=e.clientY
 }
})
function endPointer(e){
 if(e.pointerId===stick){stick=null;forward=move=0;$('pad').querySelector('i').style.transform='';sync()}
 if(e.pointerId===drag?.id)drag=null
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])hud.addEventListener(type,endPointer)
for(const [id,fn] of [['shoot',fire],['zoom',scope],['reload',refillGun]]){
 $(id).onpointerdown=e=>{e.stopPropagation();e.preventDefault();fn()}
}
const fx=$('fx'),paint=fx.getContext('2d')
let particles=[]
function burst(){
 fx.width=innerWidth;fx.height=innerHeight
 particles=Array.from({length:46},(_,i)=>({x:fx.width/2,y:fx.height/2,vx:(Math.random()-.5)*640,vy:-420+Math.random()*415,c:['#ffaf14','#1fe3db','#ff6579','#fffae2'][i%4],life:1}))
}
function effects(dt){
 if(!particles.length)return
 paint.clearRect(0,0,fx.width,fx.height)
 for(const p of particles){
  p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=855*dt;p.life-=dt
  paint.save();paint.translate(p.x,p.y);paint.rotate(p.x*.05);paint.fillStyle=p.c;paint.globalAlpha=clamp(p.life*2,0,1);paint.fillRect(-4,-7,8,14);paint.restore()
 }
 if(particles[0].life<=0)particles=[]
}
let prev=0,lastDraw=0
function frame(now){
 requestAnimationFrame(frame)
 if(document.hidden)return
 const playing=!!game
 if(!playing&&now-lastDraw<40)return
 const dt=Math.min((now-prev)*.001,.1);prev=lastDraw=now
 if(!playing){draw(now*.001,null);return}
 if(seat.i<0){boardFrame(now,dt);return}
 const i=seat.i,p=game.players[i],o=game.players[1-i],shot=game.last
 const age=shot?game.time-shot.time:1e5,mine=shot?.n===i
 const point=['point','end'].includes(game.phase)
 const recoil=mine?clamp(1-age/270,0,1)**2:0
 magnify+=((zoom&&!p.loading?1:0)-magnify)*Math.min(1,dt*16)
 $('scope').style.opacity=magnify;$('aim').firstElementChild.style.background=point?'#fff':'#ff423d'
 $('aim').style.width=$('aim').style.height=(magnify>.8?0:28+recoil*14)+'px'
 $('hit').style.opacity=shot?.damage&&mine?clamp(1-age/360,0,1):0
 $('flash').style.boxShadow='inset 0 0 145px rgba('+(mine?'255,214,68,':'255,83,63,')+(mine||shot?.damage?clamp(1-age/290,0,1)*.76:0)+')'
 const wait=p.loading?(p.loading-game.time)/refill:(p.ready-game.time)/bolt
 $('bolt').style.transform='scaleX('+clamp(1-wait,0,1)+')'
 navigation(hud,game,i,aimX)
 const blocked=wallDistance(p,aimX,aimY)<2.6
 const notice=away?'连接中断，等待重连…':point?'':game.phase==='count'?(p.sniper?'藏身时间 · 开战后才能看见对方':touch?'可移动瞄准 · 倒数结束后开火':'WASD 提前走位 · 倒数结束后开火'):
  p.loading?'正在换弹…':game.time<feedbackTo?feedback:wait>0?'上膛中…':blocked?'掩体遮挡 · 向侧面移动':hint(game,i)
 if($('notice').textContent!==notice)$('notice').textContent=notice
 const anchor=draw(now*.001,{i,me:p,other:o,conceal:p.sniper&&game.phase==='count',zone:pointFor(game,i),time:game.time,yaw:aimX,pitch:aimY,zoom:magnify,recoil,drop:p.loading?Math.sin(Math.PI*clamp(wait,0,1)):0,fall:point&&mine&&game.last.result!=='zone'?clamp(age/430,0,1):0,fov:angle()})
 health(hud,anchor,p,o,mine,age,shot)
 effects(dt)
}
try{
 draw=createArt($('world'));draw(0,null)
 $('loader').hidden=true;connect();requestAnimationFrame(frame)
}catch(e){
 console.error(e);$('loader').querySelector('b').textContent='3D 启动失败，请用支持 WebGL 2 的 Safari 或 Chrome 打开'
}
