import {docks,quizSeconds,eye,pose,damageByPart,traceShot,distance,goal,bolt,refill,clamp,sight,wrap,bearing,walkable,wallDistance,pointFor,zoneRadius,hold,radius,bounds} from './rules.js'
export {sight}
const random=(a,b)=>a+(b-a)*Math.random()
export function duel(bot=null,mode='duel',seconds){
 const d={players:[{score:0},{score:0}],round:0,time:0,bot,mode,seconds:quizSeconds(seconds),seq:0,last:null}
 reset(d)
 return d
}
function reset(d){
 d.round++;d.phase='count'
 const sniper=d.mode==='sniper'
 d.quiz=null;d.feedback=null
 d.countAt=d.time+(sniper?3000:d.round===1?1500:1000)
 d.until=d.countAt+(d.round===1?3000:1700)
 d.last=null
 for(const p of d.players)Object.assign(p,{sniper,escape:null,unlock:0,x:random(-1.55,1.55),z:sniper?27:distance/2,hp:100,yaw:0,pitch:0,move:0,forward:0,zoom:false,ammo:5,ready:0,loading:0,capture:0,inside:false,stride:0,speed:0,shot:null})
 if(d.bot!==null)Object.assign(d,{change:0,pathAt:0,aim:0,exposed:0,waypoint:null})
}
export function input(d,n,e){
 if(!['count','live'].includes(d.phase))return
 const p=d.players[n]
 if(Number.isFinite(e.yaw))p.yaw=wrap(e.yaw)
 for(const [key,max] of [['pitch',1],['move',1],['forward',1]]){
  if(Number.isFinite(e[key]))p[key]=clamp(e[key],-max,max)
 }
 p.zoom=!!e.zoom
}
export function reload(d,n){
 const p=d.players[n]
 if(d.phase==='live'&&!p.loading&&p.ammo<5)p.loading=d.time+refill
}
function award(d,n){
 d.players[n].score++
 d.phase=d.players[n].score>=goal?'end':'point';d.until=d.time+1650
}
export function shoot(d,n){
 const p=d.players[n],o=d.players[1-n]
 if(d.phase!=='live'||p.ready>d.time||p.loading||!p.ammo)return null
 const hit=traceShot(p,o,p.yaw,p.pitch,d.time)
 if(p.sniper&&hit.result==='head'){
  if(p.unlock>d.time)return null
  startQuiz(d,n,hit.range)
  return null
 }
 return fire(d,n,hit)
}
function fire(d,n,{result,range},solved=false){
 const p=d.players[n],o=d.players[1-n]
 p.ammo--;p.ready=d.time+bolt
 const damage=Math.min(o.hp,damageByPart[result]||0)
 o.hp-=damage
 if(!o.hp)award(d,n)
 else if(!p.ammo)reload(d,n)
 d.last=p.shot={id:++d.seq,n,result,damage,quiz:solved,time:d.time,x:p.x,z:p.z,yaw:p.yaw,pitch:p.pitch,range}
 return d.last
}
function capture(d,dt){
 for(const [i,p] of d.players.entries()){
  const target=pointFor(d,i)
  p.inside=Math.hypot(p.x-target.x,p.z-target.z)<=zoneRadius
  if(!p.inside)p.capture=0
 }
 if(d.players[0].inside===d.players[1].inside)return
 const i=d.players[0].inside?0:1,p=d.players[i]
 p.capture+=dt
 if(p.capture>=hold){
  award(d,i)
  d.last={id:++d.seq,n:i,result:'zone',time:d.time}
 }
}
// Try a short sideways dash first. Near a box, pick an unobstructed route.
function escapeRoute(p){
 let best=null
 for(const [x,z] of [[1,0],[-1,0],[0,1],[0,-1]]){
  let steps=0
  while(steps<12&&walkable(p.x+x*(steps+1)*.2,p.z+z*(steps+1)*.2,radius,true))steps++
  if(!best||steps>best.steps)best={x,z,steps}
 }
 return {...best,remaining:best.steps*40}
}
function movePlayer(p,o,dt){
 const s=Math.sin(p.yaw),c=Math.cos(p.yaw)
 const step=(p.zoom?2.6:5.6)*dt/1000/Math.max(1,Math.hypot(p.move,p.forward))
 const x=p.x,z=p.z
 const limit=p.sniper?docks:bounds
 const free=(x,z)=>walkable(x,z,radius,p.sniper)&&Math.hypot(x+o.x,z+o.z)>1.04
 let dx=(p.move*c+p.forward*s)*step,dz=(p.move*s-p.forward*c)*step
 if(p.escape){
  const e=p.escape,stepMs=Math.min(e.remaining,dt)
  dx=e.x*stepMs*.005;dz=e.z*stepMs*.005
  e.remaining-=stepMs
  if(!e.remaining)p.escape=null
 }
 const nx=clamp(x+dx,-limit.x+radius,limit.x-radius)
 const nz=clamp(z+dz,(p.sniper?docks.near:-bounds.z)+radius,limit.z-radius)
 if(free(nx,z))p.x=nx
 if(free(p.x,nz))p.z=nz
 const dist=Math.hypot(x-p.x,z-p.z)
 p.speed=dist*1000/dt;p.stride+=dist*3.25
}
// Search a small walkable grid only when a direct route is obstructed.
const grid=new Map(),key=(x,z)=>x*100+z
for(let x=-14;x<=14;x++)for(let z=-15;z<=15;z++)if(walkable(x,z,.5))grid.set(key(x,z),{x,z})
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const line=(a,b)=>wallDistance(a,Math.atan2(b.x-a.x,a.z-b.z),0,radius-.001,dist(a,b))===Infinity
function route(p,to){
 if(line(p,to))return to
 const start=[...grid.values()].filter(v=>dist(p,v)<2&&line(p,v)).sort((a,b)=>dist(a,p)-dist(b,p))[0]
 if(!start)return {x:Math.round(p.x),z:Math.round(p.z)}
 const q=[start],parent=new Map([[start,null]])
 let best=start
 for(let i=0;i<q.length;i++){
  const node=q[i]
  if(dist(node,to)<dist(best,to))best=node
  if(dist(node,to)<1)break
  for(const delta of [1,-1,100,-100]){
   const next=grid.get(key(node.x,node.z)+delta)
   if(next&&!parent.has(next)){parent.set(next,node);q.push(next)}
  }
 }
 while(parent.get(best)&&!line(p,best))best=parent.get(best)
 return best
}
function question(){
 const int=(lo,hi)=>Math.floor(random(lo,hi+1))
 const add=Math.random()<.5,a=int(1,19),b=int(1,add?20-a:a)
 const answer=add?a+b:a-b,options=new Set([answer])
 while(options.size<3)options.add(int(Math.max(0,answer-4),Math.min(20,answer+4)))
 const choices=[...options],index=int(0,2)
 ;[choices[0],choices[index]]=[choices[index],choices[0]]
 return {text:a+(add?' + ':' − ')+b+' = ?',choices,index}
}
function startQuiz(d,n,range){
 const {text,choices,index}=question()
 d.solution=index
 d.pendingRange=range
 d.quiz={id:++d.seq,n,text,choices,remaining:d.seconds*1000}
 d.phase='quiz'
 for(const p of d.players)p.move=p.forward=0
 if(n===1&&d.bot!==null){
  d.botWait=Math.min(d.quiz.remaining*.8,[4400,3300,2200][d.bot]+random(-300,300))
  d.botAnswer=Math.random()<[.38,.63,.85][d.bot]?index:(index+1)%3
 }
}
export function answer(d,n,id,choice){
 const q=d.quiz
 if(d.phase!=='quiz'||q.n!==n||id!==q.id||![0,1,2].includes(choice))return false
 resolve(d,choice)
 return true
}
function resolve(d,choice){
 const {n,text,choices}=d.quiz,p=d.players[n],o=d.players[1-n]
 d.phase='live';d.quiz=null;d.aim=0;d.exposed=0
 if(choice===d.solution){
  // Release the original shot only after a correct answer.
  fire(d,n,{result:'head',range:d.pendingRange},true)
 }else{
  o.escape=escapeRoute(o)
  p.unlock=d.time+2500
  d.feedback={n,until:p.unlock,timeout:choice===null,correction:text.replace('?',choices[d.solution])}
 }
}
function scout(d,dt){
 const [human,bot]=d.players,k=d.bot,yaw=bearing(bot,human)
 const pitch=Math.atan2(1.57+pose(human,d.time).bob-eye,Math.hypot(bot.x+human.x,bot.z+human.z))
 const visible=traceShot(bot,human,yaw,pitch,d.time).result==='head'
 if(d.time>=d.change){
  d.destination={x:random(-13,13)}
  d.change=d.time+random(3300,5100)
 }
 d.exposed=visible&&d.phase==='live'?d.exposed+dt:0
 const delay=[6800,4300,2600][k]
 bot.zoom=d.exposed>1200
 const dest=d.destination.x-bot.x
 if(!visible&&Math.abs(dest)<.3)d.change=0
 const velocity=bot.zoom||Math.abs(dest)<.25?0:Math.sign(dest)*[.29,.44,.63][k]
 bot.yaw=wrap(bot.yaw+clamp(wrap(yaw-bot.yaw),-dt*.002,dt*.002))
 bot.pitch=bot.zoom?pitch:0
 bot.move=velocity*Math.cos(bot.yaw);bot.forward=velocity*Math.sin(bot.yaw)
 if(d.exposed>=delay&&d.time>=bot.unlock){
  shoot(d,1)
  d.exposed=0
 }
}
function think(d,dt){
 if(d.mode==='sniper')return scout(d,dt)
 const [human,bot]=d.players,k=d.bot
 const yaw=bearing(bot,human),target={x:-human.x,z:-human.z}
 const visible=wallDistance(bot,yaw)>dist(bot,target),zone=pointFor(d,1)
 const range=dist(bot,target)
 if(d.time>=d.change){
  d.destination={x:random(-2,2),z:random(2,8)}
  d.change=d.time+random(1700,2800)
 }
 const to=zone||(!visible||range>22?target:d.destination)
 if(d.time>=d.pathAt){
  d.waypoint=route(bot,to);d.pathAt=d.time+300
 }
 const waypoint=d.waypoint
 const direction=Math.atan2(waypoint.x-bot.x,bot.z-waypoint.z)
 const turn=wrap((visible?yaw:direction)-bot.yaw)
 bot.yaw=wrap(bot.yaw+clamp(turn,-dt*.005,dt*.005))
 bot.pitch=0
 // Once the bot sees a target around a corner, finish aiming before leaving cover.
 const takingAim=visible&&d.aim&&d.time>=d.aim-[850,565,330][k]
 const speed=takingAim||dist(bot,waypoint)<.28||zone&&dist(bot,zone)<1?0:[.48,.68,.88][k]
 bot.move=Math.sin(direction-bot.yaw)*speed;bot.forward=Math.cos(direction-bot.yaw)*speed
 if(d.phase==='count')return
 d.exposed=visible&&Math.abs(turn)<.18?d.exposed+dt:0
 if(!d.aim)d.aim=d.time+[4200,2650,1600][k]*random(.83,1.17)
 bot.zoom=d.time>d.aim-460&&d.exposed>140
 if(d.exposed>[850,565,330][k]&&d.time>=d.aim&&!bot.loading&&bot.ready<=d.time){
  const hit=Math.random()<[.38,.62,.85][k]
  bot.yaw=wrap(yaw+Math.atan((hit?random(-.2,.2):random(.83,1.5)*(Math.random()<.5?-1:1))/range))
  const high=Math.random()<[.16,.3,.48][k]
  bot.pitch=Math.atan((high?random(-.08,.25):random(-1.29,-.51))/range)
  shoot(d,1)
  d.aim=0;d.exposed=0
 }
}
export function advance(d,ms){
 while(ms>0&&d.phase!=='end'){
  if(d.phase==='quiz'){
   const bot=d.quiz.n===1&&d.bot!==null
   const dt=Math.min(ms,d.quiz.remaining,bot?d.botWait:Infinity)
   d.quiz.remaining-=dt;ms-=dt
   if(bot)d.botWait-=dt
   if(bot&&d.botWait<=0)resolve(d,d.botAnswer)
   else if(d.quiz.remaining<=0)resolve(d,null)
   continue
  }
  // Split at phase boundaries so preparation never counts toward capture or AI reaction.
  const dt=Math.min(ms,32,d.phase==='live'?Infinity:d.until-d.time)
  ms-=dt;d.time+=dt
  if(d.phase==='point'){
   if(d.time>=d.until)reset(d)
   continue
  }
  for(const [i,p] of d.players.entries()){
   if(p.loading&&p.loading<=d.time){p.ammo=5;p.loading=0}
   movePlayer(p,d.players[1-i],dt)
  }
  if(d.phase==='live'&&d.mode==='zone')capture(d,dt)
  if((d.phase==='live'||d.phase==='count')&&d.bot!==null)think(d,dt)
  if(d.phase==='count'&&d.time>=d.until)d.phase='live'
 }
}
