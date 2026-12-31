# 用 ChatGPT Dot 接收排单提醒

这个可选服务把排单通知转成 [MCP Events](https://developers.openai.com/plugins/build/mcp-events)。一个进程只连接一名摄影师和一个 Dot 订阅。它不访问排单后台，也不能修改订单。自部署或使用托管站的摄影师都可以在自己的主机上运行它。

准备 Node.js 22 或更新版本、一个可用的 HTTPS 域名、支持自定义插件和事件任务的 ChatGPT 工作区，并确认可以使用 [Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels)。使用插件前先确认工作区允许把预约日期、时段和提醒类型发给 Dot。工作区未开放这些功能时，可以选其他通知渠道。

## 1. 启动接收服务

在仓库根目录操作。服务仅依赖 Node.js 内置模块。以下是首次在 Linux 上运行的示例，在自己的私有目录保存配置，避免把密钥写进项目或聊天记录。

```sh
umask 077
mkdir -p "$HOME/.booking-dot"
# 只在首次启动时生成配置。已有配置时沿用两枚原值。
if [ ! -f "$HOME/.booking-dot/env" ]; then
  node -e "for(const k of ['BOOKING_TOKEN','MCP_ROUTE']) console.log(k+'='+require('node:crypto').randomBytes(32).toString('hex'))" > "$HOME/.booking-dot/env"
fi
node --env-file="$HOME/.booking-dot/env" paidan-booking/dot/bridge.mjs
```

默认监听 `127.0.0.1:8789`。可用 `PORT` 和 `STATE_DIR` 指定其他端口和私有持久化目录。服务和隧道需要保持运行。订阅文件含回调密钥，请限制目录权限，避免同步到公共目录。不要让多个进程共用一份订阅文件。

## 2. 分开连接两个入口

- **排单助手使用的公网入口**。用自己的 HTTPS 反向代理只转发 `POST /inbox` 到本机同一路径，保留 Authorization 和 Content-Type 请求头。限制请求大小、频率和超时，避免记录请求头、路径密钥或正文。将 `https://你的域名/inbox` 和 `BOOKING_TOKEN` 分别填到「ChatGPT Dot」的通知接收地址与接收端专用令牌中。先不要开启。
- **Dot 使用的私有入口**。在同一主机按上方隧道指南配置自己的 tunnel-client，选择 HTTP MCP 服务，目标为 `http://127.0.0.1:8789/mcp/<MCP_ROUTE 的值>`。将实际路径保存在私有配置里。不要对外开放整个端口或把这个路径公开，也不要把它填入排单助手。只允许本人的隧道和插件访问。这个单用户服务依赖私有隧道和随机路径隔离，不提供多人 OAuth 登录。
- 运行隧道的 doctor 检查并启动隧道。在 ChatGPT 的插件页面添加自定义 MCP 服务，选择自己的 Tunnel，在隧道内使用无额外 OAuth 的连接。若工作区强制 OAuth，请勿绕过工作区要求。检查插件显示 `booking_status` 工具和 `booking.notice` 事件。

## 3. 订阅后再测试

1. 在「设置 → 脚本值守 → ChatGPT Dot → 接入说明」复制说明并发给 Dot。也可以直接说「请订阅拍摄排单插件的 booking.notice，有新预约、取消、付款待核对或测试时在这里提醒我」。
2. 请 Dot 用 `booking_status` 检查订阅。仅安装插件还不够。服务会校验回调挑战，使用 Standard Webhooks 签名。为限制出站请求，仅允许 openai.com、chatgpt.com 及其子域名上的 443 端口 HTTPS 回调，并且仅使用已验证的公网 IPv4 地址。其他回调域名、重定向、仅支持 IPv6 的环境会被拒绝。
3. 订阅生效后，在排单助手保存配置并选择「测试已保存渠道」，确认在对应 Dot 会话看到测试提醒。服务端受理与实际显示是两个步骤。未订阅或订阅失效时，测试会提示检查配置。
4. 需要停止时，关闭排单值守并请 Dot 取消订阅。撤销隧道权限前先取消订阅。若插件被断开，立即停用接收服务、轮换密钥并移除旧订阅文件。

每次订阅最多有效 24 小时，支持续订和签名密钥轮换。换到其他 Dot 或会话前先取消旧订阅。服务仅保存订阅和最近 1,000 个已接受的通知编号，不缓存客人资料。排单助手负责有限重试，服务不会补发断开期间错过的消息。付款提醒仍需本人核对。
