import {openLink} from './transport.js'
import {challenge,hint} from './quiz.js'
import {clamp,wallDistance,stickAxes,wrap,hold,countdown,damageText,pointText} from './rules.js'
const $=id=>document.getElementById(id)
const code=new URLSearchParams(location.search).get('room')
const cache='controller:'+code
let ws,seat,game,stopped=false,away=false,waiting=false,contact=null,stick=null
let yaw=0,pitch=0,move=0,forward=0,zoom=false,lastShot=0,role='',pending=false,heldFire=null
let sens=Number(localStorage.padSens||100),ads=Number(localStorage.padADS||72)
function set(id,text){if($(id).textContent!==text)$(id).textContent=text}
function send(type,values={}){
 if(ws?.readyState===1)ws.send(JSON.stringify({type,...values}))
}
const portrait=matchMedia('(orientation:portrait)')
const manual=()=>portrait.matches&&document.body.classList.contains('manual')
function point(e){
 return manual()?{x:e.clientY,y:innerWidth-e.clientX}:{x:e.clientX,y:e.clientY}
}
function turn(){
 clear()
 document.body.classList.remove('manual')
 if(game&&!away)send('input',{yaw,pitch,move:0,forward:0,zoom})
}
portrait.addEventListener('change',turn)
$('forceLandscape').onclick=()=>{
 document.body.classList.add('manual')
}
function active(){return (!portrait.matches||manual())&&!away&&$('cover').hidden&&$('tuning').hidden&&game&&['live','count'].includes(game.phase)}
function sync(type='input'){if(active())send(type,{yaw,pitch,move,forward,zoom})}
function changed(){if(!pending){pending=true;requestAnimationFrame(()=>{pending=false;sync()})}}
function clear(){
 stick=contact=heldFire=null;forward=move=0
 $('knob').style.transform='';$('finger').hidden=true;$('fire').classList.remove('down')
}
function reticle(){
 $('zoom').classList.toggle('active',zoom)
 $('zoom').querySelector('span').textContent=zoom?'关镜':'开镜'
}
function panel(title,desc,action,retry=false){
 $('cover').hidden=false;$('tuning').hidden=true
 set('tag',role||'BUNNY OPS');set('title',title);set('desc',desc)
 $('ready').hidden=!action;$('ready').disabled=waiting;set('ready',action||'')
 $('retry').hidden=!retry
}
function stop(why){
 stopped=true;sessionStorage.removeItem(cache);clear();ws?.close()
 panel(why,'请在电脑上创建房间，再扫码连接。',null,true)
}
function lobby(m){
 away=m.seats.includes('away')
 if(!m.playing){
  game=null;clear()
  waiting=m.seats[seat.i]==='ready'
  const solo=seat.bot!==null
  panel(waiting?'手柄已就绪':'手柄已连接',waiting?'等待另一位玩家准备…':(solo?'电脑显示训练画面。':'你控制电脑'+(seat.i===0?'左边':'右边')+'的画面。')+(m.mode==='sniper'?'\n瞄头按开火，在手柄上答题 · 限时 '+m.seconds+' 秒':'\n左手摇杆跑图，右手滑动瞄准。'),waiting?'已准备':'准备')
 }else if(away){
  clear();panel('等待手柄重连','对局已暂停，连接恢复后继续。')
 }else if(game&&game.phase!=='end'){
  $('cover').hidden=true;sync()
 }
}
function update(m){
 const prev=game;game=m
 const me=m.players[seat.i],other=m.players[1-seat.i]
 if(!prev||prev.round!==m.round||prev.phase==='end'&&m.phase!=='end'){
  clear();yaw=me.yaw;pitch=me.pitch;zoom=me.zoom;reticle();waiting=false
  if(!prev||prev.phase==='end')lastShot=0
 }
 if(m.quiz?.id!==prev?.quiz?.id){
  clear();yaw=me.yaw;pitch=me.pitch;zoom=me.zoom;reticle()
  if(m.quiz&&!prev?.quiz){
   $('tuning').hidden=true
   if(m.quiz.n===seat.i)navigator.vibrate?.([24,40,24])
  }
 }
 challenge($('landscape'),m,seat.i,(id,choice)=>send('answer',{id,choice}))
 if(m.phase==='end'){
  if(prev?.phase!=='end'){
   waiting=false
   panel(me.score===5?'你赢了！':'再接再厉',me.score+'  :  '+other.score,'再来一局')
  }
  return
 }
 if(!away)$('cover').hidden=true
 set('round','第 '+m.round+' 回合');set('score',me.score+' : '+other.score)
 set('room','♥ '+me.hp);$('room').classList.toggle('low',me.hp<=35)
 set('ammo','●'.repeat(me.ammo)+'○'.repeat(5-me.ammo))
 const cold=me.ready>m.time||!!me.loading
 $('fire').classList.toggle('cool',cold||m.phase!=='live')
 if(m.last&&lastShot!==m.last.id){
  lastShot=m.last.id
  if(m.last.n===seat.i)navigator.vibrate?.(m.phase==='point'?[22,55,36]:22)
  else if(m.last.damage)navigator.vibrate?.([42,40,42])
 }
 const hidden=wallDistance(me,me.yaw,me.pitch)<2.6
 set('message',m.phase==='count'?(countdown(m)?'可走位 · '+countdown(m):me.sniper?'找掩体藏好':'自由走位'):
  m.phase==='point'?pointText(m.last,m.last.n===seat.i):
  m.last?.damage&&m.time-m.last.time<850?damageText(m.last,m.last.n===seat.i):
  me.inside&&other.inside?'争夺中':me.inside?'占领 '+Math.floor(me.capture*100/hold)+'%':me.loading?'换弹中…':cold?'上膛中…':hidden?'掩体遮挡':hint(m,seat.i)||(zoom?'已开镜':'可以开火'))
}
function connect(){
 ws=openLink()
 ws.onopen=()=>send('join',{pad:true,code,key:sessionStorage.getItem(cache)})
 ws.onmessage=e=>{
  const m=JSON.parse(e.data)
  if(m.type==='closed'||m.type==='error'){stop(m.message||'电脑已关闭房间');return}
  if(m.type==='seat'){
   seat=m;sessionStorage.setItem(cache,m.key)
   role=(m.i===0?'1P · 兔队长':'2P · 小狐狸')
   set('player',role);set('room','房间 '+code)
   document.body.classList.toggle('fox',m.i===1)
  }
  if(m.type==='lobby')lobby(m)
  if(m.type==='state')update(m)
  if(m.type==='left'){game=null;clear()}
 }
 ws.onclose=()=>{
  if(stopped)return
  away=true;game=null;clear();panel('尝试重新连接…','请保持与电脑连接同一个 Wi-Fi。')
  setTimeout(connect,850)
 }
}
$('ready').onclick=()=>{
 if(waiting)return
 waiting=true;send('ready');$('ready').disabled=true;set('ready','已准备，等待开局')
 if(navigator.wakeLock)navigator.wakeLock.request('screen').catch(()=>{})
}
$('retry').onclick=()=>location.reload()
$('config').onclick=()=>{
 clear();sync();$('tuning').hidden=false
}
function refresh(){
 for(const [id,out,val] of [['sens','sv',sens],['ads','av',ads]]){
  $(id).value=val;set(out,val+'%')
 }
 localStorage.padSens=sens;localStorage.padADS=ads
}
refresh()
$('sens').oninput=e=>{sens=Number(e.target.value);refresh()}
$('ads').oninput=e=>{ads=Number(e.target.value);refresh()}
$('done').onclick=()=>{$('tuning').hidden=true}
$('quit').onclick=()=>{send('leave');stop('手柄已断开')}
$('zoom').onpointerdown=e=>{
 if(!active())return
 e.preventDefault();zoom=!zoom;reticle();sync()
}
$('reverse').onpointerdown=()=>{if(active()){yaw=wrap(yaw+Math.PI);pitch=0;sync()}}
$('center').onpointerdown=()=>{if(active()){yaw=pitch=0;sync()}}
$('reload').onpointerdown=()=>{if(active())send('reload')}
function moveStick(e){
 const b=$('slider').getBoundingClientRect()
 const u=manual()?(e.clientY-b.top)/b.height:(e.clientX-b.left)/b.width
 const v=manual()?(b.right-e.clientX)/b.width:(e.clientY-b.top)/b.height
 const axes=stickAxes((u-.5)/.31,(.5-v)/.31)
 move=axes[0];forward=axes[1]
 $('knob').style.transform='translate('+(move*62)+'%,'+(-forward*62)+'%)';changed()
}
$('slider').onpointerdown=e=>{
 if(!active()||stick!==null)return
 stick=e.pointerId;$('slider').setPointerCapture(stick);moveStick(e)
}
$('look').onpointerdown=e=>{
 if(!active())return
 if(e.target.closest('#fire')){
  heldFire=e.pointerId;$('fire').setPointerCapture(e.pointerId)
  $('fire').classList.add('down')
  if(game.phase==='live')sync('shoot')
 }else if(!e.target.closest('button')&&!contact){
  contact={id:e.pointerId,...point(e)};$('look').setPointerCapture(e.pointerId);finger(e)
 }
}
function finger(e){
 const b=$('look').getBoundingClientRect(),dot=$('finger')
 dot.hidden=false
 dot.style.left=(manual()?e.clientY-b.top:e.clientX-b.left)+'px'
 dot.style.top=(manual()?b.right-e.clientX:e.clientY-b.top)+'px'
}
document.addEventListener('pointermove',e=>{
 if(!active())return
 if(e.pointerId===stick)moveStick(e)
 if(e.pointerId===contact?.id){
  const {x,y}=point(e)
  const scale=.00245*(sens/100)*(zoom?(game.mode==='sniper'?.13:.31)*ads/100:1)
  yaw=wrap(yaw+(x-contact.x)*scale*(zoom?1:1+clamp((Math.abs(x-contact.x)-70)/85,0,1.9)))
  pitch=clamp(pitch-(y-contact.y)*scale*.85,-1,1)
  contact.x=x;contact.y=y;finger(e);changed()
 }
})
function release(e){
 if(e.pointerId===stick){stick=null;forward=move=0;$('knob').style.transform='';sync()}
 if(e.pointerId===contact?.id){contact=null;$('finger').hidden=true}
 if(e.pointerId===heldFire){heldFire=null;$('fire').classList.remove('down')}
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,release)
document.addEventListener('visibilitychange',()=>{if(document.hidden){clear();sync()}})
document.oncontextmenu=e=>e.preventDefault()
connect()
