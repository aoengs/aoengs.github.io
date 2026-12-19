export function challenge(root,game,i,submit){
 let card=root.querySelector('.quiz')
 const q=game.quiz
 if(!q){card?.remove();return}
 const mine=q.n===i
 if(!card){
  card=document.createElement('div')
  card.className='quiz'+(mine?'':' waiting')
  const title=mine?'头部锁定 · 答对才开火':'被锁定了 · 等待对方答题'
  card.innerHTML='<div class="quizTitle"><span>✦ '+title+'</span><b></b></div><div class="quizTime"><i></i></div>'
  if(mine){
   const task=document.createElement('strong')
   task.textContent=q.text;card.append(task)
   const row=document.createElement('div')
   row.className='answers'
   for(const [j,value] of q.choices.entries()){
    const b=document.createElement('button')
    b.innerHTML='<small>'+(j+1)+'</small>'+value
    b.disabled=!submit
    if(submit)b.onclick=()=>submit(q.id,j)
    row.append(b)
   }
   card.append(row)
   const tip=document.createElement('div')
   tip.className='quizTip'
   tip.textContent=submit?'答错或超时，对方会逃脱':'请在手机手柄上选择'
   card.append(tip)
  }
  root.append(card)
 }
 card.querySelector('b').textContent=Math.ceil(q.remaining/1000)+' 秒'
 card.querySelector('i').style.transform='scaleX('+q.remaining/(game.seconds*1000)+')'
 card.classList.toggle('urgent',q.remaining<2000)
}
export function hint(game,i){
 const p=game.players[i],f=game.feedback
 if(game.mode!=='sniper'||game.phase!=='live')return ''
 if(f&&game.time<f.until)return f.n!==i?'已逃脱 · 快转移！':(f.timeout?'时间到':'答错了')+' · '+f.correction
 return p.zoom?'8×  瞄准头部按开火':'开镜找人 · 瞄头开火'
}
