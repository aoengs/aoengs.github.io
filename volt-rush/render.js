import { drawFighter, fightersReady } from './fighters.js'
import { Effects } from './effects.js'

const stage = new Image(), faces = new Image()
stage.src='./art/arena.webp'
faces.src='./art/rivals.webp'
export const ready = Promise.all([stage.decode(),faces.decode(),fightersReady,document.fonts.load('32px Anton'),document.fonts.load('24px Barlow'),document.fonts.load('20px Raj')])
const ice='#39ddff', fire='#ff4a36', lime='#d3ff35'
const blue={bright:ice, shade:'#0570f6', soft:'#aaf7ff', name:'雷隼'}
const red={bright:fire, shade:'#db1330', soft:'#ffc58c', name:'赤焰'}
const limit=(n,a,b)=>Math.max(a,Math.min(b,n))
const smooth=(n,m,dt,force=8)=>n+(m-n)*(1-Math.exp(-dt*force))
const dark='#060912', white='#fbfdff'
const tau=2*Math.PI
const reduced=matchMedia('(prefers-reduced-motion:reduce)')
function polygon(c,...points) {
  c.beginPath()
  for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
  c.closePath()
}
function poly(c,fill,...points) {
  polygon(c,...points)
  c.fillStyle=fill
  c.fill()
}
function label(c,s,x,y,font,shade=white,align='left',italic=0,outline=0){
  c.save()
  c.translate(x,y)
  if(italic)c.transform(1,0,-italic,1,0,0)
  c.font=font
  c.textAlign=align
  c.textBaseline='middle'
  c.lineJoin='round'
  if(outline){
    c.strokeStyle='#050a13'
    c.lineWidth=outline
    c.strokeText(s,0,0)
  }
  c.fillStyle=shade
  c.fillText(s,0,0)
  c.restore()
}
function gradient(c,x1,y1,x2,y2,...colors){
  const g=c.createLinearGradient(x1,y1,x2,y2)
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
  return g
}
function aura(c,x,y,r,h,color){
  c.save()
  c.translate(x,y)
  c.scale(r,h)
  const g=c.createRadialGradient(0,0,.03,0,0,1)
  g.addColorStop(0,color)
  g.addColorStop(1,color.slice(0,7)+'00')
  c.fillStyle=g
  c.fillRect(-1,-1,2,2)
  c.restore()
}

