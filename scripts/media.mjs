import { readFile, rename, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual, parseArgs } from 'node:util'
import { bangumi, configureNetwork, key, unscheduled } from './media-source.mjs'

const listFile = new URL('../content/media.json', import.meta.url)
const cacheFile = new URL('../content/media-cache.json', import.meta.url)
const todayInChina = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date())

function check(ok, message) {
  if (!ok) throw new Error(message)
}

export function entryOf(input) {
  const entry = { kind: 'anime', ...(typeof input === 'string' ? { title: input } : input) }
  const { title, kind, id, progress, weekday, time, status, series, rating } = entry
  if (series !== undefined) check(typeof series === 'string' && series.trim() && series.length <= 100 && !/[\x00-\x1f]/.test(series), '系列名称无效')
  const allowed = ['series', 'title', 'kind', 'id', 'progress', 'weekday', 'time', 'status', 'rating']
  for (const field of Object.keys(entry)) check(allowed.includes(field), '不支持字段 ' + field)
  check(typeof title === 'string' && title.trim() && title.length <= 200 && !/[\x00-\x1f]/.test(title),
    '请填写作品名，限 200 个字符')
  check(['anime', 'manga'].includes(kind), 'kind 应为 anime 或 manga')
  if (id !== undefined) check(Number.isSafeInteger(id) && id > 0, 'id 应为正整数')
  if (progress !== undefined) check(Number.isSafeInteger(progress) && progress >= 0, '进度应为非负整数')
  if (rating !== undefined) check(Number.isInteger(rating*10) && Number.isFinite(rating) && rating>=0 && rating<=10,
    '评分须为 0 到 10 的数值，最多保留一位小数')
  if (status !== undefined) check(['active', 'planned', 'paused', 'done'].includes(status), '状态无效')
  if (weekday !== undefined) check(Number.isInteger(weekday) && weekday >= 1 && weekday <= 7, '星期应为 1 至 7')
  if (time !== undefined) check(weekday && typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time),
    '请同时给出星期和北京时间，示例 --day 2 --time 20:30')
  return { ...entry, title: title.trim() }
}

export const sameWork = (a, b) => a.kind === b.kind && (
  a.id && b.id ? a.id === b.id : key(a.query ?? a.title) === key(b.title)
)

function applySettings(item, entry, today) {
  const result = {
    ...item, query: entry.title, progress: entry.progress ?? null, status: entry.status ?? 'active', time: null
  }
  if (entry.series) result.series = entry.series.trim()
  else delete result.series
  if (entry.rating !== undefined) result.rating = entry.rating
  else delete result.rating
  if (item.movie || ['paused', 'done'].includes(result.status)) return Object.assign(result, unscheduled)
  if (entry.weekday) {
    Object.assign(result, {
      weekday: entry.weekday, time: entry.time ?? null, nextDate: null, scheduleSource: 'manual'
    })
  } else if (item.scheduleSource === 'manual' || (item.nextDate && item.nextDate < today)) {
    Object.assign(result, unscheduled)
  }
  return result
}

// One failed lookup does not discard other entries. Only the owner's manifest controls removals.
export async function sync(entries, cache, {
  lookup = bangumi(), today = todayInChina(), offline = false, warn = console.warn
} = {}) {
  const output = []
  for (const entry of entries.map(entryOf)) {
    const old = cache.find(item => sameWork(item, entry))
    let item = old
    // Completed, fully cached titles have no future schedule to refresh each day.
    const complete = old?.status === 'done' && entry.status === 'done' &&
      (old.movie || (old.total > 0 && entry.progress === old.total))
    if (!offline && !complete) {
      try {
        item = await lookup({ ...entry, id: entry.id ?? old?.id }, today, old)
      } catch (error) {
        warn('「' + entry.title + '」' + (old ? '沿用缓存。' : '暂未收录。') + error.message)
      }
    } else if (!old) {
      warn('「' + entry.title + '」缺少缓存，请运行 npm run media -- sync')
    }
    if (!item) continue
    check(!output.some(x => x.id === item.id), '清单中同一条目重复出现 #' + item.id)
    const result = applySettings(item, entry, today)
    // A daily Actions run that finds no changes must not trigger a new commit.
    if (old && isDeepStrictEqual({ ...result, syncedAt: old.syncedAt }, old)) result.syncedAt = old.syncedAt
    output.push(result)
  }
  return output
}

export async function add(entries, cache, patch, lookup = bangumi(), today = todayInChina()) {
  const list = entries.map(entryOf)
  check(list.filter(entry => sameWork(entry, patch)).length <= 1, '清单中有同名条目，请用 --id 指定')
  const i = list.findIndex(entry => sameWork(entry, patch))
  const entry = entryOf({ ...list[i], ...patch })
  const old = cache.find(item => sameWork(item, entry))
  const item = old ?? await lookup(entry, today)
  const pinned = { ...entry, id: item.id }
  const index = i < 0 ? list.findIndex(x => x.id === item.id) : i
  // A second title for a pinned work should not reset the owner's saved progress.
  if (index < 0) list.push(pinned)
  else list[index] = entryOf({ ...list[index], ...pinned })
  const data = await sync(list, [item, ...cache], { offline: true, today })
  return { list, data, selected: data.find(x => x.id === item.id) }
}

async function read(file) {
  const data = JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''))
  check(Array.isArray(data), file.pathname + ' 应为数组')
  return data
}

async function save(file, value) {
  const tmp = new URL(file.href + '.' + process.pid + '.tmp')
  await writeFile(tmp, JSON.stringify(value, null, 2) + '\n')
  await rename(tmp, file)
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      series: { type: 'string' }, manga: { type: 'boolean' }, preview: { type: 'boolean' },
      progress: { type: 'string' }, rating: { type: 'string' }, status: { type: 'string' }, id: { type: 'string' },
      day: { type: 'string' }, time: { type: 'string' }
    }
  })
  const [command, title] = positionals
  const list = await read(listFile)
  const cache = await read(cacheFile).catch(error => {
    if (error.code !== 'ENOENT') throw error
    return []
  })
  if (command === 'add' && positionals.length === 2) {
    const patch = { title, kind: values.manga ? 'manga' : 'anime' }
    if (values.series !== undefined) patch.series = values.series
    if (values.rating !== undefined) patch.rating = values.rating.trim() ? Number(values.rating) : undefined
    if (values.status !== undefined) patch.status = values.status
    if (values.time !== undefined) patch.time = values.time
    for (const arg of ['id', 'day', 'progress']) {
      if (values[arg] === undefined) continue
      check(/^\d+$/.test(values[arg]), arg + ' 需要整数')
      patch[arg === 'day' ? 'weekday' : arg] = Number(values[arg])
    }
    configureNetwork()
    const result = await add(list, cache, patch)
    console.log(result.selected)
    if (!values.preview) {
      await save(listFile, result.list)
      await save(cacheFile, result.data)
    }
  } else if (['sync', 'offline'].includes(command) && !Object.keys(values).length && !title) {
    if (list.length && command === 'sync') configureNetwork()
    const data = await sync(list, cache, { offline: command === 'offline' })
    if (JSON.stringify(cache) !== JSON.stringify(data)) await save(cacheFile, data)
    console.log('追番与漫画：' + data.length + ' / ' + list.length)
  } else {
    throw new Error('npm run media -- add "作品名" [--series "系列名"] [--manga] [--id 123] [--progress 3] [--day 2 --time 20:30] [--preview]，或使用 sync / offline')
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1 })
}
