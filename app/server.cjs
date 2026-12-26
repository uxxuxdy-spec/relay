const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),crypto=require('node:crypto'),core=require('./core.cjs')
const key=crypto.randomBytes(32).toString('hex'),data=path.join(os.homedir(),'.relay-desktop'),log=path.join(data,'history.json')
let state,busy=false,last=Date.now(),origin,history=[]
try{history=JSON.parse(fs.readFileSync(log,'utf8'))}catch{}
const {deliver,tracker}=require('./delivery.cjs')
function persist(){
 try{
 fs.mkdirSync(data,{mode:0o700,recursive:true})
 fs.writeFileSync(log,JSON.stringify(history.map(({reply,error,...i})=>({...i,error:!!error}))),{mode:0o600})
 }catch{}
}
const checked=new Map()
function reconcile(){
 for(const item of history){
 if(item.to!=='codex'||!(item.error||['queued','sending','delivered'].includes(item.status)))continue
 const id=path.basename(path.dirname(item.dir)),uid=path.basename(item.dir)
 const t=state.list.find(x=>x.k==='codex'&&x.id===id)
 if(!t?.f)continue
 if(!checked.has(uid))checked.set(uid,tracker(t.f,uid,Math.max(0,(fs.statSync(t.f,{throwIfNoEntry:false})?.size||0)-4194304)))
 const event=checked.get(uid)()
 if(event){Object.assign(item,{error:false},event);persist()}
 }
}
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
 res.setHeader('X-Content-Type-Options','nosniff')
 const end=(v,status=200,type='application/json')=>{res.writeHead(status,{'Content-Type':type});res.end(type==='application/json'?JSON.stringify(v):v)}
 if('http://'+req.headers.host!==origin)return end({},403)
 try{
 if(req.method==='GET'){
 const f=req.url==='/'?'index.html':req.url.slice(1)
 if(!/^(index\.html|ui\.js|style\.css|assets\/[\w-]+\.(svg|woff2))$/.test(f))return end({},404)
 return end(fs.readFileSync(path.join(__dirname,f)),200,{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.woff2':'font/woff2','.svg':'image/svg+xml'}[path.extname(f)])
 }
 if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-relay']!==key)return end({},403)
 last=Date.now()
 if(req.url==='/ping')return end({})
 let chunks=[],size=0
 for await(const b of req){if((size+=b.length)>48*1024*1024)throw Error('Слишком много данных');chunks.push(b)}
 const q=JSON.parse(Buffer.concat(chunks).toString())
 if(req.url==='/apps')return end(await require('./detect.cjs')())
 if(req.url==='/history'){if(!busy&&state)reconcile();return end(history)}
 if(req.url==='/list'){
 state=core.index();reconcile()
 return end({...state,list:state.list.map(({f,...s})=>s),history})
 }
 const s=q.exportText?{k:q.k,id:'export',title:q.filename}:state.list.find(x=>x.key===q.from),t=state.list.find(x=>x.key===q.to)
 if(!s)throw Error('Выберите источник')
 const raw=q.exportText?[['user',q.exportText]]:core.transcript(s)
 const {rows,stats,digest}=require('./compress.cjs').prepare(raw,q.mode,!!q.exportText)
 if(req.url==='/preview')return end({rows,stats,digest})
 if(q.digest&&q.digest!==digest)throw Error('После предпросмотра история изменилась. Откройте предпросмотр ещё раз.')
 if(req.url!=='/send'||busy)throw Error('Дождитесь завершения переноса')
 busy=true
 try{
 const b=core.pack(s,t,rows,q.files,q.note.slice(0,2000),stats)
 let item={time:Date.now(),from:s.k,to:t.k,title:t.title,dir:b.dir,count:rows.length,stats}
 item.status='sending'
 history=[item,...history].slice(0,40)
 const update=event=>{Object.assign(item,event);persist()}
 persist()
 end(item)
 deliver(t,b,state.bins[t.k],core.send,update).then(update,e=>update({status:'error',error:e.message})).finally(()=>{busy=false;last=Date.now()})
 return
 }catch(e){busy=false;throw e}
 }catch(e){end({error:e.message},400)}
})
server.listen(0,'127.0.0.1',()=>{
 origin='http://127.0.0.1:'+server.address().port
 let url=origin+'/#'+key
 console.log(url)
 if(process.argv.includes('--desktop')){
  process.stdin.resume()
  process.stdin.on('end',()=>{server.close();if(!busy)process.exit()})
 }
})
if(!process.argv.includes('--desktop'))setInterval(()=>{if(!busy&&Date.now()-last>180000)process.exit()},30000).unref()
