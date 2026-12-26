const fs=require('node:fs'),path=require('node:path'),{execFile}=require('node:child_process'),run=require('node:util').promisify(execFile)
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
function tracker(file,uid,start=0){
 let offset=start,partial='',active=false,turn='',answer='',stamp=''
 return function read(){
  try{
   const st=fs.statSync(file)
   if(st.size<offset){offset=0;partial=''}
   if(offset===st.size||stamp===st.size+'-'+st.mtimeMs)return
   const fd=fs.openSync(file,'r')
   try{
    while(offset<st.size){
     const chunk=Buffer.alloc(Math.min(st.size-offset,262144))
     const n=fs.readSync(fd,chunk,0,chunk.length,offset)
     if(!n)break
     offset+=n
     const lines=(partial+chunk.subarray(0,n).toString('latin1')).split('\n')
     partial=lines.pop()
     for(const line of lines){
      if(!active&&!line.includes(uid)&&!line.includes('task_started'))continue
      let x
      try{x=JSON.parse(Buffer.from(line,'latin1').toString('utf8')).payload}catch{continue}
      if(!x)continue
      if(x.type==='task_started'){turn=x.turn_id;active=false;answer=''}
      if(line.includes(uid)&&((x.type==='message'&&x.role==='user')||x.type==='user_message'||(x.type==='function_call_output'&&x.name==='send_message_to_thread')))active=true
      if(!active)continue
      if(x.type==='message'&&x.role==='assistant'&&x.phase==='final_answer')answer=x.content?.map(b=>b.text||'').join('\n')
      if(x.type==='task_complete'&&(!turn||x.turn_id===turn))return {status:'done',reply:x.last_agent_message||answer||'Ход завершён. Проверьте ответ в Codex.'}
      if(x.type==='turn_aborted')return {status:'error',error:'Ход прерван в Codex.'}
     }
    }
   }finally{fs.closeSync(fd)}
   stamp=st.size+'-'+st.mtimeMs
   if(active)return {status:'delivered'}
  }catch{}
 }
}
async function deliver(t,b,bin,send,update){
 const check=t.k==='codex'&&t.f?tracker(t.f,b.uid,fs.statSync(t.f,{throwIfNoEntry:false})?.size||0):null
 try{return {status:'done',reply:await send(t,b,bin)}}catch(e){
  if(t.k!=='codex'||!/already has an active writer/i.test(e.message))throw e
 }
 let event=check?.()
 if(!event){
  try{await run(bin,['queue','--thread',t.id,'--message',b.prompt,'--resume'],{cwd:t.cwd,windowsHide:true,timeout:30000})}
  catch(e){throw Error('Чат открыт в Codex. Подтверждения от codex queue нет. Проверьте очередь чата и версию CLI. '+(e.stderr||'').slice(-260))}
  event={status:'queued'}
 }
 for(let i=0;i<180;i++){
  if(event){if(['done','error'].includes(event.status))return event;update(event)}
  await sleep(i<15?600:3000)
  event=check?.()
 }
 return event||{}
}
module.exports={deliver,tracker}