function drawSide(c,p,ghost,seat,t){
  const right=p.id===2, palette=right?red:blue, color=palette.bright
  // Mirror geometry only. Text and character portraits stay upright.
  const x=val=>right?1280-val:val, side=right?'right':'left'
  c.save()
  if(right){c.translate(1280,0);c.scale(-1,1)}
  poly(c,'#080b16df',68,38,595,38,573,76,64,76)
  poly(c,'#bacadf',86,41,588,41,570,73,81,73)
  poly(c,dark,86,42,586,42,569,71,81,71)
  c.save()
  polygon(c,88,45,580,45,566,68,88,68)
  c.clip()
  const w=480
  c.fillStyle='#191f32';c.fillRect(88,45,495,25)
  c.fillStyle='#faf3cc';c.fillRect(97,45,ghost*w/100,25)
  const fill=p.hp>24?gradient(c,107,0,574,0,palette.shade,color,palette.soft):gradient(c,107,0,575,0,'#fb222c','#ffc343')
  c.fillStyle=fill
  c.fillRect(97,45,p.hp*w/100,25)
  c.fillStyle='#ffffff54';c.fillRect(97,45,p.hp*w/100,4)
  for(let j=0;j<10;j++)poly(c,'#07132342',95+j*48,45,97+j*48,45,90+j*48,69,88+j*48,69)
  c.restore()
  poly(c,dark,25,16,129,16,100,100,5,100)
  poly(c,color,27,19,125,19,98,97,9,97)
  c.save()
  polygon(c,29,21,121,21,96,94,12,94)
  c.clip()
  if(right){
    c.scale(-1,1)
    c.drawImage(faces,1080,124,405,318,-122,19,112,78)
  }else c.drawImage(faces,206,94,381,315,11,19,112,86)
  c.restore()
  for(let j=0;j<2;j++){
    const o=552-25*j
    poly(c,dark,o-4,78,o+21,78,o+13,95,o-12,95)
    poly(c,j<p.wins?lime:'#444c60',o-2,80,o+17,80,o+11,92,o-8,92)
  }
  poly(c,color,137,16,183,16,175,38,129,38)
  const charged=p.energy===100, ec=charged?lime:color
  poly(c,dark,32,651,406,651,393,675,20,675)
  poly(c,'#ffffff48',34,653,402,653,391,673,24,673)
  poly(c,'#0b0f1b',35,654,400,654,390,672,26,672)
  if(charged){c.shadowColor=lime;c.shadowBlur=8+3*Math.sin(t*15)}
  const bar=gradient(c,31,0,393,0,charged?'#aaff00':palette.shade,ec)
  for(let i=0;i<20;i++){
    const pos=37+i*18
    if(p.energy>i*5){
      const part=limit((p.energy-i*5)/5,0,1)*16
      poly(c,bar,pos,656,pos+part,656,pos+part-7,670,pos-7,670)
    }else poly(c,'#272e43',pos,656,pos+16,656,pos+9,670,pos-7,670)
  }
  c.restore()
  label(c,p.id+'P',x(156),27,'21px Barlow',dark,'center')
  label(c,palette.name,x(191),26,'900 23px system-ui',white,side,.14,3)
  label(c,seat==='pad'?'MOBILE':seat==='cpu'?'CPU':'KEYBOARD',x(255),27,'17px Raj','#dbe7fa',side,0,2)
  label(c,charged?'MAX':'POWER',x(36),633,'25px Barlow',ec,side,0,4)
  label(c,charged?'必杀就绪':Math.round(p.energy)+'%',x(charged?100:125),634,charged?'800 16px system-ui':'20px Raj',white,side,0,3)
  const controls=seat==='cpu'?'电脑对手':seat==='pad'?'手机手柄  ·  已连接':right?'← ↑ ↓ →  移动      1  拳     2  腿     3  防御     4  必杀':'W A S D  移动      J  拳     K  腿     L  防御     I  必杀'
  label(c,controls,x(30),694,'650 14px system-ui', '#edf3ff',side,0,3)
}
function hud(c,g,ghost,seats,t){
  c.fillStyle=gradient(c,0,0,0,139,'#030812ed','#03081286','#03081200')
  c.fillRect(0,0,1280,139)
  c.fillStyle=gradient(c,0,600,0,720,'#04091600','#04081790','#050913ed')
  c.fillRect(0,600,1280,120)
  g.fighters.forEach((p,i)=>drawSide(c,p,ghost[i],seats[i],t))
  poly(c,'#060813c9',571,14,709,14,681,93,599,93)
  poly(c,'#aebad14f',575,18,583,18,607,89,603,89)
  poly(c,'#aebad14f',697,18,705,18,677,89,673,89)
  label(c,String(g.time).padStart(2,'0'),640,48,'59px Anton',g.time<11?fire:white,'center',.07)
  label(c,'ROUND  '+g.round,640,93,'18px Raj',lime,'center',.05,4)
}

