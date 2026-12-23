import { icon, cleanUrl, esc, join } from './lib.mjs'
import { layout } from './layout.mjs'
import { types, days, statuses, dateText, chinaDate } from './media-data.mjs'

const external = url => `href="${esc(cleanUrl(url))}" target="_blank" rel="noreferrer"`
const calendarLink = item => `<a class="add-event" aria-label="将${esc(item.title)}加入日历" href="/media/${item.id}.ics" download="${esc(item.title)}.ics" title="下载日历文件">${icon('calendar-plus',17)}加入日历</a>`
const totalWatched = list => list.reduce((n,x)=>n+(x.kind==='anime' ? x.progress || 0 : 0),0)

function spotlight(item) {
  if (!item) return ''
  const daysLeft = (Date.parse(item.release)-Date.parse(chinaDate()))/86400000
  const weekday = days[(new Date(item.release).getUTCDay()+6)%7]
  return `<section class="premiere" aria-label="即将到来">
    <img src="${esc(cleanUrl(item.artwork,{image:true}))}" alt="" fetchpriority="high">
    <div class="premiere-copy">
      <div class="premiere-kicker">${icon('clapperboard',17)}<span data-until="${item.release}" data-premiere="${item.premiere}">${daysLeft?'距'+item.premiere+'还有 '+daysLeft+' 天':'今天'+item.premiere}</span></div>
      <h2>${esc(item.title)}</h2>
      <a class="release" ${external(item.source||item.url)}><time datetime="${item.release}">${dateText(item.release)}</time> · ${weekday} ${icon('arrow-up-right',15)}</a>
      <div class="premiere-links">${calendarLink(item)}
        ${item.trailer?`<a ${external(item.trailer)}>${icon('play',16)}观看预告</a>`:''}
      </div>
    </div>
  </section>`
}

function infoLine(item) {
  const { weekday, nextDate, time, progress, total, kind, status, date, premiere } = item
  const progressText = progress != null && kind !== 'movie' ?
    `${progress}${total?' / '+total:''} ${kind==='anime'?'集':'话'}` : ''
  const parts = []
  if (item.onBreak) {
    parts.push('休刊中', item.resume ? '预计 '+item.resume+' 年内复刊' : '复刊时间待定')
  } else if (item.publication && (!weekday || item.publication.includes(days[weekday-1]))) {
    parts.push(item.publication)
  } else if (weekday) {
    parts.push([nextDate?.slice(5).replace('-','/'),days[weekday-1],time || item.airtime].filter(Boolean).join(' '))
  } else if (kind !== 'manga' && date) {
    if (status === 'planned') {
      parts.push(dateText(date)+(item.period || '')+' '+premiere)
      if (item.airtime) parts.push(item.airtime+' 北京时间')
    }
    else parts.push(date.slice(0,4))
  } else if (item.upcoming) {
    parts.push(kind==='movie'?'上映日期待定':'开播日期待定')
  } else if (!['done','paused'].includes(status)) parts.push('排期待定')
  if (progressText) parts.push(progressText)
  return esc(parts.join(' · '))
}

function work(item) {
  const {id, title, series, kind, status, statusText, weekday, source, cover, release} = item
  const label = (series && title.startsWith(series) ? title.slice(series.length).trim() : title) ||
    (kind === 'manga'?'原作漫画':'电视动画')
  const poster = cover && cleanUrl(cover,{image:true})
  const tag = {anime:'tv',manga:'book-open',movie:'clapperboard'}[kind]
  const meta = infoLine(item)
  return `<div id="work-${id}" class="work" data-kind="${kind}" data-status="${status}" data-day="${weekday||0}" data-search="${esc([series,title,item.original,types[kind],item.aliases].join(' '))}">
    <a class="poster" ${external(item.url)} aria-label="在 Bangumi 查看${esc(title)}（${types[kind]}）">
      ${icon(tag,24)}${poster?`<img referrerpolicy="no-referrer" alt="" loading="lazy" src="${esc(poster)}">`:''}
    </a>
    <div class="work-info">
      <div class="work-label">${icon(tag,14)}${types[kind]} <span>${status==='done'?icon('circle-check',14):''}${statusText}</span>
        ${item.rating!=null?`<strong class="my-rating" aria-label="个人评分 ${item.rating} 分，满分 10 分" title="我的评分 · 满分 10 分">${icon('star',13)}${item.rating.toFixed(1)}</strong>`:''}
      </div>
      <div class="work-title">
        <h3><a ${external(item.url)} title="${esc(item.original)}">${esc(label)} ${icon('arrow-up-right',14)}</a></h3>
        ${item.chapter?`<a class="chapter" ${external(item.reader)}>连载至第 ${item.chapter} 话 ${icon('arrow-up-right',13)}</a>`:''}
      </div>
      ${source?`<a class="news" ${external(source)} title="查看公告">${meta} ${icon('external-link',12)}</a>`:`<p>${meta}</p>`}
    </div>
    ${release?calendarLink(item):''}
  </div>`
}

