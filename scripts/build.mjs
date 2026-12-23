import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { esc, json, site } from '../src/lib.mjs'
import { readNotes } from '../src/notes.mjs'
import { layout } from '../src/layout.mjs'
import { home, library, about, detail } from '../src/pages.mjs'
import { calendar } from '../src/media-page.mjs'
import { mediaDetails, calendarEvent, mediaIndex } from '../src/media-data.mjs'
import { sync } from './media.mjs'

if (resolve('.')!==fileURLToPath(new URL('..',import.meta.url)).replace(/[\\/]$/,'')) {
  throw Error('请在项目根目录运行 npm run build')
}
const manifest = json('content/media.json')
const cache = await sync(manifest, json('content/media-cache.json'), {offline:true})
const items = mediaDetails(cache, json('content/media-news.json'))
const notes = readNotes()
const pages = new Map([
  ['/', home(notes)], ['/notes/',library(notes)], ['/media/',calendar(items,manifest.length)],
  ['/about/',about(notes)]
])
notes.forEach((n,i) => pages.set(n.href,detail(n,notes[(i+1)%notes.length]!==n?notes[(i+1)%notes.length]:null)))
const index = [
  ...notes.map(({title,href,summary,tags,search})=>({title,href,summary,tags,search,type:'笔记'})),
  ...mediaIndex(items)
]

function output(path, data) {
  const file = 'dist' + path
  mkdirSync(dirname(file), {recursive:true})
  writeFileSync(file, data)
}
function copy(file, dest) {
  cpSync('node_modules/'+file,'dist/static/'+dest, {recursive:true})
}
rmSync('dist', {force:true,recursive:true})
cpSync('public','dist',{recursive:true})
mkdirSync('dist/static', {recursive:true})
for(const name of ['main.js','sound.js','style.css','pickers.js','pickers.css']) cpSync('src/'+name,'dist/static/'+name)
copy('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2','inter.woff2')
copy('katex/dist/katex.min.css','katex.min.css')
copy('katex/dist/fonts','fonts')
copy('highlight.js/styles/github-dark.min.css','highlight.css')
for(const pkg of ['lucide-static','@fontsource-variable/inter','katex','highlight.js']) {
  copy(pkg+'/LICENSE','licenses/'+pkg.split('/').at(-1)+'.txt')
}

for(const [path,html] of pages) output(decodeURIComponent(path)+'index.html', html)
for (const item of items) {
  const event = calendarEvent(item)
  if (event) output('/media/'+item.id+'.ics', event)
}
output('/search.json', JSON.stringify(index))
output('/.nojekyll','')
output('/404.html',layout({path:'/404.html',title:'没有找到这一页',body:`
  <section class="wrap sub"><h1>404</h1><p>没有找到这一页。<a class="more" href="/">返回首页</a></p></section>`}))
output('/sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...pages.keys()].map(path=>`<url><loc>${esc(site.url+path)}</loc></url>`).join('\n')}</urlset>`)
output('/feed.xml',`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>${esc(site.name)} 的笔记</title><link>${site.url}</link>
<description>${esc(site.bio.join(''))}</description><language>zh-CN</language>
${notes.map(n=>`<item><title>${esc(n.title)}</title><link>${site.url+n.href}</link>
<guid>${site.url+n.href}</guid><description>${esc(n.summary)}</description>
<pubDate>${new Date(n.date).toUTCString()}</pubDate></item>`).join('\n')}</channel></rss>`)
output('/robots.txt','User-agent: *\nAllow: /\nSitemap: '+site.url+'/sitemap.xml\n')

// Fail before publishing if a post references a missing local asset or another absent post.
for (const [path, html] of pages) {
  for(const [,url] of html.matchAll(/\b(?:src|href|poster)="(\/(?!\/)[^"?#]*)[?#"]?/g)) {
    if (!existsSync('dist'+decodeURIComponent(url))) throw Error(`${path} 找不到 ${url}`)
  }
}
console.log(`已生成 ${pages.size} 个页面 · ${notes.length} 篇笔记 · ${items.length} 部作品`)
