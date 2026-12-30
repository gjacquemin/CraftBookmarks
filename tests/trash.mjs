import test from 'node:test'
import assert from 'node:assert/strict'
import {list} from '../core.js'
const c={base:'https://connect.craft.do/link/example/api/v1'}
function server(t,docs,trash,restricted=false){
 const paths=[]
 t.mock.method(globalThis,'fetch',async raw=>{
  const u=new URL(raw)
  paths.push(u.pathname+u.search)
  if(u.pathname.endsWith('/folders'))return restricted?new Response(null,{status:404}):
    Response.json({items:[{id:'trash',folders:[{id:'nested'}]}]})
  if(u.searchParams.get('location')==='trash')return Response.json(trash)
  if(u.pathname.endsWith('/blocks'))throw Error('Lecture interdite')
  return Response.json({items:docs})
 })
 return paths
}
test('corbeille par identifiant, métadonnées et sous-dossier, titre homonyme conservé',async t=>{
 server(t,[{id:'a',title:'Trash'},{id:'b'},{id:'c',metadata:{isTrashed:true}},{id:'d',folderId:'nested'}],{items:[{documentId:'b'}]})
 assert.deepEqual((await list(c)).map(x=>x.id),['a'])
})
test('connexion restreinte, chemin Corbeille et marqueurs de suppression',async t=>{
 const paths=server(t,[{id:'ok'},{id:'a',location:'Trash'},{id:'b',folderPath:['Corbeille','Projets']},{id:'c',isTrashed:true}],null,true)
 assert.deepEqual((await list(c)).map(x=>x.id),['ok'])
 assert(!paths.some(x=>x.includes('location=trash')))
})
test('liste de corbeille partielle, synchronisation suspendue',async t=>{
 server(t,[{id:'a'}],{items:[],hasMore:true})
 await assert.rejects(list(c),/corbeille incomplète/)
})
test('dernier document supprimé, nettoyage du cache et des favoris, aucune lecture de blocs',async t=>{
 const paths=server(t,[],{items:[{id:'a'}]})
 const state={config:{...c,ids:['a'],native:true},docs:[{id:'a',indexed:true}],rows:[{doc:'a',url:'https://example.org/'}]}
 let listener
 const event={addListener(){}}
 const link={id:'3',parentId:'2',title:'Exemple',url:'https://example.org/'}
 const root={id:'2',parentId:'1',title:'Craft',children:[link]}
 const bookmarks={
  getTree:async()=>[{children:[{id:'1',children:[structuredClone(root)]}]}],
  get:async id=>[id==='3'?link:root],
  remove:async id=>{assert.equal(id,'3');root.children=[]}
 }
 globalThis.chrome={bookmarks,runtime:{onMessage:{addListener:f=>listener=f},onInstalled:event,onStartup:event},
   alarms:{onAlarm:event},omnibox:{onInputChanged:event,onInputEntered:event},action:{setBadgeText:async()=>{}},
   storage:{local:{get:async()=>structuredClone(state),set:async x=>Object.assign(state,x),remove:async()=>{}}}}
 t.after(()=>delete globalThis.chrome)
 await import('../worker.js')
 for(let i=0;i<2;i++){
  const result=await new Promise(resolve=>listener({type:'sync'},null,resolve))
  assert.equal(result.count,0,result.error)
  assert.deepEqual(state.rows,[])
  assert.deepEqual(root.children,[])
 }
 assert(!paths.some(x=>x.includes('/blocks')))
})
