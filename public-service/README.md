# 公共托管版 · 申请注册后使用

[简体中文](#简体中文) · [English](#english)

## 简体中文

公共版提供独立后台：下载安装安卓 APK 或打开网页，申请摄影师账号，运营者审核并分配额度后即可创建拍摄活动和分享预约链接。客人打开对应摄影师的链接填写，系统自动占用时段、同步订单；客人不需要注册摄影师账号或安装 APK。

公共服务入口：<https://public-paidan.nyachu.site/app>。

[下载安卓 APK](https://public-paidan.nyachu.site/download/app.apk) · [安卓源码与构建说明](../android-app/README.md)

### 使用流程

1. 在申请页设置账号名、密码，填写审核联系方式和用途。密码至少 12 位。
2. 注册后是“待审核”，所有配额为 0，不能创建场次或开放预约。
3. 运营者审核后明确分配场次、预约记录、存储、通知和每日接口请求额度。批准账号数也受运营者设置的总上限控制。
4. 登录账户页，进入自己的排单后台，创建并发布第一届。
5. 在本届时间表右上角点「客人预约链接」，看到「链接已复制」后粘贴给客人。多届可同时接受预约，新开一届或拍摄日期已过都不会自动归档。通用入口显示最近发布且仍开放的一届。只有点「归档本届」并确认后，该届链接才会提示预约已关闭，其他场次不受影响。
6. 增加额度时填写期望的**新总额度**及原因，等待运营者批准；提交申请不代表生效。

需要加日期或改说明时，打开对应场次，点右上角的「修改本届订单情况」。表单会带出已保存的设置。预览并确认保存后，原预约链接继续有效，已归档的场次仍保持归档。已有预约或手动锁定的时段不能删除。

新建时，灰字只作示例。已有场次时，可在「新开一届」标题旁点「复用上次信息」，补齐时段、时长、收费、须知和联系方式中的空白项。已输入的内容会保留，名称、日期和接单图需自行设置。发布后在本届右上角修改收费，侧栏「设置」用于配置消息通知。

### 每日排期与收费

在「新开一届」或「修改本届订单情况」中，每个日期都可以单独设置开始和结束时间。添加一天会沿用上一天的时间，改动只对当天生效。每单时长整届共用。已有预约的时段不能直接删掉。

- **拍摄与修图费用**一起计算。每单基础费只加一次，另计单人价或双人总价，第三人起按每多一人的价格加收。不另收基础费时填 0。
- **普修和精修**分别设置单价和默认张数，按整单张数计费。例如基础费 10 元、双人总价 50 元、普修 3 张每张 5 元、精修 1 张每张 12.50 元，合计 87.50 元。
- 客人可以用圆形减号和加号调整人数及张数。勾选「固定修图张数」后，客人仍能调整人数，普修和精修按本届默认张数计算。
- 在订单详情里调整拍摄人数或修图张数时，系统使用下单时的单价重算原价。未付清的普通订单同步更新应收金额，已收定金保留。新金额低于定金时需先核对收款。已付清、免单和优惠单保留原收款记录。

在场次设置中可上传最多 4 张 JPG、PNG 或 WebP 宣传图。浏览器会压缩图片。发布或保存后，客人在拍摄须知内的「接单条图例」可点开大图，下方是提交按钮。未提交的图片不会保存到本机草稿中。

### 查单、统计与收款

- 客人提交后可复制订单号、保存预约截图。查单时输入订单号，取消时还要核对原手机号。
- 第一次进入可先设置首届活动。已有场次时，主页显示昵称问候，汇总有效订单、已收和待收金额、按 CN 去重的客人数。趋势按拍摄日期归集，悬停或点按各月节点可查看数值。点击场次进入时间表。
- 点「已支付」或「未支付」查看金额和订单。勾选最多 50 单，点「批量修改付款状态」，核对后确认。遇到订单已变更时，整批暂不保存，刷新后可重新核对。定金计入已收，尾款计入待收，取消订单不计入统计。

### 导出与留言

如需留存排单，用浏览器打开后台，进入侧栏的「账户与额度」，点击「导出数据」。选好场次，下载 CSV 用 Excel 或 WPS 查看，或下载 JSON 保留场次和时段信息。图片原件需要另行保存。收到创作者留言时，点「知道了」会向运营者确认已读。

目前小规模开放，是否批准和具体额度以运营者审核为准。公共服务需要联网，没有离线提交、自动核款或 APK 原生推送功能。在浏览器打开后台，可在「设置 → 脚本值守」选择系统通知、我的 AI 助手、ChatGPT Dot、通用 Webhook、企业微信、飞书、Telegram 或邮件。系统通知支持每个账号绑定一台设备。站点开通「排单助手 QQ」后，摄影师可私聊同一个机器人分别绑定。注册时选填的 QQ 号只供运营者审核体验名单，收件人由私聊和后台双向确认。标有「第三方」的 QQ 和个人微信使用 PushPlus，需实名，可能收费，项目未实测送达。点击渠道下方的接入说明查看配置和测试方式，详见[值守指南](../paidan-booking/WATCHER.md)。公共账号自己的通知配置不使用作者的通知账号。

场次包含归档；预约记录包含取消；通知每次发送尝试都计数，包括测试和失败重试。每日请求在 UTC 午夜重置（北京时间 08:00），这是已批准的每日上限，不会自动增加总额度。后台仅在前台每 2 分钟刷新；提交时始终由服务端检查实际占用。

### 运营者管理

运营入口为同域名 `/owner`。使用与任何私人站点不同的 `OWNER_KEY` 登录，审核账号、设置服务总上限、批准或暂停账号。默认配置下注册关闭且可分配额度为 0；部署者须明确设置后开放。

建议首批范围可以是最多批准 3 个账号，每人 20 届、200 条预约、100 MiB 存储、600 次通知尝试和每天 1,000 次请求。界面的“首批建议额度”只是填入表单，仍须运营者二次确认，并受总额度约束；不会根据注册自动赠送。

勾选发送创作者留言后，摄影师下次进入时会看到留言和本次额度。账号旁会显示「留言待确认」，对方点击「知道了」后显示确认时间。用量统计只显示数量，无法据此判断对方是否正在浏览页面。

停用账号会停止访问与后续通知，但保留订单资料；历史已分配容量仍纳入总额度。存储配额包含记录、审计和图片的逻辑负载，以及队列预留量，平台实际物理存储还有索引、页和元数据开销。不能把应用显示的逻辑用量当成精确的 Cloudflare 账单数据。

支持将参考图和优惠凭证保存到独立私有 R2 桶，订单、账号和时段锁继续保存在 DO。R2 图片仍计入原存储配额，超额会在上传前拒绝，不会自动扩容；`physicalBytes` 只反映 DO 的物理大小，R2 实际用量需另在平台查看。租户图片按服务端 DO 身份隔离，不提供公开图片链接。部署示例和迁移说明见 [图片存储说明](../IMAGE_STORAGE.md)。

代码、运营密钥、内部密钥、KV 和两类 DO 都必须与私人排单服务分开。使用同一个平台账号时，**账号级平台额度仍共享**；应用限流不会阻止已被拒绝的请求消耗 Worker 调用，也不保证抗大规模攻击。容量分配不能替代平台实用量监测。

入口按注册登录、查单、预约操作和 APK 下载分别防刷，并提前拒绝未知路径、错误请求格式及超大请求。跨 IP 登录尝试也有限制；现有使用配额保持独立。具体阈值、测试命令与剩余风险见 [安全边界](./SECURITY.md)。

### 自行部署公共服务

本目录是新的多账号入口，原 [`paidan-booking`](../paidan-booking) 仍提供单实例自部署版。不要用本目录的绑定和迁移覆盖原应用。

1. 用自己的 Cloudflare 账号，在本目录执行 `npx wrangler@4 login`。
2. 创建**新的** KV：`npx wrangler@4 kv namespace create PUBLIC_META`，替换 `wrangler.jsonc` 的占位 ID。
3. 检查应用名没有与现有应用冲突，限流 `namespace_id` 没有与其他应用共用。保留 `Registry`、`TenantStore` 的新 SQLite DO 声明。
4. 执行 `npx wrangler@4 deploy`，然后分别执行 `npx wrangler@4 secret put OWNER_KEY` 和 `npx wrangler@4 secret put INTERNAL_KEY`，设置两个不同的随机秘密值。
5. 打开 `/owner`，明确设置是否开放申请、账号上限和所有可分配的总额度，再确认保存。
6. 按自己的网址构建 APK，并将签名安装包写入自己的 `PUBLIC_META` 的 `android:apk` 键。也可只提供网页。

`PUBLIC_META` 只存安装包及版本元信息。账号与限流状态位于 `Registry`，每个摄影师的数据和通知队列位于以账号 ID 命名的 `TenantStore`，不从原站点或旧 KV 迁移数据。

### 免费计划与维护

以 [Workers](https://developers.cloudflare.com/workers/platform/limits/)、[SQLite DO](https://developers.cloudflare.com/durable-objects/platform/pricing/) 和 [KV](https://developers.cloudflare.com/kv/platform/pricing/) 官方额度为准，注意同账号多个应用共用账号级上限。SQLite DO 既计请求/运行时长，也计读取和写入行；KV 方法及 alarm 也会消耗存储操作额度。免费计划超额可能导致请求或写入失败，应用不自动升级付费计划。

检查注册队列、已分配总额度、实际存储、错误和平台调用用量，再决定是否接收更多账号或增加容量。部署升级保留该公共应用的绑定与迁移版本，备份账号及各租户状态。APK 的签名密钥单独保管，后续更新必须使用相同签名；丢失后不能直接覆盖升级已安装的应用。

## English

The hosted service lets photographers install the Android APK or open the website, apply for an account, and use their own booking dashboard **after operator approval and explicit quota allocation**. Clients submit bookings through that photographer's link without installing the app or creating a photographer account.

[Hosted application](https://public-paidan.nyachu.site/app) · [Android APK](https://public-paidan.nyachu.site/download/app.apk)

Use **复用上次信息** when creating an event to fill blank fields from the last setup. Enter the new name and dates and upload new images separately. Each day has its own hours. Slot length is shared. Set fees for the booking, group size and two types of edits together. You can lock the default photo counts while keeping group size adjustable. Up to four images appear in the shoot instructions above the submit button.

The home dashboard shows monthly trends by shoot date, payment totals and unique CNs. Select an event and open its paid or unpaid list to review and update up to 50 payment statuses together. Clients can copy their order ID or save a receipt image after booking. Cancellation requires the original phone number.

Use **客人预约链接** on an event schedule to copy its booking link. Archived links show a closed notice. In a browser, go to **账户与额度 → 导出数据** to export selected events as CSV or JSON. Save original images separately. Selecting **知道了** on a creator message confirms receipt to the operator.

New accounts are pending with zero quotas. Operators manually approve accounts and allocate event, booking-record, storage, notification-attempt, and daily-request limits. Requests for additional capacity never take effect automatically. Each photographer's data is isolated in a separate Durable Object; the public deployment has its own application, KV, DO namespaces, and secrets. Account-level platform allowances are still shared if it uses the same Cloudflare account as another application.

Optional private R2 buckets store reference images and payment evidence while accounts, orders, and slot locks stay in DO. Images still count toward the operator-approved storage quota, checked before upload. `physicalBytes` only reports DO storage; review R2 usage separately. See [image storage setup and migration](../IMAGE_STORAGE.md).

When the operator enables the dedicated QQ bot, each photographer verifies their own private chat. An optional QQ number on the application is used only for access review. Internet access is required. Supported web browsers can receive system notifications via Web Push on one device per account. The APK does not provide offline submission or native push notifications; configured server-side notification channels remain responsible for alerts. The UI and detailed operating guide above are in Chinese. Self-hosters can continue using the independent [`paidan-booking`](../paidan-booking) version with their own resources.

MIT License

Security controls, reproducible offline tests, deployment bindings and residual risks: [Hosted service security](./SECURITY.md#english).
