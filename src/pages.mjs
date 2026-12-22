import { esc, join, site, icon, dateText, githubIcon } from './lib.mjs'
import { layout } from './layout.mjs'

const github = `<a href="${site.github}" target="_blank" rel="noopener" class="btn solid">${githubIcon}GitHub ${icon('arrow-up-right',16)}</a>`
const more = (text, href) => `<a class="more" href="${href}">${text} ${icon('chevron-right',16)}</a>`
const when = note => `<time datetime="${note.date}">${dateText(note.date)}</time>`
const duration = note => note.pdf?'PDF':note.minutes+' 分钟阅读'
const tags = note => join(note.tags.map(tag => `<a class="tag" href="/notes/?tag=${encodeURIComponent(tag)}">${esc(tag)}</a>`))
function paperImage(note, className) {
  return note.cover ? `<img class="${className}" src="${esc(note.cover)}" alt="${esc(note.coverAlt)}">` : ''
}

function noteRow(n, preview = false) {
  return `<a class="row" href="${n.href}" data-tags="${esc(JSON.stringify(n.tags))}">
    ${when(n)}<div><h3>${esc(n.title)}</h3><p>${esc(n.summary)}</p></div>
    ${preview && n.cover ? paperImage(n,'thumbnail') : `<small>${duration(n)}</small>`}${icon('arrow-up-right',18)}
  </a>`
}

export function home(notes) {
  const picks = site.featured.map(item => {
    const note = notes.find(n => n.id === item.id)
    if (!note) return ''
    return `<a class="feature" href="${note.href}">
      <div class="cover">${paperImage(note,'paper-art')}</div>
      <div class="card-content">
        <div class="kicker">${esc(item.category)}</div>
        <h3>${esc(item.title)}</h3>
        <div class="meta">${when(note)}<i></i>${duration(note)}</div>
        <span class="open-note">${icon('arrow-up-right',18)}</span>
      </div>
    </a>`
  })
  return layout({path:'/', body:`
    <section class="hero">
      <div class="scene" aria-hidden="true">
        <video loop muted playsinline disablepictureinpicture preload="none" poster="/images/city.webp" data-src="/images/city.mp4"></video>
      </div>
      <div class="wrap hero-inner">
        <div class="intro">
          <h1 lang="en">Hi, I’m ${esc(site.name)}<span>.</span></h1>
          <p>${site.bio.map(esc).join('<br>')}</p>
          <div class="actions">${github}<a class="btn glass" href="/about/">关于我 ${icon('arrow-right',17)}</a></div>
        </div>
        <div class="atmosphere">
          <button class="sound" aria-label="播放风声" aria-pressed="false" title="播放风声">
            <span aria-hidden="true" class="wave"><i></i><i></i><i></i><i></i><i></i></span><span>夜风</span>
          </button>
          <button class="motion" aria-label="播放背景视频" title="播放背景视频" data-playing="false" hidden>${icon('play',17)}${icon('pause',17)}</button>
        </div>
      </div>
    </section>
    <div class="wrap">
      ${picks.some(Boolean) ? `<section class="picked">
        <div class="section-head"><h2>精选笔记</h2>${more('全部笔记','/notes/')}</div>
        <div class="cards">${join(picks)}</div>
      </section>`:''}
      <section class="recent">
        <div class="section-head"><h2>最近更新</h2>${more('订阅 RSS','/feed.xml')}</div>
        <div class="rows">${join(notes.slice(0,4).map(n=>noteRow(n)))}</div>
      </section>
    </div>` })
}

export function library(notes) {
  const allTags = [...new Set(notes.flatMap(n=>n.tags))]
  return layout({path:'/notes/', title:'笔记', description:'计算机视觉、图形学和算法的学习笔记与论文阅读记录。', body:`
    <div class="wrap sub library">
      <div class="page-head"><h1>笔记</h1><p>论文阅读、算法推导和动手做项目时的记录。</p></div>
      <div class="filters"><button aria-pressed="true" data-tag="">全部</button>
      ${join(allTags.map(tag=>`<button aria-pressed="false" data-tag="${esc(tag)}">${esc(tag)}</button>`))}</div>
      <div class="section-head"><h2 aria-live="polite">共 ${notes.length} 篇</h2>
      <button class="more search-btn">${icon('search',17)} 搜索笔记</button></div>
      <div class="rows">${join(notes.map(n=>noteRow(n,true)))}</div>
    </div>`})
}

export function detail(note, next) {
  const toc = join(note.toc.map(h=>`<a href="#${h.id}" class="level-${h.level}">${esc(h.title)}</a>`))
  return layout({path:note.href, title:note.title, description:note.summary, image:note.cover, article:true, body:`
    <div class="reading-line"></div>
    <div class="wrap article-grid ${toc?'':'no-index'}">
      <article>
        <a class="more" href="/notes/">${icon('arrow-left',17)} 全部笔记</a>
        <h1>${esc(note.title)}</h1>
        <div class="meta">${when(note)}<i></i>${duration(note)}
          <button class="share">${icon('link',15)}<span>复制链接</span></button></div>
        <div class="tags">${tags(note)}</div>
        ${toc ? `<details class="mobile-toc"><summary>文章目录</summary>${toc}</details>`:''}
        <div class="prose">${note.pdf?`<a href="${note.source}">打开 PDF 原文</a><iframe title="${esc(note.title)}" src="${note.source}"></iframe>`:note.html}</div>
        ${next ? `<a class="next" href="${next.href}"><small>继续阅读 ${icon('arrow-right',16)}</small>${esc(next.title)}</a>`:''}
      </article>
      ${toc ? `<aside><h2>文章目录</h2>${toc}</aside>`:''}
    </div>
    <dialog class="lightbox" aria-label="查看插图"><form method="dialog"><button aria-label="关闭图片">${icon('x')}</button></form><img alt=""></dialog>
  `})
}

export function about(notes) {
  return layout({ path:'/about/', title:'关于我', body:`
    <div class="wrap sub about">
      <div class="landscape"><img src="/images/kozetor.jpg" alt="${esc(site.name)} 的头像" width="128" height="128"></div>
      <div class="profile">
        <h1>你好，我是 ${esc(site.name)}<span>.</span></h1>
        <div class="meta">${icon('map-pin',16)} 南京，中国<i></i>南京大学</div>
        <p>正在南京大学攻读硕士学位，目前研究方向是三维智能重建。</p>
        <p>曾是一名OIer/ACMer，现在偶尔也刷一刷算法题。</p>
        <p>这是我想搭建的个人主页，后续会考虑将适合放进html中的兴趣都加进来。</p>
        <div class="actions">${github}<a class="btn glass" href="/notes/">${notes.length} 篇笔记 ${icon('arrow-right',16)}</a></div>
      </div>
    </div>` })
}
