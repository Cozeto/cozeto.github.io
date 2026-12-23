import { setupPickers } from '/static/pickers.js'

const $=(selector,root=document)=>root.querySelector(selector)
const all=(selector,root=document)=>[...root.querySelectorAll(selector)]
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const paths={
  plus:'M5 12h14M12 5v14',close:'M6 6l12 12M6 18 18 6',
  pen:'M15 5l4 4M4 20l4.5-1L21 6.5a2 2 0 0 0 0-3l-.5-.5a2 2 0 0 0-3 0L5 15.5 4 20Z',
  search:'M18 10.5A7.5 7.5 0 1 1 3 10.5a7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  back:'M14 6l-6 6 6 6',arrow:'M4 12h16M14 6l6 6-6 6',check:'M5 12l4 4L19 6',
  local:'M4 5h16v12H4zM2 20h20',
  star:'M12 2l3 6.3 7 1-5 4.9 1.2 7-6.2-3.4-6.2 3.4L7 14.2 2 9.3l7-1Z'
}
const icon=(name,size=17)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`
const key=$('#local-library').dataset.key
async function request(action,body={},signal) {
  const res=await fetch('/__local/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-Library-Key':key},body:JSON.stringify(body),signal})
  const data=await res.json()
  if(!res.ok)throw new Error(data.error || '操作未完成，请重新打开')
  return data
}
const launcher=document.createElement('button')
launcher.className='library-add'
launcher.innerHTML=icon('plus',18)+'添加作品'
launcher.setAttribute('aria-haspopup','dialog')
$('.media-head').append(launcher)
const modal=document.createElement('dialog')
modal.id='editor'
modal.setAttribute('aria-labelledby','editor-title')
modal.innerHTML=`<div class="editor-shell">
  <header><div><small>${icon('local',15)} 本地管理</small><h2 id="editor-title">添加作品</h2></div>
  <button class="editor-close" aria-label="关闭管理窗口">${icon('close',18)}</button></header>
  <div class="editor-error" role="alert" hidden></div>
  <div class="editor-search">
    <form class="lookup"><label>${icon('search',19)}<input maxlength="100" type="search" required placeholder="输入番名、漫画名或 Bangumi ID" aria-label="联网查找作品" autocomplete="off"></label>
    <button class="primary">搜索</button></form>
    <div class="lookup-status" role="status"></div>
    <div class="editor-results"></div>
  </div>
  <form class="editor-details" hidden id="details-form">
    <div class="series-settings">
      <label>所属系列<input name="series" maxlength="100" type="text" autocomplete="off" placeholder="例如，排球少年" list="series-options"></label>
      <datalist id="series-options"></datalist>
      <button type="button" class="mark-done">${icon('check',15)}全部已看完</button>
    </div>
    <div class="edit-rows"></div>
  </form>
  <div class="editor-foot"></div>
