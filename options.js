import {credentials} from './core.js'
const $=s=>document.getElementById(s)
let {config:c,docs=[],problem}=await chrome.storage.local.get(['config','docs','problem'])
function render(a,ids){
 $('choices').hidden=false
 $('all').checked=ids===null
 $('items').replaceChildren()
 for(const d of a){
  const label=document.createElement('label'),box=document.createElement('input')
  box.type='checkbox';box.value=d.id;box.checked=ids===null||ids.includes(d.id)
  box.onchange=()=>{$('all').checked=false}
  label.append(box,' '+[...d.dirs,d.title].join(' › '));$('items').append(label)
 }
}
if(c){$('base').value=c.base;$('key').value=c.key;$('native').checked=c.native;render(docs,c.ids)}
$('reset').hidden=!c
$('status').textContent=problem||''
$('all').onchange=()=>document.querySelectorAll('#items input').forEach(x=>x.checked=$('all').checked)
for(const id of ['base','key'])$(id).oninput=()=>{$('choices').hidden=true}
async function run(type){
 let base=$('base').value,key=$('key').value,native=$('native').checked
 const ids=$('all').checked?null:Array.from(document.querySelectorAll('#items input:checked'),x=>x.value)
 const controls=document.querySelectorAll('input,button')
 controls.forEach(b=>b.disabled=true)
 $('status').textContent='Connexion à Craft…'
 try{
  if(type!=='reset'){base=credentials({base,key}).base;$('base').value=base}
  if(type==='save'){
   if(ids&&!ids.length)throw Error('Sélectionnez au moins un document.')
   if(native&&!await chrome.permissions.request({permissions:['bookmarks']}))throw Error('Autorisation refusée. Décochez la création de favoris pour continuer.')
   $('status').textContent='Lecture des liens en cours…'
  }
  const r=await chrome.runtime.sendMessage({type,base,key,native,ids})
  if(r.error)throw Error(r.error)
  if(type==='reset'){location.reload();return}
  if(type==='list'){
   if(!r.docs.length)throw Error('Aucun document disponible dans cette connexion.')
   render(r.docs,base===c?.base?c.ids:[])
   $('status').textContent='Choisissez les documents à indexer.'
  }else{
   c={base,ids};$('reset').hidden=false
   $('status').textContent='Synchronisation terminée · '+r.count+' lien(s) unique(s). Tapez craft puis Tab dans Chrome.'
  }
 }catch(e){$('status').textContent=e.message}
 finally{controls.forEach(b=>b.disabled=false)}
}
$('load').onclick=()=>run('list')
$('save').onclick=()=>run('save')
$('reset').onclick=()=>{if(confirm('Effacer la connexion et l’index local ? Les favoris Chrome existants seront conservés.'))run('reset')}

$('show').onclick=()=>{
 const visible=$('key').type==='password'
 $('key').type=visible?'text':'password'
 $('show').textContent=visible?'Masquer':'Afficher'
 $('show').setAttribute('aria-pressed',String(visible))
}
