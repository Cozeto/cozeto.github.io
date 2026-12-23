import { execFileSync } from 'node:child_process'
import http from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'

const api = 'https://api.bgm.tv'
const userAgent = 'cozeto/homepage (https://github.com/cozeto/cozeto.github.io)'

// Modern Node can use the configured HTTPS proxy. No proxy address is saved to the project.
export function configureNetwork() {
  if (!http.setGlobalProxyFromEnv) return
  if (process.env.HTTPS_PROXY || process.env.https_proxy) {
    http.setGlobalProxyFromEnv()
  } else if (process.platform === 'win32' && !process.env.CI) {
    try {
      const proxy = execFileSync('powershell.exe', [
        '-NoProfile', '-NonInteractive', '-Command',
        "[Net.WebRequest]::GetSystemWebProxy().GetProxy([uri]'https://api.bgm.tv').AbsoluteUri"
      ], { encoding: 'utf8', windowsHide: true, timeout: 4000 }).trim()
      if (/^https?:\/\//.test(proxy) && new URL(proxy).origin !== api) {
        http.setGlobalProxyFromEnv({ ...process.env, HTTPS_PROXY: proxy })
      }
    } catch { /* Without a Windows proxy, leave Node's original network settings alone. */ }
  }
}

async function request(path, payload, signal) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      // Search shares a deadline, but each attempt needs its own shorter timer.
      // Background sync keeps its original 10-second timeout per attempt.
      const timeout = signal ? AbortSignal.any([signal, AbortSignal.timeout(5500)]) : AbortSignal.timeout(10_000)
      const response = await fetch(api + path, {
        method: payload ? 'POST' : 'GET',
        body: payload && JSON.stringify(payload),
        headers: { 'User-Agent': userAgent, 'Content-Type': 'application/json' },
        signal: timeout
      })
      if (!response.ok) throw Object.assign(new Error('HTTP ' + response.status), { status: response.status })
      return await response.json()
    } catch (error) {
      if (attempt || signal?.aborted || error.status < 500 || path.startsWith('/v0/episodes')) throw error
      await delay(signal ? 250 : 500, undefined, { signal })
    }
  }
}

const type = { anime: 2, manga: 1 }
const valid = (x, kind) => Number.isSafeInteger(x?.id) && x.id > 0 && !x.nsfw &&
  x.type === type[kind] && (kind !== 'manga' || x.platform === '漫画') &&
  [x.name, x.name_cn].some(name => typeof name === 'string' && name.trim())
const isoDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s
export const key = name => name?.normalize('NFKC').toLowerCase().replace(/\s+/gu, '')

async function subject(entry, get) {
  const { kind, title, id } = entry
  if (id) {
    const result = await get('/v0/subjects/' + id)
    if (id !== result?.id || !valid(result, kind)) throw new Error('条目 ID、类型或可见性不匹配')
    return result
  }

  const result = await get('/v0/search/subjects?limit=25', {
    keyword: title, filter: { type: [type[kind]], nsfw: false }
  })
  const hits = result.data.filter(item => valid(item, kind))
  const exact = hits.filter(item => [item.name_cn, item.name].some(name => key(name) === key(title)))
  if (exact.length === 1) return exact[0]
  const choices = (exact.length ? exact : hits).slice(0, 5)
    .map(x => [x.name_cn || x.name, x.date || '未定', '--id', x.id].join(' '))
  throw new Error(choices.length ? '无法唯一匹配，请核对后指定 ID。' + choices.join(' / ') : '未找到可公开的匹配条目')
}

async function episodeDates(get, id, today) {
  const path = '/v0/episodes?type=0&limit=200&subject_id=' + id
  const first = await get(path)
  const dates = page => page.data.map(item => item.airdate).filter(isoDate)
  const aired = dates(first)
  // A long-running show may have thousands of episodes. Fetch only the last page as well.
  if (first.total > 200) aired.push(...dates(await get(path + '&offset=' + (first.total - 200))))
  aired.sort()
  return { nextDate: aired.find(d => d >= today), latestDate: aired.findLast(d => d <= today) }
}

