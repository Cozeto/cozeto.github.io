import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { renderMarkdown, readNotes } from '../src/notes.mjs'
import { calendar } from '../src/media-page.mjs'
import { json, site } from '../src/lib.mjs'
import { detail, home, library } from '../src/pages.mjs'

const notes=readNotes()
test('首页推荐都能跳到笔记和对应封面', ()=>{
  for(const item of site.featured) {
    const note = notes.find(n=>n.id===item.id)
    assert.ok(note?.cover && note.coverAlt && existsSync('public'+note.cover),item.id)
    assert.ok(note.html.includes('src="'+note.cover+'"'),item.id)
  }
})
test('主页和笔记页复用正文插图，首页包含静音视频和静态封面', ()=>{
  const front = home(notes)
  const archive = library(notes)
  for (const card of site.featured) {
    const note = notes.find(n => n.id === card.id)
    assert.ok(front.includes(`src="${note.cover}"`))
    assert.ok(archive.includes(`src="${note.cover}"`))
  }
  assert.match(front,/<video [^>]*muted playsinline [^>]*preload="none"/)
  assert.match(front,/poster="\/images\/city.webp"/)
  assert.match(front,/data-src="\/images\/city.mp4"/)
  assert.doesNotMatch(archive,/<video/)
})
test('每篇文章使用唯一目录锚点，保留行内公式、中文标题与 Markdown 图片', ()=>{
  const {toc,html}=renderMarkdown('## 同名\n\n点$x^2$。\n\n## 同名\n\n![图](assets/image.png)')
  assert.deepEqual(toc.map(h=>h.id),['同名','同名-2'])
  assert.match(html,/class="katex"/)
  assert.match(html,/src="\/assets\/image.png"/)
  assert.match(html,/width="\d+" height="\d+"/)
})
test('原站文章和公式能完整渲染，无本机资源路径', ()=>{
  for (const id of ['blog_development','edge_reconstruction','flow_matching','point_cloud_upsampling']) {
    assert.ok(notes.some(note=>note.id===id))
  }
  for(const note of notes){
    assert.doesNotMatch(note.html,/katex-error|file:\/\/\/|[A-Z]:\\(?:Work|Users)\\/i, note.id)
    assert.equal(new Set(note.toc.map(h=>h.id)).size,note.toc.length)
    for(const h of note.toc) assert.ok(note.html.includes(`id="${h.id}"`))
    assert.ok(detail(note).includes(note.href))
  }
})
test('忽略不安全的嵌入及链接，代码块可高亮', ()=>{
  const {html}=renderMarkdown('<script>alert(1)</script>\n\n[click](javascript:alert)\n\n![bad](data:text/html,test)\n\n~~~js\nconst n=3\n~~~')
  assert.doesNotMatch(html,/<script|href="javascript|src="data:/i)
  assert.match(html,/hljs-keyword/)
})
test('示例不会混进个人日历，未同步的清单也不显示样例', ()=>{
  const demo = json('content/media-demo.json')
  assert.match(calendar([],demo,0),/示例清单/)
  assert.doesNotMatch(calendar([],demo,1),/示例清单/)
  const real = {...demo[0], id:10, title:'测试用书', progress:9, time:'21:20', weekday:3, scheduleSource:'manual'}
  const result = calendar([real],demo,1)
  assert.match(result,/id="work-10"/)
  assert.match(result,/周三 21:20/)
  assert.doesNotMatch(result,/示例清单/)
  assert.ok(!result.includes(demo[0].title))
})
test('生成的文章页、订阅和搜索索引一致', {skip:!existsSync('dist/search.json')}, ()=>{
  const search = json('dist/search.json')
  const feed = readFileSync('dist/feed.xml','utf8')
  for (const note of notes) {
    assert.ok(existsSync('dist'+decodeURIComponent(note.href)+'index.html'))
    assert.ok(feed.includes(site.url+note.href))
    assert.ok(search.some(row=>row.href===note.href && row.title===note.title))
  }
})