function petals(c,t,front){
  // Two layers with different drift rates give depth to the rooftop.
  for(let i=0;i<(front?13:42);i++){
    const size=front?5:2.15, rate=front?1.5:1
    const x=1330-((i*163.8+t*(37+i%7*6)*rate+24*Math.cos(i+t))%1400)
    const y=(((i*345.7)+t*(19+i%9*2)*rate)%770)-22+18*Math.sin(i*3+t)
    c.save()
    c.translate(x,y)
    c.rotate((i+t)*1.72)
    c.scale(size,size*Math.cos(i+t))
    c.fillStyle=front?'#ffc0e294':'#ffb9dbd1'
    c.beginPath()
    c.moveTo(-1,0)
    c.quadraticCurveTo(0,-1.15,1.4,0)
    c.quadraticCurveTo(0,1.15,-1,0)
    c.fill()
    c.restore()
  }
}
function announcement(c,text,size,alpha,scale,sign){
  c.save()
  c.globalAlpha=limit(alpha,0,1)
  c.translate(640,294)
  c.scale(scale,scale)
  c.rotate(-.048)
  const w=145+size*.25+Math.max(0,text.length-4)*22
  const height=size*.59
  const stripe=gradient(c,-w,0,w,0,'#02051100','#030813de','#030813ea','#050918de','#02051100')
  poly(c,stripe,-w-132,-height,w+160,-height+2,w-26,height,-w-100,height+3)
  poly(c,sign,-w-65,height+5,w,height-10,w-38,height+3,w+20,height+5,w-171,height+9,-w+23,height+10,-w+54,height+6)
  label(c,text,-4,-3,size+'px Anton',sign,'center',.22,15)
  label(c,text,0,-9,size+'px Anton',white,'center',.22)
  c.restore()
}

