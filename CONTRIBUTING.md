# 参与每日信息差

欢迎直接指出一条误译、补充一个原始出处、试用不同设备，或贡献可复用的主题和代码。看板免费开放阅读，不要求注册。通过 GitHub 提案或提交代码需要登录。浏览器不会自动代你发帖。

## 读者从哪里开始

先看[已有讨论](https://github.com/wuge1481/infodiff/issues)和[运行状态](https://wuge1481.github.io/infodiff/#status)。相同问题可以在原帖补充日期、页面和复现条件。也可以从[网站共建页](https://wuge1481.github.io/infodiff/#community)选择表单。

| 我想做的事 | 提交时最有帮助的信息 |
| --- | --- |
| [来源与修复](https://github.com/wuge1481/infodiff/issues/new?template=source.yml) | 公开栏目或订阅链接、最后正常时间、当前页面提示。来源需要登录时请说明限制。 |
| [核实与翻译](https://github.com/wuge1481/infodiff/issues/new?template=correction.yml) | 页面日期、原文链接、具体差异和建议改法。事件错配请把两个标题列在一起。 |
| [模型数据](https://github.com/wuge1481/infodiff/issues/new?template=model.yml) | 精确版本、任务、原榜、日期、单位。复现综合分时附上权重和过滤条件。 |
| [分享方案](https://github.com/wuge1481/infodiff/issues/new?template=share.yml) | 导出的主题、布局或纯关键词方案，写一句适用场景。保留标题前缀 `[分享]`。 |
| [功能与组件](https://github.com/wuge1481/infodiff/issues/new?template=feature.yml) | 使用场景、复现步骤、希望得到的结果。反馈显示问题时可写设备、浏览器、宽度和主题。 |

**公开内容请先脱敏。** 不要上传密钥、访问令牌、Cookie、个人账号标识、私人订阅、阅读备份、原始日志或聊天记录。发现安全问题请先看[报告说明](SECURITY.md)，通过 [GitHub 私密入口](https://github.com/wuge1481/infodiff/security/advisories/new)联系维护者。该入口需要登录，维护者能看到报告账号。

## 如何分享一套方案

1. 从调色盘的「分享」导出主题，从「我的 → 工作台」导出布局，或从「我的 → 关注」导出纯关键词方案。每次分享一种。
2. 先用文本编辑器核对内容。主题、布局、关键词文件的 `format` 分别为 `infodiff-theme`、`infodiff-desk`、`infodiff-follows`。关键词仍可能透露兴趣或个人资料，分享前请筛选。
3. 在[分享表单](https://github.com/wuge1481/infodiff/issues/new?template=share.yml)粘贴 JSON。**请勿上传 `infodiff-reader` 阅读备份**，它可能含有未加密的笔记、收藏、已读和订阅信息。
4. 读者可以从[社区分享](https://github.com/wuge1481/infodiff/issues?q=is%3Aissue+%22%5B%E5%88%86%E4%BA%AB%5D%22)复制 JSON 正文并另存为 UTF-8 的 `.json` 文件。主题在调色盘中导入预览，布局和关键词在工作台导入。应用他人布局前建议先导出自己的布局。

## 修改代码

仓库采用浏览器原生模块，普通前端开发无需构建、账号和 API 密钥。使用 Node.js 22，先在 GitHub 派生仓库并将自己的副本克隆到本机。在根目录执行以下命令。若已有名为 `upstream` 的远端，先用 `git remote -v` 核对，省略添加步骤。示例分支名可替换。

```sh
git status -sb
git remote add upstream https://github.com/wuge1481/infodiff.git
git fetch upstream main
git switch -c fix/reader-label upstream/main
node check.mjs
node serve.mjs
```

工作区如有未提交的修改，请先妥善保留。启动后打开 [127.0.0.1:8787](http://127.0.0.1:8787/)，用 Ctrl+C 停止。自托管、定时刷新和恢复演练另见[独立运行手册](docs/SELF_HOST.md)。日常页面开发使用已有快照，不需要执行真实抓取。

| 改动 | 建议从这里读起 | 验证重点 |
| --- | --- | --- |
| 事件对照、工作台、订阅 | `site/reader.js`、`reader-store.js`、`signals.js` | 错配、无结果、坏链接、存储不可用、导入边界 |
| 模型实验室 | [评分与数据说明](docs/MODELS.md) | 缺项、重复版本、同分、计价单位、输入规模 |
| 主题与季节 | [外观说明](docs/APPEARANCE.md) | 窄屏、昼夜、减少动态、取消预览、刷新 |
| 采集与归档 | [来源说明](SOURCES.md)、`fetch.mjs`、`extras.mjs` | 空响应、重复条目、超时、沿用日期和来源 |
| 独立运行及代理 | [独立运行](docs/SELF_HOST.md)、[可选反馈](docs/FEEDBACK.md) | 无模型、模拟故障、备份恢复、拒绝无授权请求 |

### 提交前核对

- 一次改动尽量解决一个可验证的问题。新增功能附离线测试或复现步骤。测试用虚构凭据和最小样例。第三方内容须附原始出处与适用许可，尊重访问限制和抓取频率。
- 保持旧数据可用，新增字段尽量可选。网站的 `site/data/` 和 `site/history/` 会自动更新，不要把本地试验快照夹进源码提交。
- 变动静态入口或模块时检查 `site/index.html`、各模块导入、`site/manifest.webmanifest` 和 `site/sw.js` 的版本与缓存清单。启动脚本变动时检查内容安全策略的哈希。验证首次打开、刷新、手机宽度和断网重载。
- 运行 `node check.mjs`、`git diff --check`，只暂存本次文件，复核 `git diff --cached`。将分支推到自己的派生仓库，向项目的 `main` 提交拉取请求。注明实际测试结果、尚未验证的环境和兼容性影响。

项目自有代码采用 [AGPL-3.0-only](LICENSE)。请只提交有权贡献、并同意按该许可提供的代码，保留原作者署名和许可声明。第三方素材与数据应分别说明来源、许可和修改范围。更多信息见[治理与交接](GOVERNANCE.md)、[隐私说明](PRIVACY.md)和[开发计划](ROADMAP.md)。
