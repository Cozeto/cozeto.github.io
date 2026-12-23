import { test } from 'node:test'
import assert from 'node:assert/strict'
import { add, entryOf, sync } from '../scripts/media.mjs'
import { bangumi } from '../scripts/media-source.mjs'

const today = '2026-12-22'
const anime = { id: 100, name_cn: '小宇宙', name: 'Cosmos', type: 2, eps: 12, platform: 'TV' }
const manga = { ...anime, id: 200, type: 1, platform: '漫画', eps: 0, date: '2026-12-20' }
const fixture = (options = {}) => bangumi(async (path, body) => {
  if (path.startsWith('/v0/search/')) return { data: options.results ?? (body.filter.type[0] === 1 ? [manga] : [anime]) }
  if (path.startsWith('/v0/episodes')) return { data: options.dates?.map(airdate => ({ airdate })) ?? [] }
  if (path === '/calendar') return Array.from({ length: 7 }, (_, i) => ({
    weekday: { id: i + 1 }, items: i === 3 ? [anime] : []
  }))
  if (path === '/v0/subjects/100') return anime
  throw new Error(path)
})

test('同名动画和漫画分别查询、固定 ID，不拿漫画出版日猜测排期', async () => {
  const list = ['小宇宙', { title: '小宇宙', kind: 'manga' }]
  const [a, b] = await sync(list, [], { lookup: fixture(), today })
  assert.deepEqual([a.id, a.weekday, a.scheduleSource, a.total], [100, 4, 'calendar', 12])
  assert.deepEqual([b.id, b.weekday, b.scheduleSource, b.total], [200, null, null, null])
  const result = await add([], [], { title: 'ＣＯＳＭＯＳ', kind: 'anime' }, fixture(), today)
  assert.equal(result.list[0].id, 100)
  assert.equal(result.selected.title, '小宇宙')
})

test('歧义、模糊搜索、错误类型不写入，明确 ID 能指定条目', async () => {
  const item = { title: '小宇宙', kind: 'anime' }
  const ambiguous = fixture({ results: [anime, { ...anime, id: 300 }] })
  await assert.rejects(add([], [], item, ambiguous, today), /--id 300/)
  await assert.rejects(add([], [], { ...item, title: '宇宙' }, fixture(), today), /--id 100/)
  await assert.rejects(add([], [], { ...item, id: 100, kind: 'manga' }, fixture(), today), /类型/)
  const precise = await add([], [], { ...item, id: 100 }, ambiguous, today)
  assert.equal(precise.selected.id, 100)
})

test('根据后续章节按日期排序，排除已过期或无效日期，周日为 7', async () => {
  const dates = ['2027-02-05', '2026-02-31', '2026-12-27', '2026-12-08', '待定']
  const [x] = await sync(['小宇宙'], [], { today, lookup: fixture({ dates }) })
  assert.deepEqual([x.scheduleSource, x.nextDate, x.weekday, x.time], ['episodes', '2026-12-27', 7, null])
  const [expired] = await sync(['小宇宙'], [x], { offline: true, today: '2026-12-28' })
  assert.equal(expired.weekday, null)
})

test('长篇可获取最后一页的日期，漫画有明确的章节日期时也参与排期', async () => {
  const lookup = bangumi(async path => {
    if (path.startsWith('/v0/search/')) return { data: [{ ...manga, total_episodes: 999 }] }
    if (path.endsWith('offset=799')) return { data: [{ airdate: today }] }
    if (path.startsWith('/v0/episodes')) return { total: 999, data: [] }
    throw new Error('漫画无需查动画日历')
  })
  const [x] = await sync([{ title: '小宇宙', kind: 'manga' }], [], { today, lookup })
  assert.deepEqual([x.nextDate, x.weekday, x.total], [today, 2, null])
})

test('相同内容不改动同步日期，断网保留旧条目、删除和手动进度仍生效', async () => {
  const cache = await sync(['小宇宙'], [], { lookup: fixture(), today })
  const refreshed = await sync(['小宇宙'], cache, { lookup: fixture(), today: '2026-12-23' })
  assert.deepEqual(cache, refreshed)
  const warnings = []
  const noNetwork = async () => { throw new Error('Timeout') }
  const output = await sync([{ title: '小宇宙', progress: 4 }, '新番'], cache, {
    today, lookup: noNetwork, warn: x => warnings.push(x)
  })
  assert.equal(warnings.length, 2)
  assert.deepEqual(output, [{ ...cache[0], progress: 4 }])
  assert.deepEqual(await sync([], cache, { offline: true }), [])
})

