# 消息值守

在后台左下角打开「设置」，可以开启全局消息值守。手机端先打开左上角导航菜单。

值守默认关闭，通知地址、机器人凭据全部留空。开源代码不含作者的通知渠道、客人信息或存档。

已有自己的 Agent 或定时脚本时，参见 [Agent 接入说明](./AGENT_SETUP.md)：先确认通知去向，再选择内置渠道、Webhook 转发或自行轮询，避免多份任务重复通知。

## 开启

1. 开启「脚本值守」，选择通知渠道。点击下方的「接入说明」，按步骤获取并填写接收配置。拖动顶部横杠可以移动说明窗口，双击横杠居中。
2. 勾选需要的提醒：新预约、取消预约、客人付款通知。
3. 点击「预览并确认」，核对后再保存。
4. 点击「测试已保存渠道」，再次确认后发送一条不含客人信息的测试消息。

值守覆盖各届新发生的操作，不补发开启之前的订单。它在服务端运行，不要求管理页面保持打开。客人付款通知只表示客人点击了付款告知，仍需摄影师核对到账。

## 通知渠道

| 渠道 | 填写内容 |
| --- | --- |
| 系统通知 | 使用支持 Web Push 的浏览器，通过 HTTPS 打开后台并授权本机。iPhone 和 iPad 先添加到主屏幕。 |
| 排单助手 QQ | 站点启用专用机器人后，在 QQ 私聊绑定，每个摄影师单独确认 |
| 我的 AI 助手 | 公网 HTTPS 通知接收地址和专用令牌 |
| ChatGPT Dot | 自有接收服务的 HTTPS /inbox 地址和专用令牌，Dot 订阅生效后使用 |
| 通用 Webhook | 接收 JSON 的公网 HTTPS 地址；接收端需要时填写 Bearer Token |
| 企业微信 | 企业微信群自定义机器人的 Webhook 地址 |
| 飞书 | 飞书群自定义机器人的 Webhook 地址 |
| Telegram | 自建机器人的 Bot Token 和接收人的 Chat ID 或群组 Chat ID |
| 邮件 | Resend API Key、已验证域名下的发件邮箱、一个收件邮箱 |
| QQ 机器人（第三方） | 登录 PushPlus，绑定 QQ 并填入消息 Token |
| 个人微信（第三方） | 在 PushPlus 激活微信 ClawBot 并填入消息 Token |

### 系统通知

