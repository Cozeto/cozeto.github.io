const $ = (key, root=document) => root.querySelector(key)
const all = (key, root=document) => [...root.querySelectorAll(key)]
const html = document.documentElement
const header = $('.top')
const menu = $('.menu')
function showMenu(state) {
  header.classList.toggle('expanded',state)
  menu.setAttribute('aria-expanded',String(state))
}
menu.onclick = () => showMenu(!header.classList.contains('expanded'))
document.addEventListener('click', event => {
  if(!header.contains(event.target) || event.target.closest('a')) showMenu(false)
})
const updateHeader = () => header.classList.toggle('scrolled',scrollY > 24)
updateHeader()
addEventListener('scroll',updateHeader,{passive:true})

const theme = $('.mode')
function labelTheme() {
  theme.title = theme.ariaLabel = html.dataset.theme === 'dark'?'切换至浅色':'切换至深色'
}
labelTheme()
theme.onclick = () => {
  html.dataset.theme = html.dataset.theme==='dark' ? 'light':'dark'
  try { localStorage.setItem('theme',html.dataset.theme) } catch {}
  labelTheme()
}

const search = $('#search')
const field = $('input',search)
const results = $('.results',search)
if(!/Mac|iP(ad|hone)/i.test(navigator.platform)) $('.search-btn kbd').textContent = 'Ctrl K'
let index
let selected = 0
function select(i) {
  const matches = all('a', results)
  if(!matches.length) return
  selected = (i+matches.length)%matches.length
  matches.forEach((el,j)=>el.classList.toggle('selected',j===selected))
  matches[selected].scrollIntoView({block:'nearest'})
}

function renderResults() {
  if (!index) return
  const query = field.value.trim().toLowerCase()
  const words = query.split(/\s+/)
  const scored = index.map(item => {
    const fields = [item.title, item.tags.join(' '), item.summary, item.search].map(v=>v.toLowerCase())
    const scores = words.map(term => fields.findIndex(text=>text.includes(term)))
    return { item, rank:scores.includes(-1)?-1:scores.reduce((a,b)=>a+b,0) }
  }).filter(x=>x.rank>=0).sort((a,b)=>a.rank-b.rank)
  results.replaceChildren()
  const heading = document.createElement('small')
  heading.textContent = query ? (scored.length ? '找到 '+scored.length+' 项' : '没有找到相关内容，试试其他关键词。') : '最近更新'
  results.append(heading)
  for (const { item } of scored.slice(0,query?undefined:5)) {
    const a = document.createElement('a')
    a.href = item.href
    const title = document.createElement('strong')
    const info = document.createElement('span')
    title.textContent = item.title
    const hit = query && item.search.toLowerCase().indexOf(words[0])
    info.textContent = item.type+' · '+(Number.isInteger(hit) && hit>=0 ?
      (hit>16?'…':'')+item.search.slice(Math.max(0,hit-16),hit+56):item.summary)
    a.append(title,info)
    results.append(a)
  }
  results.scrollTop=0
  select(0)
}
async function openSearch() {
  showMenu(false)
  if (search.open) return
  field.value=''
  search.showModal()
  field.focus()
  if(!index) {
    results.textContent='正在读取索引…'
    try {
      const response=await fetch('/search.json')
      if(!response.ok) throw Error()
      index=await response.json()
    } catch { results.textContent='索引暂时不可用，请检查网络后重试。'; return }
  }
  renderResults()
}
all('.search-btn').forEach(btn=>btn.onclick=openSearch)
field.oninput = renderResults
field.onkeydown = event => {
  if(event.isComposing) return
  if(event.key==='Enter') {
    event.preventDefault()
    all('a',results)[selected]?.click()
  }
  if(['ArrowDown','ArrowUp'].includes(event.key)) {
    event.preventDefault()
    select(selected+(event.key==='ArrowDown'?1:-1))
  }
}
results.onclick=event=>{ if(event.target.closest('a')) search.close() }
all('dialog').forEach(dialog=>dialog.addEventListener('click',event=>{
  if(event.target===dialog) dialog.close()
}))
document.addEventListener('keydown',event=>{
  if(event.key==='Escape') showMenu(false)
  if((event.metaKey||event.ctrlKey) && event.key.toLowerCase()==='k') {
    event.preventDefault()
    if (!document.querySelector('dialog[open]')) openSearch()
  }
})

