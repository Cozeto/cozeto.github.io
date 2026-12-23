import { readFileSync, writeFileSync, renameSync, unlinkSync, existsSync, watch } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { sync, sameWork, entryOf } from './media.mjs'
import { bangumi, configureNetwork, searchMedia } from './media-source.mjs'
import { mediaDetails, mediaIndex, calendarEvent } from '../src/media-data.mjs'
import { calendar } from '../src/media-page.mjs'

const manifest = 'content/media.json'
const cacheFile = 'content/media-cache.json'
const json = file => JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''))
const pretty = data => JSON.stringify(data,null,2)+'\n'
function ensure(condition,message,status=400) {
  if(!condition) throw Object.assign(new Error(message),{http:status})
}
function state() {
  const entries=json(manifest).map(entryOf)
  const cache=json(cacheFile)
  const version=createHash('sha256').update(JSON.stringify([entries,cache])).digest('hex')
  return {entries,cache,version}
}

export function mergeSelection(entries, cache, candidates, edits) {
  ensure(Array.isArray(edits) && edits.length>0 && edits.length<=100,'请勾选要保存的作品')
  const rows=entries.map(entryOf)
  const metadata=[...cache]
  const seen=new Set()
  for(const edit of edits) {
    ensure(edit && Number.isSafeInteger(edit.id) && !seen.has(edit.id),'作品编号无效或重复')
    const {id,series,title,status,progress,rating}=edit
    seen.add(id)
    const old=cache.find(item=>item.id===id)
    const item=old || candidates.get(id)
    ensure(item,'搜索结果已失效，请重新查询',409)
    if(!old) {
      const {platform,...source}=item
      metadata.push(source)
    }
    const index=rows.findIndex(row=>row.id===id || (!row.id && sameWork(item,row)))
    const row={...rows[index],id,kind:item.kind,title,status}
    ensure(typeof status==='string','请指定观看状态')
    if(series) row.series=series
    else delete row.series
    if(rating!=null) row.rating=rating
    else delete row.rating
    delete row.progress
    if(status==='done' && item.total) row.progress=item.total
    else if(item.movie && status==='done') row.progress=1
    else if(!item.movie && progress!=null) {
      ensure(!item.total || progress<=item.total,'「'+item.title+'」进度不能超过 '+item.total)
      row.progress=progress
    }
    let valid
    try { valid=entryOf(row) }
    catch(error) { ensure(false,error.message) }
    if(index<0) rows.push(valid)
    else rows[index]=valid
  }
  return {rows, metadata, seen}
}

// Render first, then replace only these known files. Restore earlier files if a later rename fails.
function replaceTogether(files) {
  const id=randomUUID()
  const prior=new Map()
  const pending=new Set()
  const written=[]
  try {
    for(const [path,bytes] of files) {
      const temp=path+'.'+id+'.tmp'
      prior.set(path,existsSync(path)?readFileSync(path):null)
      if(bytes!==null) {
        pending.add(temp)
        writeFileSync(temp,bytes,{flag:'wx'})
      }
    }
    for(const [path,bytes] of files) {
      const temp=path+'.'+id+'.tmp'
      if(bytes===null) {
        if(prior.get(path)) unlinkSync(path)
      } else {
        renameSync(temp,path)
        pending.delete(temp)
      }
      written.push(path)
    }
  } catch(error) {
    for(const path of written.reverse()) {
      if(prior.get(path)) writeFileSync(path,prior.get(path))
      else if(existsSync(path)) unlinkSync(path)
    }
    throw error
  } finally {
    for(const temp of pending) if(existsSync(temp)) unlinkSync(temp)
  }
}

function mediaOutput(rows, data, ids) {
  const items=mediaDetails(data,json('content/media-news.json'))
  const other=json('dist/search.json').filter(x=>!x.href.startsWith('/media/#work-'))
  const files=new Map([
    ['dist/media/index.html',calendar(items,rows.length)],
    ['dist/search.json',JSON.stringify([...other,...mediaIndex(items)])]
  ])
  for(const item of items) {
    if(ids.has(item.id)) files.set('dist/media/'+item.id+'.ics',calendarEvent(item))
  }
  return files
}

// Watch external edits without restarting the dev server midway through a save.
let lastWrite
export function watchMedia() {
  let timer
  watch('content',(_,name)=>{
    if(!['media.json','media-cache.json'].includes(name))return
    clearTimeout(timer)
    timer=setTimeout(async()=>{
      try {
        const {entries,cache,version}=state()
        if(version===lastWrite)return
        const data=await sync(entries,cache,{offline:true})
        if(state().version===version)replaceTogether(mediaOutput(entries,data,new Set(data.map(x=>x.id))))
      } catch(e){console.error(e.message)}
    },250)
  })
}

export function localLibrary({search=searchMedia, lookup=bangumi(), configure=configureNetwork}={}) {
  const candidates=new Map()
  let busy=false, configured=false
  const network=()=>{if(!configured){configure();configured=true}}
  return async function run(action,input) {
    if(action==='library') {
      const {entries,cache,version}=state()
      const existing=await sync(entries,cache,{offline:true})
      const items=mediaDetails(existing,json('content/media-news.json'))
      return {version,items:existing.map((item,i)=>({...item,cover:items[i].cover,aliases:items[i].aliases}))}
    }
    if(action==='search') {
      const query=input?.query
      ensure(typeof query==='string' && query.trim() && query.length<=100 && !/[\x00-\x1f]/.test(query),'请输入作品名或 Bangumi ID')
      network()
      const result=await search(query.trim())
      for(const item of result.items) {
        candidates.delete(item.id)
        candidates.set(item.id,item)
        if(candidates.size>600)candidates.delete(candidates.keys().next().value)
      }
      return result
    }
    ensure(action==='save','未知操作',404)
    ensure(!busy,'正在保存另一批作品，请稍后重试',409)
    busy=true
    try {
      const {entries,cache,version}=state()
      const conflict='清单已经变更，请关闭窗口后重新打开'
      ensure(version===input?.version,conflict,409)
      const {rows,metadata,seen}=mergeSelection(entries,cache,candidates,input.edits)
      const warnings=[]
      const refresh=rows.filter(row=>seen.has(row.id) && row.status==='active' && !row.weekday &&
        !cache.some(x=>x.id===row.id && x.status==='active'))
      if(refresh.length) {
        network()
        let failed=false
        const schedule=sync(refresh,metadata,{lookup,warn:()=>{failed=true}})
        const updates=await Promise.race([schedule,delay(4500,null,{ref:false})])
        if(updates) {
          for(const update of updates) metadata[metadata.findIndex(x=>x.id===update.id)]=update
          if(failed) warnings.push('部分排期未更新，已保留条目信息')
        } else warnings.push('排期查询超时，已保留条目信息')
      }
      const data=await sync(rows,metadata,{offline:true})
      ensure([...seen].every(id=>data.some(x=>x.id===id)),'条目资料不完整，请重新搜索')
      const files=mediaOutput(rows,data,seen)
      files.set(cacheFile,pretty(data))
      files.set(manifest,pretty(rows))
      ensure(state().version===version,conflict,409)
      replaceTogether(files)
      lastWrite=state().version
      return {ids:[...seen],warnings}
    } finally {busy=false}
  }
}
