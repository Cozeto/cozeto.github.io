import { writeFileSync, existsSync } from 'node:fs'

const [slug, title, tags='随笔'] = process.argv.slice(2)
if (!slug || !/^[a-z0-9][a-z0-9_-]*$/i.test(slug) || !title?.trim() ||
    [title,tags].some(s=> /[\n\r]|-->|<!--/.test(s))) {
  console.error('用法：npm run note -- my-slug "文章标题" "Paper、Point Cloud"')
  process.exit(1)
}
const file = `public/${slug}.md`
if (existsSync(file) || existsSync(`public/${slug}.pdf`)) {
  console.error('已有同名笔记，请更换文件名。')
  process.exit(1)
}
const date = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date())
writeFileSync(file, `# ${title.trim()}

<!-- [date]: ${date} -->

<!-- [tag]: ${tags.trim()} -->

<!-- [description]:  -->

`, {flag:'wx'})
console.log(`已创建 ${file}，请写好正文后再提交。`)
