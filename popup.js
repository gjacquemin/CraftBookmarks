import {search,unique} from './core.js'
const $=s=>document.querySelector(s),box=$('input'),list=$('#results')
let rows=[],group=false
$('#options').onclick=$('#connect').onclick=()=>chrome.runtime.openOptionsPage()
function tag(name,t,css){
 const el=document.createElement(name);el.textContent=t;el.className=css||'';return el
}
function draw(){
 const found=search(rows,box.value),distinct=unique(found)
 $('#count').textContent=distinct.length+' lien'+(distinct.length===1?'':'s')
 $('#recent').classList.toggle('selected',!group);$('#groups').classList.toggle('selected',group)
 const data=group?found.sort((a,b)=>a.path.join('/').localeCompare(b.path.join('/'),'fr')):distinct
 list.replaceChildren();list.scrollTop=0
 if(!data.length)list.append(tag('p',box.value?'Aucun résultat pour cette recherche.':'Aucun lien web dans la sélection.'))
 let last='',i=0
 function more(){
  const end=Math.min(data.length,i+60)
  for(;i<end;i++){
   const r=data[i],path=r.path.join(' › ')
   if(group&&path!==last){list.append(tag('h3',path));last=path}
   const row=tag('div','','row'),link=tag('a',''),icon=tag('img',''),txt=tag('div','')
   icon.onerror=()=>{icon.onerror=null;icon.src='32.png'}
   icon.src=chrome.runtime.getURL('/_favicon/')+'?size=32&pageUrl='+encodeURIComponent(r.url)
   link.href=r.url;link.target='_blank';link.title=r.url
   txt.append(tag('b',r.title),tag('small',new URL(r.url).hostname+(group?'':'  ·  '+path)))
   link.append(icon,txt);row.append(link)
   if(r.source){
    const src=tag('a','','source');src.href=r.source;src.title='Ouvrir dans Craft · '+path;src.target='_blank';row.append(src)
   }
   list.append(row)
  }
  if(i<data.length){const b=tag('button','Afficher la suite','light');b.onclick=()=>{b.remove();more()};list.append(b)}
 }
 more()
}
async function init(){
 const data=await chrome.storage.local.get(['rows','time','problem'])
 rows=data.rows||[];$('#home').hidden=!!data.time;$('main').hidden=$('#sync').hidden=!data.time
 $('#error').textContent=data.problem||''
 if(data.time){
  $('#time').textContent='Mis à jour le '+new Date(data.time).toLocaleString('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
  draw();box.focus()
 }
}
$('#recent').onclick=()=>{group=false;draw()}
$('#groups').onclick=()=>{group=true;draw()}
box.oninput=draw
box.onkeydown=e=>{if(e.key==='Enter')list.querySelector('a')?.click()}
$('#sync').onclick=async()=>{
 $('#sync').disabled=true;$('#time').textContent='Actualisation…'
 try{const r=await chrome.runtime.sendMessage({type:'sync'});await init();if(r.error)$('#error').textContent=r.error}
 finally{$('#sync').disabled=false}
}
init()