export const unscheduled = { weekday: null, nextDate: null, scheduleSource: null }

const text = value => typeof value === 'string' ? value.trim() : ''
function metadata(item, kind, today) {
  const image = text(item.images?.common) || text(item.images?.medium)
  const total = item.eps // total_episodes counts database rows, not announced episodes.
  return {
    id: item.id,
    kind,
    ...(kind === 'anime' && item.platform === '剧场版' && { movie: true }),
    title: text(item.name_cn) || text(item.name),
    original: text(item.name) || text(item.name_cn),
    cover: /^https:\/\/lain\.bgm\.tv\//.test(image) ? image : '',
    url: 'https://bgm.tv/subject/' + item.id,
    date: isoDate(item.date) ? item.date : null,
    total: Number.isSafeInteger(total) && total > 0 ? total : null,
    ...unscheduled,
    syncedAt: today
  }
}

// Loose matching is only for human review. CLI additions still require an exact match.
const searchKey = s => key(text(s)).replace(/[\p{P}\p{S}]/gu, '').replaceAll('与', '和')
function namesOf(item) {
  const names = [item.name_cn, item.name]
  for (const field of Array.isArray(item.infobox) ? item.infobox : []) {
    if (field?.key !== '别名') continue
    if (Array.isArray(field.value)) names.push(...field.value.map(x => x?.v ?? x))
    else names.push(field.value)
  }
  return names.map(searchKey).filter(Boolean)
}

export async function searchMedia(query, get = request) {
  const keyword = text(query)
  if (!keyword || keyword.length > 200 || /[\x00-\x1f]/.test(keyword)) throw new Error('请输入作品名或 Bangumi ID')
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date())
  const warnings = []
  const signal = AbortSignal.timeout(12_500)
  const present = (item, kind) => ({ ...metadata(item, kind, today), platform: text(item.platform) })
  const kindOf = item => item?.type === type.anime ? 'anime' : 'manga'
  if (/^#?\d+$/.test(keyword)) {
    const id = Number(keyword.replace('#', ''))
    if (!Number.isSafeInteger(id) || id < 1) throw new Error('Bangumi ID 应为正整数')
    try {
      const item = await get('/v0/subjects/' + id, undefined, signal)
      const kind = kindOf(item)
      if (item?.id === id && valid(item, kind)) return { items: [present(item, kind)], warnings }
    } catch (error) {
      if (error?.status !== 404) return { items: [], warnings: ['Bangumi 查询失败，请稍后重试。'] }
    }
    return { items: [], warnings: ['该 ID 没有可公开的动画或漫画。'] }
  }

  const term = searchKey(keyword)
  if (!term) throw new Error('请输入作品名或 Bangumi ID')
  async function find(title, types, timeout) {
    const result = await get('/v0/search/subjects?limit=40', {
      keyword: title, filter: { type: types, nsfw: false }
    }, timeout)
    if (!Array.isArray(result?.data)) throw new Error('搜索数据无效')
    return result.data.filter(x => types.includes(x?.type) && valid(x, kindOf(x)))
  }
  // Start one original-language lookup as soon as either category identifies
  // the series. A mixed query can fill its first page with manga volumes.
  const terms = [term]
  let supplement
  async function category(t) {
    const rows = await find(keyword, [t], signal)
    const anchor = rows.find(x => searchKey(x.name_cn) === term && text(x.name))
    const original = searchKey(anchor?.name)
    if (!supplement && original && original !== term && original.length >= 3 && !signal.aborted) {
      terms.push(original)
      supplement = find(anchor.name, [type.anime], signal).catch(() => null)
    }
    return rows
  }
  const results = await Promise.allSettled([category(type.anime), category(type.manga)])
  const hits = results.flatMap((result, i) => {
    if (result.status === 'fulfilled') return result.value
    warnings.push((i === 0 ? '动画' : '漫画') + '查询失败，请稍后重试。')
    return []
  })

  if (supplement) {
    const extra = await supplement
    if (extra) {
      hits.push(...extra)
      if (extra.length && results[0].status === 'rejected') {
        warnings[0]='已通过原名补查动画，部分结果可能缺失。'
      }
    }
    else warnings.push('原名补查失败，部分未译条目可能缺失。')
  }
  const ranked = new Map()
  for (const item of hits) {
    if (ranked.has(item.id)) continue
    const kind = kindOf(item)
    const names = namesOf(item)
    const primary = [item.name_cn, item.name].map(searchKey)
    const exact = primary.includes(term)
    const related = name => terms.some(t => name.includes(t))
    if (!names.some(related) || (item.platform === '其他' && !exact)) continue
    // Keep series over numbered tankobon volumes. Explicit volume queries still work.
    if (kind === 'manga' && !exact && [item.name, item.name_cn].some(name =>
      /(?:\(\d+\)|\d+\s*[册巻卷]|vol\.?\s*\d+)$/i.test(text(name).normalize('NFKC')))) continue
    const data = present(item, kind)
    const rank = (exact ? 0 : primary.some(related) ? 3 : 6) +
      (kind === 'manga' ? 2 : data.movie ? 1 : 0)
    ranked.set(item.id, { data, rank })
  }
  const items = [...ranked.values()].sort((a,b) => a.rank - b.rank ||
    (a.data.date || '9999').localeCompare(b.data.date || '9999') || a.data.id - b.data.id).map(x => x.data)
  return { items, warnings }
}

