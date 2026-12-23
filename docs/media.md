# 追番与漫画

## 本地添加、评分和更新进度

在项目目录运行 `npm run dev`。也可以先执行 `npm run build`，再运行 `npm run preview`。打开[本机追番页](http://127.0.0.1:4173/media/)。

1. 点击「添加作品」，输入中文名、日文名或 Bangumi ID，按回车联网查找。也可点已有系列的名称补充续集。网络不通时仍能通过铅笔按钮编辑已有作品。
2. 勾选要收录的季度、电影或漫画。已收录的条目会标出，再次选择会更新原记录。下一步可以调整系列名、各条目的显示名、状态、进度和个人评分。
3. 评分采用 0 到 10 分制，支持一位小数。留空表示未评分。选「已看完」时会填入已知总集数或话数。未知的进度可以留空。
4. 点击保存，服务会更新 `content/media.json`、`content/media-cache.json` 和本地预览。保存不触发 Git 提交或推送。发布包含这些数据的版本后，访客可以看到个人评分和观看进度。

本地管理仅在上述两个命令启动的服务中可用。直接托管 `dist/` 时只有只读页面。命令行可用 `--rating 9.5` 记录评分。

## 在 GitHub 添加

打开仓库的 **Actions → Pages → Run workflow**，选择 `main`，填写作品名。动画与动画电影保留默认类型，同一系列的作品可填写同一个系列名，漫画选择 `manga`。点击运行后，工作流会查询作品、检查构建、保存清单并部署。需要更新进度时，填写同一个作品名、类型和新的进度即可。若手动保存因分支保护失败，可用下方本地命令生成两个 JSON 文件后通过正常提交流程合并。

推送到 `main` 或每日定时执行时会刷新所有条目。也可不填作品名，手动运行一次刷新。

## 只给作品名

在项目根目录执行。默认按动画查找，漫画加 `--manga`。想先看结果，在任一新增命令末尾加 `--preview`，不写文件。

```sh
npm run media -- add "夏目友人帐"
npm run media -- add "葬送的芙莉莲" --manga
npm run build
```

本地新增会固定 Bangumi ID，并写入 `content/media.json` 和 `content/media-cache.json`。将这两个文件一起提交，就能在没有 API 连接时重建页面。公开仓库中清单、进度与历史提交都可见。

遇到重名、别名或只有模糊匹配时，先看终端中的候选作品和首播日期。核对后用条目网址末尾的数字指定 ID。下面两条命令分别指向动画和漫画。

```sh
npm run media -- add "葬送的芙莉莲 第一季" --id 400602 --series "葬送的芙莉莲"
npm run media -- add "葬送的芙莉莲" --manga --id 305429
```

## 更新进度和时间

再次添加同一部作品可修改进度、状态或指定更新时间，省略的设置会保留。以下时间是手动设置的示例。

```sh
npm run media -- add "夏目友人帐" --progress 4
npm run media -- add "葬送的芙莉莲" --manga --progress 15
npm run media -- add "夏目友人帐" --status paused
```

- `--progress` 记录自己看到的集数或话数。程序不会根据放送信息推测个人进度。
- `--status` 支持 `active`（默认）、`planned`、`paused`、`done`。后两种会移出更新表。
- `--day` 用 1 至 7 表示周一至周日。可选的 `--time` 为北京时间，采用 24 小时制。
- 要恢复自动排期，请在清单中删除 `weekday` 和 `time`，然后执行 `npm run media -- sync`。

## 在线编辑清单

也可以直接编辑 [content/media.json](../content/media.json)。字符串简写默认为动画。漫画使用对象并指定 `kind`。以下仅作格式示例。

```json
[
  "夏目友人帐",
  { "kind": "manga", "title": "葬送的芙莉莲", "progress": 15, "weekday": 3, "time": "20:30" },
  { "title": "葬送的芙莉莲", "id": 400602, "status": "done", "progress": 28 }
]
```

删除某项即可停止追踪。同步只读取这份清单。没有作品时页面留空。

## 同步与故障处理

| 命令 | 行为 |
| --- | --- |
| `npm run media -- sync` | 读取清单，按 ID 或名称查询并重建静态缓存 |
| `npm run media -- offline` | 仅用本地缓存更新进度、手动排期、删除及过期日期 |
| `node --test tests/media.test.mjs` | 运行离线回归测试 |

自动排期优先采用 [Bangumi 公开接口](https://github.com/bangumi/api/blob/master/open-api/v0.yaml) 已登记的本篇章节日期，筛选当天和之后最早的一天。日期沿用来源标注，具体时间留空。没有可用章节日期的动画会再查 [每周放送表](https://api.bgm.tv/calendar)。放送表只代表该来源列出的星期，可能受停播、调档或平台时差影响。漫画没有可靠的章节日期时保留在书架上，可按自己的阅读习惯手动指定星期。手动排期优先。

单条查询失败时，已有作品沿用缓存，首次尝试的作品跳过并输出原因，下次同步重试。`add` 首次查询失败、清单格式错误或重复条目会以非零状态退出。数据无变化时保留原 `syncedAt`，避免每次自动同步都产生提交。API 无需个人令牌，联网查询会向 Bangumi 发送作品名或 ID，不会发送进度或个人排期。

使用代理的 Windows 环境建议使用 Node 24.14+ 或 25.4+。脚本在支持 [setGlobalProxyFromEnv](https://nodejs.org/api/http.html#httpsetglobalproxyfromenvproxyenv) 的版本中优先读取 `HTTPS_PROXY`，如未设置则在本地 Windows 上读取系统为 Bangumi 配置的代理。代理地址不会写入清单。

## 系列、休刊与上映日

- 用 `--series "金牌得主"` 或清单的 `series` 字段把原作、季度和电影归到同一组。合并展示不会合并条目或进度。省略 `progress` 会留空，明确写入 0 才会显示 0。
- 以动画类型收录剧场版。Bangumi 的「剧场版」会单列为电影。想看的新作标记为 `planned`，有确切首映日或首播日后可下载当天的 `.ics` 文件。这里只导入一次，不会自动修改系统日历。上映后仍由本人将状态改为已看完。
- [连载与档期补充信息](../content/media-news.json) 按 Bangumi ID 保存来源。用 `hiatus` 标记休刊消息的核实日，`resume` 可记录预计复刊年份，`chapter` 和 `reader` 指向出版社最近核实的章节。之后如查到更新的正篇章节或手动设定排期，页面会收起旧的休刊提示。公告与章节链接需要人工核实，未收到数据不等于一直休刊。
- `window` 仅在缺少精确档期时补充年月。电影可填写 `artwork` 和 `trailer`，页面会优先展示有横幅且离今天最近的待播作品。海报优先使用本地 `public/images/media/<ID>.jpg`，新增条目默认使用 Bangumi 封面。
- `region` 指定首发地区，默认为日本。`period` 用于只有年份和季节的公告，`airtime` 指定已核实的北京时间。`publication` 记录出版社的连载状态，`alias` 增加别名搜索。只公布大致时间的作品不导出日历事件。
- 状态为已看完且集数齐全的动画以及已看完的电影会复用缓存。其他作品继续刷新。系列超过四条时默认折叠，搜索或筛选会显示全部匹配项。
- 本地预览的封面来自各自的 [Bangumi](https://bgm.tv/) 条目，电影宣传图来自[《金牌得主》剧场版官网](https://medalist-pr.com/assets/top/vis-2.webp)。公开部署前请核对素材使用许可。
