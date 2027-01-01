# Photography Booking Assistant

[简体中文](#简体中文) · [English](#english)

## 简体中文

**摄影排单助手：给漫展摄影、Cosplay 约拍使用的开源自助预约与自动排单工具。** 客妹在前端表格里选择日期和空闲时段，填写 CN、手机号、角色和备注，提交后自动登记预约并占用时段、拿到订单号。摄影师打开管理后台，就能按时间查看当天安排、补充备注和登记收款。

适用于摄影预约、漫展排单、约拍排期和多届活动管理。自动排单按客人选择的可用时段登记，不会自动挪动已有预约。

可以部署成网页，客人点开链接就能填写，手机和电脑都能用。

首次部署是空白界面：没有预置漫展、历史存档、订单或收款记录，也没有预填的拍摄日期、单价和联系方式。使用者在后台设置并发布自己的第一届后，前台才开放预约。

### 怎么用

1. 摄影师在后台“新开一届”，设置名称、日期、时段、收费、拍摄须知和联系方式。
2. 预览客人页面，确认后发布。打开本届时间表，点右上角的「客人预约链接」即可复制。
3. 把复制的链接发给客人。归档后，旧链接会提示本届预约已关闭。每个时段只接受一单，网络重试不会重复生成订单。
4. 在时间表查看拍摄安排，点击卡片编辑信息，或从付款胶囊登记收款。
5. 可以同时开放多届。新开一届或拍摄日期已过都不会自动归档。每届的专属链接始终指向这一届，未指定场次的首页显示最近发布且仍开放的一届。点「归档本届」并确认后，仅关闭这一届的预约，保留原订单、备注和收款记录。

需要加日期或改说明时，打开对应场次，点右上角的「修改本届订单情况」。表单会带出已保存的设置。预览并确认保存后，原预约链接继续有效，已归档的场次仍保持归档。已有预约或手动锁定的时段不能删除。

新建时，灰字只作示例。已有场次时，可在「新开一届」标题旁点「复用上次信息」，补齐时段、时长、收费、须知和联系方式中的空白项。已输入的内容会保留，名称、日期和接单图需自行设置。发布后在本届右上角修改收费，侧栏「设置」用于配置消息通知。

### 每日排期与收费

在「新开一届」或「修改本届订单情况」中，每个日期都可以单独设置开始和结束时间。添加一天会沿用上一天的时间，改动只对当天生效。每单时长整届共用。已有预约的时段不能直接删掉。

- **拍摄与修图费用**一起计算。每单基础费只加一次，另计单人价或双人总价，第三人起按每多一人的价格加收。不另收基础费时填 0。
- **普修和精修**分别设置单价和默认张数，按整单张数计费。例如基础费 10 元、双人总价 50 元、普修 3 张每张 5 元、精修 1 张每张 12.50 元，合计 87.50 元。
- 客人可以用圆形减号和加号调整人数及张数。勾选「固定修图张数」后，客人仍能调整人数，普修和精修按本届默认张数计算。
- 在订单详情里调整拍摄人数或修图张数时，系统使用下单时的单价重算原价。未付清的普通订单同步更新应收金额，已收定金保留。新金额低于定金时需先核对收款。已付清、免单和优惠单保留原收款记录。

在场次设置中可上传最多 4 张 JPG、PNG 或 WebP 宣传图。浏览器会压缩图片。发布或保存后，客人在拍摄须知内的「接单条图例」可点开大图，下方是提交按钮。未提交的图片不会保存到本机草稿中。

### 客人页面

- 选择拍摄日期和可用时段，填写 CN、手机号、角色和备注。
- 上传参考图，查看本届拍摄须知。
- 用 CN 注册并登录客人账号；在「我的预约」查看本人历届、已取消及已归档的预约，按场次筛选。
- CN 和电话按账号保存，换设备登录或再填一单可自动预填。
- 预约列表采用紧凑表格，点击整行打开详情；取消和付款通知均需再次确认。
- 提交后可复制订单号、保存预约截图；忘记密码可用注册时自行保存的一次性恢复码重设。
- 关联旧预约默认搜索全部场次，CN 必填，手机号和订单号选填。勾选并二次确认即可关联；已关联结果置灰。**仅凭 CN 关联只展示场次、CN、角色；提供匹配的原手机号或订单号可获得正常预约权限。** 摄影师也可在后台列表批量勾选记录，搜索客人的注册用户名，二次确认后直接指定关联账号；旧表格没有手机号也能处理，不改排期。
- 查看摄影师联系与付款说明，付款后发送通知，等待摄影师核对。

旧预约关联仅包含未取消的记录；已取消订单不会出现在待关联搜索，也不能由后台新增关联。本人下单后再取消的历史记录仍保留已取消状态。

客人端为铺满窗口的布局，电脑侧栏左下显示头像、登录状态和账号名，手机侧栏为抽屉。客人预约表格与摄影师的每日拍摄时间表相互独立。

### 管理后台

- 按“年份 → 届次”整理，显示本浏览器尚未查看的新订单数。
- 按天查看时间表，日期用不同颜色区分；手机侧栏采用汉堡抽屉。
- 统一显示“有效预约 / 已支付 / 未支付”。点击进入对应列表，按关键词搜索，已支付包含免单。
- 正常单价、免单、优惠价三选一；优惠需填写原因，可上传图片凭证。支持已付定金、未付款和已付款标注。
- 在「修改本届订单情况」中调整收费，已登记的收款金额会保留。
- 「设置」中可开启消息值守：新预约、取消预约、客人付款通知自动提醒。支持 系统通知、排单助手 QQ、我的 AI 助手、ChatGPT Dot、通用 Webhook、企业微信、飞书、Telegram、第三方 QQ 和个人微信和邮件（通过 Resend 发信），由使用者配置自己的渠道，关闭网页也能继续运行。默认关闭，详见 [值守设置](./WATCHER.md)。
- 记录编辑、收款、归档、新开一届都在确认后保存。
- 归档停止接收新预约，仍可修改备注、单价和收款。历史表格记录使用相同的统计与列表。

这只是预约和收款**记录**工具，不连接支付渠道、不扣款，也不会根据客人点击“已确认”自动认定到账。

有场次时，登录或刷新后台默认进入主页。主页显示「你好！」和昵称，汇总历届有效订单、已收/待收金额和按 CN 去重的客人数，提供按拍摄日期归集的月度趋势、付款状态分布和各届汇总；点击届次再进入时间表。趋势节点支持悬停、键盘聚焦和手机点按查看数值。批量付款弹窗在内部滚动，底部操作栏固定且有不透明背景。

全部订单右上角点击「关联」才进入勾选模式，按钮变为「取消／确认」。已支付、未支付列表保留关键词搜索；点击搜索框右侧「批量修改付款状态」才显示勾选框，并切换为「取消／确认」。取消或保存后收起勾选框；支持已付款、未付款、定金和免单；保存前逐单展示金额并二次确认。已有金额、优惠原因与凭证默认保留；缺金额的旧记录需先补充核对，已取消订单不可处理。每批最多50条，有记录冲突时整批不保存，网络重试不会重复登记。

总览保留有效预约、已支付、未支付的订单条数；进入列表后，两张卡片显示本届已支付金额和未支付金额。已收定金计入收款，尾款计入待收；取消订单不计入，免单为0元。只汇总已记录金额，未记金额的旧单单独提示，不按现单价或备注数字猜测。

### 图片存储

支持客人参考图和优惠图片凭证。可配置私有 R2 图片桶，图片仍通过原有权限校验读取；订单与排单锁继续保存在业务存储中。配置与升级迁移步骤见 [图片存储说明](../IMAGE_STORAGE.md)。

### 后台值守与邮件通知

在「设置 → 脚本值守」中选择通知渠道，填写自己的接收配置并确认保存。新预约、取消预约、客人付款通知会由服务端自动发送，关闭管理网页后仍会继续运行。发送失败会有限重试，也可以通过「测试通知」检查配置。

可选渠道包括 **系统通知、排单助手 QQ、我的 AI 助手、ChatGPT Dot、通用 Webhook、企业微信、飞书、Telegram、第三方 QQ 和个人微信、邮件**，当前每个实例使用一个渠道。系统通知由浏览器接收，每个账号可绑定一台设备。排单助手 QQ 由部署者配置专用机器人，在私聊中完成双向确认。另有标注「第三方」的 QQ 和个人微信选项，使用 PushPlus，需实名，可能收费，项目未实测送达。邮件通过 Resend 发信，需要 API Key、已验证域名下的发件地址和收件邮箱；QQ、163、Gmail 等邮箱可作为收件地址，不使用邮箱登录密码或 SMTP 授权码发信。

值守默认关闭，不附带任何人的接收地址或密钥。现有测试覆盖模拟发送、失败重试及电脑/手机操作；实际收信需配置自己的渠道后验证。测试邮件提示“服务已接受”不代表已经送达，请检查收件箱、垃圾邮件或发信服务记录。

字段填写方式和测试步骤见 [值守与邮件设置](./WATCHER.md)。

如果有自己的 Agent，可让它先询问通知目标和提醒范围，再协助配置现成渠道，或自行编写 Webhook 接收服务、定时查询脚本。详见 [给 Agent 的接入说明](./AGENT_SETUP.md)，其中包含接口、持久化去重、测试及避免重复通知的约定。

### 安装说明书

想直接使用而不自行部署，可以 [申请公共服务账号](https://public-paidan.nyachu.site/app)，或 [下载安卓 APK](https://public-paidan.nyachu.site/download/app.apk)。必须等待运营者审核注册并分配额度，之后增加额度也需申请。托管账号与额度规则见 [公共托管说明](../public-service/README.md)。Android 客户端需要联网，尚未提供离线订单缓存或原生系统推送；本目录的自部署版仍从空白实例开始，使用自己的资源。

| 使用方式 | 说明 |
| --- | --- |
| [没有 AI Agent：手动安装](./DEPLOYMENT.md) | 从下载代码、安装工具到首次部署、创建第一届和通知测试，逐步操作 |
| [有 AI Agent：协助安装与配置](./AGENT_SETUP.md) | 可复制的任务提示词、使用者准备事项、Agent 执行步骤和验收方式 |

本版需要自己的管理员密钥 `ADMIN_KEY`、独立的客人账号凭据校验密钥 `CUSTOMER_SECRET`，以及示例配置中的六个限流绑定。升级时保留原存储、迁移声明和已有密钥，详见 [安装与升级](./DEPLOYMENT.md)。

登录前只显示居中的共用登录框；客人登录进入自己的预约，摄影师以 `admin` 和自行设置的网页登录密码进入管理后台。网页登录密码可使用独立的 `ADMIN_LOGIN_PASSWORD`，值守脚本继续使用原 `ADMIN_KEY`。未单独配置网页登录密码时兼容使用 `ADMIN_KEY`，项目不提供公开默认密码。管理会话与客人权限保持独立，不要将密钥放进网址。

AI Agent 是可选助手。安装完成后，不需要 Agent 持续在线；双击 HTML 或只开启 GitHub Pages 则不能运行完整后端。

### 部署为网页

需要一个能够运行后端接口、保存预约数据的平台，不能只把 HTML 放到静态托管上。前端是普通 HTML、CSS 和 JavaScript，可以按自己的环境调整后端适配。

仓库附带一种部署示例：使用 Cloudflare Workers 提供网页和接口，用持久化对象串行处理预约和修改，KV 作为旧版数据兼容来源。也可以移植到自己的服务器和数据库；无论采用什么平台，都应保留同一时段防重复预约、请求重试去重和管理权限验证。

具体步骤见 [部署示例](./DEPLOYMENT.md)。

### 本地验证

需要 Node.js 20 或更新版本。在 `paidan-booking` 目录运行：

```sh
node tests/fresh-install.test.cjs
node tests/customer.test.cjs
```

测试只使用内存中的虚构记录，不连接已部署服务、不发送通知，也不会把测试数据写入新安装的实例。

### 文件

| 文件 | 内容 |
| --- | --- |
| index.html | 客人预约页面 |
| admin.html | 摄影师管理后台 |
| worker.js | 网页与接口入口 |
| customer-accounts.js | 客人账号、本人预约及账号预填 |
| private-security.js | 管理会话、入口防刷、来源与请求体校验 |
| backend.js | 发布、编辑、收款和并发保存逻辑 |
| qq-bot.js, qq-qr.js | 专用 QQ 机器人、私聊绑定与本地二维码生成 |
| browser-push.js, web-push-lib.js | 系统通知、浏览器注册和加密推送 |
| watch-runtime.js | 后台通知队列、重试、可选通知渠道及设置接口 |
| wrangler.jsonc | 可选部署示例配置 |

仓库已脱敏，联系方式均为占位内容，不附带真实订单、付款凭证、管理密钥或生产账号配置。使用前请设置自己的管理员密钥和独立的 `CUSTOMER_SECRET` 账号凭据校验密钥，并在新开一届时确认对外展示的内容。

许可证：[MIT](../LICENSE)

---

## English

An **open-source, self-hosted booking and scheduling tool for convention photographers and cosplay shoots**. Clients choose a date and an available time slot, enter their cosplay name or nickname (CN), phone number, character, and notes, and receive a booking ID. The backend records the appointment and reserves the slot automatically. Photographers use the admin dashboard to view the schedule, edit notes, and track payments.

Suitable for photography appointments, cosplay session scheduling, and managing multiple events. Automatic scheduling reserves the selected slot; it does not rearrange existing bookings.

Deploy it as a website for desktop and mobile browsers. A fresh instance has no preset events, archives, bookings, payment records, dates, prices, or contact details. Client booking opens only after you configure and publish your first event. The application UI and detailed setup guides are currently in Chinese.

### How it works

1. Create an event in the dashboard with its name, dates, time slots, standard price, shoot instructions, and contact details.
2. Preview the client page and confirm publication. Select **客人预约链接** at the top right of the schedule to copy a link for that event.
3. Share the link with clients. After you archive the event, the link shows that booking has closed. Each slot accepts only one booking, even when a request is retried.
4. View the schedule, open a booking card to edit details, or use its payment badge to record payment.
5. Archive the event when finished. Existing bookings, notes, and payment records remain available. Publishing a new event also archives the previous one.

Use **复用上次信息** when creating an event to fill blank fields from the last setup. Enter the new name and dates and upload new images separately. Each day has its own hours. Slot length is shared. Set fees for the booking, group size and two types of edits together. You can lock the default photo counts while keeping group size adjustable. Up to four images appear in the shoot instructions above the submit button.

### Client page

- Choose a date and an available slot, and enter a nickname, phone number, character, and notes.
- Upload reference images and read the event's instructions.
- Sign up using a CN/nickname, log in, and view only your own bookings across current, archived and cancelled events.
- Reuse saved CN and phone details across devices or subsequent bookings.
- Open details by clicking a table row; cancellation and payment notifications require confirmation.
- Copy the booking ID or save a receipt image. Keep the one-time account recovery code to reset a forgotten password.
- Search older bookings across all events by exact CN; phone and booking ID are optional filters. Select and confirm links, with already-linked rows disabled. **CN-only links expose only the event, CN and character. A matching phone or booking ID grants normal access.** Photographers can also select records in the admin list and assign them to registered clients after confirmation, including imported rows without phone numbers.
- View contact and payment instructions, then report a payment for the photographer to check.

Previous-booking linking excludes cancelled records, including operator assignments. Bookings made by the current account and subsequently cancelled remain in its history with their cancelled status.

The client layout fills the window, with an avatar/account area at the bottom of the desktop sidebar and a mobile navigation drawer. The client booking table is separate from the photographer's daily schedule.

### Admin dashboard

- Organize events by year and display the count of new bookings not yet viewed in the current browser.
- View a daily schedule with different colors for each date; use a navigation drawer on mobile.
- Open active, paid, or unpaid booking lists and search by keyword. Paid lists include complimentary bookings.
- Choose standard pricing, complimentary service, or a custom discount. Discounts require a reason and may include image evidence. Track deposits, unpaid bookings, and paid bookings.
- Edit rates from the event schedule. Existing payment records are retained.
- Enable optional notifications for new bookings, cancellations, and client-reported payments.
- Confirm changes before saving edits, payment records, archives, or new events.
- Stop new bookings by archiving an event while retaining the ability to update notes, prices, and payment records. Historical imported records use the same statistics and lists.

Overview cards show booking counts; inside the order list they show recorded receipts and outstanding amounts for the event. Deposits count toward receipts, balances toward outstanding amounts, cancelled orders are excluded, and free bookings contribute zero. Missing historical amounts are flagged separately, without substituting the current unit price or guessing from notes.

The admin landing page summarizes all events: valid bookings, recorded receipts, outstanding amounts and distinct client CNs. Monthly charts group bookings by shoot date, with payment-status and event summaries. Select an event to open its schedule. Chart points show values on hover, keyboard focus or tap. Bulk payment dialogs scroll internally with a separate opaque action footer.

In the full order list, click Link at the top right to reveal selection checkboxes and Cancel/Confirm actions. Paid/unpaid lists keep keyword search. Click Bulk payment update beside the search field to reveal checkboxes and Cancel/Confirm actions for paid, unpaid, deposit or free status. Cancel or save exits selection mode. Review each amount before confirming. Existing amounts, discount reasons and evidence are retained by default; missing historical amounts must be supplied. Cancelled rows are excluded. Each batch supports up to 50 rows, saves atomically, and deduplicates retries.

This is a booking and payment **record-keeping tool**. It does not process payments or charge clients. A client's “Confirmed” action is not automatic proof of payment.

### Image storage

Clients can upload reference images, and photographers can attach discount evidence. An optional private R2 bucket stores images behind the existing access checks; orders and slot locks remain in the application data store. See [image storage setup](../IMAGE_STORAGE.md) for configuration, upgrades, and migration.

### Background notifications and email

Choose a channel in the admin settings, enter your own configuration, and confirm. The server sends notifications for new bookings, cancellations, and client-reported payments even after you close the dashboard. Failed deliveries have bounded retries, and a test notification helps check the saved configuration.

Available channels include **system notifications (Web Push), a dedicated QQ bot with private-chat verification, AI assistants, ChatGPT Dot, generic Webhook, WeCom, Feishu, Telegram, email, and optional QQ and personal WeChat via third-party PushPlus**. Dot requires a [private relay](./dot/README.md) and an active MCP subscription. Each instance currently uses one channel. Web Push supports one receiving device per account. PushPlus requires identity verification, may charge fees and has not been tested for live delivery. Email uses Resend and requires an API key, a sender address on a verified domain, and a recipient address. QQ Mail, 163, Gmail, and other mailboxes can receive messages; mailbox passwords and SMTP authorization codes are not used to send them.

Notifications are off by default, with no preset destination or credentials. Tests cover simulated delivery, retries, and desktop/mobile interactions; actual receipt must be verified using your own channel. “Accepted by the email service” does not mean delivered to the inbox. Check the inbox, spam folder, or sending service's records.

See [notification and email setup](./WATCHER.md) (Chinese) for fields and testing steps. Your own agent can help configure a built-in channel or write a Webhook receiver or polling script after asking which destination and events you want. The [agent guide](./AGENT_SETUP.md) (Chinese) covers APIs, persistent deduplication, and preventing duplicate alerts.

### Installation guides

To use the hosted service without deploying a backend, [apply for an account](https://public-paidan.nyachu.site/app) or [download the Android APK](https://public-paidan.nyachu.site/download/app.apk). Registration and quota allocation require operator approval, including subsequent increases. The [hosted service](../public-service/README.md#english) uses an independent backend. Its Android client requires internet access and has no offline booking cache or native push notifications. Self-hosting this directory uses your own empty instance and resources; hosted and self-hosted features are documented separately.

| Setup | Guide |
| --- | --- |
| [Install manually, without an AI agent](./DEPLOYMENT.md) (Chinese) | Download, install tools, deploy, create the first event, and test notifications. |
| [Use an AI agent to assist with setup](./AGENT_SETUP.md) (Chinese) | A copyable task prompt, user preparation, agent steps, and verification requirements. |

This edition requires your own `ADMIN_KEY`, a separate `CUSTOMER_SECRET` for client credential verification, and the six rate-limit bindings in the example configuration. Preserve existing secrets, storage bindings, and migrations when upgrading.

Before login, only one centered form is shown. Clients enter their booking workspace; the photographer signs in as `admin` to reach the dashboard. Configure your own `ADMIN_LOGIN_PASSWORD` separately from the existing script `ADMIN_KEY`; if omitted, the latter is used for backward compatibility. No shared default password is shipped. Sessions and permissions remain separate. Keep secrets out of URLs.

An AI agent is optional. The deployed application runs without an agent staying online. Opening the HTML files directly or enabling GitHub Pages alone does not run the required backend.

### Web deployment

The application requires a platform that runs backend APIs and persists booking data; static HTML hosting alone is insufficient. The frontend uses plain HTML, CSS, and JavaScript, and the backend can be adapted for another environment.

The included example uses Cloudflare Workers for pages and APIs, a Durable Object to serialize booking changes, and KV for compatibility with legacy data. You can port it to your own server and database, preserving slot conflict prevention, retry deduplication, and admin authentication.

See the [manual deployment guide](./DEPLOYMENT.md) (Chinese).

### Local tests

With Node.js 20 or newer, run `node tests/fresh-install.test.cjs` and `node tests/customer.test.cjs` from this directory. Tests use isolated, synthetic in-memory records; they never contact a deployed instance or send notifications.

### Files

| File | Purpose |
| --- | --- |
| index.html | Client booking page |
| admin.html | Photographer dashboard |
| worker.js | Page and API entry point |
| customer-accounts.js | Client accounts, owned bookings, and profile prefill |
| private-security.js | Admin sessions, rate limits, request-origin and body validation |
| backend.js | Event publication, editing, payment records, and concurrent persistence |
| qq-bot.js, qq-qr.js | Dedicated QQ bot, private chat pairing and local QR generation |
| browser-push.js, web-push-lib.js | Browser subscription and encrypted Web Push |
| watch-runtime.js | Notification queue, retries, delivery channels, and settings APIs |
| wrangler.jsonc | Example deployment configuration |

No real bookings, payment evidence, admin secrets, or production account configuration are included. Configure your own admin key and check all public-facing information before publishing your first event.

License: [MIT](../LICENSE)
