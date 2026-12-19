import * as T from 'three'
import {RoundedBoxGeometry} from './RoundedBoxGeometry.js'
import {mergeGeometries} from './BufferGeometryUtils.js'
import {screens,eye,clamp,zoneRadius,pose,obstacles,wallDistance,bearing} from './rules.js'

const navy=0x193352,black=0x201e36,ink=0x10203c,cream=0xfff6df,white=0xffffff,
 aqua=0x12bac5,cyan=0x57edf1,teal=0x087a91,gold=0xffb324,orange=0xff6a24,pink=0xff8292
const PI=Math.PI
const sphere=new T.SphereGeometry(1,24,16),cube=new T.BoxGeometry()
const flat=new T.MeshLambertMaterial({vertexColors:true})
const dummy=new T.MeshBasicMaterial()
function group(parent,x=0,y=0,z=0){
 const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g
}
function part(g,geo,c,x,y,z,sx=1,sy=1,sz=1){
 const m=new T.Mesh(geo,dummy)
 m.userData.tint=c;m.position.set(x,y,z);m.scale.set(sx,sy,sz)
 g.add(m);return m
}
function ball(g,c,x,y,z,a,b=a,d=a){return part(g,sphere,c,x,y,z,a,b,d)}
function box(g,c,x,y,z,a,b,d,r=0){
 return r?part(g,new RoundedBoxGeometry(a,b,d,2,r),c,x,y,z):part(g,cube,c,x,y,z,a,b,d)
}
function cyl(g,c,x,y,z,r,h,top=r,segments=20){
 return part(g,new T.CylinderGeometry(top,r,h,segments),c,x,y,z)
}
function barrel(g,c,x,y,z,r,length){const m=cyl(g,c,x,y,z,r,length);m.rotation.z=PI/2;return m}
function tube(g,c,points,r){
 const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
 return part(g,new T.TubeGeometry(path,12,r,8,false),c,0,0,0)
}
function star(g,c,x,y,z,r){
 const s=new T.Shape()
 for(let i=0;i<10;i++){
  const a=i*PI/5,b=i%2?r*.52:r
  s[i?'lineTo':'moveTo'](Math.sin(a)*b,Math.cos(a)*b)
 }
 return part(g,new T.ExtrudeGeometry(s,{depth:r*.1,bevelEnabled:false}),c,x,y,z)
}
// Bake the solid pieces to a single buffer per moving assembly.
function bake(g){
 const pieces=[]
 g.updateWorldMatrix(true,true)
 const inv=g.matrixWorld.clone().invert()
 g.traverse(m=>{
  if(!m.isMesh)return
  const a=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone()
  a.applyMatrix4(new T.Matrix4().multiplyMatrices(inv,m.matrixWorld))
  a.deleteAttribute('uv')
  const colors=new Float32Array(a.attributes.position.count*3),color=new T.Color(m.userData.tint)
  for(let i=0;i<colors.length;i+=3)color.toArray(colors,i)
  a.setAttribute('color',new T.BufferAttribute(colors,3));pieces.push(a)
 })
 g.clear()
 const mesh=new T.Mesh(mergeGeometries(pieces),flat)
 g.add(mesh);return g
}
function shadow(g,x,y,z,a,b){
 const m=new T.Mesh(new T.PlaneGeometry(a,b),new T.MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false}))
 m.rotation.x=-PI/2;m.position.set(x,y,z);g.add(m)
}
const canvas=document.createElement('canvas');canvas.width=canvas.height=128
const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(64,64,8,64,64,64)
gradient.addColorStop(0,'#162b50aa');gradient.addColorStop(.56,'#24396555');gradient.addColorStop(1,'#24396500')
ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128)
const shadowTexture=new T.CanvasTexture(canvas)