function group(name, list) {
  const count = totalWatched(list)
  const movies = list.filter(x=>x.kind==='movie' && x.status==='done').length
  const summary = [count && count+' 集',movies && movies+' 部电影'].filter(Boolean).join(' · ')
  return `<section class="collection">
    <div class="series-head"><h2>${esc(name)}</h2>${summary?`<span>已看 ${summary}</span>`:''}</div>
    <div class="series-list">${join(list.map(work))}</div>
    ${list.length>4?`<button class="fold-series" aria-expanded="false" hidden><span>展开更多</span>${icon('chevron-down',15)}</button>`:''}
  </section>`
}

function upcomingDates(items) {
  const dated = items.filter(x=>x.release).sort((a,b)=>a.release.localeCompare(b.release))
  if (dated.length<2) return ''
  return `<div class="date-list" aria-label="近期档期">${join(dated.slice(0,3).map(x=>`
    <a href="#work-${x.id}" title="${esc(x.title)} · ${esc(x.premiere)}">
      <time datetime="${x.release}">${x.release.replaceAll('-','.')}</time>
      <span>${esc(x.title)}</span>${icon('arrow-up-right',14)}
    </a>`))}</div>`
}

export function calendar(items, manifestLength) {
  const groups = new Map()
  const front = items.filter(x=>x.release && x.artwork).sort((a,b)=>a.release.localeCompare(b.release))[0]
  const priority = {active:0,planned:1,paused:2,done:3}
  for (const item of [...items].sort((a,b)=>priority[a.status]-priority[b.status] ||
      (a.nextDate||'').localeCompare(b.nextDate||'') || (a.weekday||8)-(b.weekday||8))) {
    const name = item.series || '其他作品'
    if (!groups.has(name)) groups.set(name,[])
    groups.get(name).push(item)
  }
  const watched = totalWatched(items)
  const reading = items.filter(x=>x.kind==='manga' && x.status==='active').length
  const films = items.filter(x=>x.kind==='movie' && x.status==='done').length
  const totals = [watched && '已看 '+watched+' 集动画', films && films+' 部电影', reading && '在追 '+reading+' 部漫画'].filter(Boolean)
  const week = days.map((day,i)=>({day,n:i+1,count:items.filter(x=>x.weekday===i+1).length})).filter(x=>x.count)
  const ordered = [...groups].sort(([,a],[,b])=>Math.min(4,b.length)-Math.min(4,a.length))
  const filter = (key, text) => `<button data-status-filter="${key}" aria-pressed="${key==='all'}">${text}</button>`
  return layout({ path:'/media/', title:'追番日历', description:'我的动画、漫画和电影收藏，记录观看进度、连载消息和放送日期。', body:`
    <div class="wrap sub media">
      <div class="media-head"><h1>追番日历</h1><p>${totals.join(' · ')}</p></div>
      ${spotlight(front)}
      ${upcomingDates(items)}
      ${manifestLength>items.length ? `<p class="notice">${manifestLength-items.length} 部作品等待同步。</p>`:''}
      ${items.length ? `<div class="media-bar">
        <div class="switch" role="group" aria-label="按追番状态筛选">${filter('all','全部')}${join(Object.entries(statuses).filter(([k])=>items.some(x=>x.status===k)).map(([k,v])=>filter(k,v)))}</div>
        <div class="media-controls">
        <label class="find-series">${icon('search',16)}<input type="search" aria-label="搜索系列或篇章" placeholder="搜索系列或篇章" autocomplete="off"></label>
        ${week.length?`<label class="format weekly">${icon('calendar-days',16)}<select aria-label="按更新日筛选">
          <option value="0">更新日</option>${join(week.map(x=>`<option data-week="${x.n}" value="${x.n}">${x.day} · ${x.count} 部</option>`))}
        </select>${icon('chevron-down',14)}</label>`:''}
        <label class="format">${icon('list-filter',17)}
          <select aria-label="按作品类型筛选"><option value="all">全部类型</option>${join(Object.entries(types).map(([k,v])=>`<option value="${k}">${v}</option>`))}</select>${icon('chevron-down',14)}
        </label>
        </div>
      </div>
      <div class="collections">${join(ordered.map(([name,list])=>group(name,list)))}</div>
      <p class="empty" aria-live="polite" hidden>没有符合条件的作品。<button class="more" data-all>查看全部</button></p>
      <p class="credits">作品与封面来自 <a ${external('https://bgm.tv/')}>Bangumi ${icon('arrow-up-right',13)}</a>。档期以标注地区为准，时间均为北京时间。漫画的连载状态与个人阅读进度分开记录。</p>`:
        !manifestLength?'<p class="empty">还没有收录作品。</p>':''}
    </div>` })
}
