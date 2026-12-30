import test from 'node:test'
import assert from 'node:assert/strict'
import {mirror,documentRows,exportHTML} from '../sync.js'
import {list} from '../core.js'

function browser(){
 const records = new Map(), writes=[], backup={}
 let i=0
 function add(parentId,title,url){
  const n={id:String(i++),parentId,title,url}
  records.set(n.id,n)
  return n
 }
 add(undefined,'Root')
 add('0','Bar')
 const children=id=>[...records.values()].filter(x=>x.parentId===id)
 const tree=n=>({...n,...(n.url?{}:{children:children(n.id).map(tree)})})
 const api={
  getTree:async()=>[tree(records.get('0'))],
  get:async id=>[{...records.get(id)}],
  getChildren:async id=>children(id),
  create:async x=>{writes.push('create');return add(x.parentId,x.title,x.url)},
  move:async(id,x)=>{writes.push('move');Object.assign(records.get(id),x)},
  update:async(id,x)=>{writes.push('update');Object.assign(records.get(id),x)},
  remove:async id=>{assert.equal(children(id).length,0);writes.push('remove');records.delete(id)}
 }
 const db={get:async()=>backup,set:async x=>Object.assign(backup,structuredClone(x))}
 return {add,children,writes,backup,records,sync:r=>mirror(r,api,db)}
}
const url='https://example.org/'
const row={url,title:'Exemple',path:['Projets','Robots','Ressources']}
test('migration, doublons, renommage, sauvegarde et deuxième passage sans écriture',async()=>{
 const b=browser()
 const root=b.add('1','Craft'),other=b.add('1','CRAFT ')
 const nested=b.add(root.id,'Ancien dossier')
 const kept=b.add(nested.id,'Ancien titre',url)
 b.add(other.id,'Copie',url)
 b.add(other.id,'Obsolète & test','https://old.example/')
 const personal=b.add('1','Personnel'),outside=b.add(personal.id,'Craft')
 b.add(outside.id,'Intact',url)
 await b.sync([row,row])
 assert.deepEqual(b.children('1'),[root,personal])
 assert.equal(b.children(outside.id).length,1)
 let n=root
 for(const name of row.path){
  assert.equal(b.children(n.id).length,1)
  n=b.children(n.id)[0];assert.equal(n.title,name)
 }
 assert.deepEqual(b.children(n.id),[kept])
 assert.equal(kept.title,row.title)
 assert.match(exportHTML(b.backup.initialBackup),/Obsolète &amp; test/)
 b.writes.length=0
 await b.sync([row])
 assert.deepEqual(b.writes,[])
 await b.sync([])
 assert.equal(b.children(root.id).length,0)
 assert(b.backup.lastBackup)
})
test('un lien par document avec conservation des identifiants',async()=>{
 const b=browser()
 const docs=[{id:'a',dirs:['Travail'],title:'A'},{id:'b',dirs:['Travail'],title:'B'}]
 const rows=['a','a','b'].map((doc,i)=>({...row,doc,path:['Travail',doc,'Page '+i]}))
 const run=()=>b.sync(documentRows(rows,docs))
 await run()
 const links=()=>[...b.records.values()].filter(x=>x.url)
 assert.equal(links().length,2)
 const ids=links().map(n=>n.id)
 docs[0].dirs=['Projets','Archives']
 await run()
 assert.deepEqual(links().map(n=>n.id),ids)
 assert.equal([...b.records.values()].some(n=>n.title.startsWith('Page')),false)
})
test('les documents homonymes restent distincts',()=>{
 const docs=['a','b'].map(id=>({id,title:'Projet',dirs:[]}))
 assert.deepEqual(documentRows(docs.map(d=>({doc:d.id})),docs).map(r=>r.path),[['Projet'],['Projet (2)']])
})
test('lecture récursive des dossiers Craft et connexion restreinte',async t=>{
 const docs=[{id:'1',title:'Exposition'},{id:'2',title:'Capteurs'}]
 const c={base:'https://connect.craft.do/link/test/api/v1'}
 let status=200
 t.mock.method(globalThis,'fetch',async raw=>{
  const u=new URL(raw)
  if(u.searchParams.get('location')==='trash')return Response.json({items:[]})
  if(u.pathname.endsWith('/folders'))return Response.json({items:[{id:'p',name:'Projets',folders:[{id:'r',name:'Robots',folders:[]}]}]},{status})
  return Response.json({items:u.searchParams.get('folderId')==='r'?docs.slice(1):docs})
 })
 assert.deepEqual((await list(c)).map(d=>d.dirs),[['Projets'],['Projets','Robots']])
 status=404
 assert((await list(c)).foldersUnavailable)
 status=429
 await assert.rejects(list(c),/Limite/)
})
test('une réponse incomplète ne peut pas vider les favoris',async()=>{
 const {extract}=await import('../core.js')
 const doc={dirs:[],id:'a',title:'Ressources'}
 assert.throws(()=>extract({type:'page'},doc))
 assert.throws(()=>extract({type:'page',content:[],hasMore:true},doc))
 assert.deepEqual(extract({type:'page',content:[]},doc),[])
})
test('étoiles locales, doublons, renommage et désélection',async()=>{
 const b=browser()
 const docs=[{id:'a',dirs:['Travail'],title:'A'}]
 const rows=[{...row,doc:'a'},{...row,doc:'a'}]
 const run=stars=>b.sync(documentRows(rows,docs,stars))
 const paths=()=>[...b.records.values()].filter(x=>x.url).map(x=>{
  const names=[]
  for(let n=b.records.get(x.parentId);n?.parentId!=='0';n=b.records.get(n.parentId))names.unshift(n.title)
  return names.join('/')
 }).sort()
 await run([])
 await run(['a'])
 assert.deepEqual(paths(),['Craft/Travail/A','Craft/⭐ Favoris/A'])
 b.writes.length=0
 await run(['a'])
 assert.deepEqual(b.writes,[])
 docs[0].title='B'
 await run(['a'])
 assert.deepEqual(paths(),['Craft/Travail/B','Craft/⭐ Favoris/B'])
 await run([])
 assert.deepEqual(paths(),['Craft/Travail/B'])
 docs[0].starred=true
 await run([])
 assert.equal(paths().length,2)
 await b.sync(documentRows([],[],['a']))
 assert.deepEqual(paths(),[])
})
test('documents favoris homonymes, un dossier par document',()=>{
 const docs=['a','b'].map(id=>({id,dirs:[id],title:'Projet',starred:true}))
 const paths=documentRows(docs.map(d=>({...row,doc:d.id})),docs).map(r=>r.path)
 assert.deepEqual(paths,[['⭐ Favoris','Projet'],['⭐ Favoris','Projet (2)'],['a','Projet'],['b','Projet']])
})
test('import groupé, liens connus seulement et indicateurs explicites',async()=>{
 const {matchLinks,starFlag}=await import('../favorites.js')
 const docs=[{id:'a'},{id:'b',source:'https://docs.craft.do/editor/d/space/actual'}]
 assert.deepEqual([...matchLinks('craftdocs://open?spaceId=space&documentId=a\n[Second](https://docs.craft.do/editor/d/space/actual)\nhttps://docs.craft.do/editor/d/space/missing',docs)],['a','b'])
 assert(!starFlag({isStarred:false}))
 assert(starFlag({metadata:{isStarred:true}}))
})
