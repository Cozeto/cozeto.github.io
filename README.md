# Kozeto 的个人主页

GitHub Pages 静态站点，面向 `https://cozeto.github.io/` 根路径。Markdown、代码高亮、KaTeX 公式、文章目录、搜索索引、RSS 和站点地图都在构建时生成。无需数据库、前端框架或常驻后端。旧版 `/#/note/文章名`、`/#/tags`、`/#/about` 可继续使用。

## 预览和检查

使用 Node.js 24。首次安装或更新锁文件后运行 `npm ci --ignore-scripts`。在 Windows 下执行 `npm run dev`，打开 <http://127.0.0.1:4173/>，修改源文件后等待重建并刷新。按 Ctrl+C 停止。端口可通过 `PORT` 环境变量更改。

| 命令 | 作用 |
| --- | --- |
| `npm run build` | 从本地文件和最近一次缓存重新生成 `dist/`，不访问 Bangumi |
| `npm run check` | 构建，检查本地链接，运行测试 |
| `npm run preview` | 预览上一次构建的 `dist/`，并启用本机追番编辑 |
| `npm run media -- sync` | 在线刷新作品资料和排期，再运行构建即可更新页面 |

## 写一篇笔记

```sh
npm run note -- point-tracking "读论文时的几个问题" "Paper、Point Cloud"
```

打开生成的 `public/point-tracking.md`，补摘要和正文。也可以直接把 Markdown 放到 `public/` 根目录。文件名决定链接，首次发表后建议保留文件名。正文用二、三级标题生成目录。可用 `$...$` 与独立行的 `$$` 编写公式，用围栏代码块标注语言。原始 HTML 只允许少量格式标签。

```md
# 文章标题

<!-- [date]: 2026-06-16 -->
<!-- [tag]: Paper、Point Cloud -->
<!-- [description]: 一句话写下这篇笔记回答的问题。 -->

## 为什么要先排序？

![特征表](assets/my-figure.png)
```

日期优先读文内标记，缺省时取 Git 首次新增日期或本地文件修改日期。图片放在 `public/assets/`，跨笔记链接使用 `/notes/文件名去掉后缀/`。有公开权限的 PDF 也可单独放入 `public/` 根目录，避免与 Markdown 重名。全文搜索会索引 Markdown 正文，PDF 只索引标题。`public/` 里的文件会全部复制到线上，草稿和内部材料请放在仓库外。

## 记录动画与漫画

用 `npm run dev` 或 `npm run preview` 启动服务后，在[追番页](http://127.0.0.1:4173/media/)点击「添加作品」。联网查询番名，勾选季度、动画电影和漫画，填写各自的状态、进度和 10 分制评分。已收录的作品可点铅笔编辑。保存会更新本地清单，发布后评分和进度可见。GitHub Pages 上没有编辑接口。

在 GitHub 的 **Actions → Pages → Run workflow** 填写作品名。漫画将类型改为 `manga`。也可以在本地运行下面的命令。

```sh
npm run media -- add "葬送的芙莉莲" --preview
npm run media -- add "葬送的芙莉莲" --manga --progress 15
npm run check
```

`--preview` 只查询，去掉才会写入清单。可以按系列归档，区分个人追更和作品休刊状态，也能下载已定档电影的日历文件。作品、进度和手动排期随站点公开。详见[追番与漫画](docs/media.md)。

## 修改主页和上线

- `content/site.json` 管理显示名、GitHub、首页自我介绍与三张精选卡片。`src/pages.mjs` 包含关于页介绍。
- 笔记的封面图来自正文。将原论文插图放入 `public/assets/`，在 Markdown 写入 `![插图说明](assets/example.png)`，附上作者、图号与原文链接。在文首加入 `<!-- [cover]: assets/example.png -->`，笔记列表和精选卡片会复用这张图。建议选接近 2:1 的完整插图或独立分图。构建会检查精选笔记是否有封面、封面是否在原文出现。
- `src/style.css` 管理排版和日夜主题。首页使用 `public/images/city.mp4` 及同名 WebP 静帧，关于页在深浅两种主题下都只显示同一张夜景静帧。视频静音循环，切出页面或离开首屏时暂停。开启减少动态效果或浏览器省流模式时，初始只加载静帧。
- `src/main.js` 负责搜索、阅读、主题切换和筛选。「夜风」由 `src/sound.js` 在点击后实时合成，和视频播放单独控制。
- 更换视频时保持人物或主要内容居中，建议导出 16:9 的 H.264 MP4 及同尺寸 WebP。公开发布前请核对壁纸和论文插图的使用许可。
- `.github/workflows/pages.yml` 在 `main` 更新、手动触发或每日定时运行。首次上线按[部署指南](docs/pages.md)切换发布源。请先核对个人信息与整理后的笔记。
- 线上清单会由 Actions 在内容变化时写回。继续本地修改前请同步远端的 `main`，避免覆盖新记录。

使用 Inter、Lucide、KaTeX 与 highlight.js，许可随静态文件保存在 `/static/licenses/`。作品资料与封面地址来自 [Bangumi](https://bgm.tv/)，封面不可用时显示类型图标。
