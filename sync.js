// The bookmark bar is the only managed location. Read it again on every run.
const isCraft = node => !node.url && node.title.trim().toLowerCase() === 'craft'
function canonical(url) {
  try { return new URL(url).href } catch { return url }
}

export async function mirror(rows, api = chrome.bookmarks, db = chrome.storage.local) {
  if (!api) throw Error('Autorisez l’accès aux favoris dans les réglages.')
  const [tree] = await api.getTree()
  const bars = tree.children.filter(n => n.folderType === 'bookmarks-bar')
  if (!bars.length) bars.push(...tree.children.filter(n => n.id === '1'))
  const bar = bars.find(b => b.children.some(isCraft)) || bars[0]
  if (!bar) throw Error('Barre des favoris introuvable.')
  const roots = bar.children.filter(isCraft)
  const folders = [], links = [], used = new Set()
  function scan(n) {
    if (n.unmodifiable) throw Error('Le dossier Craft contient des favoris administrés.')
    if (n.url) links.push(n)
    else {
      folders.push(n)
      n.children.forEach(scan)
    }
  }
  roots.forEach(scan)

  // Keep the first snapshot and the latest pre-change snapshot for export.
  let saved = false
  async function snapshot() {
    if (saved || !roots.length) return
    const { initialBackup } = await db.get('initialBackup')
    const backup = { date: Date.now(), roots }
    await db.set(initialBackup ? { lastBackup: backup } : { initialBackup: backup })
    saved = true
  }
  async function verify(n) {
    const [live] = await api.get(n.id)
    if (!live || live.parentId !== n.parentId || live.title !== n.title || live.url !== n.url)
      throw Error('Favoris modifiés pendant la synchronisation. Réessayez.')
    let parent = live
    while (parent && parent.parentId !== bar.id) {
      if (!parent.parentId) throw Error('Dossier Craft déplacé.')
      ;[parent] = await api.get(parent.parentId)
    }
    if (!isCraft(parent) || !roots.some(r => r.id === parent.id))
      throw Error('Dossier Craft déplacé ou renommé.')
  }

  let root = roots[0]
  if (!root) root = await api.create({ parentId: bar.id, title: 'Craft' })
  used.add(root.id)
  if (root.title !== 'Craft') {
    await snapshot()
    await verify(root)
    await api.update(root.id, { title: 'Craft' })
  }
  const paths = new Map(), byURL = new Map()
  for (const n of links) {
    const key = canonical(n.url)
    if (!byURL.has(key)) byURL.set(key, [])
    byURL.get(key).push(n)
  }
  // One URL per document. Page names stay in the search index only.
  const targets = new Map()
  for (const row of rows) {
    const url = canonical(row.url)
    const key = JSON.stringify([row.path,url])
    if (!targets.has(key) || (!targets.get(key).named && row.named))
      targets.set(key,{...row,url})
  }
  const pending = []
  for (const row of targets.values()) {
    const {url} = row
    let parentId = root.id
    for (const title of row.path) {
      const key = JSON.stringify([parentId,title])
      if (!paths.has(key)) {
        const existing = folders.find(n => n.parentId === parentId && n.title === title)
        const folder = existing || await api.create({parentId,title,...(parentId===root.id && title==='⭐ Favoris'?{index:0}:{})})
        used.add(folder.id)
        paths.set(key,folder.id)
      }
      parentId = paths.get(key)
    }
    const matches = byURL.get(url) || []
    const local = matches.find(n => n.parentId === parentId && !used.has(n.id))
    if (local) used.add(local.id)
    pending.push({row,parentId,local,matches,url})
  }
  // Reserve exact matches before moving bookmarks from obsolete paths.
  for (const {row,parentId,local,matches,url} of pending) {
    const link = local || matches.find(n => !used.has(n.id))
    if (!link) {
      await api.create({parentId,title:row.title,url})
      continue
    }
    used.add(link.id)
    if (link.parentId !== parentId || link.title !== row.title) {
      await snapshot()
      await verify(link)
      if (link.parentId !== parentId) await api.move(link.id,{parentId})
      if (link.title !== row.title) await api.update(link.id,{title:row.title})
    }
  }

  // Never delete recursively. New or concurrently edited entries survive.
  for (const node of [...links,...folders.reverse()]) {
    if (used.has(node.id)) continue
    await snapshot()
    await verify(node)
    if (!node.url && (await api.getChildren(node.id)).length) continue
    await api.remove(node.id)
  }
}

export function exportHTML(backup) {
  const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;')
  const item = n => n.url
    ? '<DT><A HREF="'+escape(n.url)+'">'+escape(n.title)+'</A>'
    : '<DT><H3>'+escape(n.title)+'</H3>\n<DL><p>\n'+n.children.map(item).join('\n')+'\n</DL><p>'
  return '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Craft</TITLE>\n<H1>Craft</H1>\n<DL><p>\n'+backup.roots.map(item).join('\n')+'\n</DL><p>'
}


// Resolve title collisions without merging distinct documents.
export function documentRows(rows,docs,stars=[]) {
  const paths = new Map(), taken = new Set()
  const ordered = [...docs].sort((a,b) => a.id.localeCompare(b.id))
  for (const d of ordered) {
    let name = d.title, i = 1
    while (taken.has(JSON.stringify([...d.dirs,name]))) name = d.title + ' (' + (++i) + ')'
    const path = [...d.dirs,name]
    taken.add(JSON.stringify(path))
    paths.set(d.id,path)
  }
  const selected = new Set(stars)
  const shortcuts = new Map()
  const reserved = new Set([...paths.values()].map(path=>path[0]))
  let group = '⭐ Favoris', suffix = 1
  while(reserved.has(group)) group = '⭐ Favoris (' + (++suffix) + ')'
  const names = new Set()
  for(const d of ordered){
    if(!d.starred && !selected.has(d.id))continue
    let name=d.title, i=1
    while(names.has(name)) name=d.title+' ('+(++i)+')'
    names.add(name)
    shortcuts.set(d.id,[group,name])
  }
  const copies=[]
  for(const r of rows){
    if(shortcuts.has(r.doc)) copies.push({...r,path:shortcuts.get(r.doc)})
  }
  return [...copies,...rows.map(r => ({...r,path:paths.get(r.doc)}))]
}
