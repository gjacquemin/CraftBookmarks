// Match only known document IDs. Never fetch or store the pasted text.
export function matchLinks(text, docs) {
  const ids = new Set()
  const byId = new Map()
  for (const d of docs) {
    byId.set(d.id,d.id)
    if(d.source) byId.set(decodeURIComponent(new URL(d.source).pathname.split('/').pop()),d.id)
  }
  for(const [raw] of text.matchAll(/(?:https|craftdocs):\/\/[^\s<>"'\x60]+/gi)){
    try {
      const url=new URL(raw.replace(/[).,;\]]+$/,'').replaceAll('&amp;','&'))
      if(url.protocol==='craftdocs:' ? url.hostname!=='open' :
         !['docs.craft.do','www.craft.do','craft.do'].includes(url.hostname)) continue
      const id=url.searchParams.get('documentId') ||
        decodeURIComponent(url.pathname.match(/^\/editor\/d\/[^/]+\/([^/]+)/)?.[1]||'')
      if(byId.has(id))ids.add(byId.get(id))
    } catch {}
  }
  return ids
}

export function starFlag(d){
  return [d,d.metadata].some(m=>m && [m.isStarred,m.starred,m.isFavorite,m.isFavourite].includes(true))
}
