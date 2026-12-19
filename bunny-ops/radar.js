import {obstacles,pointFor,zoneRadius,bearing,wrap,wallDistance,hold} from './rules.js'
export const radar='<canvas class="radar" width="216" height="216"></canvas><span class="objective"></span>'
export function navigation(el,d,i,yaw){
 const p=d.players[i],q=d.players[1-i],zone=pointFor(d,i)
 const map=el.querySelector('.radar'),ctx=map.getContext('2d')
 map.hidden=p.sniper
 if(p.sniper){el.querySelector('.objective').hidden=true;return}
 ctx.setTransform(6.4,0,0,6.4,108,108)
 ctx.clearRect(-17,-17,34,34)
 ctx.fillStyle='#86c3c738';ctx.fillRect(-14.5,-15.5,29,31)
 ctx.fillStyle='#b4d7e8'
 for(const b of obstacles)ctx.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d)
 function circle(x,z,r,c){
  ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,z,r,0,Math.PI*2);ctx.fill()
 }
 if(zone){circle(zone.x,zone.z,zoneRadius,'#ffca38');circle(zone.x,zone.z,1.48,'#855517')}
 const ang=bearing(p,q),range=Math.hypot(p.x+q.x,p.z+q.z)
 const visible=Math.abs(wrap(ang-yaw))<.72&&wallDistance(p,ang)>range
 if(visible)circle(-q.x,-q.z,1,'#ff6249')
 else if(q.shot&&d.time-q.shot.time<1300)circle(-q.shot.x,-q.shot.z,.92,'#ff9760')
 ctx.translate(p.x,p.z);ctx.rotate(yaw)
 ctx.fillStyle='#4fffe7';ctx.beginPath();ctx.moveTo(0,-2);ctx.lineTo(1.33,1.36);ctx.lineTo(0,.8);ctx.lineTo(-1.33,1.36);ctx.closePath();ctx.fill()
 const label=el.querySelector('.objective')
 label.hidden=!zone
 if(zone){
  const progress=Math.min(100,Math.floor(Math.max(p.capture,q.capture)*100/hold))
  const msg=p.inside&&q.inside?'争夺中':p.inside?'占领 '+progress+'%':q.inside?'对方占领 '+progress+'%':'据点 '+Math.ceil(Math.hypot(zone.x-p.x,p.z))+' m'
  if(label.textContent!==msg)label.textContent=msg
 }
}
