import {mirror,documentRows} from './sync.js'
import {credentials,get,list,extract,search,unique} from './core.js'
const db=chrome.storage.local
async function schedule(){
 if(!await chrome.alarms.get('refresh'))await chrome.alarms.create('refresh',{periodInMinutes:5})
}
chrome.runtime.onInstalled.addListener(({reason})=>{if(reason==='install')chrome.runtime.openOptionsPage();schedule()})
chrome.runtime.onStartup.addListener(schedule)
let busy=false
async function handle(msg){
 if(busy)throw Error('Actualisation déjà en cours.')
 busy=true
 try{
  if(msg.type==='reset'){await db.remove(['config','rows','docs','time','problem','owned','initialBackup','lastBackup']);await chrome.action.setBadgeText({text:''});return {}}
  if(msg.type==='list')return {docs:await list(credentials(msg))}
  const {config,docs:old=[],rows:before=[]}=await db.get(['config','docs','rows'])
  const c=msg.type==='save'?{...credentials(msg),ids:msg.ids,native:msg.native,stars:msg.stars||[]}:config
  if(!c)return {}
  const trashed=new Set()
  const docs=await list(c,c.ids,trashed),rows=[]
  const selected=docs.filter(d=>c.ids===null||c.ids.includes(d.id))
  if(msg.type==='save'&&c.ids!==null&&selected.length!==c.ids.length)throw Error('Document indisponible. Rechargez la liste et validez la sélection.')
  if(!selected.length){
   // Only clear a previously populated index when all source IDs are confirmed in Trash.
   const previous=new Set([...old.filter(d=>d.indexed).map(d=>d.id),...before.map(r=>r.doc)])
   if(!previous.size&&msg.type!=='save'&&trashed.size&&
      (c.ids===null||c.ids.every(id=>trashed.has(id)))){
    await db.set({docs,problem:'',time:Date.now()})
    await chrome.action.setBadgeText({text:''})
    return {count:0}
   }
   if(msg.type==='save'||!previous.size||![...previous].every(id=>trashed.has(id)))
    throw Error('Aucun document accessible.')
  }
  const prior=new Map(config?.base===c.base?before.map(r=>[r.url,r.date]):[])
  let i=0
  for(const d of selected){
   if(msg.type==='auto'&&d.modified&&old.some(x=>x.indexed&&x.id===d.id&&x.modified===d.modified&&x.title===d.title&&x.source===d.source&&JSON.stringify(x.dirs)===JSON.stringify(d.dirs))){
    rows.push(...before.filter(r=>r.doc===d.id))
   }else{
    if(i++>0)await new Promise(resolve=>setTimeout(resolve,680))
    const b=await get(c,'/blocks?id='+encodeURIComponent(d.id)+'&maxDepth=-1&fetchMetadata=true','Document « '+d.title+' »')
    for(const r of extract(b,d)){r.date=prior.get(r.url)||r.date||Date.now();rows.push(r)}
   }
   d.indexed=true
  }
  rows.sort((a,b)=>b.date-a.date)
  if(c.native){
   if(msg.type!=='save' && old.some(d=>d.indexed&&d.dirs?.length) &&
      !selected.some(d=>d.dirs.length) && docs.foldersUnavailable)
    throw Error('Accès aux dossiers perdu. Vérifiez la connexion Craft avant de valider la sélection.')
   await mirror(documentRows(rows,selected,c.stars))
   await db.remove('owned')
  }
  await db.set({config:c,docs,rows,time:Date.now(),problem:''})
  await chrome.action.setBadgeText({text:''})
  return {count:unique(rows).length,folders:selected.some(d=>d.dirs.length)}
 }catch(e){
  if(['auto','sync'].includes(msg.type)){
   await db.set({problem:e.message});await chrome.action.setBadgeText({text:'!'})
  }
  throw e
 }finally{busy=false}
}
chrome.alarms.onAlarm.addListener(a=>{if(a.name==='refresh')handle({type:'auto'}).catch(()=>{})})
chrome.runtime.onMessage.addListener((msg,s,send)=>{
 handle(msg).then(send,e=>send({error:e.message}));return true
})
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
async function matches(q){return unique(search((await db.get('rows')).rows||[],q))}
chrome.omnibox.onInputChanged.addListener((q,suggest)=>{
 matches(q).then(a=>{
  chrome.omnibox.setDefaultSuggestion({description:a.length?'Ouvrir '+escape(a[0].title):'Aucun lien · Ouvrir les réglages'})
  suggest(a.slice(1,7).map(r=>({content:r.url,description:escape(r.title)+' <dim>'+escape(r.path.join(' › '))+'</dim> <url>'+escape(new URL(r.url).hostname)+'</url>'})))
 })
})
chrome.omnibox.onInputEntered.addListener(async(q,mode)=>{
 const a=await matches(q),url=(a.find(r=>r.url===q)||a[0])?.url
 if(!url)return chrome.runtime.openOptionsPage()
 if(mode==='currentTab')chrome.tabs.update({url})
 else chrome.tabs.create({url,active:mode!=='newBackgroundTab'})
})