test('已有条目可离线修改手动排期与进度，暂停后不再占用更新日', async () => {
  const entry = { title: '小宇宙', kind: 'manga', weekday: 6, time: '08:30', progress: 4 }
  const initial = await add([], [], entry, fixture(), today)
  assert.equal(initial.selected.scheduleSource, 'manual')
  assert.equal(initial.selected.time, '08:30')
  const paused = await add(initial.list, initial.data, { title: entry.title, kind: entry.kind, status: 'paused' },
    async () => assert.fail('should not fetch'), today)
  assert.equal(paused.data.length, 1)
  assert.deepEqual([paused.selected.weekday, paused.selected.time, paused.selected.progress], [null, null, 4])
})

test('拒绝错误的清单参数与重复条目', async () => {
  for (const bad of [{ progress: -1 }, { id: 0 }, { weekday: 8 }, { time: '10:30' },
    { weekday: 2, time: '24:00' }, { kind: 'show' }, { status: 'typo' }, { day: 4 }]) {
    assert.throws(() => entryOf({ title: '小宇宙', ...bad }))
  }
  await assert.rejects(sync(['小宇宙', 'Cosmos'], [], { lookup: fixture(), today }), /重复/)
})

test('看完且集数齐全时复用缓存，重新追番后恢复查询', async()=>{
  const finished={id:100,title:'小宇宙',status:'done',progress:12}
  const cache=await sync([finished],[],{today,lookup:fixture()})
  const saved=await sync([finished],cache,{today,lookup:()=>assert.fail('无需重复请求'),warn:assert.fail})
  assert.deepEqual(saved,cache)
  const [again]=await sync([{...finished,status:'active',progress:2}],cache,{today,lookup:fixture()})
  assert.equal(again.weekday,4)
  assert.equal(again.progress,2)
})

test('本地清单的重名作品需要 ID 才能更新进度', async () => {
  const entry = { title: '小宇宙', kind: 'anime' }
  const list = [{ ...entry, id: 100 }, { ...entry, id: 300 }]
  await assert.rejects(add(list, [], entry, fixture(), today), /同名条目/)
})

test('章节查询异常时，每批只请求一次日历，未列出的作品不猜星期', async () => {
  let hits = 0
  const lookup = bangumi(async path => {
    if (path.startsWith('/v0/subjects/')) return { ...anime, id: Number(path.split('/').at(-1)) }
    if (path.startsWith('/v0/episodes')) throw new Error('Timeout')
    if (path === '/calendar') {
      hits++
      return Array.from({ length: 7 }, (_, i) => ({ weekday: { id: i + 1 }, items: i === 3 ? [anime] : [] }))
    }
  }, () => {})
  const [a, b] = await sync([{ id: 100, title: 'A' }, { id: 101, title: 'B' }], [], { today, lookup })
  assert.equal(hits, 1)
  assert.deepEqual([a.weekday, a.scheduleSource, b.weekday, b.scheduleSource], [4, 'calendar', null, null])
})

test('系列名与进度独立保存，未填写的进度保持为空，影片没有每周排期', async()=>{
  const movie={...anime,id:321,date:'2027-02-19',platform:'剧场版'}
  const lookup=bangumi(async path=>{
    assert.equal(path,'/v0/subjects/321')
    return movie
  })
  const record={id:321,kind:'anime',series:'小宇宙',title:'小宇宙 剧场版',status:'planned'}
  const first=await add([],[],record,lookup,today)
  assert.equal(first.selected.progress,null)
  assert.equal(first.selected.weekday,null)
  assert.equal(first.selected.movie,true)
  const next=await add(first.list,first.data,{id:321,kind:'anime',title:record.title,status:'done'},lookup,today)
  assert.equal(next.selected.series,'小宇宙')
  assert.equal(next.selected.status,'done')
  assert.throws(()=>entryOf({...record,series:' '}))
})

test('未定首播日的续作不推测每周更新，复刊章节只改变连载信息',async()=>{
  const lookup=bangumi(async path=>{
    if(path==='/v0/subjects/100')return anime
    if(path==='/v0/subjects/200')return {...manga,total_episodes:3}
    if(path.startsWith('/v0/episodes?')&&path.endsWith('subject_id=200'))return {data:[{airdate:'2026-12-10'},{airdate:'2026-12-01'}]}
    throw new Error('unexpected request '+path)
  },msg=>assert.fail(msg))
  const [season,book]=await sync([{title:'甲',id:100,status:'planned'},{title:'乙',kind:'manga',id:200,progress:8}],[],{today,lookup})
  assert.equal(season.weekday,null)
  assert.equal(book.latestDate,'2026-12-10')
  assert.equal(book.progress,8)
  assert.equal(book.weekday,null)
})
