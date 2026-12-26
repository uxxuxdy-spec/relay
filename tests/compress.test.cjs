const test=require('node:test'),assert=require('node:assert/strict')
const {prepare,format}=require('../app/compress.cjs')
const {pack}=require('../app/core.cjs')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
function sample(){
 return [['user','Собрать локальный редактор.'],
  ['assistant','Решили использовать SQLite, не менять формат базы.'],
  ...Array.from({length:300},(_,i)=>['assistant','Этап '+i+' '+('ожидание '.repeat(24))]),
  ['assistant','Ошибка EACCES в src/config.js. Осталось проверить доступ.'],
  ['user','Исправь только путь к конфигу.'],['assistant','Проверю.']]
}
test('small transcripts and full mode are byte-identical',()=>{
 for(const mode of ['balanced','compact','full']){
  const rows=[['user','тест 🚀'],['assistant','ok']]
  assert.deepEqual(prepare(rows,mode).rows,rows)
 }
 assert.deepEqual(prepare(sample(),'full').rows,sample())
 assert.throws(()=>prepare(sample(),'invalid'))
})
test('chronology, goal, decision, error and last request survive both budgets',()=>{
 for(const [mode,budget] of [['balanced',16000],['compact',6000]]){
  const input=sample(),result=prepare(input,mode),text=format(result.rows)
  assert.ok(result.stats.changed&&text.length<=budget)
  assert.equal(result.stats.before,format(input).length)
  assert.equal(result.stats.after,text.length)
  assert.match(text,/редактор[\s\S]+SQLite[\s\S]+EACCES[\s\S]+Исправь только путь[\s\S]+Проверю/)
  assert.equal(result.digest,prepare(input,mode).digest)
  input.push(['user','Новое требование'])
  assert.notEqual(result.digest,prepare(input,mode).digest)
 }
})
test('repeated logs collapse and fenced code is never cut in half',()=>{
 const rows=sample()
 rows.splice(3,0,...Array(80).fill(['assistant','Повтор строки лога']))
 rows.splice(4,0,['assistant','Решено оставить API.\n~~~js\n'+('return 0;\n'.repeat(1200))+'~~~\nОсталось обновить README.'])
 const text=format(prepare(rows,'compact').rows)
 assert.ok((text.match(/Повтор строки лога/g)||[]).length<=1)
 assert.ok(!text.includes('~~~'))
 assert.match(text,/оставить API/)
})
test('oversized real user request stays intact, exported document is excerpted',()=>{
 const msg='Начало\n'+('🚀 абзац текста '.repeat(1400))+'\nПоследняя запись'
 const input=[['user',msg]]
 const actual=prepare(input,'compact')
 assert.equal(actual.rows[0][1],msg)
 assert.ok(actual.stats.over)
 const exported=prepare(input,'compact',true)
 const text=format(exported.rows)
 assert.ok(text.length<=6000&&text.isWellFormed())
 assert.match(text,/Начало[\s\S]*Последняя запись/)
})
test('outgoing prompt and context file use the exact preview',ctx=>{
 const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'relay-'))
 ctx.after(()=>fs.rmSync(cwd,{recursive:true,force:true}))
 const t={cwd,id:'12345678-1234-1234-1234-123456789012',k:'codex'}
 const {rows,stats}=prepare(sample(),'compact')
 const b=pack({k:'claude',id:'s'},t,rows,[],'',stats)
 assert.equal(fs.readFileSync(path.join(b.dir,'context.md'),'utf8'),'# claude · s\n\n'+format(rows))
 assert.ok(b.prompt.includes(format(rows)))
 assert.match(b.prompt,/История сокращена/)
 assert.doesNotMatch(b.prompt,/Вся переписка/)
})
