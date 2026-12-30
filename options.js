import {matchLinks} from './favorites.js'
import {credentials} from './core.js'
import {exportHTML} from './sync.js'
const $=s=>document.getElementById(s)
let {config:c,docs=[],problem}=await chrome.storage.local.get(['config','docs','problem'])
let current=[], stars=new Set(), loadedBase=''
function render(a,ids,base){
 current=a
 if(base!==loadedBase){
  stars=new Set(base===c?.base?c.stars||[]:[])
  loadedBase=base
  $('links').value=''
  $('result').textContent=''
 }
 $('choices').hidden=false
 $('all').checked=ids===null
 $('items').replaceChildren()
 for(const d of a){
  const row=document.createElement('div'), label=document.createElement('label')
  const box=document.createElement('input'),star=document.createElement('button')
  row.className='doc'
  box.type='checkbox';box.value=d.id;box.checked=ids===null||ids.includes(d.id)
  star.className='star';star.type='button'
  function refresh(){
   const on=!!d.starred||stars.has(d.id)
   star.textContent=on?'★':'☆'
   star.setAttribute('aria-pressed',String(on))
   star.title=d.starred?'Favori signalé par Craft':on?'Retirer des favoris':'Ajouter aux favoris'
   star.setAttribute('aria-label',star.title+' · '+d.title)
  }
  refresh()
  star.onclick=()=>{
   if(d.starred){$('status').textContent='Ce document est marqué comme favori par Craft.';return}
   if(stars.has(d.id))stars.delete(d.id)
   else { stars.add(d.id);box.checked=true }
   refresh()
  }
  box.onchange=()=>{$('all').checked=false}
  label.append(box,' '+[...d.dirs,d.title].join(' › '));row.append(star,label);$('items').append(row)
 }
}
$('importStars').onclick=()=>{
 const matches=matchLinks($('links').value,current)
 const ids=$('all').checked?null:Array.from(document.querySelectorAll('#items input:checked'),x=>x.value)
 for(const id of matches){stars.add(id);ids?.push(id)}
 if(matches.size)render(current,ids,loadedBase)
 $('result').textContent=matches.size?matches.size+' document(s) reconnu(s). Vérifiez la sélection puis enregistrez.':'Aucun lien reconnu dans cette connexion.'
}
if(c){$('base').value=c.base;$('key').value=c.key;$('native').checked=c.native;render(docs,c.ids,c.base)}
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
   if(native&&!await chrome.permissions.request({permissions:['bookmarks']}))throw Error('Autorisation refusée. Décochez la synchronisation des favoris pour continuer.')
   $('status').textContent='Lecture des liens en cours…'
  }
  const r=await chrome.runtime.sendMessage({type,base,key,native,ids,stars:[...stars]})
  if(r.error)throw Error(r.error)
  if(type==='reset'){location.reload();return}
  if(type==='list'){
   if(!r.docs.length)throw Error('Aucun document disponible dans cette connexion.')
   render(r.docs,base===c?.base?c.ids:[],base)
   $('status').textContent='Choisissez les documents à indexer.'
  }else{
   c={base,ids,stars:[...stars]};$('reset').hidden=false
   $('status').textContent='Synchronisation terminée · '+r.count+' lien(s) unique(s). Tapez craft puis Tab dans Chrome.'
   if(native&&!r.folders)$('status').textContent+=' Aucun dossier parent transmis par Craft. Vérifiez la portée de la connexion API.'
  }
 }catch(e){$('status').textContent=e.message}
 finally{controls.forEach(b=>b.disabled=false)}
}
$('load').onclick=()=>run('list')
$('save').onclick=()=>run('save')
$('reset').onclick=()=>{if(confirm('Effacer la connexion et supprimer l’index et les sauvegardes locales ? Les favoris Chrome existants seront conservés.'))run('reset')}

$('show').onclick=()=>{
 const visible=$('key').type==='password'
 $('key').type=visible?'text':'password'
 $('show').textContent=visible?'Masquer':'Afficher'
 $('show').setAttribute('aria-pressed',String(visible))
}

async function backups(){
 const values=await chrome.storage.local.get(['initialBackup','lastBackup'])
 $('exports').replaceChildren()
 for(const key of ['initialBackup','lastBackup']){
  const data=values[key]
  if(!data)continue
  const p=document.createElement('p'),a=document.createElement('a')
  a.href='#'
  a.textContent=(key==='initialBackup'?'Première sauvegarde':'Dernière sauvegarde')+' · '+new Date(data.date).toLocaleString('fr-FR')
  a.onclick=e=>{
   e.preventDefault()
   const link=document.createElement('a')
   link.download='Craft-'+data.date+'.html'
   link.href=URL.createObjectURL(new Blob([exportHTML(data)],{type:'text/html'}))
   link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }
  p.append(a);$('exports').append(p)
 }
 $('backups').hidden=!$('exports').children.length
}
chrome.storage.onChanged.addListener(changes=>{
 if(changes.initialBackup||changes.lastBackup)backups()
})
backups()