function rifle(parent,fox=false){
 const g=group(parent)
 const shell=fox?0x7766df:orange
 box(g,navy,.26,0,0,.96,.18,.185,.04)
 box(g,shell,.52,.016,0,.51,.215,.21,.05)
 box(g,navy,.785,.01,0,.085,.23,.23,.035)
 box(g,cream,.08,-.01,0,.6,.237,.225,.048)
 box(g,shell,-.32,0,0,.53,.22,.21,.046)
 for(let i=0;i<4;i++)box(g,navy,-.48+i*.082,.025,0,.036,.11,.216,.012).rotation.z=-.26
 box(g,navy,.19,-.18,0,.128,.26,.15,.023).rotation.z=.19
 box(g,teal,-.076,-.17,0,.17,.22,.17,.023).rotation.z=-.18
 barrel(g,ink,-.76,.018,0,.067,.48)
 barrel(g,gold,-.815,.018,0,.079,.06)
 barrel(g,navy,-1.075,.018,0,.127,.32)
 barrel(g,shell,-1.18,.018,0,.132,.104)
 barrel(g,black,-1.242,.018,0,.092,.028)
 barrel(g,cyan,-1.258,.018,0,.053,.01)
 for(const x of [-.15,.18])box(g,navy,x,.138,0,.076,.15,.126,.01)
 barrel(g,ink,.015,.242,0,.098,.54)
 for(const x of [-.265,.28]){
  barrel(g,navy,x,.242,0,.137,.163)
  barrel(g,gold,x,.242,0,.139,.032)
  barrel(g,teal,x*1.32,.242,0,.11,.054)
  barrel(g,0x60faff,x*1.425,.242,0,.085,.01)
 }
 cyl(g,navy,.018,.35,0,.058,.075)
 cyl(g,gold,.018,.391,0,.059,.026)
 star(g,gold,.06,.005,.115,.078)
 return g
}
function hero(parent,fox){
 const root=group(parent),g=group(root),legs=[]
 const fur=fox?0xff8734:0xfff6ea,coat=fox?0x8256cd:aqua,cap=fox?0x6149b4:teal
 for(const s of [-1,1]){
  const leg=group(root,.204*s,.24,0);leg.rotation.z=s*.12;legs.push(leg)
  box(leg,navy,0,0,0,.267,.33,.285,.09)
  box(leg,ink,0,-.109,.048,.32,.19,.43,.076)
  box(leg,cap,0,-.07,.084,.31,.133,.37,.05)
  box(leg,gold,0,-.033,.25,.147,.04,.03,.01)
 }
 box(g,navy,0,.81,-.32,.76,.79,.44,.144)
 ball(g,coat,0,.725,0,.427,.476,.341)
 ball(g,navy,0,.582,0,.429,.24,.339)
 box(g,cap,0,.75,.23,.645,.5,.225,.082)
 box(g,ink,0,.515,.015,.858,.125,.684,.06)
 box(g,gold,0,.518,.37,.191,.114,.04,.02)
 for(const s of [-1,1]){
  box(g,coat,.31*s,.58,.29,.19,.184,.137,.034)
  box(g,cap,.31*s,.615,.367,.193,.054,.027,.012)
 }
 ball(g,orange,0,1.077,0,.484,.137,.404)
 ball(g,gold,0,1.116,0,.48,.087,.407)
 const scarf=group(g,.33,.99,-.168)
 ball(scarf,orange,.242,.042,0,.302,.092,.055).rotation.z=.125
 ball(scarf,gold,.24,-.065,0,.33,.076,.042).rotation.z=-.16
 const h=group(g,0,1.57,0)
 h.rotation.z=fox?-.065:.055
 ball(h,fur,0,0,0,.577,.517,.5)
 ball(h,cream,0,-.139,.145,.55,.359,.397)
 for(const s of [-1,1]){
  const ear=group(h,s*.258,.34,0)
  ear.rotation.z=-s*(fox?.46:s===-1?.21:.355)
  if(fox){
   cyl(ear,fur,0,.238,0,.215,.59,.02,4)
   cyl(ear,0x853e48,0,.234,.075,.14,.39,.005,4)
  }else{
   ball(ear,fur,0,.325,0,.156,.481,.134)
   ball(ear,pink,0,.354,.07,.098,.365,.083)
   if(s===1)for(const y of [.454,.524])cyl(ear,coat,0,y,0,.157,.042,.15)
  }
  ball(h,black,s*.213,-.03,.502,.054,.086,.038)
  ball(h,white,s*.213-.01,.003,.536,.018)
  ball(h,pink,s*.337,-.125,.438,.09,.038,.032).rotation.y=s*.46
  ball(h,navy,s*.549,.035,-.012,.124,.227,.206)
  ball(h,coat,s*.609,.038,-.012,.107,.176,.15)
  ball(h,gold,s*.684,.04,0,.046,.081,.083)
 }
 ball(h,fox?black:0x803f44,0,-.116,.544,.04,.028,.024)
 for(const s of [-1,1])tube(h,black,[[0,-.133,.54],[s*.043,-.178,.538],[s*.093,-.157,.531]],.011)
 // A raised pair of ski goggles with a reflective lens.
 ball(h,cap,0,.263,-.028,.607,.358,.533)
 ball(h,coat,0,.332,-.04,.597,.291,.528)
 box(h,ink,0,.29,.396,1.068,.303,.317,.135)
 box(h,teal,0,.289,.458,.971,.228,.242,.105)
 box(h,0x3bdded,0,.314,.486,.868,.139,.211,.065)
 for(const x of [-.305,-.225,.266])box(h,0xd6ffff,x,.326,.595,.043,.105,.009,.004).rotation.z=-.52
 star(h,gold,0,.291,.604,.106)
 tube(h,navy,[[.593,-.025,.07],[.6,-.165,.304],[.417,-.24,.44]],.019)
 ball(h,ink,.419,-.24,.448,.065,.042,.044)
 const idle=group(root),gun=rifle(idle,fox)
 gun.position.set(.058,.85,.471);gun.rotation.z=-.18;gun.rotation.y=.235
 for(const s of [-1,1]){
  ball(g,coat,s*.454,.858,.049,.18,.216,.202)
  ball(idle,navy,s*.405,.762,.29,.156,.165,.23)
  ball(idle,fur,s*.348,.784-s*.073,.551,.139,.135,.13)
 }
 bake(g);bake(idle);legs.forEach(bake)
 const pivot=group(root,.135,1.195,.135),weapon=group(pivot),raised=rifle(weapon,fox)
 // The rifle is modelled along -X. A quarter turn points its muzzle along local +Z.
 raised.rotation.y=PI/2;raised.position.z=.562;raised.scale.setScalar(.81)
 tube(weapon,navy,[[.322,-.32,-.05],[.351,-.294,.233],[.108,-.169,.404]],.119)
 tube(weapon,navy,[[-.55,-.33,-.055],[-.425,-.39,.388],[-.114,-.11,.889]],.116)
 ball(weapon,fur,.054,-.139,.421,.148,.128,.156)
 ball(weapon,fur,-.09,-.086,.894,.149,.12,.151)
 bake(weapon)
 const flash=group(weapon,0,.015,1.63)
 star(flash,0xffad20,0,0,0,.43);star(flash,0xfffaac,0,0,.033,.28)
 ball(flash,white,0,0,.08,.158,.158,.34);bake(flash)
 flash.children[0].material=new T.MeshBasicMaterial({vertexColors:true})
 pivot.visible=false;root.userData={idle,pivot,weapon,flash,legs}
 return root
}

