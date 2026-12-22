import { readFileSync, readdirSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { parse } from 'node:path'
import { Marked } from 'marked'
import markedKatex from 'marked-katex-extension'
import { markedHighlight } from 'marked-highlight'
import hljs from 'highlight.js'
import sanitize from 'sanitize-html'
import { cleanUrl, esc } from './lib.mjs'

function firstCommitOrMtime(file) {
  try {
    const created = execFileSync('git', ['log','--diff-filter=A','--format=%as','-1','--',file],
      { encoding:'utf8', stdio:['ignore','pipe','ignore'] }).trim()
    if (created) return created
  } catch { /* Also works in an exported source directory. */ }
  return statSync(file).mtime.toISOString().slice(0,10)
}

function plain(html) {
  return sanitize(html, { allowedTags:[], allowedAttributes:{} })
    .replaceAll('&amp;', '&').replaceAll('&lt;', '<').replaceAll('&gt;', '>').trim()
}

// Reserve the space of the original PNG figures before lazy loading. This also
// keeps heading links stable when a reader jumps over several large diagrams.
function imageSize(url) {
  if (!/^\/assets\/[\w.-]+\.png$/i.test(url)) return ''
  const bytes = readFileSync('public' + url)
  if (bytes.length < 24 || bytes.toString('ascii', 1, 4) !== 'PNG') return ''
  return `width="${bytes.readUInt32BE(16)}" height="${bytes.readUInt32BE(20)}"`
}

export function renderMarkdown(source) {
  const toc = []
  const ids = new Set()
  const engine = new Marked(
    { gfm:true, breaks:true },
    markedKatex({ nonStandard:true, trust:false, strict:false, throwOnError:false }),
    markedHighlight({
      langPrefix:'hljs language-', emptyLangClass:'hljs',
      highlight(code, lang) {
        return hljs.highlight(code, { language:hljs.getLanguage(lang) ? lang : 'plaintext' }).value
      }
    }),
    { renderer:{
      html({ text }) {
        // Allow simple formatting only. Keep the output of KaTeX and highlight.js intact.
        return sanitize(text, {allowedTags:['br','hr','sup','sub','kbd','mark','details','summary'], allowedAttributes:{}})
      },
      heading({ tokens, depth }) {
        const content = this.parser.parseInline(tokens)
        const title = plain(content)
        const base = title.toLowerCase().replace(/[^\p{Letter}\p{Number}]+/gu,'-').replace(/^-|-$/g,'').slice(0,88) || 'section'
        let id = base
        for (let i=2; ids.has(id); i++) id = `${base}-${i}`
        ids.add(id)
        const level = Math.max(2, depth)
        if (level <= 3) toc.push({ id, title, level })
        return `<h${level} id="${id}"><a href="#${id}">${content}</a></h${level}>\n`
      },
      link({ href, tokens }) {
        const url = cleanUrl(href)
        const label = this.parser.parseInline(tokens)
        return url ? `<a href="${esc(url)}">${label}</a>` : label
      },
      image({ href, text, title }) {
        const url = cleanUrl(href, { image:true, root:true })
        if (!url) return esc(text)
        const alt = text === 'alt text' ? '论文插图' : text
        return `<a class="figure" href="${esc(url)}" aria-label="放大${esc(alt || '插图')}"><img ${imageSize(url)} loading="lazy" decoding="async" src="${esc(url)}" alt="${esc(alt)}" ${title ? 'title="'+esc(title)+'"' : ''}></a>`
      }
    }}
  )
  return { html:engine.parse(source), toc }
}

export function readNotes() {
  const ids = new Set()
  const files = readdirSync('public', {withFileTypes:true})
    .filter(f => f.isFile() && /^[^._].*\.(md|pdf)$/i.test(f.name))
  return files.map(({name}) => {
    const { name:id, ext } = parse(name)
    if (ids.has(id.toLowerCase())) throw Error(`笔记文件名重复 ${id}`)
    ids.add(id.toLowerCase())
    const file = 'public/' + name
    const pdf = ext.toLowerCase() === '.pdf'
    const raw = pdf ? '' : readFileSync(file,'utf8').replaceAll('\r\n','\n')

    const meta = key => raw.match(new RegExp('<!--\\s*\\['+key+'\\]:\\s*(.*?)\\s*-->','i'))?.[1].trim()
    const title = raw.match(/^#\s+(.+)$/m)?.[1].trim() || id.replace(/[_-]/g,' ')
    const date = meta('date') || firstCommitOrMtime(file)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date) {
      throw Error(`请检查 ${file} 的 [date] 日期`)
    }
    const tags = (meta('tag') || (pdf ? 'PDF' : '随笔')).split(/[、,，]/).map(t=>t.trim()).filter(Boolean)
    const text = raw.replace(/^#\s+.+$/m,'').replace(/<!--[\s\S]*?-->/g,'').trim()
    const summary = meta('description') || text.split('\n')[0].slice(0,110)
    const search = text.replace(/!\[.*?\]\(.*?\)/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/^#{1,6}\s+/gm, '').replace(/(\*\*|`)/g, '').replace(/\s+/g,' ')
    const minutes = Math.max(1, Math.ceil((text.match(/[\p{Script=Han}]|[a-z0-9]+/giu) || []).length / 330))
    // Choose an illustration referenced by this note, so the page and its card stay in sync.
    const figures = [...text.matchAll(/!\[([^\]]*)\]\(\/?(assets\/[\w.-]+\.(?:png|webp|jpe?g))\)/gi)]
    const cover = meta('cover')
    const pick = figures.find(f => f[2] === cover)
    if (cover && !pick) throw Error(`${file} 的封面必须是正文中引用的本地插图`)
    return { id, title, date, tags, summary, minutes, pdf, source:'/'+encodeURIComponent(name),
      cover:pick ? '/'+pick[2] : undefined, coverAlt:pick?.[1],
      href:'/notes/'+encodeURIComponent(id)+'/', search,
      ...renderMarkdown(text) }
  }).sort((a,b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id,'en'))
}
