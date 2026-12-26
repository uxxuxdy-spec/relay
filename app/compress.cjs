// Deterministic extractive compression. No model calls, no changes to source logs.
const {createHash}=require('node:crypto')
const limits={full:Infinity,balanced:16000,compact:6000}
const header=role=>role==='user'?'## Пользователь\n\n':'## Ассистент\n\n'
const format=rows=>rows.map(([role,text])=>header(role)+text).join('\n\n')
const gap='[…]'
const rules=[
 [13,/решили|решено|выбра[лн]|договорил|услови[ея]|обязател|требован|запрещ|не (?:трогай|меняй|менять|используй)|\b(?:decision|decided|must|never|constraint|requirement)\b/iu],
 [12,/остал[оа]|следующ|не готов|не работает|не удалось|блокир|исправ[ил]|готово|провер[ие]|тесты|\b(?:todo|pending|blocked|next step|fixed|tests?|passed|failed)\b/iu],
 [11,/ошибк|исключен|сбой|error\b|exception\b|\b(?:crash|failure|traceback|warning|E[A-Z]{3,})\b/iu],
 [6,/(?:[\w-]+[/\\]){2}|\.[a-z0-9]{1,6}\b|\b(?:git|npm|python|cargo|docker|node|pnpm|go test) /iu]
]
function* parts(text){
 // Keep fenced code intact. Split long prose or single-line logs at safe UTF-16 boundaries.
 let fence='',block=[],paragraph=''
 for(const line of text.split('\n')){
  const mark=line.match(/^\s{0,3}(\x60{3,}|~{3,})/)?.[1]
  if(fence){
   block.push(line)
   if(mark?.startsWith(fence)){yield block.join('\n');block=[];fence=''}
   continue
  }
  if(paragraph&&(mark||!line.trim()||paragraph.length+line.length>=540)){
   yield paragraph;paragraph=''
  }
  if(mark){fence=mark;block=[line];continue}
  if(!line.trim())continue
  let start=0
  while(line.length-start>720){
   let end=line.lastIndexOf(' ',start+680)
   if(end<start+360)end=start+680
   if(/[\uD800-\uDBFF]/.test(line[end-1]))end--
   yield line.slice(start,end)
   start=end
  }
  paragraph+=(paragraph?'\n':'')+line.slice(start)
 }
 if(paragraph)yield paragraph
 if(block.length)yield block.join('\n')
}
function extract(rows,budget,isExport){
 const last=isExport?-1:rows.findLastIndex(r=>r[0]==='user')
 const first=rows.findIndex(r=>r[0]==='user')
 const kept=new Map(),seen=new Set(),candidates=[]
 let free=budget
 const key=(role,text)=>role+'\0'+text.trim().replace(/\s+/g,' ')
 function whole(i){
  const [role,text]=rows[i]
  free-=header(role).length+text.length+2
  kept.set(i,{whole:text})
  seen.add(key(role,text))
 }
 // Preserve the last actual request verbatim, even when it exceeds the target.
 if(last>=0)whole(last)
 if(free>0){
  for(let i=rows.length-1;i>=Math.max(0,rows.length-4);i--){
   const [role,text]=rows[i]
   if(!kept.has(i)&&!isExport&&text.length<Math.min(free-30,budget*.22)&&!seen.has(key(role,text)))whole(i)
  }
 }
 if(free>0){
  for(let i=rows.length-1;i>=0;i--){
   if(kept.has(i))continue
   const [role,text]=rows[i]
   if(seen.has(key(role,text)))continue
   const fragments=text.length<540?[text]:Array.from(parts(text))
   for(let j=fragments.length-1;j>=0;j--){
    const value=fragments[j]
    if(value.length>free)continue
    const id=key(role,value)
    if(seen.has(id))continue
    seen.add(id)
    let score=(role==='user'?6:0)+6*(i+1)/rows.length
    if(i===first&&j===0)score+=42
    if(i===rows.length-1&&j===fragments.length-1)score+=48
    if(i>=rows.length-2)score+=6
    for(const [weight,re] of rules)if(re.test(value))score+=weight
    if(value.length>1500)score-=6
    candidates.push({i,j,value,score,total:fragments.length})
   }
  }
  candidates.sort((a,b)=>b.score-a.score||b.i-a.i||b.j-a.j)
  for(const candidate of candidates){
   const {i,value}=candidate
   const cost=value.length+7+(kept.has(i)?0:header(rows[i][0]).length+9)
   if(cost>free)continue
   free-=cost
   if(!kept.has(i))kept.set(i,{pieces:[]})
   kept.get(i).pieces.push(candidate)
  }
 }
 const result=[]
 for(const [i,obj] of [...kept].sort(([a],[b])=>a-b)){
  const role=rows[i][0]
  if(obj.whole!==undefined){result.push([role,obj.whole]);continue}
  const pieces=obj.pieces.sort((a,b)=>a.j-b.j)
  const strings=[]
  let next=0
  for(const part of pieces){
   if(part.j>next)strings.push(gap)
   strings.push(part.value)
   next=part.j+1
  }
  if(next<pieces[0].total)strings.push(gap)
  result.push([role,strings.join('\n\n')])
 }
 // A document consisting entirely of an oversized code fence must not become empty.
 return result.length?result:rows
}
function prepare(input,mode='full',isExport=false){
 if(!Object.hasOwn(limits,mode))throw Error('Неизвестный режим сжатия')
 const full=format(input),limit=limits[mode]
 let rows=input,body=full
 if(full.length>limit){
  const selected=extract(input,limit,isExport),short=format(selected)
  if(short.length<full.length){rows=selected;body=short}
 }
 const stats={mode,before:full.length,after:body.length,original:input.length,selected:rows.length,changed:body!==full,over:body.length>limit}
 const digest=createHash('sha256').update(mode).update(body).digest('hex')
 return {rows,stats,digest}
}
module.exports={format,prepare}