const video = $('.scene video')
if (video) {
  const control = $('.motion')
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let visible = false
  let userChoice
  try { userChoice = localStorage.getItem('city-motion') } catch {}
  let enabled = userChoice !== 'off' && !reduce.matches && !navigator.connection?.saveData

  function label() {
    control.dataset.playing = String(!video.paused)
    control.title = control.ariaLabel = video.paused ? '播放背景视频' : '暂停背景视频'
  }
  function update() {
    if (!enabled || !visible || document.hidden) {
      video.pause()
      return
    }
    if (!video.hasAttribute('src')) video.src = video.dataset.src
    video.play().catch(label)
  }
  video.addEventListener('play',label)
  video.addEventListener('pause',label)
  video.addEventListener('error',()=>{
    control.hidden = true
    video.hidden = true
  })
  control.hidden = false
  control.onclick = () => {
    enabled = video.paused
    userChoice = enabled?'on':'off'
    try { localStorage.setItem('city-motion',userChoice) } catch {}
    update()
  }
  new IntersectionObserver(([entry])=>{
    visible = entry.isIntersecting
    update()
  }).observe(video)
  document.addEventListener('visibilitychange',update)
  reduce.addEventListener('change',event=>{
    enabled = userChoice !== 'off' && !event.matches && !navigator.connection?.saveData
    update()
  })
}

const sound = $('.sound')
if (sound) sound.onclick = async () => {
  sound.disabled=true
  try {
    const { toggle } = await import('./sound.js')
    const playing = await toggle()
    sound.setAttribute('aria-pressed',String(playing))
    sound.title=sound.ariaLabel=playing?'暂停风声':'播放风声'
    $('span:last-child',sound).textContent=playing?'暂停风声':'夜风'
  } catch { $('span:last-child',sound).textContent='音频不可用' }
  finally { sound.disabled=false }
}

const filters=all('[data-tag]')
if(filters.length) {
  function applyTag() {
    const query = new URLSearchParams(location.search).get('tag')
    const active=filters.find(b=>b.dataset.tag===query) || filters[0]
    filters.forEach(b=>b.setAttribute('aria-pressed',String(b===active)))
    let count=0
    all('.row').forEach(row=>{
      row.hidden=Boolean(active.dataset.tag) && !JSON.parse(row.dataset.tags).includes(active.dataset.tag)
      if(!row.hidden) count++
    })
    $('.library .section-head h2').textContent='共 '+count+' 篇'
  }
  filters.forEach(button=>button.onclick=()=>{
    const tag=button.dataset.tag
    history.pushState(null,'',tag?'?tag='+encodeURIComponent(tag):location.pathname)
    applyTag()
  })
  addEventListener('popstate',applyTag)
  applyTag()
}

