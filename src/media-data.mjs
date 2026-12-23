import { existsSync } from 'node:fs'

export const types = { anime:'动画', manga:'漫画', movie:'电影' }
export const statuses = { active:'在追', planned:'想看', done:'已看完', paused:'暂停' }
export const days = [...'一二三四五六日'].map(ch=>'周'+ch)
export const chinaDate = () => new Intl.DateTimeFormat('sv-SE', { timeZone:'Asia/Shanghai' }).format(new Date())

export function mediaIndex(items) {
  return items.map(({title,kind,original,id,series,statusText,onBreak,aliases})=>({
    title,href:'/media/#work-'+id,summary:original,tags:[series||'',types[kind],statusText,aliases,onBreak?'休刊':''],search:'',type:types[kind]
  }))
}

export function dateText(iso) {
  const [year, month, day] = iso.split('-')
  return year+' 年'+(month?' '+Number(month)+' 月':'')+(day?' '+Number(day)+' 日':'')
}

// Personal progress, publication notices and broadcast schedules have separate lifetimes.
export function mediaDetails(items, news = {}, today = chinaDate()) {
  return items.map(item => {
    const info = news[item.id] || {}
    const kind = item.movie ? 'movie' : item.kind
    const title = item.series ? item.query || item.title : item.title
    const local = '/images/media/'+item.id+'.jpg'
    const cover = existsSync('public'+local) ? local : item.cover
    const onBreak = kind === 'manga' && info.hiatus && !item.weekday &&
      !(item.latestDate > info.hiatus || item.nextDate > info.hiatus)
    const resume = onBreak && info.resume >= today.slice(0,4) ? info.resume : null
    const chapter = onBreak && info.reader ? info.chapter : null
    const date = kind === 'manga' ? null : item.date || info.window
    const exact = date?.length === 10 && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date
    const upcoming = item.status === 'planned' && (date ? date >= today.slice(0,date.length) : Boolean(info.source))
    const release = upcoming && exact ? date : null
    const region = info.region || '日本'
    const premiere = region + (kind === 'movie' ? '上映' : '开播')
    const publication = !onBreak && !item.nextDate && info.publication
    const statusText = upcoming ? (kind === 'movie' ? '待上映' : '待播') : statuses[item.status]
    const source = onBreak || publication || kind !== 'manga' ? info.source : null
    return {
      ...item, kind, title, cover, source, onBreak, resume, statusText, release, premiere, chapter, reader:info.reader,
      artwork: info.artwork, trailer: info.trailer, date, upcoming,
      publication, period: !item.date && info.period, airtime: info.airtime,
      aliases: [item.title, info.alias, kind==='movie'?'剧场版':''].filter(Boolean).join(' '),
      weekday: kind === 'movie' || (upcoming && !exact && info.window) ? null : item.weekday
    }
  })
}

// Fold iCalendar lines at 75 UTF-8 octets without cutting a character in half.
function fold(line) {
  const lines = ['']
  for (const ch of line) {
    if (Buffer.byteLength(lines.at(-1)+ch) > 75) lines.push(' ')
    lines[lines.length-1] += ch
  }
  return lines.join('\r\n')
}

export function calendarEvent(item) {
  if (!item.release) return null
  const date = s => s.replaceAll('-','')
  const end = new Date(Date.parse(item.release) + 86400000).toISOString().slice(0,10)
  const summary = (item.title+' · '+item.premiere).replace(/[\\,;]/g,'\\$&').replace(/\r?\n/g,'\\n')
  const start = item.airtime
    ? 'DTSTART:' + new Date(item.release+'T'+item.airtime+':00+08:00').toISOString().replace(/[-:]/g,'').replace('.000Z','Z')
    : 'DTSTART;VALUE=DATE:'+date(item.release)
  return [
    'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Kozetor//Media//ZH','CALSCALE:GREGORIAN',
    'BEGIN:VEVENT','UID:premiere-'+item.id+'@cozeto.github.io',
    'DTSTAMP:'+date(item.syncedAt || chinaDate())+'T000000Z',
    start, ...(!item.airtime ? ['DTEND;VALUE=DATE:'+date(end)] : []),
    'SUMMARY:'+summary,'URL:'+new URL(item.source || item.url).href,'TRANSP:TRANSPARENT',
    'END:VEVENT','END:VCALENDAR',''
  ].map(fold).join('\r\n')
}
