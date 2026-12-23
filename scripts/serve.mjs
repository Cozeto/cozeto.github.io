import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { sep, resolve, extname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { localLibrary, watchMedia } from './local-library.mjs'

if (process.argv.includes('--build')) {
  await import('./build.mjs')
  watchMedia()
}
const dist = resolve('dist')
const types = {
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.ics':'text/calendar; charset=utf-8','.md':'text/plain; charset=utf-8','.json':'application/json','.xml':'application/xml',
  '.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon',
  '.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.pdf':'application/pdf'
}
const port = Number(process.env.PORT || 4173)
const token=randomUUID()
const run=localLibrary()
const assets=new Map([['/__local/editor.js','scripts/editor.js'],['/__local/editor.css','scripts/editor.css']])

async function api(req,res,path) {
  const reply=(status,data)=>{
    res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'})
    res.end(JSON.stringify(data))
  }
  if(req.method!=='POST')return reply(405,{error:'仅接受 POST'})
  if(req.headers.origin!=='http://'+req.headers.host || req.headers['x-library-key']!==token ||
    req.headers['content-type']?.split(';')[0]!=='application/json')return reply(403,{error:'本地服务已更改，请刷新页面'})
  const chunks=[]
  let size=0
  for await (const chunk of req) {
    size+=chunk.length
    if(size>65536)return reply(413,{error:'请分批保存'})
    chunks.push(chunk)
  }
  let body
  try {body=JSON.parse(Buffer.concat(chunks).toString())}catch{return reply(400,{error:'请求格式无效'})}
  const action=path.slice('/__local/'.length)
  try {reply(200,await run(action,body))}
  catch(e) {
    if(!e.http) console.error(e.message)
    reply(e.http||500,{error:e.http?e.message:action==='search'?'联网查询失败，请重试':'本地操作未完成，请检查服务终端'})
  }
}

createServer(async (req,res) => {
  try {
    if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host))return res.writeHead(403).end()
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    res.setHeader('X-Content-Type-Options','nosniff')
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    if(path.startsWith('/__local/')&&!assets.has(path)) return await api(req,res,path)
    if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end()
    if(assets.has(path)) {
      const data=await readFile(assets.get(path))
      return res.writeHead(200,{'content-type':types[extname(path)],'cache-control':'no-store'}).end(data)
    }
    if(path==='/media')return res.writeHead(302,{location:'/media/'}).end()
    const file = resolve(dist, '.'+path, ...(path.endsWith('/')?['index.html']:[]))
    if (!file.startsWith(dist+sep)) throw Error('Invalid path')
    if(file===resolve(dist,'media/index.html')) {
      const html=await readFile(file,'utf8')
      const editor=`<link rel="stylesheet" href="/__local/editor.css"><script type="module" id="local-library" data-key="${token}" src="/__local/editor.js"></script>`
      return res.writeHead(200,{'content-type':types['.html'],'cache-control':'no-store'}).end(html.replace('</head>',editor+'</head>'))
    }
    if (extname(file)==='.mp4') {
      const { size } = await stat(file)
      const bytes = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
      const start = Number(bytes?.[1] ?? 0)
      const end = bytes?.[2] ? Math.min(size-1,Number(bytes[2])) : size-1
      if (start>end) {
        res.writeHead(416,{'Content-Range':`bytes */${size}`}).end()
        return
      }
      const headers = {'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Length':end-start+1}
      if (bytes) headers['Content-Range']=`bytes ${start}-${end}/${size}`
      res.writeHead(bytes?206:200,headers)
      if (req.method==='HEAD') return res.end()
      const stream = createReadStream(file,{start,end})
      res.on('close',()=>stream.destroy())
      stream.on('error',()=>res.destroy()).pipe(res)
      return
    }
    const data = await readFile(file)
    res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream','cache-control':'no-cache'})
    res.end(data)
  } catch {
    res.writeHead(404,{'content-type':'text/html; charset=utf-8'})
    res.end(await readFile('dist/404.html').catch(()=> '请先运行 npm run build'))
  }
}).listen(port,'127.0.0.1',()=>console.log(`http://127.0.0.1:${port}/`))
