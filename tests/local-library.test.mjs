import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { entryOf, sync } from '../scripts/media.mjs'
import { mergeSelection } from '../scripts/local-library.mjs'
import { mediaDetails } from '../src/media-data.mjs'
import { calendar } from '../src/media-page.mjs'

const a={id:10,kind:'anime',title:'测试 第一季',total:12,platform:'TV',url:'https://bgm.tv/subject/10'}
const b={...a,id:20,title:'测试 第二季',total:10}
const book={...a,id:30,title:'测试',platform:'漫画',kind:'manga',total:null}
const movie={...a,id:40,title:'测试 剧场版',movie:true,total:1}
const found=new Map([a,b,book,movie].map(x=>[x.id,x]))
const draft=(item,props={})=>({id:item.id,title:item.title,series:'测试',status:'active',...props})

test('批量选择不同季度、漫画与电影只添加已勾选的条目',async()=>{
  const edits=[draft(a,{rating:9.3,status:'done'}),draft(book,{progress:14}),draft(movie,{status:'done'})]
  const {rows,metadata}=mergeSelection([],[],found,edits)
  const data=await sync(rows,metadata,{offline:true})
  assert.deepEqual(data.map(x=>[x.id,x.progress,x.rating]),[[10,12,9.3],[30,14,undefined],[40,1,undefined]])
  const html=calendar(mediaDetails(data),3)
  assert.match(html,/个人评分 9.3 分/)
  assert.match(html,/14 话/)
  assert.doesNotMatch(html,/第二季/)
})

test('修改已有条目保留排期并可清空评分或进度，不复制条目',async()=>{
  const prior={...draft(a,{progress:2,rating:0}),kind:'anime',weekday:5,time:'17:30'}
  const before=await sync([prior],[a],{offline:true})
  assert.equal(before[0].rating,0)
  const {rows,metadata}=mergeSelection([prior],before,new Map(),[draft(a,{rating:null,progress:null})])
  const [after]=await sync(rows,metadata,{offline:true})
  assert.equal(rows.length,1)
  assert.equal(after.time,'17:30')
  assert.equal(after.rating,undefined)
  assert.equal(after.progress,null)
})

test('排除不合法的个人评分、越界进度、重复和未知条目',()=>{
  for(const rating of [-1,10.1,9.23,NaN,'9',null])assert.throws(()=>entryOf({...draft(a),rating}),/评分/)
  const select=edits=>mergeSelection([],[],found,edits)
  assert.throws(()=>select([draft(a,{progress:15})]),/不能超过/)
  assert.throws(()=>select([draft(a),draft(a)]),/重复/)
  assert.throws(()=>select([draft(a,{id:999})]),/失效/)
  assert.throws(()=>select([draft(a,{status:'bad'})]),/状态/)
})

test('静态站点包含圆角菜单，编辑入口和写入接口只在本地响应中提供',{skip:!existsSync('dist/media/index.html')},()=>{
  assert.doesNotMatch(readFileSync('dist/media/index.html','utf8'),/__local|local-library|editor\\.js|添加作品/)
  assert.equal(existsSync('dist/static/editor.js'),false)
  assert.equal(existsSync('dist/static/editor.css'),false)
  assert.ok(existsSync('dist/static/pickers.js'))
  assert.ok(existsSync('dist/static/pickers.css'))
})
