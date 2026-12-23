# 用 GitHub Pages 更新主页

## 首次启用

1. 将重构后的代码和锁文件推送到 `Cozeto/cozeto.github.io` 的默认分支 `main`。先检查 `public/` 下的笔记、图片和 `content/` 下的个人信息是否适合公开。
2. 打开仓库 **Settings → Pages → Build and deployment**，将 **Source** 从分支部署改为 **GitHub Actions**。旧的 `gh-pages` 分支可以保留。参见 [GitHub Pages 发布源设置](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。
3. 打开 **Actions → Pages → Run workflow**，分支选 `main`，作品名留空，点击运行。检查 `build` 和 `deploy`，成功后从 `github-pages` 环境打开站点。没有清单或缓存变动时，`save` 跳过是正常的。

站点使用根路径 `https://cozeto.github.io/`。以后推送 `main` 会自动构建、测试并发布。只上传 `dist/` 中的静态文件，访客无法通过网页修改清单。

## 在手机或浏览器里加一部作品

在 **Actions → Pages → Run workflow** 选择 `main`。添加动画只需要填 `title`，添加漫画再将 `kind` 切换到 `manga`。例如，填入《葬送的芙莉莲》的名字 `葬送的芙莉莲`，保留其余默认选项，点击运行。成功后，同一个工作流会保存记录并发布页面。

| 字段 | 用途 |
| --- | --- |
| `series` | 同一系列的作品填写相同系列名。可选，留空保留原值。 |
| `title` | 作品名。留空会刷新全部已有作品，其余选项将被忽略。 |
| `kind` | `anime` 表示动画，`manga` 表示漫画。 |
| `id` | 可选的 Bangumi 条目数字 ID。同名或有多个季度时，用条目网址中 `/subject/` 后面的数字指定版本。 |
| `progress` | 已看集数或话数，包括 0。更新已有作品时，留空会保留原进度。 |
| `status` | `keep` 保留状态，新条目默认为 `active`。也可选 `planned` 想看、`paused` 暂停或 `done` 看完。 |
| `day`、`time` | 可选的手动排期。比如每周三晚上八点更新，分别填 `3` 和 `20:00`。仅知道星期时可省略时间。 |

再次填入同一作品的标题和类型即可更新进度。没有可靠排期的作品可以自己填星期，取消手动排期或删除作品请修改清单，详见[本地操作说明](media.md)。记录会保存在仓库和网页上，添加前请确认愿意公开。

## 刷新、写回与异常处理

- 工作流计划在北京时间每天 06:17 刷新。GitHub 可能延迟执行，公开仓库连续 60 天没有活动时可能会停用定时任务。可在 Actions 重新启用并手动刷新，详见 [GitHub 定时触发说明](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)。
- 每次运行从最新的 `main` 开始。[同分支运行会排队](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)，连加几部作品时不用等上一个工作流结束。别的分支不会部署。
- `build` 以只读权限安装依赖，查询作品并执行 `npm run check`。新增条目无法确认时会停止，请检查该步骤日志，必要时补充 ID。批量刷新遇到单项查询失败时保留已有缓存。清单无效或测试失败会阻止发布。
- 只有文件变化时，`save` 才会用内置 `GITHUB_TOKEN` 写回 `content/media.json` 和 `content/media-cache.json`，无需个人令牌。此步骤不运行项目脚本。机器人[写回不会重复触发 push 工作流](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)，本次运行直接部署已通过检查的构建。继续本地编辑前建议先同步远端 `main`。
- 若分支保护、组织权限或更新的提交阻止写回，工作流不会强制推送。手动新增或修改将报错并停止，可重新运行或在本地改清单后走正常合并流程。普通刷新写回失败会警告并继续部署，此次数据未保存到仓库。
- `deploy` 只申请 Pages 发布和身份验证权限。若发布失败，检查 [Pages 工作流配置](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) 和 `github-pages` 环境是否允许 `main` 部署。
