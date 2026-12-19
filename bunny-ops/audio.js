let ctx
export let muted=localStorage.bunnyMute==='1'
export function toggle(){muted=!muted;localStorage.bunnyMute=muted?'1':'0';sound('click')}
export function unlock(){
 if(muted)return
 try{ctx??=new (window.AudioContext||window.webkitAudioContext)()
 if(ctx.state==='suspended')ctx.resume().catch(()=>{})}catch{}
}
function tone(from,to,duration,volume,delay=0,type='sine'){
 const osc=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime+delay
 osc.type=type;osc.frequency.setValueAtTime(from,t);osc.frequency.exponentialRampToValueAtTime(to,t+duration)
 gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(volume,t+.007)
 gain.gain.exponentialRampToValueAtTime(.001,t+duration)
 osc.connect(gain);gain.connect(ctx.destination);osc.start(t);osc.stop(t+duration)
}
export function sound(id){
 if(muted||!ctx)return
 if(id==='pop'||id==='other'){
  const vol=id==='pop'?.27:.095
  tone(266,35,.29,vol,0,'triangle');tone(915,125,.085,vol*.49,0,'sawtooth')
  tone(340,125,.14,vol*.48,.13,'square')
 }else if(id==='hit'||id==='win'){
  const notes=id==='hit'?[704,1056]:[523,659,784,1046,1318]
  notes.forEach((n,i)=>tone(n,n*1.01,.33,.128,i*.085))
 }else if(id==='lose'){tone(390,235,.45,.14);tone(310,165,.52,.14,.21)}
 else if(id==='reload'){tone(480,120,.07,.07,0,'square');tone(320,790,.11,.055,.23,'triangle')}
 else if(id==='go')tone(626,1109,.26,.13)
 else if(id==='tick')tone(526,475,.11,.11)
 else tone(517,780,.095,.075)
}