</div>`
document.body.append(modal)
const find=selector=>$(selector,modal)
const heading=find('h2'),error=find('.editor-error'),search=find('.editor-search'),query=find('.lookup input')
const submitSearch=find('.lookup button'),results=find('.editor-results'),message=find('.lookup-status')
const details=find('.editor-details'),series=find('[name=series]'),rows=find('.edit-rows'),foot=find('.editor-foot')
const local=new Map(), selection=new Map(), drafts=new Map()
const type=item=>item.movie?'电影':item.kind==='manga'?'漫画':'动画'
const unit=item=>item.kind==='manga'?'话':'集'
const nameOf=item=>item.query||item.title
const meta=item=>[type(item),!item.movie && item.platform && !['漫画','剧场版'].includes(item.platform) && item.platform,item.date?.slice(0,4)||'时间待定',!item.movie && item.total && item.total+' '+unit(item)].filter(Boolean).join(' · ')
const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[\s·!！]/gu,'')
const poster=item=>`<span class="editor-poster">${escape(type(item))}${item.cover?`<img loading="lazy" referrerpolicy="no-referrer" alt="" src="${escape(item.cover)}">`:''}</span>`
modal.addEventListener('error',e=>{if(e.target.matches('.editor-poster img'))e.target.remove()},true)
let version, direct, controller, saving=false, ranQuery='', lastItems=[], tab='全部', seriesDraft=''
function fail(text='') {
  error.textContent=text
  error.hidden=!text
}
function nextButton() {
  const button=find('.next-edit')
  button.disabled=!selection.size
  button.innerHTML='下一步 '+icon('arrow')
  find('.selection-count').textContent='已选 '+selection.size+' 部'
}
function showSearch() {
  heading.textContent='添加作品'
  details.hidden=true
  search.hidden=false
  foot.innerHTML='<span class="selection-count"></span><button class="primary next-edit"></button>'
  find('.next-edit').onclick=()=>{stopSearch();edit()}
  nextButton()
  query.focus()
}
function display(items) {
  lastItems=items
  results.replaceChildren()
  if(!items.length)return
  const tabs=['全部',...new Set(items.map(type))]
  if(!tabs.includes(tab))tab='全部'
  if(tabs.length>2){
    const filters=document.createElement('div')
    filters.className='editor-tabs'
    for(const label of tabs) {
      const b=document.createElement('button')
      b.textContent=label
      b.setAttribute('aria-pressed',String(label===tab))
      b.onclick=()=>{tab=label;display(lastItems);$('.editor-tabs [aria-pressed=true]',results).focus()}
      filters.append(b)
    }
    results.append(filters)
  }
  for(const item of items) {
    if(tab!=='全部'&&type(item)!==tab)continue
    const label=document.createElement('label')
    label.className='candidate'
    label.innerHTML=`<input type="checkbox" value="${item.id}" ${selection.has(item.id)?'checked':''}>
      ${poster(item)}<span class="candidate-copy"><strong>${escape(nameOf(item))}</strong>
      <small>${escape(meta(item))} · #${item.id}</small></span>
      ${local.has(item.id)?'<em>已收录</em>':''}<span class="candidate-tick">${icon('check',15)}</span>`
    $('input',label).onchange=e=>{
      if(e.target.checked)selection.set(item.id,item)
      else selection.delete(item.id)
      nextButton()
    }
    results.append(label)
  }
  search.scrollTop=0
}
function matchLocal(value) {
  const needle=normalize(value.replace(/^#/,''))
  return [...local.values()].filter(x=>String(x.id)===needle ||
    [x.title,x.original,x.series,x.query,x.aliases].some(v=>v&&normalize(v).includes(needle)))
}
function suggestions() {
  const names=[...new Set([...local.values()].map(x=>x.series).filter(Boolean))]
  message.textContent='搜索后可以一次勾选多季动画、电影和漫画。'
  results.innerHTML=names.length?'<p class="editor-caption">继续补充已有系列</p><div class="suggestions"></div>':''
  for(const name of names.slice(0,8)){
    const button=document.createElement('button')
    button.textContent=name
    button.onclick=()=>{query.value=name;find('.lookup').requestSubmit()}
    find('.suggestions').append(button)
  }
}
function stopSearch(){
  controller?.abort()
  controller=null
  submitSearch.disabled=false
  submitSearch.textContent='搜索'
}
query.oninput=()=>{
  stopSearch()
  fail()
  tab='全部'
  const value=query.value.trim()
  if(!value)return suggestions()
  const matches=matchLocal(value)
  message.textContent=matches.length?'本地已有 '+matches.length+' 条，可直接编辑或联网查找更多。':'按回车联网查找动画、漫画和电影。'
  display(matches)
}
find('.lookup').onsubmit=async e=>{
  e.preventDefault()
  const value=query.value.trim()
  if(!value)return
  stopSearch()
  fail()
  const abort=new AbortController()
  controller=abort
  ranQuery=value
  tab='全部'
  submitSearch.disabled=true
  submitSearch.textContent='搜索中'
  message.textContent='正在查询 Bangumi…'
  const matches=matchLocal(value)
  display(matches)
  try {
    const {items,warnings}=await request('search',{query:value},abort.signal)
    if(abort.signal.aborted)return
    const merged=new Map(items.map(x=>[x.id,local.get(x.id)||x]))
    for(const x of matches)merged.set(x.id,x)
    const fresh=[...merged.values()].filter(x=>!local.has(x.id)).length
    message.textContent=merged.size?'找到 '+merged.size+' 条，'+fresh+' 条可新增。已收录的作品也可以修改。':'没有找到匹配作品，试试日文名或 Bangumi ID。'
    display([...merged.values()])
    if(warnings?.length) fail(warnings.join(' '))
  }catch(err){
    if(!abort.signal.aborted){message.textContent='联网搜索未完成，已保留本地匹配。';fail(err.message)}
  }finally{if(controller===abort)stopSearch()}
}
function draft(item) {
  item={...item,...drafts.get(item.id)}
  const name=nameOf(item)
  const row=document.createElement('fieldset')
  row.className='edit-row'
  row.dataset.id=item.id
  const states={active:'在追',planned:'想看',done:'已看完',paused:'暂停'}
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date())
  const status=item.status||((item.date>today||item.movie||(!item.date&&item.kind==='anime'))?'planned':'active')
  row.innerHTML=`<div class="edit-identity">${poster(item)}
    <div><input class="item-title" aria-label="作品名" required maxlength="200" value="${escape(name)}">
    <small>${escape(meta(item))} · <a href="https://bgm.tv/subject/${item.id}" target="_blank" rel="noreferrer">Bangumi #${item.id} ↗</a></small></div></div>
    <div class="edit-fields">
      <div><small>状态</small><div class="format"><select aria-label="${escape(name)}的状态">${Object.entries(states).map(([k,v])=>`<option value="${k}" ${status===k?'selected':''}>${v}</option>`).join('')}</select></div></div>
      ${item.movie?'':`<label><small>${item.kind==='manga'?'阅读':'观看'}进度</small>
      <span class="editor-number"><input class="ep" type="number" inputmode="numeric" min="0" ${item.total?'max="'+item.total+'"':''} step="1" placeholder="未填" value="${item.progress??''}">
      <span>${item.total?'/ '+item.total+' ':''}${unit(item)}</span></span></label>`}
      <label><small>个人评分</small><span class="editor-number">${icon('star',14)}<input class="score" aria-label="${escape(name)}的评分" type="number" inputmode="decimal" step="0.1" min="0" max="10" placeholder="未评" value="${item.rating??''}"><span>/ 10</span></span></label>
    </div>`
  const statusField=$('select',row),progress=$('.ep',row)
  if(progress) {
    statusField.onchange=()=>{
      if(statusField.value==='done'&&item.total)progress.value=item.total
    }
    progress.oninput=()=>{
      if((statusField.value==='done'&&item.total&&progress.valueAsNumber!==item.total) || (statusField.value==='planned'&&progress.valueAsNumber>0)) {
        statusField.value='active'
        statusField.dispatchEvent(new Event('change'))
      }
    }
  }
  return row
}
function edit() {
  if(!selection.size)return
  fail()
  heading.textContent=direct?'编辑记录':'评分与进度'
  search.hidden=true
  details.hidden=false
  const selected=[...selection.values()]
  const known=[...new Set(selected.map(x=>x.series).filter(Boolean))]
  const related=matchLocal(ranQuery).find(x=>x.series)
  const inferred=ranQuery && !/^#?\d+$/.test(ranQuery)?ranQuery:nameOf(selected[0]).slice(0,100)
  series.value=seriesDraft || (known.length===1?known[0]:known.length>1?'':related?.series||inferred)
  if(direct)series.value=selected[0].series||''
  series.placeholder=known.length>1?'保留各自的系列名':'输入或选择已有系列'
  find('#series-options').innerHTML=[...new Set([...local.values()].map(x=>x.series).filter(Boolean))].map(s=>`<option value="${escape(s)}"></option>`).join('')
  find('.mark-done').hidden=selected.length<2
  rows.replaceChildren(...selected.map(draft))
  setupPickers(rows)
  details.scrollTop=0
  foot.innerHTML=`${direct?'':`<button class="editor-back">${icon('back',15)}重选</button>`}
    <small>仅保存到本机，发布后评分将公开。</small><button type="submit" form="details-form" class="primary">保存${direct?'修改':' '+selected.length+' 条'}</button>`
  if(!direct)find('.editor-back').onclick=()=>{
    seriesDraft=series.value
    for(const row of all('.edit-row',rows)) {
      drafts.set(Number(row.dataset.id),{query:$('.item-title',row).value,status:$('select',row).value,
        progress:number($('.ep',row)), rating:number($('.score',row))})
    }
    fail()
    showSearch()
  }
}
find('.mark-done').onclick=()=>{
  for(const select of all('select',rows)) {
    select.value='done'
    select.dispatchEvent(new Event('change'))
  }
}
const number=input=>!input||input.value===''?null:input.valueAsNumber
details.onsubmit=async e=>{
  e.preventDefault()
  if(saving)return
  fail()
  const edits=all('.edit-row',rows).map(row=>{
    const id=Number(row.dataset.id),item=selection.get(id)
    return {id,title:$('.item-title',row).value.trim(),series:series.value.trim()||item.series||'',
      status:$('select',row).value,progress:number($('.ep',row)),rating:number($('.score',row))}
  })
  if(edits.some(x=>!x.title))return fail('作品名不能为空')
  const submit=$('.primary',foot)
  const label=submit.textContent
  submit.textContent='保存中…'
  saving=true
  details.inert=foot.inert=true
  try {
    const {ids,warnings}=await request('save',{version,edits})
    try{sessionStorage.setItem('library-notice','已在本地保存 '+ids.length+' 条记录。'+warnings.join(' '))}catch{}
    history.replaceState(null,'','#work-'+ids[0])
    location.reload()
  } catch(err) {
    saving=false
    submit.textContent=label
    details.inert=foot.inert=false
    fail(err.message)
  }
}
async function openEditor(id){
  if(modal.open)return
  direct=Boolean(id)
  selection.clear()
  drafts.clear()
  query.value=ranQuery=seriesDraft=''
  fail()
  heading.textContent=direct?'编辑记录':'添加作品'
  search.hidden=details.hidden=true
  foot.textContent='正在读取本地清单…'
  modal.showModal()
  const abort=new AbortController()
  controller=abort
  try{
    const data=await request('library',{},abort.signal)
    if(abort.signal.aborted)return
    version=data.version
    local.clear()
    for(const item of data.items)local.set(item.id,item)
    if(direct) {
      if(!local.has(id))throw Error('此条记录已变化，请刷新页面')
      selection.set(id,local.get(id))
      edit()
    } else {
      showSearch()
      suggestions()
    }
  }catch(err){if(!abort.signal.aborted){fail(err.message);foot.replaceChildren()}}
}
launcher.onclick=()=>openEditor()
for(const work of all('.work')) {
  const button=document.createElement('button')
  button.className='edit-item'
  button.innerHTML=icon('pen',16)
  button.title='编辑评分与进度'
  button.setAttribute('aria-label','编辑'+$('h3',work).textContent.trim()+'的评分与进度')
  button.onclick=()=>openEditor(Number(work.id.slice(5)))
  const actions=document.createElement('div')
  actions.className='work-actions'
  actions.append(button)
  const eventLink=$('.add-event',work)
  if(eventLink) actions.append(eventLink)
  work.append(actions)
}
dispatchEvent(new Event('resize'))
find('.editor-close').onclick=()=>{if(!saving)modal.close()}
modal.addEventListener('cancel',e=>{if(saving)e.preventDefault()})
modal.addEventListener('click',e=>{if(e.target===modal&&!saving)modal.close()})
modal.addEventListener('close',stopSearch)
try{
  const text=sessionStorage.getItem('library-notice')
  if(text){
    sessionStorage.removeItem('library-notice')
    const note=document.createElement('div')
    note.className='library-notice'
    note.setAttribute('role','status')
    note.textContent=text
    document.body.append(note)
    setTimeout(()=>note.remove(),4000)
  }
}catch{}
