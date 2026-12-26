const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFile}=require('node:child_process'),run=require('node:util').promisify(execFile)
const windows=process.platform==='win32'
const labels={codex:['Codex'],claude:['Claude','Claude Code'],agy:['Antigravity','Antigravity IDE']}
async function detect(){
 const apps={}
 const roots=windows?[process.env.LOCALAPPDATA,path.join(process.env.LOCALAPPDATA,'Programs'),process.env.ProgramFiles,process.env['ProgramFiles(x86)']].filter(Boolean):['/Applications',path.join(os.homedir(),'Applications')]
 for(const [key,names] of Object.entries(labels)){
  const candidates=roots.flatMap(root=>names.map(name=>windows?path.join(root,name,name+'.exe'):path.join(root,name+'.app')))
  apps[key]=candidates.find(f=>fs.existsSync(f))||null
 }
 if(windows){
  try{
   const script="[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-AppxPackage | Where-Object { $_.Name -in @('OpenAI.Codex','Claude','Anthropic.Claude','Google.Antigravity') } | Select-Object Name,InstallLocation | ConvertTo-Json -Compress"
   const {stdout}=await run(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:12000})
   for(const app of [].concat(JSON.parse(stdout.trim()||'[]'))){
    const key=app.Name.includes('Codex')?'codex':app.Name.includes('Claude')?'claude':'agy'
    if(app.InstallLocation)apps[key]=app.InstallLocation
   }
  }catch{}
 }
 return apps
}
module.exports=detect
