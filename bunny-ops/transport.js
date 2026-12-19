// The creator's browser owns the simulation. Only multiplayer and phone
// controllers need PeerJS signaling. Game data travels on WebRTC channels.
import {Peer,QRCode} from './vendor.js'
import {duel,advance,answer,reload,shoot,input} from './game.js'
import {quizSeconds} from './rules.js'

const randomKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')
const error=message=>({type:'error',message})
const codeOK=code=>typeof code==='string'&&/^\d{6}$/.test(code)
async function target(code,invite){
 const data=new TextEncoder().encode('bunny-ops/'+code+'/'+invite)
 const hash=await crypto.subtle.digest('SHA-256',data)
 return 'bunny-'+Array.from(new Uint8Array(hash,0,16),n=>n.toString(16).padStart(2,'0')).join('')
}
function connectPeer(id){
 const peer=new Peer(id,{secure:true,debug:0})
 peer.on('call',call=>call.close())
 return peer
}

class Room{
 constructor(options,emit){
  this.emit=emit
  this.pads=!!options.pads
  this.bot=options.type==='solo'?options.level:null
  this.mode=options.mode
  this.seconds=quizSeconds(options.seconds)
  this.code=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000)
  this.invite=this.pads?randomKey():''
  this.slots=[null,null]
  this.links=new Set()
  this.last=performance.now()
 }
 async start(){
  if(this.pads||this.bot===null){
   const url=new URL(this.pads?'./pad.html':'./',location.href)
   url.searchParams.set('room',this.code)
   if(this.invite)url.hash=this.invite
   this.url=url.href
   this.qr=await QRCode.toDataURL(this.url,{width:350,margin:3,errorCorrectionLevel:'M',color:{dark:'#123151'}})
   const id=await target(this.code,this.invite)
   if(this.closed)return
   const peer=this.peer=connectPeer(id)
   peer.on('connection',c=>this.accept(c))
   peer.on('disconnected',()=>{
    if(this.closed)return
    clearTimeout(this.retry)
    this.retry=setTimeout(()=>{if(!this.closed&&peer.disconnected&&!peer.destroyed)peer.reconnect()},1600)
   })
   await new Promise((resolve,reject)=>{
    peer.on('open',resolve)
    peer.on('error',err=>{if(err.type!=='peer-unavailable')reject(err)})
   })
  }
  if(this.closed)return
  this.last=performance.now()
  this.timer=setInterval(()=>this.tick(),25)
  if(this.pads){
   this.emit({type:'seat',i:-1,code:this.code,pads:true,bot:this.bot})
   this.publish()
  }else{
   this.seat(0,this.emit)
   if(this.bot!==null)this.begin()
  }
 }
 accept(c){
  if(this.closed||this.links.size>=6){c.close();return}
  this.links.add(c)
  let i=-1
  const timeout=setTimeout(()=>{if(i<0)c.close()},10000)
  const send=m=>{
   if(!c.open)return
   if(m.type==='state'&&m.phase==='live'&&c.dataChannel?.bufferedAmount>64000)return
   c.send(m)
  }
  c.on('data',e=>{
   if(this.closed||!e||typeof e.type!=='string'||JSON.stringify(e).length>2048)return
   if(i<0){
    if(e.type!=='join'||e.code!==this.code||!!e.pad!==this.pads||e.invite!==this.invite)return send(error('请重新扫描房间二维码'))
    let slot=this.slots.findIndex(p=>p&&!p.send&&p.key===e.key)
    if(slot<0)slot=this.slots.indexOf(null)
    if(slot<0||slot===1&&this.bot!==null)return send(error('两位队员都已入场'))
    i=slot;clearTimeout(timeout);this.seat(i,send)
   }else if(this.slots[i]?.send===send){
    if(e.type==='leave'){this.remove(i);c.close()}
    else this.act(i,e)
   }
  })
  const disconnect=()=>{
   clearTimeout(timeout);this.links.delete(c)
   if(this.closed||i<0||this.slots[i]?.send!==send)return
   this.slots[i].send=null;this.slots[i].away=Date.now()
   if(this.game)this.game.players[i].move=this.game.players[i].forward=0
   this.publish()
  }
  c.on('close',disconnect);c.on('error',disconnect)
 }
 seat(i,send){
  const p=this.slots[i]??={key:randomKey(),ready:false}
  p.send=send
  send({type:'seat',i,code:this.code,key:p.key,pads:this.pads,bot:this.bot})
  this.publish()
  if(this.game)this.state()
 }
 broadcast(m){
  if(this.pads)this.emit(m)
  for(const p of this.slots)p?.send?.(m)
 }
 publish(){
  this.broadcast({type:'lobby',code:this.code,url:this.url,qr:this.qr,mode:this.mode,seconds:this.seconds,playing:!!this.game,
   seats:this.slots.map((p,i)=>i===1&&this.bot!==null?'bot':!p?'empty':!p.send?'away':p.ready?'ready':'joined')})
 }
 state(){
  const {mode,seconds,quiz,feedback,round,players,phase,time,countAt,until,last,bot}=this.game
  this.broadcast({type:'state',mode,seconds,quiz,feedback,round,players,phase,time,countAt,until,last,bot})
 }
 begin(){
  this.game=duel(this.bot,this.mode,this.seconds);this.paused=false
  for(const p of this.slots)if(p)p.ready=false
  this.publish();this.state()
 }
 act(i,e){
  const d=this.game
  if(!this.slots[i]?.send)return
  if(e.type==='ready'&&(!d||d.phase==='end')){
   this.slots[i].ready=true
   if(this.bot!==null||this.slots.every(p=>p?.ready&&p.send))this.begin()
   else this.publish()
   return
  }
  if(!d||this.slots.some(p=>p&&!p.send))return
  if(e.type==='pause'&&this.bot!==null)this.paused=!!e.on
  if(this.paused)return
  if(e.type==='input'||e.type==='shoot')input(d,i,e)
  if(e.type==='shoot'){shoot(d,i);this.state()}
  if(e.type==='reload'){reload(d,i);this.state()}
  if(e.type==='answer'&&answer(d,i,e.id,e.choice))this.state()
 }
 remove(i){
  this.slots[i]=null;this.game=null
  for(const p of this.slots)if(p)p.ready=false
  this.broadcast({type:'left'});this.publish()
 }
 tick(){
  const now=performance.now(),dt=Math.min(now-this.last,200);this.last=now
  for(const [i,p] of this.slots.entries())if(p&&!p.send&&Date.now()-p.away>20000)this.remove(i)
  if(this.game&&!this.paused&&this.game.phase!=='end'&&!this.slots.some(p=>p&&!p.send)){
   advance(this.game,dt);this.state()
  }
 }
 close(){
  this.closed=true;clearInterval(this.timer);clearTimeout(this.retry)
  for(const c of this.links)if(c.open)c.send({type:'closed'})
  const peer=this.peer
  setTimeout(()=>peer?.destroy(),150)
 }
}

