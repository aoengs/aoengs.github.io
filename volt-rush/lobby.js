// Sparks are drawn independently of the scannable QR image.
export function lobbyParticles(canvas) {
  const ctx=canvas.getContext('2d'), reduce=matchMedia('(prefers-reduced-motion: reduce)')
  const particles=Array.from({length:126},(_,i)=>({
    s:i%2===0?1:-1, x:Math.random()*.44,
    y:Math.random(), n:Math.random(), speed:.018+Math.random()*.065
  }))
  let last=0, t=0
  function draw(ms){
    requestAnimationFrame(draw)
    if(document.hidden || canvas.parentElement.hidden || reduce.matches || ms-last<30)return
    t+=Math.min(.05,(ms-last)/1000)
    last=ms
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(w!==canvas.width||h!==canvas.height){ canvas.width=w;canvas.height=h }
    ctx.clearRect(0,0,w,h)
    for (const p of particles) {
      const life=(p.y+t*p.speed)%1
      const y=h*(1-life), x=(p.s>0?1-p.x:p.x)*w+p.s*Math.sin(life*6+p.n*55)*45
      const a=Math.sin(life*3.14)*(.52+.45*Math.sin(11*p.n+t*(1+3*p.n)))
      if(a<.09) continue
      const r=(p.n**4*8+1.4)*Math.min(1.6,h/800)
      ctx.save()
      ctx.translate(x,y)
      ctx.rotate(p.s*(-.48-p.n*.44))
      ctx.globalAlpha=a
      ctx.shadowColor=p.s>0?'#ff401a':'#0bbcff'
      ctx.shadowBlur=r*1.45
      ctx.fillStyle=p.s>0?'#ff9955':'#6ee6ff'
      ctx.beginPath()
      ctx.moveTo(0,-r);ctx.lineTo(1.4,0);ctx.lineTo(-.5,r);ctx.lineTo(-1,.5)
      ctx.fill()
      ctx.restore()
    }
  }
  requestAnimationFrame(draw)
}
