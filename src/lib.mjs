import { readFileSync } from 'node:fs'

export const json = path => JSON.parse(readFileSync(path, 'utf8'))
export const site = json('content/site.json')
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[c]))
export const dateText = date => date.replaceAll('-', '.')
export const join = parts => parts.filter(Boolean).join('')
export const cleanUrl = (url, { image = false, root = false } = {}) => {
  try {
    const parsed = new URL(url, site.url)
    if (!['https:', 'http:', ...(image ? [] : ['mailto:'])].includes(parsed.protocol)) return ''
    return root && parsed.origin === site.url ? parsed.pathname + parsed.search + parsed.hash : url
  } catch { return '' }
}
const icons = new Map()
export function icon(name, size = 20) {
  if (!icons.has(name)) {
    const svg = readFileSync(`node_modules/lucide-static/icons/${name}.svg`, 'utf8')
    icons.set(name, svg.slice(svg.indexOf('<svg')).replace(/\s+/g,' ').replace('stroke-width="2"', 'stroke-width="1.85"'))
  }
  return icons.get(name).replace('width="24" height="24"', `width="${size}" height="${size}" aria-hidden="true"`)
}
export const githubIcon = `<svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.014 8.014 0 0016 8c0-4.42-3.58-8-8-8Z"/></svg>`
