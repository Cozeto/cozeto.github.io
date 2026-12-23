import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { renderMarkdown, readNotes } from '../src/notes.mjs'
import { calendar } from '../src/media-page.mjs'
import { calendarEvent, mediaDetails } from '../src/media-data.mjs'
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
test('空清单不展示示例，等待同步与每日排期都可单独显示', ()=>{
  assert.match(calendar([],0),/还没有收录/)
  assert.match(calendar([],1),/1 部作品等待同步/)
  assert.doesNotMatch(calendar([],0),/class="work"/)
  const raw = {id:10,title:'测试用书',kind:'manga',status:'active',progress:9,time:'21:20',weekday:3,scheduleSource:'manual'}
  const result = calendar(mediaDetails([raw]),1)
  assert.match(result,/id="work-10"/)
  assert.match(result,/周三 21:20/)
  assert.match(result,/data-week="3"/)
  assert.match(result,/9 话/)
})

test('个人追更与休刊状态分开，连载话数不会写成阅读进度', ()=>{
  const manga = {id:1,kind:'manga',title:'甲',series:'甲',status:'active',progress:null}
  const report = {1:{hiatus:'2026-10-01',resume:'2027',chapter:32,reader:'https://example.org/32',source:'https://example.org'}}
  const render = (props={})=>calendar(mediaDetails([{...manga,...props}],report,'2026-12-01'),1)
  assert.match(render(),/漫画 <span>在追/)
  assert.match(render(),/连载至第 32 话/)
  assert.match(render(),/休刊中 · 预计 2027 年内复刊/)
  assert.doesNotMatch(render(),/0 话|data-week=/)
  assert.match(render({progress:15}),/15 话/)
  assert.doesNotMatch(render({latestDate:'2026-11-30'}),/休刊中|连载至/)
  assert.doesNotMatch(render({weekday:5,nextDate:'2026-12-04'}),/休刊中|连载至/)
})

test('待播月份不会变成具体日期，电影按日本上映日生成独立全天事件', ()=>{
  const raw = {id:1,title:'甲',kind:'anime',status:'planned',url:'https://bgm.tv/subject/1',syncedAt:'2026-12-01'}
  const [season] = mediaDetails([raw],{1:{window:'2027-10'}},'2026-12-22')
  assert.equal(calendarEvent(season),null)
  assert.match(calendar([season],1),/2027 年 10 月 日本开播/)
  const film={...raw,movie:true,date:'2027-12-31',title:'雪,冰;'+ '滑冰'.repeat(24)}
  const [movie]=mediaDetails([film],{},'2027-12-30')
  const ics=calendarEvent(movie)
  assert.equal(movie.kind,'movie')
  assert.match(calendar([movie],1),/href="\/media\/1.ics"/)
  assert.match(ics,/DTSTART;VALUE=DATE:20271231\r\nDTEND;VALUE=DATE:20280101/)
  assert.ok(ics.split('\r\n').every(l=>Buffer.byteLength(l)<=75))
  assert.ok(ics.replace(/\r\n /g,'').includes('雪\\,冰\\;'+'滑冰'.repeat(24)))
  const [after]=mediaDetails([film],{},'2028-01-01')
  assert.equal(calendarEvent(after),null)
  assert.equal(after.statusText,'想看')
  assert.equal(after.status,'planned')
})

test('多地区档期、北京时间和完结漫画分别显示，不将漫画进度填满', ()=>{
  const raw={id:10,title:'新篇',kind:'anime',status:'planned',url:'https://bgm.tv/subject/10',syncedAt:'2026-12-22'}
  const [show, film, book] = mediaDetails([
    {...raw,date:'2027-01-10'}, {...raw,id:11,movie:true}, {...raw,id:12,kind:'manga',status:'active',total:205}
  ],{10:{airtime:'16:00'},11:{window:'2027',period:'下半年',region:'中国大陆'},12:{publication:'已完结 · 全 205 话'}},'2026-12-22')
  assert.match(calendarEvent(show),/DTSTART:20270110T080000Z/)
  assert.equal(calendarEvent(film),null)
  const html=calendar([show,film,book],3)
  assert.match(html,/2027 年下半年 中国大陆上映/)
  assert.match(html,/已完结 · 全 205 话/)
  assert.doesNotMatch(html,/205 \/ 205/)
  assert.equal(book.status,'active')
})

test('只按精确档期排序，同系列保留每一条记录的锚点', ()=>{
  const rows=['2027-12-29','2027-02-10',null,'2027-05-01',null].map((date,i)=>({
    date,id:i+1,title:'系列 '+i,series:'系列',kind:'anime',status:'planned',url:'https://bgm.tv/subject/'+(i+1)
  }))
  const html=calendar(mediaDetails(rows,{},'2026-12-22'),5)
  assert.deepEqual([...html.matchAll(/href="#work-(\d+)"/g)].map(m=>m[1]),['2','4','1'])
  assert.match(html,/fold-series/)
  assert.equal([...html.matchAll(/id="work-\d+"/g)].length,5)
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