// Keep the LAN UI's asynchronous message ordering, even for offline practice.
export function openLink(){
 let room,peer,conn,deadline,generation=0
 function clear(){
  generation++
  clearTimeout(deadline)
  room?.close();room=null
  const old=peer
  peer=conn=null
  setTimeout(()=>old?.destroy(),100)
 }
 function deliver(m){
  const current=generation,data=JSON.stringify(m)
  queueMicrotask(()=>{if(generation===current)link.onmessage?.({data})})
 }
 function fail(message){
  clear()
  deliver(error(message))
 }
 async function join(e,current){
  const invite=e.pad?location.hash.slice(1):''
  if(!codeOK(e.code)||e.pad&&!/^[a-f0-9]{32}$/.test(invite))return fail('邀请无效，请重新扫码')
  const id=await target(e.code,invite)
  if(generation!==current)return
  const client=peer=connectPeer('bunny-player-'+randomKey())
  let seated=false
  function lost(){
   if(generation!==current)return
   if(seated)link.close()
   else fail('无法加入房间，请检查房间号和网络')
  }
  client.on('open',()=>{
   if(generation!==current||conn)return
   const channel=conn=client.connect(id,{reliable:true,serialization:'json'})
   if(!channel)return lost()
   channel.on('open',()=>channel.send({...e,invite}))
   channel.on('data',m=>{
    if(current!==generation||!m||typeof m.type!=='string')return
    // Guest screens receive no HTML or invitation assets from the host.
    if(m.type==='seat'){
     if(m.code!==e.code||![0,1].includes(m.i)||typeof m.key!=='string')return lost()
     clearTimeout(deadline);seated=true
    }
    if(m.type==='lobby'){
     m.code=e.code;m.qr=null;m.url=''
     if(!Array.isArray(m.seats)||m.seats.length!==2)return
    }
    if(m.type==='closed'||m.type==='error')return fail(m.message||'房间已关闭')
    if(seated&&['seat','lobby','state','left'].includes(m.type)&&!/[<>]/.test(JSON.stringify(m)))deliver(m)
   })
   channel.on('close',lost);channel.on('error',lost)
  })
  client.on('connection',other=>other.close())
  client.on('error',()=>{if(!conn?.open)lost()})
  client.on('close',lost)
 }
 const link={
  readyState:1,
  send(raw){
   const e=JSON.parse(raw)
   if(e.type==='leave'){if(conn?.open)conn.send(e);clear();return}
   if(['create','solo','join'].includes(e.type)){
    clear()
    const current=generation
    const failed=()=>{if(current===generation)fail('配对服务连接失败，请检查网络后重试')}
    deadline=setTimeout(failed,18000)
    if(e.type==='join')join(e,current).catch(failed)
    else{
     room=new Room(e,m=>{if(generation===current)deliver(m)})
     room.start().then(()=>{if(generation===current)clearTimeout(deadline)}).catch(failed)
    }
   }else if(room&&!room.pads)room.act(0,e)
   else if(conn?.open)conn.send(e)
  },
  close(){
   if(this.readyState===3)return
   this.readyState=3;clear()
   queueMicrotask(()=>link.onclose?.())
  }
 }
 queueMicrotask(()=>link.onopen?.())
 return link
}
