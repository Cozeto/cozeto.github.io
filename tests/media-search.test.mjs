import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bangumi, searchMedia } from '../scripts/media-source.mjs'

const tv = { id: 1, type: 2, name_cn: '小宇宙', name: 'Cosmos', platform: 'TV', eps: 12,
  images: { common: 'https://lain.bgm.tv/cover.jpg' }, date: '2025-02-01' }
const book = { ...tv, id: 2, type: 1, platform: '漫画', eps: 0, total_episodes: 450 }

test('同时检索动画和漫画，按原名补全电影，返回与同步兼容的资料', async () => {
  const season = { ...tv, id: 3, name_cn: '小宇宙 第二季', name: 'Cosmos II', date: '2026-02-01' }
  const film = { ...tv, id: 4, name_cn: '', name: '劇場版 Cosmos', platform: '剧场版', date: null }
  const calls = []
  const get = async (path, body) => {
    calls.push(body.keyword)
    assert.match(path, /^\/v0\/search\/subjects/)
    assert.equal(body.filter.nsfw, false)
    if (body.keyword === 'Cosmos') return { data: [tv, film] }
    // Both categories must have been requested before either promise resolves.
    await Promise.resolve()
    assert.equal(calls.length, 2)
    return { data: body.filter.type[0] === 2 ? [season, tv, tv] : [book] }
  }
  const { items, warnings } = await searchMedia('  小宇宙  ', get)
  assert.deepEqual(calls, ['小宇宙', '小宇宙', 'Cosmos'])
  assert.deepEqual(warnings, [])
  assert.deepEqual(items.map(x=>x.id), [1,2,3,4])
  const [first, manga,, movie] = items
  const cached = await bangumi(async () => tv)({ id:1, kind:'anime', status:'done' }, first.syncedAt)
  assert.deepEqual(first, { ...cached, platform:'TV' })
  assert.equal(manga.total, null)
  assert.equal(manga.kind, 'manga')
  assert.equal(movie.kind, 'anime')
  assert.equal(movie.movie, true)
  assert.equal(movie.title, movie.original)
  assert.equal(movie.date, null)
})

test('保留别名匹配，过滤单行本、无关结果、非漫画书与非公开条目', async () => {
  const alias = { ...book, name:'A', name_cn:'译名', infobox:[{ key:'别名', value:[{v:'小宇宙·物语'}] }] }
  const results = [alias, { ...book,id:3,platform:'小说' }, { ...book,id:4,nsfw:true },
    { ...book,id:5,name:'小宇宙（1）',name_cn:'' }, { ...book,id:6,name:'B',name_cn:'宇宙飞船' },
    { ...tv,id:7,platform:'其他',name_cn:'小宇宙联动宣传短片' }, null]
  const get = async () => ({ data: results })
  const {items} = await searchMedia('小 宇宙', get)
  assert.deepEqual(items.map(x=>x.id), [2])
  const volume = await searchMedia('小宇宙 (1)',get)
  assert.deepEqual(volume.items.map(x=>x.id), [5])
})

test('数字 ID 只查询一次，拒绝错误的 ID、类型或地址', async () => {
  const get = async path => {
    assert.equal(path,'/v0/subjects/1')
    return { ...tv, images:{ common:'https://example.org/cover.jpg' } }
  }
  const {items} = await searchMedia('#1',get)
  assert.equal(items.length,1)
  assert.equal(items[0].cover,'')
  for(const response of [book, { ...tv, type:4 }, { ...tv, nsfw:true }]) {
    assert.deepEqual((await searchMedia('1',async()=>response)).items,[])
  }
  for(const q of ['  ', '\u0001', '#0', '123456789012345678901', 'a'.repeat(201), null]) {
    await assert.rejects(searchMedia(q,get),/Bangumi/)
  }
})

test('一类超时保留另一类的结果，接口故障与搜索无结果分开', async () => {
  const partial = await searchMedia('小宇宙',async (_path,body)=>{
    if (body.filter.type[0] === 1) throw new Error('timeout')
    return { data: [{...tv, name:'小宇宙'}] }
  })
  assert.equal(partial.items.length,1)
  assert.match(partial.warnings[0],/漫画/)
  const failed = await searchMedia('小宇宙',async()=>({error:'bad data'}))
  assert.deepEqual(failed.items,[])
  assert.equal(failed.warnings.length,2)
  assert.deepEqual(await searchMedia('小宇宙',async()=>({data:[]})),{items:[],warnings:[]})
})

test('联网搜索只重试暂时失败的来源，每次重试使用新的超时信号', async t => {
  const calls = []
  t.mock.method(globalThis,'fetch',async (_url,{ body,signal })=>{
    const type = JSON.parse(body).filter.type[0]
    calls.push({type,signal})
    if (type === 1 && calls.filter(x=>x.type===1).length===1) {
      throw new DOMException('timeout','TimeoutError')
    }
    const row = type === 1 ? book : tv
    return Response.json({data:[{...row,name:row.name_cn}]})
  })
  const result = await searchMedia('小宇宙')
  assert.deepEqual(calls.map(x=>x.type),[2,1,1])
  assert.notEqual(calls[1].signal,calls[2].signal)
  assert.deepEqual(result.items.map(x=>x.id),[1,2])
  assert.deepEqual(result.warnings,[])
})
