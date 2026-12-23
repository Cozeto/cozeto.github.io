import { site, esc, icon, join } from './lib.mjs'
const navigation = [['/', '首页'],['/notes/','笔记'],['/media/','追番'],['/about/','关于']]
const brand = esc(site.name)

export function layout({ path, title, description, body, image = '/images/city.webp', article = false }) {
  const home = path === '/'
  const active = article ? '/notes/' : path
  const fullTitle = home ? brand : esc(title)+' · '+brand
  const nav = navigation.map(([url, text]) =>
    `<a href="${url}" ${url===active?'aria-current="page"':''}>${text}</a>`)
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${fullTitle}</title>
  <meta name="description" content="${esc(description || site.bio.join(''))}">
  <meta name="color-scheme" content="light dark">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <meta property="og:title" content="${fullTitle}">
  <meta property="og:image" content="${site.url}${esc(image)}">
  <meta property="og:type" content="${article ? 'article':'website'}">
  <link rel="canonical" href="${site.url}${esc(path)}">
  <link rel="icon" href="/images/kozetor.jpg">
  <link rel="apple-touch-icon" href="/images/kozetor.jpg">
  <link rel="alternate" type="application/rss+xml" title="${brand} 的笔记" href="/feed.xml">
  <link rel="preload" as="font" type="font/woff2" href="/static/inter.woff2" crossorigin>
  <script>
    const mode = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    try { document.documentElement.dataset.theme = localStorage.getItem('theme') || mode }
    catch { document.documentElement.dataset.theme = mode }
    ${home ? `const route = location.hash.slice(1).split('?')[0]
    if (route === '/about' || route === '/tags') location.replace(route==='/tags'?'/notes/':'/about/')
    if (/^\\/note\\/[^/]+$/.test(route)) location.replace('/notes/' + route.slice(6) + '/')` : ''}
  </script>
  ${article?'<link rel="stylesheet" href="/static/katex.min.css"><link rel="stylesheet" href="/static/highlight.css">':''}
  <link rel="stylesheet" href="/static/style.css">
  ${path==='/media/'?'<link rel="stylesheet" href="/static/pickers.css">':''}
  <script type="module" src="/static/main.js"></script>
</head>
<body class="${home?'home':'inside'}" id="top">
  <a href="#main" class="skip">跳至内容</a>
  <header class="top"><div class="wrap bar">
    <a href="/" class="brand"><img src="/images/kozetor.jpg" alt="" width="38" height="38">${brand}</a>
    <nav aria-label="主导航" id="navigation">${join(nav)}</nav>
    <div class="tools">
      <button class="glass search-btn" aria-label="搜索全站" aria-haspopup="dialog">${icon('search',19)}<kbd>⌘ K</kbd></button>
      <button class="glass mode" aria-label="切换深浅色">${icon('moon')}${icon('sun')}</button>
      <button class="glass menu" aria-label="导航菜单" aria-controls="navigation" aria-expanded="false">${icon('menu')}${icon('x')}</button>
    </div>
  </div></header>
  <main id="main">${body}</main>
  <footer class="wrap"><span>© ${new Date().getFullYear()} ${brand}</span><a href="/feed.xml">${icon('rss',15)} RSS</a><a href="${site.github}">GitHub ${icon('arrow-up-right',15)}</a><a href="#top" aria-label="回到顶部">${icon('arrow-up',19)}</a></footer>
  <dialog id="search" aria-label="全站搜索">
    <form method="dialog">${icon('search',22)}<input autofocus type="search" autocomplete="off" aria-label="搜索关键词" placeholder="搜索笔记、动画、漫画和电影"><button aria-label="关闭搜索">${icon('x')}</button></form>
    <div class="results" aria-live="polite"></div>
  </dialog>
</body>
</html>`
}