export function bangumi(get = request, warn = console.warn) {
  let calendar
  async function schedule(id, kind, today, previous) {
    try {
      const { nextDate, latestDate } = await episodeDates(get, id, today)
      if (kind === 'manga') return {
        ...unscheduled,
        ...(latestDate && { latestDate }),
        ...(nextDate && { nextDate, weekday: new Date(nextDate).getUTCDay() || 7, scheduleSource: 'episodes' })
      }
      if (nextDate) return { nextDate, weekday: new Date(nextDate).getUTCDay() || 7, scheduleSource: 'episodes' }
    } catch (error) {
      if (kind === 'manga') throw error
      warn('章节日期查询失败 #' + id + '，尝试每周放送表。' + error.message)
      if (previous?.scheduleSource === 'episodes' && previous.nextDate >= today) {
        return { nextDate: previous.nextDate, weekday: previous.weekday, scheduleSource: 'episodes' }
      }
    }

    calendar ??= get('/calendar')
    const days = await calendar
    if (!Array.isArray(days) || days.length !== 7) throw new Error('缺少完整的放送表')
    const day = days.find(day => day.items.some(item => item.id === id))
    const weekday = day?.weekday?.id
    if (!day) return unscheduled
    if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) throw new Error('星期信息无效')
    return { weekday, nextDate: null, scheduleSource: 'calendar' }
  }

  return async function lookup(entry, today, previous) {
    const item = await subject(entry, get)
    const data = metadata(item, entry.kind, today)
    let timing = unscheduled
    const plannedPremiere = entry.kind === 'anime' && entry.status === 'planned' && (!isoDate(item.date) || item.date > today)
    const ended = entry.kind === 'manga' && item.infobox?.some(f => f.key === '连载结束' && /\d{4}/.test(f.value))
    const checkDates = !data.movie && !plannedPremiere && !ended && (entry.kind === 'anime' || item.total_episodes > 0)
    if (checkDates && !entry.weekday && !['done', 'paused'].includes(entry.status)) {
      try {
        timing = await schedule(item.id, entry.kind, today, previous)
      } catch (error) {
        if (previous) throw error
        warn('未能获取 #' + item.id + ' 更新时间，暂不安排。' + error.message)
      }
    }
    return { ...data, ...timing }
  }
}