export class Arena {
  constructor(canvas){
    this.canvas=canvas
    this.ctx=canvas.getContext('2d',{alpha:false})
  }
  reset(seats){
    this.seats=seats
    this.fx=new Effects()
    this.clock=0
    this.hit=0
    this.shake=0
    this.centre=640
    this.focusY=476
    this.zoom=1
    this.freezeFrame=[]
    this.hp=[100,100]
    this.combo=[0,0]
    this.finisher=0
  }
  event(e){
    this.fx.add(e)
    if(e.type==='round'){
      this.hp=[100,100]
      this.combo=[0,0]
      this.freezeFrame.length=0
    }
    if(e.type==='hit'||e.type==='block'){
      this.shake=e.type==='block'?2:e.special?14:e.heavy?8:4
      this.hit=e.type==='block'?.02:e.special?.22:e.heavy?.1:.045
      this.combo[e.player-1]=.8
    }
    if(e.type==='special'){this.finisher=.67}
    if(e.type==='ko'){this.shake=15;this.hit=.24}
  }
  draw(g,dt){
    const c=this.ctx, [p1,p2]=g.fighters
    const density=limit(Math.min(innerWidth/1280,innerHeight/720)*devicePixelRatio,1,1.5)
    const w=Math.round(1280*density)
    if(this.canvas.width!==w){ this.canvas.width=w; this.canvas.height=Math.round(720*density) }
    c.setTransform(this.canvas.width/1280,0,0,this.canvas.height/720,0,0)
    const t=this.clock+=dt
    const distance=Math.abs(p1.x-p2.x)
    const zoomTarget=limit(1170/(distance+318),1,1.22)
    const steady=reduced.matches
    this.zoom=steady?1:smooth(this.zoom,g.phase==='intro'?1.06:zoomTarget,dt,4.7)
    const half=640/this.zoom
    const center=limit((p1.x+p2.x)*.5,half,1280-half)
    this.centre=limit(smooth(this.centre,center,dt,9),half,1280-half)
    const up=limit((560-Math.min(p1.y,p2.y))/180,0,1)
    const focusY=this.focusY=smooth(this.focusY,476-up*176,dt,11)
    this.shake*=Math.exp(-21*dt)
    this.hit=Math.max(0,this.hit-dt*1.6)
    this.finisher=Math.max(0,this.finisher-dt)
    this.fx.update(dt)
    c.save()
    const amplitude=steady?0:this.shake
    c.translate(640+(Math.random()-.5)*amplitude*2,(Math.random()-.5)*amplitude+focusY)
    c.scale(this.zoom,this.zoom)
    c.translate(-this.centre,-focusY)
    c.drawImage(stage,-12,-7,1304,734)
    c.fillStyle='rgba(1,6,17,'+(.1+this.finisher*.5)+')'
    c.fillRect(-20,-20,1320,760)
    // Neon reflected off the wet deck.
    c.globalCompositeOperation='lighter'
    aura(c,140,491,350,100,'#007cff27')
    aura(c,1160,491,350,100,'#ff220f28')
    aura(c,1128,213,175,82,'#ff310e'+(29+Math.round(7*Math.sin(t*3))).toString(16))
    c.globalCompositeOperation='source-over'
    if(!steady)petals(c,t,false)
    for(const p of g.fighters) {
      const depth=limit((590-p.y)/235,0,1)
      aura(c,p.x,590,167-depth*40,24,'#030416ee')
      aura(c,p.x,591,122-depth*49,13,'#00010ddd')
      if(p.energy>=100)aura(c,p.x,p.y-104,135,163,p.id===1?'#0a99ff57':'#ff3e2057')
      c.save()
      c.beginPath();c.rect(0,590,1280,134);c.clip()
      c.translate(0,590*1.68+2)
      c.scale(1,-.68)
      c.globalAlpha=.22
      drawFighter(c,p,t)
      c.restore()
    }
    this.fx.back(c,g,t)
    for(const trail of this.freezeFrame){
      trail.age+=dt
      if(trail.age>.13)continue
      c.save()
      c.globalAlpha=(1-trail.age/.13)*.34
      c.globalCompositeOperation='lighter'
      drawFighter(c,trail.p,t)
      c.restore()
    }
    this.freezeFrame=this.freezeFrame.filter(o=>o.age<.13)
    const order=p1.move?[p2,p1]:[p1,p2]
    for(const p of order){
      if((Math.abs(p.vx)>780||p.variant==='uppercut'&&p.progress<.3)&&!steady){
        this.freezeFrame.push({p:{...p},age:0})
      }
      this.hp[p.id-1]=Math.max(p.hp,this.hp[p.id-1]-dt*26)
      c.save()
      // Narrow colored outline keeps dark clothing readable over the skyline.
      c.shadowColor=p.id===1?'#37c4ffb8':'#ff4c36c9'
      c.shadowBlur=5
      drawFighter(c,p,t)
      c.restore()
    }
    this.fx.front(c,g,t)
    if(!steady)petals(c,t,true)
    c.restore()
    if(this.hit&&!steady){
      c.fillStyle='rgba(255,242,205,'+this.hit+')'
      c.fillRect(0,0,1280,720)
    }
    hud(c,g,this.hp,this.seats,t)
    for(let i=0;i<2;i++){
      this.combo[i]-=dt
      const p=g.fighters[i]
      if(this.combo[i]<=0||p.combo<2)continue
      const pos=i?1118:140
      c.save()
      c.globalAlpha=Math.min(1,this.combo[i]*6)
      label(c,String(p.combo),pos-24,190,(72+Math.max(0,this.combo[i]-.61)*84)+'px Anton',i?fire:ice,'center',.18,8)
      label(c,'HITS',pos+5,201,'34px Barlow',white,'left',0,6)
      c.restore()
    }
    if(g.phase==='intro'){
      const k=g.phaseTime
      announcement(c,'ROUND  '+g.round,86,Math.min(k*6,g.phaseLeft*5),1+Math.max(0,.27-k)*1.5,lime)
    }else if(g.phase==='fight'&&g.phaseTime<.54){
      announcement(c,'FIGHT',123,(.54-g.phaseTime)*5,1+Math.max(0,.17-g.phaseTime)*3,lime)
    }else if(g.phase==='roundOver'){
      const knockout=p1.hp===0||p2.hp===0
      announcement(c,!g.winner?'DRAW':knockout?'K.O.':'TIME UP',111,Math.min(g.phaseTime*12,g.phaseLeft*5),1+Math.max(0,.25-g.phaseTime)*2,g.winner===2?fire:ice)
      if(g.winner&&g.phaseTime>.5&&g.phaseLeft>.16){
        label(c,(g.winner===1?'雷隼':'赤焰')+'  赢下本回合',640,403,'900 25px system-ui',white,'center',.1,6)
      }
    }
  }
}
