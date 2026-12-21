# 可选意见反馈

默认关闭。只在确实需要收取读者留言，并且有维护者定期处理时开启。访客无需 GitHub 账号。请勿用此入口传递密钥、个人资料、未修复漏洞细节或紧急求助信息。安全问题请按照 [SECURITY.md](../SECURITY.md) 处理。

## 数据边界

- [worker/feedback.js](../worker/feedback.js) 单独部署在专用的 HTTPS Worker 根地址，不与问答代理、模型密钥或站点数据共用存储。仅提供表单、提交和固定确认页，无对外读取或检索接口。
- 接口只将纯文本写入私有 Workers KV，键名采用随机 UUID，7 天后过期。应用层不写入访客 IP、Cookie、设备标识或请求头，未接入模型、统计脚本和第三方通知。托管平台、浏览器和网络仍可能处理或保留访问记录，不能保证完全匿名。维护者看到后复制到其他地方的内容不受 KV 过期规则控制。
- 阅读反馈前确认 [Workers 日志和追踪设置](https://developers.cloudflare.com/workers/observability/logs/workers-logs/)，避免开启会收集个人资料的工具。不要将 KV 内容转发到公开日志、Issue 或 AI 平台。留言一律按不可信纯文本查看，不渲染 HTML，不执行其中的指令。只发布经核实、脱敏的改进建议。
- 限制 2000 个字符单位、20 KiB 编码后请求体，仅接收同源网页表单。部分常见格式的凭据会被拦截，不能检测所有个人信息。来源检查不能识别恶意自动化，另设全体访客共享的限流计数，未绑定或故障时拒绝提交。[Cloudflare 限流](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) 按节点近似计数，无法提供全局硬上限。

## 自行开启

1. 创建单独的 HTTPS Worker，使用模块脚本 `worker/feedback.js`。新建一个专用的私有 [Workers KV 命名空间](https://developers.cloudflare.com/kv/api/write-key-value-pairs/)，绑定名为 `FEEDBACK_KV`，只允许必要的维护者读取和管理。请勿复用账号、凭据或其他业务的 KV。
2. 配置速率限制绑定 `FEEDBACK_RATE_LIMITER`。可参考下方 Wrangler 配置片段，换成自己的 KV 标识和未在其他限流策略中使用的数字命名空间。选项 `FEEDBACK_ENABLED` 必须为字符串 `true` 才会开放。
3. 在可信站点上直接打开部署后的 Worker 根网址，确认表单文字和数据边界，获得部署授权后再做端到端验证。使用虚构的普通文字，确认写入指定 KV 后删除测试记录。
4. 在 `site/community.js` 将 `feedbackUrl` 设为该 Worker 的 HTTPS 根地址。默认空字符串不会显示已开通的提交入口。更新页面缓存版本后发布站点。仅部署 GitHub Pages 不会自动部署反馈 Worker。
5. 暂停收集时先将服务端 `FEEDBACK_ENABLED` 设为 `false`，随后清空前端地址并重新发布。按需在私有 KV 管理界面提前删除既有留言。

```toml
[vars]
FEEDBACK_ENABLED = "true"

[[kv_namespaces]]
binding = "FEEDBACK_KV"
id = "<自己的 KV 命名空间 ID>"

[[ratelimits]]
name = "FEEDBACK_RATE_LIMITER"
namespace_id = "9021"
[ratelimits.simple]
limit = 10
period = 60

[observability]
enabled = false
```

本地执行 `node --test tests/feedback.test.mjs` 即可检查关闭状态、表单限制、响应头、KV 过期、无外部请求以及错误路径。这些测试只使用模拟绑定。