function palm(g,x,y,z,s){
 const tree=group(g,x,y,z);tree.scale.setScalar(s)
 cyl(tree,0xc28056,0,1.62,0,.185,3.32,.095,8).rotation.z=-.096
 for(let i=0;i<8;i++){
  const branch=group(tree,.144,3.18,0);branch.rotation.y=i*PI/4
  const leaf=group(branch,0,0,0);leaf.rotation.z=i%2?.26:.62
  const c=[0x25b98d,0x129787,0x75d754][i%3]
  ball(leaf,c,.65,0,0,.86,.113,.332)
  ball(leaf,c,1.44,-.173,0,.56,.074,.236).rotation.z=-.55
 }
}
function house(g,x,y,z,w,h,c,roof){
 const b=group(g,x,y,z)
 box(b,c,0,h/2,0,w,h,4)
 box(b,cream,0,h-.07,0,w+.22,.26,4.24)
 for(const s of [-1,1]){
  const m=box(b,roof,0,h+.51,1.075*s,w+.48,.24,2.52)
  m.rotation.x=.405*s
 }
 for(let i=0;i<Math.floor(w/1.42);i++){
  const a=(i-(Math.floor(w/1.42)-1)/2)*1.41
  for(let j=0;j<Math.min(3,Math.floor(h/2.1));j++){
   const y=h-1.33-j*2.21
   box(b,cream,a,y,2.025,.965,1.48,.115)
   box(b,0x277495,a,y,2.1,.735,1.27,.045)
   box(b,0x64cad6,a,y+.26,2.14,.655,.64,.025)
   box(b,cream,a,y-.732,2.15,1.11,.122,.315)
   if(j%2===0)box(b,roof,a,y+.75,2.285,1.12,.12,.649).rotation.x=.3
  }
 }
 box(b,cream,-w*.25,h+.56,0,.5,1.62,.58)
}
function stage(scene){
 const g=group(scene)
 box(g,0x24c7d4,0,-3.6,0,240,.6,240)
 for(let i=0;i<38;i++){
  const x=(i*7.37%38)-19,z=i%2?3:-6
  box(g,0xb2f9f6,x,-3.29,z+Math.sin(i*6.81)*5,.48+(i%4)*.28,.01,.083)
 }
 // Continuous waterfront promenade with an open central lane and two flanking routes.
 box(g,0xf4c994,0,-1.7,0,29,3.38,31)
 box(g,0xe6be94,0,-.07,0,29,.137,31)
 for(let x=-14;x<=14;x++)for(let z=-15;z<=15;z++){
  const lane=Math.abs(x)<=2||Math.abs(z)<=1
  const tone=lane?[(0xffe2ac),0xffe8ba]:Math.abs(x)>10?[0x8ecdc9,0x92d4d1]:[0xf2c497,0xf6cca4]
  box(g,tone[(x+z+30)%2],x,-.022,z,.982,.047,.982)
 }
 for(const side of [-1,1]){
  box(g,cream,side*14.52,.39,0,.22,.78,31)
  box(g,teal,side*14.52,.82,0,.32,.095,31)
  box(g,cream,0,.39,side*15.5,29,.78,.22)
  box(g,teal,0,.82,side*15.5,29,.095,.32)
  for(let i=-4;i<=4;i++){
   box(g,cream,side*14.5,.55,i*3.7,.38,1.1,.38)
   box(g,gold,side*14.5,1.14,i*3.7,.41,.1,.41)
  }
  for(let i=-6;i<=6;i++)box(g,cream,side*10.12,.01,i*2.21,.11,.01,1.2)
  for(let i=-3;i<=3;i++){
   const j=group(g,i*4.4,-1.7,side*21.4)
   j.rotation.y=side>0?PI:0
   house(j,0,0,0,4.36,5.5+1.6*Math.sin(i*4.4),[0xffc767,0xfff2d2,0x82dfdf,0xffad87][(i+4)%4],i%2?0xef7044:0x319bb2)
   if(i%2===0)house(j,.6,0,-6,6.3,8.6+Math.cos(i),cream,0xf16e4c)
  }
  for(let i=-2;i<=2;i++){
   const j=group(g,side*21,-2,i*6.2)
   j.rotation.y=-side*PI/2
   house(j,0,0,0,5.12,5.3+Math.cos(i*2.7)*2,i%2?cream:0xffcb78,0xee6941)
  }
  for(const end of [-1,1]){
   palm(g,side*15.7,-1.2,end*10.9,1.98)
   palm(g,side*9.4,-1.2,end*16.4,1.81)
   for(let i=0;i<5;i++)ball(g,0x64afa3,side*(16+i*7),-4,end*(36-i*1.81),7,11+i%3*3,8)
  }
 }
 for(const b of obstacles){
  const k=group(g,b.x,0,b.z),{w,d,h}=b
  const warm=b.x*b.z>0
  const paint=warm?0xff8143:0x179ca7
  shadow(scene,b.x,.022,b.z,w*1.8+1,d*1.7+1)
  if(b.kind==='crate'){
   box(k,teal,0,h/2,0,w,h,d,.06)
   for(const side of [-1,1]){
    const q=group(k);q.rotation.y=side<0?PI:0
    box(q,0x32baba,0,1.23,.677,1.345,2.11,.044)
    for(let j=0;j<6;j++)box(q,0x10999f,0,.32+j*.34,.703,1.31,.033,.017)
    box(q,cream,0,1.24,.728,.77,.77,.048).rotation.z=PI/4
    star(q,gold,0,1.25,.773,.34)
   }
   for(const s of [-1,1])for(const t of [-1,1])for(const y of [.14,2.28])
    box(k,gold,s*.714,y,t*.581,.218,.268,.244)
  }else if(b.kind==='shop'){
   box(k,warm?0xffb972:0x6ed8d0,0,h/2,0,w,h,d)
   box(k,cream,0,h,0,w+.2,.18,d+.2)
   box(k,paint,0,h+.21,0,w+.26,.26,d+.26)
   for(let j=0;j<4;j++){
    const face=group(k);face.rotation.y=j*PI/2
    const q=group(face,0,0,(j%2?w:d)/2)
    box(q,navy,0,1.44,.015,2.56,1.71,.06)
    box(q,0x258fad,0,1.47,.055,2.35,1.49,.04)
    for(const x of [-.44,.44])box(q,cream,x,1.47,.09,.08,1.58,.05)
    box(q,cream,0,.71,.12,2.76,.16,.27)
    for(let i=-4;i<=4;i++){
     const fabric=i%2?cream:paint
     box(q,fabric,i*.342,2.63,.32,.345,.11,.86).rotation.x=.32
     box(q,fabric,i*.342,2.4,.714,.345,.25,.085)
    }
    box(q,navy,0,3,.05,1.95,.43,.08)
    for(let i=-1;i<=1;i++)star(q,i?cream:gold,i*.47,3,.11,.159)
   }
  }else if(b.kind==='post'){
   box(k,cream,0,h/2,0,w,h,d)
   for(const y of [.21,3.42])box(k,teal,0,y,0,w+.09,.38,d+.1)
   box(k,gold,0,.52,0,w+.03,.12,d+.03)
  }else if(b.kind==='planter'){
   box(k,cream,0,h/2,0,w,h,d,.11)
   box(k,teal,0,.82,0,w+.02,.19,d+.01)
   for(let i=-2;i<=2;i++)ball(k,i%2?0x43b67c:0x8ad952,i*.46,1,0,.39,.27,.47)
  }else{
   box(k,b.kind==='barrier'?0xffb454:0xffb98e,0,h/2,0,w,h,d,.075)
   box(k,cream,0,h-.11,0,w+.035,.22,d+.035)
   box(k,paint,0,.21,0,w+.03,.3,d+.03)
   for(const s of [-1,1]){
    const q=group(k);q.rotation.y=s<0?PI:0
    for(let i=-1;i<=1;i++)box(q,cream,i*.43,h*.51,d/2+.01,.17,.55,.04).rotation.z=-.44
   }
  }
 }
 for(const s of [-1,1]){
  const arch=group(g,s*4.2,0,0)
  box(arch,cream,0,3.54,0,.94,.39,4.65)
  box(arch,teal,0,3.79,0,1.1,.21,4.85)
  for(let j=-3;j<=3;j++)box(arch,orange,0,3.98,j*.7,1.52,.16,.18)
 }
 for(const r of [1.98,2.13]){const ring=part(g,new T.TorusGeometry(r,.041,6,50),cream,0,.023,0);ring.rotation.x=PI/2}
 for(let i=0;i<8;i++){
  const q=group(g);q.rotation.y=i*PI/4
  box(q,i%2?teal:orange,0,.016,1.74,.125,.015,.34)
 }
 const light=group(g,8.5,0,-23.6)
 for(let i=0;i<5;i++)cyl(light,i%2?0xff5745:cream,0,i*2.1+1.05,0,1.88-i*.165,2.1,1.715-i*.165)
 cyl(light,navy,0,10.56,0,1.61,.25);cyl(light,0xffdb6b,0,11.29,0,1.02,1.31)
 cyl(light,0xf75a36,0,12.41,0,1.68,1.23,.048)
 for(let i=0;i<6;i++)cyl(light,navy,Math.cos(i*PI/3)*1.03,11.31,Math.sin(i*PI/3)*1.03,.063,1.37)
 for(let i=0;i<13;i++){
  const x=6.6*i-40,y=10+(i*13%7)*1.54
  for(let j=-1;j<=1;j++)ball(g,white,x+j*2.3,y,-40+Math.sin(i*4)*6,3,j?1.5:2.76,2)
 }
 for(const s of [-1,1]){
  const bunting=group(g,s*6.4,0,-10)
  tube(bunting,0x354463,[[-5.8,6.4,0],[0,4.59,0],[5.8,6.4,0]],.022)
  for(let i=-6;i<=6;i++){
   const x=i*.84,y=4.59+x*x*.054
   cyl(bunting,[0xff5947,0xffc623,0x1ed5c9,white][(i+6)%4],x,y-.365,0,.01,.74,.42,3).rotation.z=x*.104
  }
 }
 bake(g)
}
function twinPiers(scene){
 const g=group(scene)
 box(g,0x17bdd2,0,-1.65,0,170,.3,170)
 for(let i=0;i<105;i++){
  const x=i*37%70-35,z=i*19%41-20
  box(g,i%3?0x6ee7e9:0xfff8dd,x,-1.49,z,1+(i%5)*.47,.01,.12)
 }
 for(const sign of [-1,1]){
  const pier=group(g)
  pier.rotation.y=sign===1?0:PI
  box(pier,teal,0,-.89,27.5,32,1.7,11)
  for(let j=0;j<22;j++){
   box(pier,j%2?0xfad29a:0xf5c386,0,-.06,22.25+j*.5,32,.12,.486)
  }
  for(const z of [22,33]){
   box(pier,cream,0,.17,z,32,.34,.18)
   box(pier,teal,0,.37,z,32,.09,.22)
   for(let i=-4;i<=4;i++){
    box(pier,navy,i*3.94,-.55,z,.32,2.43,.35)
    box(pier,gold,i*3.94,.675,z,.39,.09,.4)
   }
  }
  for(const x of [-16,16]){
   box(pier,teal,x,.23,27.5,.15,.46,11)
   palm(pier,x*1.13,-1.5,26,2.15)
   palm(pier,x*1.26,-1.5,28,1.72)
   for(let j=0;j<4;j++)ball(pier,0x62b997,x*(1.3+.65*j),-6,36-j*9,9,12+j,10)
  }
  const town=group(pier,0,-1.6,42)
  town.rotation.y=PI
  for(let i=-4;i<=4;i++){
   house(town,i*5.5,0,-(i%2)*2,5.4,6.2+1.85*Math.cos(i*4),[0xffc484,0xffe6c6,0x73dfcc][(i+4)%3],i%2?0x22849e:0xff7451)
   const cloud=group(town,i*9,13+Math.cos(i)*3,-10)
   for(let j=-1;j<=1;j++)ball(cloud,white,j*2,0,0,3,j?1.55:2.7,2)
  }
  const tower=group(pier,12,-1.5,37)
  for(let j=0;j<5;j++)cyl(tower,j%2?orange:cream,0,1.2+j*2.4,0,1.9-.16*j,2.4,1.74-.16*j)
  cyl(tower,navy,0,12,0,1.63,.33);cyl(tower,gold,0,13,0,1.04,1.7)
  cyl(tower,orange,0,14.4,0,1.58,1.35,.05)
  for(const x of [-20,20]){
   const buoy=group(pier,x,-1.49,7)
   cyl(buoy,orange,0,.31,0,.79,.61,.6)
   cyl(buoy,cream,0,.84,0,.44,.68,.32);ball(buoy,gold,0,1.24,0,.3)
  }
 }
 for(const {x,z,w,d,h} of screens){
  const k=group(g,x,0,z),paint=x*z>0?0x0f98a7:0xff7841
  shadow(scene,x,.022,z,w+2,d+2)
  box(k,paint,0,h/2,0,w,h,d,.085)
  for(const side of [-1,1]){
   const face=group(k,0,0,side*d/2);face.rotation.y=side===1?0:PI
   for(let i=-3;i<=3;i++)box(face,cream,i*w/8,h/2,.018,.055,h-.27,.035)
   for(const y of [.2,h-.2])box(face,navy,0,y,.04,w,.16,.05)
   cyl(face,cream,0,h/2,.066,.64,.065).rotation.x=PI/2
   star(face,paint,0,h/2,.11,.54)
   star(face,gold,0,h/2,.17,.32)
  }
 }
 bake(g)
}
function lighting(scene){
 scene.add(new T.HemisphereLight(0xfff9ef,0xbcc8ef,1.93))
 const sun=new T.DirectionalLight(0xffefd4,2.05)
 sun.position.set(-5,9,4);scene.add(sun)
 const rim=new T.DirectionalLight(0x9beaff,1.19)
 rim.position.set(3,4,-6);scene.add(rim)
}
export function createArt(canvas){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'})
 renderer.autoClear=false
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(53,1,.045,125)
 scene.fog=new T.FogExp2(0xafe4ff,.0205)
 lighting(scene)
 const market=group(scene),piers=group(scene)
 stage(market)
 const front=new T.Scene(),view=new T.OrthographicCamera(-2,2,2,-2,.01,30)
 view.position.z=8;lighting(front)
 const bunny=hero(front,false),fox=hero(front,true)
 const platform=group(front)
 cyl(platform,teal,0,-.23,0,1.22,.25)
 cyl(platform,gold,0,-.109,0,1.235,.073)
 cyl(platform,cream,0,-.05,0,1.216,.085)
 bake(platform)
 shadow(platform,0,.003,0,1.96,1.16)
 const actor=group(scene)
 shadow(actor,0,.023,0,1.73,1)
 const zone=group(scene)
 const circle=new T.Mesh(new T.RingGeometry(zoneRadius-.13,zoneRadius,64),new T.MeshBasicMaterial({color:0xffb410,side:T.DoubleSide}))
 circle.rotation.x=-PI/2;circle.position.y=.069;zone.add(circle)
 const marker=group(zone,0,2.94,0)
 star(marker,gold,0,0,0,.43);star(marker,cream,0,0,.061,.25)
 bake(marker)
 const tracer=new T.Mesh(new T.CylinderGeometry(.018,.032,1,7),new T.MeshBasicMaterial({color:0xffe778,transparent:true}))
 scene.add(tracer)
 const label=new T.Vector3()
 const up=new T.Vector3(0,1,0),tip=new T.Vector3(),end=new T.Vector3()
 const fp=new T.Scene(),gunCam=new T.PerspectiveCamera(55,1,.01,6)
 lighting(fp)
 const guns=[false,true].map(f=>{
  const g=rifle(fp,f)
  ball(g,cream,-.365,-.098,-.05,.176,.166,.183)
  box(g,f?0x8256cd:aqua,-.24,-.245,-.157,.38,.24,.252,.07)
  return bake(g)
 })
 let w=0,h=0,mode='',side=0
 function resize(){
  w=innerWidth;h=innerHeight
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65,Math.sqrt(2200000/(w*h))))
  renderer.setSize(w,h,false)
  cam.aspect=gunCam.aspect=w/h;gunCam.updateProjectionMatrix()
 }
 resize()
 function draw(t,state){
  if(w!==innerWidth||h!==innerHeight)resize()
  const vw=state?.split?w/2:w,x0=state?.split?vw*state.i:0
  renderer.setViewport(x0,0,vw,h)
  renderer.setScissor(x0,0,vw,h);renderer.setScissorTest(!!state?.split)
  cam.aspect=gunCam.aspect=vw/h;gunCam.updateProjectionMatrix()
  const playing=!!state,kind=playing?'game':'menu',team=state?.i||0
  if(mode!==kind||side!==team){
   mode=kind;side=team
   for(const [i,m] of [bunny,fox].entries()){
    if(!playing)front.add(m)
    else if(i!==side)actor.add(m)
    else m.removeFromParent()
    m.visible=true;m.scale.setScalar(1);m.position.set(0,0,0);m.rotation.set(0,0,0)
   }
  }
  const sniper=!!state?.me.sniper
  if(sniper&&!piers.children.length)twinPiers(piers)
  piers.visible=sniper;market.visible=!sniper
  scene.fog.density=sniper?.007:.0205
  renderer.clear()
  zone.visible=!!state?.zone;tracer.visible=false;actor.visible=playing&&!state.conceal
  if(!playing){
   for(const m of [bunny,fox]){
    m.userData.idle.visible=true;m.userData.pivot.visible=false
    for(const leg of m.userData.legs){leg.rotation.x=0;leg.position.y=.24;leg.position.z=0}
   }
   cam.fov=43;cam.position.set(1,4.7,4.2);cam.lookAt(1,4.86,-13);cam.updateProjectionMatrix()
   renderer.render(scene,cam);renderer.clearDepth()
   const tall=w/h<.93,span=tall?Math.max(6.95,4.3*h/w):4.23
   view.left=-span*w/h/2;view.right=-view.left;view.top=span/2;view.bottom=-view.top;view.updateProjectionMatrix()
   const x=tall?0:span*w/h*.203,y=tall?span*.028:-1.45
   platform.position.set(x,y,0);platform.rotation.x=.14
   bunny.position.set(x-.2,y+.018,.02);bunny.rotation.y=-.32+.055*Math.sin(t*1.2)
   bunny.rotation.z=.023*Math.sin(t*2.1);bunny.scale.setScalar(1.095)
   fox.position.set(x+.85,y+.056,-.79);fox.rotation.y=.35;fox.scale.setScalar(.788);fox.rotation.z=-.08+.025*Math.cos(t*2)
   renderer.render(front,view);return
  }
  const {me,other,yaw,pitch,zoom,recoil,drop,fall,time}=state
  cam.position.set(me.x,eye,me.z)
  cam.rotation.set(pitch,-yaw,0,'YXZ')
  cam.fov=state.fov;cam.updateProjectionMatrix()
  if(zone.visible){
   zone.position.x=state.zone.x;marker.rotation.y=t*2;marker.position.y=2.91+.12*Math.sin(t*3)
   circle.material.color.setHex(me.inside&&other.inside?0xff6245:me.inside?0x33eecd:0xffbf28)
  }
  actor.position.set(-other.x,0,-other.z)
  const opponent=side?bunny:fox
  const {idle,pivot,weapon,flash,legs}=opponent.userData
  idle.visible=false;pivot.visible=true
  const shot=other.shot,frame=pose(other,time),{age,kick}=frame
  opponent.rotation.y=-frame.yaw
  opponent.rotation.z=fall*1.59;opponent.position.y=frame.bob
  opponent.visible=fall<.99
  for(const [i,leg] of legs.entries()){
   const step=frame.legs[i]
   leg.position.z=step.z;leg.rotation.x=step.rotation;leg.position.y=step.y
  }
  pivot.rotation.x=frame.tilt
  pivot.position.y=frame.shoulder
  weapon.position.z=frame.slide
  flash.visible=age<150
  flash.scale.setScalar(.42+kick*.85);flash.rotation.z=t*24
  if(age<165&&shot.range>1.8){
   flash.getWorldPosition(tip)
   end.set(-shot.x-Math.sin(shot.yaw)*shot.range,eye+Math.tan(shot.pitch)*shot.range,-shot.z+Math.cos(shot.yaw)*shot.range)
   tracer.position.lerpVectors(tip,end,.5);tracer.scale.y=tip.distanceTo(end)
   tracer.quaternion.setFromUnitVectors(up,end.sub(tip).normalize())
   tracer.material.opacity=.98-age/180;tracer.visible=true
  }
  renderer.render(scene,cam)
  if(zoom<.96){
   renderer.clearDepth()
   const gun=guns[side];guns[1-side].visible=false;gun.visible=true
   gun.scale.setScalar(.59)
   gun.position.set(Math.min(.36,.27*vw/h)-zoom*.16,-.334+.006*Math.sin(t*3)+.013*Math.sin(me.stride)*Math.min(1,me.speed/5)+recoil*.044-drop*.27-zoom*.24,-.875+recoil*.128)
   gun.rotation.set(.07+recoil*.13,-1.235,.06-drop*.62,'YXZ')
   renderer.render(fp,gunCam)
  }
  // Project separately for each viewport. Do not expose a hidden player through cover.
  if(state.conceal||sniper&&zoom<.95||!other.hp||wallDistance(me,bearing(me,other))<Math.hypot(me.x+other.x,me.z+other.z))return null
  label.set(-other.x,1.58,-other.z).project(cam)
  if(label.z< -1||label.z>1||Math.abs(label.x)>1||Math.abs(label.y)>1)return null
  if(zoom>.65&&Math.hypot(label.x*vw,label.y*h)>.94*Math.min(vw,h))return null
  label.set(-other.x,(side?2.82:2.33)+frame.bob,-other.z).project(cam)
  return {x:(1+label.x)*50,y:clamp((1-label.y)*50,16,99)}

 }
 return draw
}