1. 在常用设备上用支持 Web Push 的浏览器打开 HTTPS 后台。iOS 和 iPadOS 16.4 及以上请在 Safari 中把后台添加到主屏幕，从新图标打开并登录。[Apple 操作说明](https://support.apple.com/zh-cn/guide/iphone/iphea86e5236/ios)
2. 选「系统通知」，点「允许系统通知」，在浏览器弹窗里授权。选择提醒事项，点「预览并确认 → 确认保存」。只授权浏览器不会启用服务端通知。
3. 点「测试已保存渠道」并确认，检查这台设备的通知中心。服务端通过浏览器供应商的推送服务发送加密提醒，无需注册 PushPlus。设备需要联网，能访问其推送服务，并允许浏览器在后台接收通知。如果没收到，请检查系统的通知权限、专注模式和省电设置。内置浏览器或 APK 可能不支持网页推送。
4. 每个账号同一时间只选择一个渠道和一台接收设备。另一台设备登录不会自动接管。选「改用本机」并保存后，原设备停止接收后续提醒。在任意设备关闭值守或改用其他渠道并保存也会解除绑定。退出账号不会自动取消服务端订阅，共用设备请先关闭通知。

锁屏可能显示提醒类型、日期、时段。消息中另有用于合并重试的随机编号，不发送客人信息、订单号或图片。点通知后打开后台，未登录时仍需登录。订阅失效时，请重新绑定并测试。托管版每次发送尝试计入通知额度。

每个账号首次配置时独立生成 VAPID 密钥，保存在本账号的持久化存储。订阅地址和密钥需要保密。每个工作室使用独立的 Service Worker 作用域。脚本不代理页面或 API，不缓存订单。支持 Apple、Mozilla、FCM 和 Windows 推送服务的指定 HTTPS 域名，拒绝重定向。其他推送服务需先核对官方域名再扩展。

独立部署无需安装推送依赖。仓库内的 web-push-lib.js 使用 esbuild 0.25.5 打包 @block65/webcrypto-web-push 2.0.0 和 uint8array-extras 1.6.0，保留 MIT 许可。重建时以一行 `export {buildPushPayload} from '@block65/webcrypto-web-push';` 为入口，使用 `--bundle --format=esm --target=es2022`，保留许可并核对两个版本的产物。

### 排单助手 QQ

**摄影师操作**

1. 在「设置 → 脚本值守」选择「排单助手 QQ」，点击「生成绑定码」。若站点采用体验名单，请先让运营者添加接收提醒的 QQ。注册表中的选填号码只供审核使用。
2. 用 QQ 扫码或点「打开 QQ」添加机器人。已添加的用户可直接打开私聊，发送后台生成的完整指令。机器人只处理私聊中的绑定指令。
3. 在同一后台填回机器人私聊回复的 6 位确认码。两步须在 5 分钟内完成。重新生成后，旧码立即失效。请勿转发绑定指令或确认码。
4. 选择提醒事项，点「预览并确认」保存。用「测试已保存渠道」检查自己的 QQ 私聊。未收到确认码时，检查体验名单、好友关系和消息接收权限，再重新生成。接口受理与手机实际收到提醒应分别核对。

一个排单账号对应一个 QQ 私聊，同一机器人下一个 QQ 只能绑定一个排单账号。换绑、关闭值守或切换渠道保存后，旧队列会清空。提醒只发事项、日期和时段，不附带姓名、订单编号、备注、图片或付款信息。请到后台核对付款。已交给 QQ 的消息可能仍在传送。

**部署者设置**

- 在 [QQ 开放平台](https://q.qq.com/qqbot/dashboard/) 单独创建机器人，使用该应用自己的 AppID 和 AppSecret。保留其他机器人的凭证、事件订阅与地址。
- 在承接回调的 Worker 配置秘密变量 `QQ_BOT_ID` 和 `QQ_BOT_SECRET`，无需向摄影师分发。只运行自部署版或只运行托管版时，在对应项目目录分别使用 `npx wrangler@4 secret put QQ_BOT_ID` 和 `npx wrangler@4 secret put QQ_BOT_SECRET`。不要把值写进源文件、命令行参数或日志。
- 将回调配置到该站域名下的 `/qq/callback`，启用 Webhook 单聊消息、删除好友以及拒收和恢复接收消息事件。按平台要求开通单聊发送权限、体验名单和网络访问权限。先检查签名验证，再用测试账号核对被动回复和主动提醒。
- 同一运营者的自用站和托管站如需共用一个机器人，仅托管站配置机器人凭证和回调。双方配置相同的独立随机密钥 `QQ_RELAY_KEY`（建议用 32 字节安全随机数转十六进制）。仅自用站将 `QQ_RELAY_URL` 指向受信托管站的 HTTPS 地址，路径为 `/qq/relay`。此通道固定对应一个自用站，不能用于多个独立站点。其他自部署者应创建自己的机器人。
- 每个 AppID 有独立的收件人表，保存于专用的 Durable Object 实例中。绑定码和确认码只保存摘要，过期后不能使用。二维码由站点本地生成，使用随库附带的 [qrcode-generator 2.0.4](https://github.com/kazuhikoarase/qrcode-generator)（MIT）。上线前用两个测试账号交叉验证，勿向真实摄影师发送测试消息。

腾讯文档包括[鉴权](https://bot.q.qq.com/wiki/develop/api-v2/dev-prepare/interface-framework/api-use.html)、[回调验签](https://bot.q.qq.com/wiki/develop/api-v2/dev-prepare/interface-framework/sign.html)、[添加机器人](https://bot.q.qq.com/wiki/develop/api-v2/autogen/api/v2_generate_url_link.post.html)和[单聊消息](https://bot.q.qq.com/wiki/develop/api-v2/autogen/api/v2_users_user_openid_messages.post.html)。实际主动消息权限及限额以应用后台为准。

### 第三方 QQ 和个人微信

这两个选项依赖第三方 PushPlus，本项目只做过模拟测试，未实测送达。发送需要[实名认证](https://www.pushplus.plus/doc/function/verify.html)，可能收费。请先了解[额度规则](https://www.pushplus.plus/doc/guide/use.html)及隐私条款，自行决定是否使用。普通实名 QQ 账号可能只能看到标题摘要。

在 [PushPlus 个人中心](https://www.pushplus.plus/uc.html)打开「渠道配置」。[QQ 机器人](https://www.pushplus.plus/doc/channel/qq.html)需要用自己的 QQ 扫码加好友，必要时私聊发送绑定码，并允许机器人主动推送。通知发给自己，采用默认机器人。

[个人微信](https://www.pushplus.plus/doc/channel/clawbot.html)需要选择微信 ClawBot，扫码绑定，发一条消息后点「我已发送」，确认状态为「已激活」。微信号只能绑定一个 ClawBot。已经在使用其他助手时，请保留原绑定并选择「我的 AI 助手」。按服务当前规则，每 10 条下行消息或每隔 24 小时需要主动发起对话。平台规则可能变化，以渠道页面为准。

在开发设置中新增一枚[消息 Token](https://www.pushplus.plus/doc/help/token.html)，每个用途单独创建，避免填写用户主令牌。通知由第三方 PushPlus 处理，仅提供类型和拍摄时段，不含姓名和订单号。请检查个人中心有无额外转发规则。[发送接口](https://www.pushplus.plus/doc/guide/api.html)返回成功和流水号只表示受理，需要在 QQ 或微信会话里检查结果。

### 助手接收方式

打开「我的 AI 助手」或「ChatGPT Dot」的接入说明，复制给助手。复制内容不带配置和订单。普通助手可接收带有独立 Bearer 令牌的 HTTPS POST，请使用 16 至 512 位可见 ASCII 字符，不要填写平台 API Key。接收端请限制访问、验证令牌、按编号去重并在可靠入队后于 8 秒内返回 2xx。下方是精简通知示例。

```json
{"id":"example-01","type":"booking","date":"5月1日","time":"10:00-10:30","text":"拍摄排单 · 新预约","occurredAt":"2027-04-01T10:00:00.000Z"}
```

请求头 `Idempotency-Key` 与通知编号一致，类型为 `booking`、`cancel`、`payment` 或 `test`。未包含客人 CN、电话、订单号、备注或图片。OpenClaw 可通过受保护的 [/hooks/wake](https://docs.openclaw.ai/automation/cron-jobs/webhooks) 接收提醒。后续转发请自行配置，只公开必需的通知入口。普通聊天链接不能接收 POST。

Dot 另需[部署接收服务](./dot/README.md)，用私有隧道接入 MCP 并订阅 `booking.notice`。填入服务的公开 `/inbox` 地址和专用令牌，接收服务需返回 `{"accepted":true}`。聊天网址、MCP 路径和订阅回调均不能用作接收地址。

### 邮件设置

邮件渠道当前使用 Resend 发信，不需要常驻电脑。先在自己的 Resend 账号验证发件域名并创建具有发送权限的 API Key，然后在「设置 → 脚本值守 → 邮件」填写：

- **API Key**：Resend 提供的 `re_…` 密钥，不是邮箱登录密码或 QQ 邮箱授权码。保存后读取设置不会显示密钥；留空保留原值。
- **发件邮箱**：例如 `notice@your-domain.com`，须属于该账号已验证的发件域名。这里仅填一个邮箱地址，不附加显示姓名。
- **收件邮箱**：接收提醒的一个邮箱，可使用 QQ、163、Gmail 等。首次配置没有预填的地址。

核对发件与收件地址，二次确认保存，再发送测试邮件。系统显示“邮件服务已接受”代表发送接口已接受请求，实际送达需检查收件箱、垃圾邮件及服务端邮件日志；不代表收件人已收到或已阅读。

邮件使用纯文本，包含通知类型、届次、CN、时段和订单号，不包含手机号、参考图或付款凭证。自动重试使用相同的消息编号作为幂等键，减少重复发送。发送权限、域名验证、额度等问题会显示通用失败提示，接口不会回传密钥。

本版没有直接连接 QQ/163 的 SMTP 授权码功能；它们可作为收件邮箱。实际发信规则与费用以所用服务为准。[Resend 发件域名设置](https://resend.com/docs/dashboard/domains/introduction)、[发送接口](https://resend.com/docs/api-reference/emails/send-email)、[重试去重说明](https://resend.com/changelog/idempotency-keys)。

邮件渠道已做配置校验、模拟接口响应、自动重试和电脑／手机界面验证；未填入真实发信凭据前，不视为已完成实际送达验证。

飞书机器人如果设置了关键词校验，请允许「拍摄排单」。目前不支持飞书签名校验；需要签名或其他聊天工具时，可使用自己控制的通用 Webhook 中转适配。Telegram 接收人需要先启动机器人，群组则需要加入机器人并赋予发送权限。

更换接收地址时请同时重新填写令牌，防止凭据发往其他目标。地址和 Token 保存在服务端，读取设置时只返回「已保存」状态。输入框留空会保留原值；勾选清除选项可以清掉旧地址和凭据。切换渠道会清除旧渠道凭据。配置变更采用版本检查，避免两个管理页面互相覆盖。

修改或关闭值守均需二次确认；保存设置会清空尚未发送的旧队列，之后的新通知按新配置发送。已发送的消息无法撤回。请使用自己控制的渠道，妥善保管管理密钥。

## Webhook 消息示例

```json
{
  "id": "消息唯一编号",
  "type": "booking",
  "text": "拍摄排单 · 新预约\n…",
  "event": { "name": "自己设置的届次名称" },
  "order": { "id": "订单编号", "cn": "客人 CN", "date": "5月1日", "time": "12:30-13:00" }
}
```

`type` 为 `booking`、`cancel`、`payment` 或 `test`。接收端应在成功接收后返回 HTTP 2xx；建议按 `id` 去重。通知包含 CN、日期、时段和订单编号，不包含手机号、参考图、付款凭证或后台管理链接。

## 运行与排错

- 预约保存和通知入队在同一事务内完成。网络重试生成的同一订单不会重复入队，同一订单重复点击付款通知也只提醒一次。
- 发送失败会逐步延迟重试，每条最多尝试 5 次；最终失败数和最近错误显示在设置面板。每次最多处理 5 条，待发送上限 500 条，超出部分会计入溢出数量。
- 网络结果不明确或运行进程中断时仍可能重复投递，因此通知渠道的接收端应支持去重。值守不替代后台订单记录。
- 企业微信、飞书和 Telegram 除 HTTP 状态外，还检查返回的业务成功状态。失败详情不会回传含 Token 的请求地址。
- 测试消息使用已保存配置，两次测试至少间隔 30 秒。
- 本版不包含网站在线检测、定时汇总、自动核款或催款。

仓库部署示例使用持久化对象的后台 alarm 驱动队列，不需额外 Cron 或常驻电脑脚本。移植到其他服务器时，可让任务队列或定时任务调用相同通知处理逻辑，同时保留事务、鉴权、去重和失败重试。

实现位于 [watch-runtime.js](./watch-runtime.js)，由 [backend.js](./backend.js) 在保存订单时接入。

接口参考：[后台 alarm](https://developers.cloudflare.com/durable-objects/api/alarms/)、[企业微信群机器人](https://developer.work.weixin.qq.com/document/path/91770)、[飞书自定义机器人](https://open.feishu.cn/document/client-docs/bot-v3/add-custom-bot)、[Telegram Bot API](https://core.telegram.org/bots/api#sendmessage)。
