# 每日信息差看板

**单人接管**。所有者确认 Codex 或 Gemini 停用时，DeepSeek 可立即独立承担缺席方的开发、测试和维护，不必等待对方回复。先看 [DeepSeek 单独维护手册](docs/DEEPSEEK.md)，运行 `node check.mjs`。按用户授权和仓库实际权限发布。

从当前 Git 分支和提交确认进度。先看 [交接记录](docs/HANDOFF.md)、[协作约定](docs/COLLABORATION.md) 以及 [最新 Issues](https://github.com/wuge1481/infodiff/issues)。若上下文是导入的副本，先确认副本是否与 main 同步。没有权限读取 Issues 时，可使用交接记录，并说明还未核对的部分。

- 本站是零构建的 GitHub Pages 项目，发布目录为 `site/`。更新 main 会触发数据抓取与发布。
- 数据脚本和工作流由 DeepSeek 主维护，前端由 Codex 主维护。Gemini 可独立复核数据、界面和测试，具体以本次任务为准。多人同时工作时先看分支差异，避免用旧快照覆盖数据或其他人的提交。
- 静态资源变化时同步检查 `site/index.html` 和 `site/sw.js` 的版本与缓存清单。不要把个人密钥、聊天记录或配置值写入仓库、日志、Issues。
- 测试入口为 `node --test tests/archive.test.mjs`、`node validate.mjs` 及 `node serve.mjs`。直接使用已有数据即可，常规前端检查不需要触发外部接口。
- 仅在获得发布授权时更新 main 或发布外部留言。交接时注明已验证行为、未验证部分、分支及相关提交。
