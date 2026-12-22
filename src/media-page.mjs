import { icon, cleanUrl, esc, join } from './lib.mjs'
import { layout } from './layout.mjs'

const days = [...'一二三四五六日'].map(ch=>'周'+ch)
const statuses = {active:'在追',planned:'想看',done:'已看完',paused:'暂停'}
export const types = { anime:'动画', manga:'漫画' }

function work(item, demo) {
  const { weekday, nextDate, time, progress, total, kind, status, title, original, url, cover } = item
  const extra = item.scheduleSource==='manual' ? ' · 手动' : ''
  const timing = weekday ? [nextDate?.slice(5).replace('-','/'), days[weekday-1], time].filter(Boolean).join(' ') + extra :
    ['done','paused'].includes(status) ? '' : '排期待定'
  const poster = cover && cleanUrl(cover,{image:true})
  return `<a id="work-${Number(item.id)}" class="work" href="${esc(cleanUrl(url))}" target="_blank" rel="noreferrer" data-kind="${kind}" data-day="${weekday||0}">
    <div class="poster">${icon(kind==='anime'?'film':'book-open',34)}
      ${poster ? `<img referrerpolicy="no-referrer" alt="" loading="lazy" src="${esc(poster)}">`:''}</div>
    <div class="info">
      <small>${types[kind]} ${demo?'':' · '+statuses[status]}${item.date?' · '+esc(item.date.slice(0,4)):''}</small>
      <h3>${esc(title)} ${icon('arrow-up-right',16)}</h3><p lang="ja">${esc(original)}</p>
      ${demo?'':`<div class="progress">${progress}${total?' / '+total:''} ${kind==='anime'?'集':'话'}</div>`}
      ${timing ? `<b>${icon('calendar-days',15)} ${esc(timing)}</b>`:''}
    </div>
  </a>`
}

export function calendar(items, demoItems, manifestLength) {
  const demo = !items.length && !manifestLength
  const list = [...(demo?demoItems:items)].sort((a,b)=>(a.weekday||8)-(b.weekday||8) || (a.time||'').localeCompare(b.time||''))
  const btn = (num, label) => `<button data-week="${num}" aria-pressed="${num===-1}">
    <span>${label}</span><small>${num===-1?list.length:list.filter(x=>x.weekday===num).length} 部</small></button>`
  return layout({ path:'/media/', title:'追番日历', description:'动画放送时间、漫画更新日和阅读进度。', body:`
    <div class="wrap sub media">
      <div class="page-head"><h1>追番日历</h1><p>动画的放送日、漫画的更新日。</p></div>
      ${demo ? `<p class="notice">${icon('calendar-days')} 暂无个人记录。以下是放送表示例，取自 Bangumi ${esc(list[0]?.syncedAt)} 的快照。</p>`:''}
      ${manifestLength > items.length ? `<p class="notice">${manifestLength-items.length} 部作品等待同步。</p>`:''}
      <div class="week" role="group" aria-label="按更新时间筛选">${btn(-1,'全部')}${join(days.map((day,i)=>btn(i+1,day)))}</div>
      <div class="section-head">
        <h2 aria-live="polite">${demo?'示例清单':'我的清单'}</h2>
        <div class="switch" role="group" aria-label="按作品类型筛选">
          <button aria-pressed="true" data-type="all">全部</button><button aria-pressed="false" data-type="anime">动画</button><button aria-pressed="false" data-type="manga">漫画</button>
        </div>
      </div>
      <div class="works">${join(list.map(x=>work(x,demo)))}</div>
      <p class="empty" ${list.length?'hidden':''}>这一天还没有安排。<button class="more" data-all>查看全部</button></p>
      <p class="credits">数据来自 <a href="https://bgm.tv/" target="_blank" rel="noreferrer">Bangumi ${icon('arrow-up-right',14)}</a>。放送日按原站记录，手动时间为北京时间。排期待定与暂停、已看完的作品可在「全部」中查看。</p>
    </div>` })
}
