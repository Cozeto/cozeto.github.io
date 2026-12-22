import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { sep, resolve, extname } from 'node:path'

if (process.argv.includes('--build')) await import('./build.mjs')
const dist = resolve('dist')
const types = {
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.md':'text/plain; charset=utf-8','.json':'application/json','.xml':'application/xml',
  '.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon',
  '.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.pdf':'application/pdf'
}
const port = Number(process.env.PORT || 4173)
createServer(async (req,res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    const file = resolve(dist, '.'+path, ...(path.endsWith('/')?['index.html']:[]))
    if (!file.startsWith(dist+sep)) throw Error('Invalid path')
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
