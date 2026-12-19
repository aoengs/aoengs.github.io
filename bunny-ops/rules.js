export const distance=21,eye=1.48,goal=5,bolt=950,refill=1650
export const bounds={x:14.5,z:15.5},radius=.43,zoneRadius=2.12,hold=3000
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export const wrap=v=>Math.atan2(Math.sin(v),Math.cos(v))
// Each player uses a local frame facing -Z at spawn. The arena is invariant
// under a half turn. The other player's world position is (-x, -z).
export const obstacles=[]
for(const side of [-1,1])for(const end of [-1,1]){
 const add=(kind,x,z,w,d,h)=>obstacles.push({kind,x:side*x,z:end*z,w,d,h})
 add('crate',3.3,7.95,1.6,1.35,2.42)
 add('shop',7.6,5.8,4.2,3.6,3.38)
 add('barrier',11.9,8.9,2.25,1.05,1.75)
 add('planter',6.7,12.85,2.6,1.55,1.05)
 add('post',4.2,1.9,.85,.85,3.75)
}
for(const s of [-1,1]){
 obstacles.push({kind:'crate',x:s*12.5,z:0,w:1.6,d:1.35,h:2.42})
 obstacles.push({kind:'wall',x:s*3.18,z:0,w:1.72,d:2.55,h:2.09})
 obstacles.push({kind:'barrier',x:s*1.85,z:s*13.4,w:3.3,d:1,h:1.8})
}
export const docks={x:16,near:22,z:33}
export const defaultSeconds=10
export const quizSeconds=value=>Number.isFinite(value)?clamp(Math.round(value),1,60):defaultSeconds
export const screens=[]
for(const end of [-1,1]){
 for(const x of [-13,-6,3.8,11])screens.push({x:x*end,z:24*end,w:2.6,d:1,h:2.55})
 for(const x of [-9,-2.5,7.5,14])screens.push({x:x*end,z:29.5*end,w:3.2,d:1.2,h:2.8})
}
export function walkable(x,z,r=radius,sniper=false){
 if(sniper)return Math.abs(x)<=docks.x-r&&z>=docks.near+r&&z<=docks.z-r&&!screens.some(b=>
  Math.abs(b.x-x)<b.w/2+r&&Math.abs(b.z-z)<b.d/2+r)
 return Math.abs(x)<=bounds.x-r&&Math.abs(z)<=bounds.z-r&&!obstacles.some(b=>
  Math.abs(b.x-x)<b.w/2+r&&Math.abs(b.z-z)<b.d/2+r)
}
export function stickAxes(x,y){
 const len=Math.hypot(x,y)
 if(len<.12)return [0,0]
 const scale=Math.min(1,(len-.12)/.88)/len
 return [x*scale,y*scale]
}
export const bearing=(p,q)=>Math.atan2(-q.x-p.x,q.z+p.z)
export function wallDistance(p,yaw,pitch=0,padding=0,max=80){
 const dx=Math.sin(yaw),dz=-Math.cos(yaw),dy=Math.tan(pitch)
 let nearest=Infinity
 for(const b of p.sniper?screens:obstacles){
  let lo=0,hi=Math.min(max,nearest)
  for(const [origin,dir,center,size] of [[p.x,dx,b.x,b.w/2+padding],[p.z,dz,b.z,b.d/2+padding],[eye,dy,b.h/2,padding?10:b.h/2]]){
   if(Math.abs(dir)<1e-8){if(Math.abs(origin-center)>size){lo=Infinity;break}}
   else{
    const a=(center-size-origin)/dir,c=(center+size-origin)/dir
    lo=Math.max(lo,Math.min(a,c));hi=Math.min(hi,Math.max(a,c))
    if(lo>hi)break
   }
  }
  if(lo<=hi)nearest=lo
 }
 return nearest
}
export const damageByPart={head:100,body:65,arm:35,leg:40}
export const partName={head:'头部',body:'躯干',arm:'手臂',leg:'腿部'}
export function damageText(shot,mine){
 return (mine?'命中':'受击 · ')+partName[shot.result]+' −'+shot.damage
}
export function pointText(shot,mine){
 if(shot.result==='zone')return mine?'占领成功！ +1':'对方占领据点'
 if(shot.quiz)return mine?'答对了！爆头 +1':'对方答对了！爆头'
 if(shot.result==='head')return mine?'爆头！ +1':'被爆头了'
 return mine?partName[shot.result]+'淘汰！ +1':'对方得分'
}
// The renderer and hit testing use the same poses, including recoil and running.
export function pose(p,time){
 const shot=p.shot,age=shot?time-shot.time:Infinity,kick=clamp(1-age/295,0,1)
 const moving=Math.min(1,(p.speed||0)/4.8),cycle=p.stride||0
 const lift=p.loading?Math.sin(Math.PI*clamp((p.loading-time)/refill,0,1)):0
 return {
  age,kick,yaw:age<150?shot.yaw:p.yaw||0,
  bob:.012+.035*moving*Math.abs(Math.sin(cycle)),
  tilt:-(age<150?shot.pitch:p.pitch||0)+lift*.58-(age<75?0:kick*.125),
  shoulder:1.195+(p.zoom?.064:0)-lift*.16,slide:-kick*.145,
  legs:[0,1].map(i=>{
   const step=Math.sin(cycle+i*Math.PI)*moving
   return {z:step*.165,rotation:-step*.47,y:.24+Math.max(0,Math.cos(cycle+i*Math.PI))*.083*moving}
  })
 }
}
const sleeves=[
 [[.322,-.32,-.05],[.351,-.294,.233],[.108,-.169,.404],[.054,-.139,.421]],
 [[-.55,-.33,-.055],[-.425,-.39,.388],[-.114,-.11,.889],[-.09,-.086,.894]]
]
export function traceShot(p,q,yaw=p.yaw,pitch=p.pitch,time=0){
 const dx=p.x+q.x,dz=p.z+q.z,wall=wallDistance(p,yaw,pitch)
 const frame=pose(q,time),s=Math.sin(frame.yaw),c=Math.cos(frame.yaw)
 // Transform the ray into the target's frame. Its parameter is horizontal range.
 const x=dx*c+dz*s,y=eye-frame.bob,z=dz*c-dx*s
 const vx=Math.sin(yaw-frame.yaw),vy=Math.tan(pitch),vz=-Math.cos(yaw-frame.yaw)
 let range=Math.min(p.sniper?80:45,wall),result=wall<Math.hypot(dx,dz)?'cover':'miss'
 function ellipsoid(part,cx,cy,cz,rx,ry=rx,rz=rx){
  const ox=(x-cx)/rx,oy=(y-cy)/ry,oz=(z-cz)/rz
  const ux=vx/rx,uy=vy/ry,uz=vz/rz
  const a=ux*ux+uy*uy+uz*uz,b=ox*ux+oy*uy+oz*uz
  const disc=b*b-a*(ox*ox+oy*oy+oz*oz-1)
  if(disc<0)return
  const t=(-b-Math.sqrt(disc))/a
  if(t>=0&&t<range){range=t;result=part}
 }
 ellipsoid('head',0,1.57,0,.578,.526,.512)
 ellipsoid('body',0,.741,0,.425,.43,.352)
 ellipsoid('body',0,.547,.016,.43,.185,.35)
 for(const [i,leg] of frame.legs.entries()){
  const sign=i===0?-1:1
  ellipsoid('leg',.204*sign,leg.y,leg.z,.14,.193,.145)
  ellipsoid('leg',.216*sign,leg.y-.102,leg.z+.05-.105*Math.sin(leg.rotation),.162,.117,.215)
  ellipsoid('arm',.454*sign,.858,.049,.18,.216,.202)
 }
 const u=Math.cos(frame.tilt),v=Math.sin(frame.tilt)
 for(const chain of sleeves)for(let i=1;i<chain.length;i++){
  const a=chain[i-1],b=chain[i]
  for(let j=1;j<=5;j++){
   const t=j/5,yy=a[1]+(b[1]-a[1])*t,zz=a[2]+(b[2]-a[2])*t+frame.slide
   ellipsoid('arm',.135+a[0]+(b[0]-a[0])*t,frame.shoulder+yy*u-zz*v,.135+yy*v+zz*u,i===3?.139:.119)
  }
 }
 return {result,range}
}
export function sight(p,q,yaw,pitch,time){
 return traceShot(p,q,yaw,pitch,time).result
}
export function pointFor(d,i){
 if(d.mode!=='zone')return null
 return {x:[0,9,-9][(d.round-1)%3]*(i?-1:1),z:0}
}

export function countdown(d){
 return d.time<d.countAt?0:Math.ceil((d.until-d.time)/1000)
}

export const scopedFov=(base,z,sniper)=>sniper?
 base+(Math.atan(Math.tan(base*Math.PI/360)/8)*360/Math.PI-base)*z:base*(1-.69*z)
