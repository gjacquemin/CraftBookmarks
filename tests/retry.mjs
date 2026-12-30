import test from 'node:test'
import assert from 'node:assert/strict'
import {get,list} from '../core.js'

const c={base:'https://connect.craft.do/link/private/api/v1',key:'test-secret'}
function mock(t,responses){
  const paths=[],delays=[]
  t.mock.method(globalThis,'setTimeout',(fn,delay)=>{delays.push(delay);fn()})
  t.mock.method(globalThis,'fetch',async url=>{
    paths.push(url.slice(c.base.length))
    const result=responses.shift()
    if(result instanceof Error)throw result
    return result
  })
  return {paths,delays}
}
const bad=()=>new Response('gateway',{status:502})
test('502 sur les blocs puis reprise sans métadonnées et sans perdre les sous-pages',async t=>{
  const data={type:'page',content:[{type:'page',content:[]}]}
  const {paths,delays}=mock(t,[bad(),bad(),Response.json(data)])
  const path='/blocks?id=123&maxDepth=-1&fetchMetadata=true'
  assert.deepEqual(await get(c,path),data)
  assert.deepEqual(paths,[path,path.replace('true','false'),path.replace('true','false')])
  assert(delays[0]>=1000&&delays[1]>=3000)
})
test('502 persistant, diagnostic limité à l’étape et trois tentatives',async t=>{
  const {paths}=mock(t,[bad(),bad(),bad()])
  await assert.rejects(list(c),e=>e.status===502&&e.message==='Liste des documents (3 tentatives) — Erreur Craft 502.')
  assert.equal(paths.length,3)
})
test('401 sans nouvelle tentative',async t=>{
  const {paths}=mock(t,[new Response(null,{status:401})])
  await assert.rejects(list(c),e=>e.status===401)
  assert.equal(paths.length,1)
})
test('Retry-After respecté et vérification de la corbeille',async t=>{
  const {paths,delays}=mock(t,[new Response(null,{status:429,headers:{'Retry-After':'8'}}),Response.json({items:[{id:'a',title:'Test',folderPath:['Archives']}]}),Response.json({items:[]}),Response.json({items:[]})])
  const docs=await list(c)
  assert.deepEqual(docs[0].dirs,['Archives'])
  assert.deepEqual(delays,[8000])
  assert.equal(paths.length,4)
})
test('panne réseau puis lecture réussie',async t=>{
  mock(t,[new TypeError('network'),Response.json({items:[]}),new Response(null,{status:404})])
  assert.deepEqual(await list(c),[])
})
test('échec en cours de synchronisation, index et favoris inchangés',async t=>{
  const {paths}=mock(t,[
    Response.json({items:[{id:'a',title:'Premier',folderPath:['X']},{id:'b',title:'Second',folderPath:['X']}]}),
    Response.json({items:[]}),Response.json({items:[]}),
    Response.json({type:'page',content:[]}),bad(),bad(),bad()
  ])
  const state={config:{...c,ids:null,native:true},rows:[{url:'https://example.org/'}],time:123}
  let listener,accessed=false
  const event={addListener(){}}
  globalThis.chrome={
    runtime:{onMessage:{addListener:f=>listener=f},onInstalled:event,onStartup:event},
    alarms:{onAlarm:event},omnibox:{onInputChanged:event,onInputEntered:event},
    action:{setBadgeText:async()=>{}},
    storage:{local:{get:async()=>structuredClone(state),set:async x=>Object.assign(state,x)}},
    get bookmarks(){accessed=true;return {}}
  }
  t.after(()=>delete globalThis.chrome)
  await import('../worker.js')
  const result=await new Promise(resolve=>listener({type:'sync'},null,resolve))
  assert.match(result.error,/Second.*502/)
  assert.equal(accessed,false)
  assert.equal(state.time,123)
  assert.equal(state.rows[0].url,'https://example.org/')
  assert.equal(paths.length,7)
})