if($('.media-bar')) {
  const {setupPickers}=await import('./pickers.js')
  const refreshPickers=setupPickers($('.media-controls'))
  const works=all('.work')
  const tabs=all('[data-status-filter]')
  const format=$('.format:not(.weekly) select')
  const days=$('.weekly select')
  const finder=$('.find-series input')
  const groups=all('.collection').map(el=>({el,rows:all('.work',el),fold:$('.fold-series',el)}))
  const normalize=text=>text.normalize('NFKC').toLowerCase().replace(/[\s·！!]/g,'')
  const expanded=new Set()
  const grid=$('.collections')
  const wide=matchMedia('(min-width:821px)')
  function pack() {
    grid.classList.toggle('packed',wide.matches)
    if(!wide.matches) return
    // Let a long series expand independently of its neighbour.
    const heights=groups.map(({el})=>el.offsetHeight)
    groups.forEach(({el},i)=>{
      if(heights[i]) el.style.gridRowEnd='span '+Math.ceil((heights[i]+20)/6)
    })
  }
  addEventListener('resize',pack)
  document.fonts.ready.then(pack)
  const countdown=$('[data-until]')
  if (countdown) {
    const label=countdown.dataset.premiere
    const tick=()=>{
      const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date())
      const left=(Date.parse(countdown.dataset.until)-Date.parse(today))/86400000
      if(left<0) $('.premiere').hidden=true
      else countdown.textContent=left?'距'+label+'还有 '+left+' 天':'今天'+label
    }
    tick()
    document.addEventListener('visibilitychange',tick)
    setInterval(tick,60000)
  }
  let status='all'
  function update() {
    const terms=finder.value.trim().split(/\s+/).map(normalize)
    const matched=works.filter(w=>(format.value==='all'||w.dataset.kind===format.value) &&
      (status==='all'||w.dataset.status===status) && terms.every(t=>normalize(w.dataset.search).includes(t)))
    const day=days?.value || '0'
    const filtered=day!=='0'||status!=='all'||format.value!=='all'||finder.value.trim()
    const visible=new Set(matched.filter(w=>day==='0'||w.dataset.day===day))
    tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.statusFilter===status)))
    for(const {el,rows,fold} of groups) {
      const open=expanded.has(el)
      rows.forEach((row,i)=>{row.hidden=!visible.has(row)||Boolean(fold&&!filtered&&!open&&i>=3)})
      el.hidden=rows.every(row=>row.hidden)
      if(!fold) continue
      fold.hidden=Boolean(filtered)
      fold.setAttribute('aria-expanded',String(open))
      $('span',fold).textContent=open?'收起':'展开其余 '+(rows.length-3)+' 条'
    }
    $('.empty').hidden=visible.size>0
    pack()
  }
  function reset() {
    if(days) days.value='0'
    finder.value=''
    status='all'
    format.value='all'
    refreshPickers()
    update()
  }
  function reveal() {
    const target=document.getElementById(location.hash.slice(1))
    if(target?.classList.contains('work')) {
      expanded.add(target.closest('.collection'))
      reset()
      target.scrollIntoView({block:'center'})
    }
  }
  tabs.forEach(b=>b.onclick=()=>{status=b.dataset.statusFilter;update()})
  for(const {el,fold} of groups) if(fold) fold.onclick=()=>{
    if(expanded.has(el)) expanded.delete(el)
    else expanded.add(el)
    update()
    if(!expanded.has(el) && el.getBoundingClientRect().top<72) el.scrollIntoView({block:'start'})
  }
  if(days) days.onchange=update
  finder.oninput=update
  for(const link of all('.date-list a')) link.onclick=()=>{if(link.hash===location.hash) reveal()}
  format.onchange=update
  $('[data-all]').onclick=reset
  for(const img of all('.poster img')) {
    img.onerror=()=>img.remove()
    if(img.complete&&!img.naturalWidth) img.remove()
  }
  addEventListener('hashchange',reveal)
  results.addEventListener('click',event=>{
    if(event.target.closest('a')?.hash===location.hash) reveal()
  })
  update()
  reveal()
}

if($('article')) {
  const line=$('.reading-line')
  const links=all('aside a').map(link=>[link,document.getElementById(decodeURIComponent(link.hash.slice(1)))])
  function readPosition() {
    const fraction=Math.min(1,scrollY/Math.max(1,html.scrollHeight-innerHeight))
    line.style.transform='scaleX('+fraction+')'
    const focus=(fraction===1 ? links.at(-1) : links.findLast(([,target])=>target?.getBoundingClientRect().top<150))?.[0]
    for(const [link] of links) {
      if (link===focus && !link.classList.contains('here')) {
        const panel=link.parentElement
        const bounds=link.getBoundingClientRect(),area=panel.getBoundingClientRect()
        if(bounds.top<area.top || bounds.bottom>area.bottom) panel.scrollTop += bounds.top-area.top-50
      }
      link.classList.toggle('here',link===focus)
    }
  }
  addEventListener('scroll',readPosition,{passive:true})
  addEventListener('resize',readPosition)
  readPosition()
  all('.mobile-toc a').forEach(a=>a.onclick=()=>{ $('.mobile-toc').open=false })
  const share=$('.share')
  share.onclick=async()=>{
    try {
      await navigator.clipboard.writeText(location.href)
      $('span',share).textContent='已复制'
      setTimeout(()=>$('span',share).textContent='复制链接',1600)
    } catch { window.prompt('复制链接',location.href) }
  }
  const lightbox=$('.lightbox')
  all('.figure').forEach(link=>link.onclick=e=>{
    if(e.ctrlKey||e.metaKey) return
    e.preventDefault()
    const image=$('img',lightbox)
    image.src=link.href
    image.alt=$('img',link).alt
    lightbox.showModal()
  })
}
