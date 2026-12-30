import {starFlag} from './favorites.js'
export function credentials({base,key=''}){
 const raw=base.replace(/[\u200B-\u200D\u2060\uFEFF]/g,'').trim()
   .replace(/^["'`<“«]|["'`>”»]$/g,'').trim()
   .replace(/^connect\.craft\.do\//i,'https://connect.craft.do/')
 let url
 try{url=new URL(raw)}catch{throw Error('Adresse illisible. Copiez l’URL depuis les réglages API de Craft.')}
 if(url.origin!=='https://connect.craft.do'||url.username||url.password)
   throw Error('L’adresse doit utiliser le domaine https://connect.craft.do.')
 if(url.search)throw Error('Retirez les paramètres après le point d’interrogation. La clé API se saisit séparément.')
 const path=url.pathname.replace(/\/+$/,'')
 if(!path.endsWith('/api/v1'))throw Error('La fin de l’adresse doit être /api/v1.')
 if(!/^\/links?\/[^/]+\/api\/v1$/.test(path)||/%20/i.test(path))
   throw Error('Chemin non reconnu. Formats acceptés : /link/…/api/v1 et /links/…/api/v1.')
 return {base:url.origin+path,key:key.trim().replace(/^Bearer\s+/i,'')}
}
const transient = new Set([408,429,500,502,503,504])
const errors = {
  401:'Clé API absente ou incorrecte.',
  403:'Accès refusé par Craft.',
  404:'Connexion ou document introuvable.',
  429:'Limite Craft atteinte. Réessayez dans quelques minutes.'
}

function waitTime(header, attempt) {
  const minimum = 1000 * (3 ** attempt) + Math.floor(Math.random()*500)
  if (!header) return minimum
  const ms = /^\d+$/.test(header) ? Number(header)*1000 : Date.parse(header)-Date.now()
  return Number.isNaN(ms) ? minimum : Math.max(ms,minimum)
}

export async function get(c,path,context='Lecture de Craft') {
  const headers={Accept:'application/json',...(c.key?{Authorization:'Bearer '+c.key}:{})}
  let request=path
  for(let attempt=0;attempt<3;attempt++){
    let response,reason
    try {
      response=await fetch(c.base+request,{
        headers, credentials:'omit', cache:'no-store', redirect:'error',
        signal:AbortSignal.timeout(22000)
      })
      if(response.ok)return await response.json()
      reason=errors[response.status] || 'Erreur Craft '+response.status+'.'
      await response.body?.cancel().catch(()=>{})
    } catch(e) {
      reason=e.name==='TimeoutError'?'Délai de réponse dépassé.':
        response?.ok?'Réponse Craft illisible.':'Craft est inaccessible.'
    }
    const status=response?.status
    const delay=waitTime(response?.headers?.get('Retry-After'),attempt)
    // A long wait may outlive the extension worker. Leave it to the next sync.
    if(attempt===2 || delay>20000 || (status && !response.ok && !transient.has(status))){
      const suffix=attempt?' ('+(attempt+1)+' tentatives)':''
      throw Object.assign(Error(context+suffix+' — '+reason),{status,attempts:attempt+1})
    }
    // Block metadata supplies dates only. Keep the entire page hierarchy.
    if([502,503,504].includes(status) && path.startsWith('/blocks?'))
      request=path.replace('&fetchMetadata=true','&fetchMetadata=false')
    await new Promise(resolve=>setTimeout(resolve,delay))
  }
}
function plain(t){return String(t||'').replace(/<[^>]+>/g,'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/^\s*#+\s*|\*\*/g,'').trim()}
function documentId(d){
 const id=d.id||d.documentId||d.rootBlockId
 if(!id)throw Error('Identifiant de document manquant.')
 return id
}
function trashLocation(value){
 return ['trash','corbeille'].includes(String(value?.id||value?.type||value||'').trim().toLowerCase())
}
function markedDeleted(d){
 const path=d.folderPath||d.metadata?.folderPath
 const first=Array.isArray(path)?path[0]:typeof path==='string'?path.split('/').find(Boolean):null
 if(trashLocation(first?.name||first))return true
 return [d,d.metadata].some(m=>m && (
   m.isTrashed===true||m.isInTrash===true||m.isDeleted===true||
   trashLocation(m.location)||trashLocation(m.folderId)||trashLocation(m.folder?.id)
 ))
}

export async function list(c, ids=null, trashed=new Set()){
 const data=await get(c,'/documents?fetchMetadata=true','Liste des documents')
 if(!Array.isArray(data.items)||data.nextCursor||data.hasMore)throw Error('Liste de documents incomplète.')
 let tree
 try {tree=await get(c,'/folders','Arborescence des dossiers')}
 catch(e){
   // A selected-documents connection does not support location filters.
   if(![400,403,404,405].includes(e.status))throw e
 }
 function items(result){
   if(!Array.isArray(result.items)||result.nextCursor||result.hasMore)
     throw Error('Arborescence Craft incomplète.')
   return result.items
 }
 const folders=tree?items(tree):[]
 const trashFolders=new Set()
 function collect(nodes,inside=false){
   for(const node of nodes){
     const deleted=inside||trashLocation(node.id)||trashLocation(node.location)
     if(deleted&&node.id)trashFolders.add(node.id)
     collect(node.folders||node.children||[],deleted)
   }
 }
 collect(folders)
 if(tree){
   const result=await get(c,'/documents?location=trash','Corbeille Craft')
   if(!Array.isArray(result.items)||result.nextCursor||result.hasMore)
     throw Error('Liste de la corbeille incomplète.')
   for(const ref of result.items)trashed.add(documentId(ref))
 }
 const docs=data.items.filter(d=>{
   const id=documentId(d)
   if(markedDeleted(d)||trashFolders.has(d.folderId||d.folder?.id||d.metadata?.folderId))trashed.add(id)
   return !trashed.has(id)
 }).map(d=>{
  const id=documentId(d),m=d.metadata||d
  let source=''
  try{
   const p=new URL(m.clickableLink||d.clickableLink).searchParams,s=p.get('spaceId')
   if(s)source='https://docs.craft.do/editor/d/'+encodeURIComponent(s)+'/'+encodeURIComponent(p.get('documentId')||id)
  }catch{}
  const folder=d.folderPath||d.path
  const dirs=(Array.isArray(folder)?folder:typeof folder==='string'?folder.split('/'):[]).map(x=>typeof x==='string'?x:x.name).filter(Boolean)
  const title=plain(d.title?.markdown||d.title||d.name)||'Sans titre'
  if(!d.folderPath&&dirs.at(-1)===title)dirs.pop()
  return {id,title,dirs,source,starred:starFlag(d),folderId:d.folderId||d.folder?.id||m.folderId,modified:m.lastModifiedAt||d.lastModifiedAt}
 })
 const wanted = docs.filter(d=>ids===null||ids.includes(d.id))
 if(!tree){
   Object.defineProperty(docs,'foldersUnavailable',{value:true})
   return docs
 }
 if(!wanted.length || wanted.every(d=>d.dirs.length))return docs
 const paths=new Map()
 function visit(nodes,path=[]){
   for(const node of nodes){
     if(trashFolders.has(node.id)||['unsorted','templates','daily_notes'].includes(node.id))continue
     if(!node.id||!node.name)throw Error('Dossier Craft illisible.')
     const next=[...path,node.name]
     paths.set(node.id,next)
     visit(node.folders||node.children||[],next)
   }
 }
 visit(folders)
 const unresolved=new Map()
 for(const d of wanted){
   if(paths.has(d.folderId))d.dirs=paths.get(d.folderId)
   else if(!d.dirs.length&&!d.folderId)unresolved.set(d.id,d)
 }
 // A filtered document list also contains descendants. Start with the deepest.
 for(const [id,path] of [...paths].sort((a,b)=>b[1].length-a[1].length)){
   if(!unresolved.size)break
   await new Promise(resolve=>setTimeout(resolve,680))
   for(const ref of items(await get(c,'/documents?folderId='+encodeURIComponent(id),'Dossier « '+path.join(' › ')+' »'))){
     const key=ref.id||ref.documentId||ref.rootBlockId
     if(!key)throw Error('Document Craft sans identifiant.')
     const d=unresolved.get(key)
     if(d){d.dirs=path;unresolved.delete(key)}
   }
 }
 return docs

}
export function extract(root,doc){
 if(root?.nextCursor||root?.hasMore||(!Array.isArray(root?.content)&&!Array.isArray(root)&&!Array.isArray(root?.children)))throw Error('Structure de document inconnue.')
 const out=new Map()
 function walk(b,path,date){
  if(Array.isArray(b)){for(const child of b)walk(child,path,date);return}
  if(!b||typeof b!=='object'||['code','image','video','file','drawing'].includes(b.type))return
  date=Date.parse(b.metadata?.createdAt||b.createdAt)||date
  const md=typeof b.markdown==='string'?b.markdown:''
  if(b!==root&&b.type==='page')path=[...path,plain(md||b.title?.markdown)||'Page']
  function add(raw,label){
   try{
    const u=new URL(raw.replace(/&amp;/g,'&').replace(/\\([()])/g,'$1'))
    if(!/^https?:$/.test(u.protocol)||u.username||u.password||u.hostname==='connect.craft.do')return
    const url=u.href,k=JSON.stringify([path,url]),title=plain(label)
    if(!out.has(k)||(!out.get(k).named&&title))out.set(k,{url,title:title||u.hostname+ (u.pathname==='/'?'':u.pathname),named:!!title,path,date,doc:doc.id,source:doc.source})
   }catch{}
  }
  if(b.type==='richUrl'&&b.url)add(b.url,b.title)
  else {
   const rest=md.replace(/(!?)\[([^\]\n]*)\]\(<?(https?:\/\/(?:[^\s()<>]|\\[()]|\([^()\s]*\))+)>?(?:\s+"[^"]*")?\)/gi,(_,img,t,u)=>{if(!img)add(u,t);return ' '})
   for(let [v] of rest.matchAll(/https?:\/\/[^\s<>"\x60\[\]|]+/gi)){
    v=v.replace(/[.,;:!?»’*]+$/g,'')
    while(v.endsWith(')')&&v.split(')').length>v.split('(').length)v=v.slice(0,-1)
    add(v)
   }
  }
  walk(b.content,path,date);walk(b.children,path,date);walk(b.rows,path,date);walk(b.cells,path,date)
 }
 walk(root,[...doc.dirs,doc.title],0)
 return [...out.values()]
}
export const fold=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
export function search(rows,q){
 const words=fold(q.trim()).split(/\s+/)
 return rows.filter(r=>{const s=fold([r.title,r.url,...r.path].join(' '));return words.every(w=>s.includes(w))})
}
export function unique(rows){const seen=new Set();return rows.filter(r=>!seen.has(r.url)&&seen.add(r.url))}
