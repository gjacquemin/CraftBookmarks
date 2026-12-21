import {credentials,get,list,extract,search,unique} from './core.js'
const db=chrome.storage.local
async function mirror(rows){
 const api=chrome.bookmarks
 if(!api)throw Error('Autorisez l’accès aux favoris dans les réglages.')
 const {owned=[]}=await db.get('owned')
 const nodes=new Map()
 function scan(n){nodes.set(n.id,n);n.children?.forEach(scan)}
 const [tree]=await api.getTree()
 scan(tree)
 const bar=tree.children.find(n=>n.folderType==='bookmarks-bar')||tree.children.find(n=>n.id==='1')
 if(!bar)throw Error('Barre des favoris introuvable.')
 const old=new Map(owned.map(x=>[x.key,x])),keep=new Map()
 function same(a,b){return a&&b&&a.parentId===b.parentId&&a.url===b.url&&a.title===b.title}
 async function ensure(key,parentId,title,url){
  if(keep.has(key))return keep.get(key).id
  const prev=old.get(key),node=nodes.get(prev?.id)
  let result
  if(same(prev,node)&&node.parentId===parentId){
   result=node.title===title?node:await api.update(node.id,{title})
  }else result=await api.create({parentId,title,...(url?{url}:{})})
  const entry={key,id:result.id,title:result.title,parentId,url:result.url}
  keep.set(key,entry)
  return entry.id
 }
 try{
  const root=await ensure('root',bar.id,'Craft')
  for(const r of rows){
   let parent=root
   for(let i=1;i<=r.path.length;i++)
    parent=await ensure(JSON.stringify(r.path.slice(0,i)),parent,r.path[i-1])
   await ensure(JSON.stringify([r.path,r.url]),parent,r.title,r.url)
  }
  for(const x of [...owned].reverse()){
   if(keep.get(x.key)?.id===x.id||!same(x,nodes.get(x.id)))continue
   const [now]=await api.get(x.id)
   if(same(x,now)&&(x.url||!(await api.getChildren(x.id)).length))await api.remove(x.id)
  }
 }finally{
  await db.set({owned:[...keep.values(),...owned.filter(x=>!keep.has(x.key)&&nodes.has(x.id)&&!nodes.get(x.id).url&&nodes.get(x.id).children?.length)]})
 }
}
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
  if(msg.type==='reset'){await db.remove(['config','rows','docs','time','problem']);await chrome.action.setBadgeText({text:''});return {}}
  if(msg.type==='list')return {docs:await list(credentials(msg))}
  const {config,docs:old=[],rows:before=[]}=await db.get(['config','docs','rows'])
  const c=msg.type==='save'?{...credentials(msg),ids:msg.ids,native:msg.native}:config
  if(!c)return {}
  const docs=await list(c),rows=[]
  const selected=docs.filter(d=>c.ids===null||c.ids.includes(d.id))
  if(c.ids!==null&&selected.length!==c.ids.length)throw Error('Document indisponible. Rechargez la liste et validez la sélection.')
  if(!selected.length)throw Error('Aucun document accessible.')
  const prior=new Map(config?.base===c.base?before.map(r=>[r.url,r.date]):[])
  let i=0
  for(const d of selected){
   if(msg.type==='auto'&&d.modified&&old.some(x=>x.indexed&&JSON.stringify({...x,indexed:undefined})===JSON.stringify(d))){
    rows.push(...before.filter(r=>r.doc===d.id))
   }else{
    if(i++>0)await new Promise(resolve=>setTimeout(resolve,680))
    const b=await get(c,'/blocks?id='+encodeURIComponent(d.id)+'&maxDepth=-1&fetchMetadata=true')
    for(const r of extract(b,d)){r.date=prior.get(r.url)||r.date||Date.now();rows.push(r)}
   }
   d.indexed=true
  }
  rows.sort((a,b)=>b.date-a.date)
  if(c.native)await mirror(rows)
  await db.set({config:c,docs,rows,time:Date.now(),problem:''})
  await chrome.action.setBadgeText({text:''})
  return {count:unique(rows).length}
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
