const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {tracker,deliver}=require('../app/delivery.cjs')
const {pack}=require('../app/core.cjs')
function fixture(ctx){
 const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'relay-'))
 ctx.after(()=>fs.rmSync(cwd,{recursive:true,force:true}))
 const t={cwd,id:'12345678-1234-1234-1234-123456789012',k:'codex',f:path.join(cwd,'test.jsonl')}
 fs.writeFileSync(t.f,'')
 const b=pack({k:'claude',id:'source'},t,[['user','Привет']],[],'')
 return {t,b,add:(payload)=>fs.appendFileSync(t.f,JSON.stringify({payload})+'\n')}
}
test('short history travels in the prompt',ctx=>{
 const {b}=fixture(ctx)
 assert.match(b.prompt,/Привет/)
})
test('receipt belongs to the correct user message and turn',ctx=>{
 const {t,b,add}=fixture(ctx),check=tracker(t.f,b.uid)
 add({type:'task_started',turn_id:'t'})
 add({type:'custom_tool_call',input:b.uid})
 assert.equal(check(),undefined)
 add({type:'message',role:'user',content:[{text:b.prompt}]})
 assert.equal(check().status,'delivered')
 add({type:'task_complete',turn_id:'other'})
 assert.equal(check().status,'delivered')
 add({type:'task_complete',turn_id:'t',last_agent_message:'Готово'})
 assert.deepEqual(check(),{status:'done',reply:'Готово'})
})
test('writer conflict never queues a duplicate if the turn is present',async ctx=>{
 const {t,b,add}=fixture(ctx)
 const r=await deliver(t,b,'missing',async()=>{
 add({type:'function_call_output',name:'send_message_to_thread',output:b.prompt})
 add({type:'task_complete',last_agent_message:'OK'})
 throw Error('already has an active writer')
 },()=>{})
 assert.equal(r.reply,'OK')
})
test('other failures do not trigger queue',async ctx=>{
 const {t,b}=fixture(ctx)
 await assert.rejects(deliver(t,b,'missing',async()=>{throw Error('offline')},()=>{}),/offline/)
})
