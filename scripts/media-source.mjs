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

async function request(path, payload) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(api + path, {
        method: payload ? 'POST' : 'GET',
        body: payload && JSON.stringify(payload),
        headers: { 'User-Agent': userAgent, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10_000)
      })
      if (!response.ok) throw Object.assign(new Error('HTTP ' + response.status), { status: response.status })
      return await response.json()
    } catch (error) {
      if (attempt || error.status < 500 || path.startsWith('/v0/episodes')) throw error
      await delay(500)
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

async function nextEpisode(get, id, today) {
  const path = '/v0/episodes?type=0&limit=200&subject_id=' + id
  const first = await get(path)
  const dates = page => page.data.map(item => item.airdate).filter(d => isoDate(d) && d >= today)
  const upcoming = dates(first)
  // A long-running show may have thousands of episodes. Fetch only the last page as well.
  if (first.total > 200) upcoming.push(...dates(await get(path + '&offset=' + (first.total - 200))))
  return upcoming.sort()[0]
}

export const unscheduled = { weekday: null, nextDate: null, scheduleSource: null }

export function bangumi(get = request, warn = console.warn) {
  let calendar
  async function schedule(id, kind, today, previous) {
    try {
      const nextDate = await nextEpisode(get, id, today)
      if (nextDate) return { nextDate, weekday: new Date(nextDate).getUTCDay() || 7, scheduleSource: 'episodes' }
    } catch (error) {
      if (kind === 'manga') throw error
      warn('章节日期查询失败 #' + id + '，尝试每周放送表。' + error.message)
      if (previous?.scheduleSource === 'episodes' && previous.nextDate >= today) {
        return { nextDate: previous.nextDate, weekday: previous.weekday, scheduleSource: 'episodes' }
      }
    }

    if (kind === 'manga') return unscheduled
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
    const image = item.images?.common || item.images?.medium || ''
    const total = item.eps // total_episodes counts database rows, not announced episodes.
    let timing = unscheduled
    const checkDates = entry.kind === 'anime' || item.total_episodes > 0
    if (checkDates && !entry.weekday && !['done', 'paused'].includes(entry.status)) {
      try {
        timing = await schedule(item.id, entry.kind, today, previous)
      } catch (error) {
        if (previous) throw error
        warn('未能获取 #' + item.id + ' 更新时间，暂不安排。' + error.message)
      }
    }
    return {
      id: item.id,
      kind: entry.kind,
      title: item.name_cn || item.name,
      original: item.name || item.name_cn,
      cover: /^https:\/\/lain\.bgm\.tv\//.test(image) ? image : '',
      url: 'https://bgm.tv/subject/' + item.id,
      date: isoDate(item.date) ? item.date : null,
      total: Number.isSafeInteger(total) && total > 0 ? total : null,
      ...timing,
      syncedAt: today
    }
  }
}
