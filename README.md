# Photography Booking Assistant

[简体中文](#简体中文) · [English](#english)

## 简体中文

**摄影排单助手** 是为漫展摄影和 Cosplay 约拍设计的开源预约系统。摄影师发一个链接，客人自己选时间、人数和修图张数，确认报价后预约。系统自动占用所选时段，防止重复预约。摄影师在手机或电脑上查看时间表、登记收款、回顾历届拍摄。

[申请使用托管网页](https://public-paidan.nyachu.site/app) · [下载 Android APK](https://public-paidan.nyachu.site/download/app.apk) · [自行部署](./paidan-booking/DEPLOYMENT.md) · [查看操作说明](./paidan-booking/README.md)

### 从预约到拍摄

1. **发布拍摄安排**。点「新开一届」，按天设置开始和结束时间，整届共用每单时长。灰字是填写提示。有历史场次时，可点「复用上次信息」补全空白项，已填内容会保留。核对实时预览后发布。
2. **分享给客人**。在本届时间表右上角点「客人预约链接」，看到「链接已复制」后粘贴到聊天窗口。客人打开的是本届预约表，已被预约的时段显示为灰色。
3. **客人提交预约**。选好时段后填写 CN、电话、角色和备注，可上传参考图。电脑和横屏平板上可以边看时段边填表，手机选好后会收起时段列表。提交成功后可复制订单号、保存预约截图。
4. **有变化时继续编辑**。点「修改本届订单情况」可在原内容上加日期、改价格、须知和联系方式。保存后原链接继续有效，已有预约和手动锁定的时段受保护。多届可同时开放。新开一届或拍摄日期已过，都不会自动归档。各届的预约链接独立，只有确认「归档本届」才会关闭该届预约，订单和收款记录保留。

### 人数与修图可以一起计费

**总价 = 每单基础费 + 人数对应的拍摄费 + 普修费 + 精修费**。基础费只收一次，不收的项目可填 0。单人用单人价，双人用双人总价，从第三人起按每多一人加收。修图张数按整单计算。

例如基础费 10 元，双人总价 50 元，普修 3 张每张 5 元，精修 1 张 12.50 元，双人合计 **87.50 元**。每多一人加 10 元，三人拍同样的张数就是 **97.50 元**。

摄影师可分别设定普修、精修的默认张数。客人用「−」「＋」调整数量，页面实时更新合计。勾选「固定修图张数」后，客人仍可调整人数。摄影师之后也能在订单详情中按下单时的单价调整人数和张数。

### 摄影师可以管理什么

| 场景 | 操作与结果 |
| --- | --- |
| 展示作品 | 上传最多 4 张 JPG、PNG 或 WebP 图片。「接单条图例」显示在拍摄须知内，提交按钮在其下方。 |
| 查看经营情况 | 主页用昵称问候，汇总有效订单、已收、待收和按 CN 去重的客人数。按年切换订单量或已收金额，悬停或点按月度节点查看数值。趋势按拍摄日期归集。 |
| 查找排单 | 按年份和届次打开时间表，筛选日期、搜索 CN 或角色。点击主页的场次也可直达时间表。 |
| 核对收款 | 总览看单数，点进已支付或未支付列表看金额。可登记定金、免单、优惠原因和凭证，批量修改付款状态一次最多 50 单，确认后生效。 |
| 核对历史数据 | 定金计入已收，余款计入待收。免单计入有效订单，取消订单排除在统计外。缺少金额的旧单单列提示。 |

系统只记录收款。客人点「已确认」表示请摄影师核对，实际到账仍由摄影师确认。

### 托管和自部署怎么选

两种部署共用上面的排期、计价、预约和收款流程。账号和数据管理方式各有区别。

| 使用方式 | 账号与数据 |
| --- | --- |
| [公共托管](./public-service/README.md) | 摄影师申请获批后使用独立的排单空间和额度。客人凭订单号查单，取消时还需核对原手机号。摄影师可在浏览器进入「账户与额度 → 导出数据」，按场次下载 CSV 或 JSON，图片原件另行保存。 |
| [单实例自部署](./paidan-booking/README.md) | 自己管理部署和存储。客人用 CN 注册登录，在「我的预约」查看历届订单。关联旧单时，仅凭 CN 可见有限信息，核对原手机号或订单号后获得完整权限。已取消订单不能新增关联。 |

仓库用 [共享界面测试](./tests/shared-ui.test.cjs) 比对关键界面和交互，用 [托管服务测试](./public-service/tests/account.test.cjs) 验证账号隔离和订单操作。自行部署的站点需要拉取更新并重新部署。

### 可选的脚本值守通知

不必一直开着后台等新订单。在「设置 → 脚本值守」选择渠道并配置后，服务端会为 **新预约、取消预约、客人付款通知**发送提醒。关闭网页或电脑后仍可继续处理，发送失败会有限重试。

| 通知渠道 | 需要准备 |
| --- | --- |
| 系统通知 | 使用支持 Web Push 的浏览器，通过 HTTPS 打开后台并授权本机。iPhone 和 iPad 先添加到主屏幕。 |
| 排单助手 QQ | 站点开通后，私聊专用机器人发送绑定码，在后台输入回复的确认码。[接入步骤](./paidan-booking/WATCHER.md#排单助手-qq) |
| 我的 AI 助手 | 支持通知的公网 HTTPS 接收地址和独立 Bearer 令牌。 |
| ChatGPT Dot | [部署接收服务](./paidan-booking/dot/README.md)，在 Dot 中订阅 `booking.notice`。 |
| 通用 Webhook | 接收通知的 HTTPS 网址，可选鉴权 Token。 |
| 企业微信 | 群机器人 Webhook 地址。 |
| 飞书 | 自定义机器人 Webhook 地址。 |
| Telegram | Bot Token 和 Chat ID。 |
| 邮件 | Resend API Key、已验证域名的发件地址、收件邮箱。 |
| QQ 机器人（第三方） | 在 PushPlus 绑定自己的 QQ，填写专用消息 Token。 |
| 个人微信（第三方） | 在 PushPlus 绑定微信 ClawBot 并激活，填写专用消息 Token。已有助手绑定时请先看下方说明。 |

每个渠道都有可拖动的接入说明。点击下拉框下方的说明可查看获取步骤和测试方法。Webhook、AI 助手和 Dot 支持复制接入说明。系统通知和排单助手 QQ 仅显示提醒类型与拍摄时段。标有「第三方」的 QQ 和个人微信选项依赖 PushPlus，项目未实测送达，发送需要实名认证并可能收费。个人微信只能绑定一个 ClawBot，已有绑定请选「我的 AI 助手」转发。

当前每个实例配置一个渠道，由使用者自行选择，不绑定作者的 QQ 或其他个人账号。邮件可发到 QQ、163、Gmail 等邮箱，发信使用 Resend，不使用邮箱密码或 SMTP 授权码。

值守默认关闭，凭据为空。自动化测试覆盖模拟发送和失败重试；**自己的接收端是否真正收到消息，需要配置后实测**。邮件接口接受请求不等于邮件已到收件箱。设置步骤见 [值守与邮件配置](./paidan-booking/WATCHER.md)。

有自己的 AI Agent，也可让它询问通知去向后协助配置内置渠道，或编写自己的 Webhook 接收服务和定时查询脚本，见 [Agent 接入说明](./paidan-booking/AGENT_SETUP.md)。**运行预约和内置通知不需要 AI Agent，也不需要 AI API Key。**

### 从自己的空白实例开始

代码不附带作者的漫展存档、客人订单、付款凭证、联系方式、管理密码或通知凭据。首次部署没有预设活动，使用者配置自己的密钥并发布第一届后，客人才可以预约。

### 使用与安装

| 适合谁 | 选择方式 | 下一步 |
| --- | --- | --- |
| 想直接使用，不自行部署 | 公共托管网页或 Android APK | [申请注册](https://public-paidan.nyachu.site/app)／[下载 APK](https://public-paidan.nyachu.site/download/app.apk)，等待运营者批准账号并分配配额。新增配额也需申请。 |
| 想自己掌握部署和数据，没有 AI Agent | 手动安装自部署版 | 按 [手动安装说明](./paidan-booking/DEPLOYMENT.md) 创建自己的存储、部署网页、配置密钥和首届活动。 |
| 有 AI Agent，希望它协助安装 | 同一套自部署版 | 参考 [AI Agent 操作说明](./paidan-booking/AGENT_SETUP.md)，确认部署账号和通知去向，由自己填写登录及秘密信息。 |

托管账号和额度规则见 [公共服务说明](./public-service/README.md)。**APK 需要联网，连接公共服务；不是离线排单应用，也不提供原生系统推送。** 客人使用摄影师分享的网页链接即可，无需安装 APK。自部署使用自己的资源，不需要向公共服务申请配额。

可以直接下载仓库 ZIP，无需 GitHub 账号；使用 Git 则执行：

```sh
git clone https://github.com/birdisleeee/photography-booking-assistant.git
cd photography-booking-assistant/paidan-booking
```

然后继续 [部署步骤](./paidan-booking/DEPLOYMENT.md)。当前提供可照做的 Cloudflare 部署示例；其他服务器和数据库需要适配后端。只上传 HTML 到静态托管不能运行预约、账号和通知功能。

### 文档

- [自部署版功能与使用流程](./paidan-booking/README.md)
- [手动安装与升级](./paidan-booking/DEPLOYMENT.md)
- [AI Agent 安装与接入](./paidan-booking/AGENT_SETUP.md)
- [值守与邮件配置](./paidan-booking/WATCHER.md)
- [私有图片存储](./IMAGE_STORAGE.md)
- [公共版规则](./public-service/README.md) · [Android 客户端与构建](./android-app/README.md)

---

## English

**Photography Booking Assistant** is an open-source scheduler for cosplay and convention photography. Share one link so clients can pick a time, choose group size and retouching options, and see the total before booking. The system reserves the selected slot to prevent double bookings. Photographers manage the schedule and payment records on desktop or mobile.

[Apply for hosted access](https://public-paidan.nyachu.site/app) · [Android APK](https://public-paidan.nyachu.site/download/app.apk) · [Self-hosting guide](./paidan-booking/DEPLOYMENT.md) · [User guide](./paidan-booking/README.md#english)

### From booking to shoot

1. **Create an event.** Set separate start and end times for each day and one slot length for the event. Gray text gives examples. Reuse the last event to fill blank fields without overwriting your entries. Review the live preview and publish.
2. **Share the client link.** Click **客人预约链接** above the schedule. When the copy confirmation appears, paste the link into a chat. It opens the event's booking form with reserved slots grayed out.
3. **Book a slot.** Clients enter their cosplay name (CN), phone, character and notes, with an optional reference image. The slot list stays open while typing on desktop and landscape tablets, and collapses after selection on phones. Clients can copy the order ID and save a booking receipt as an image.
4. **Edit or archive.** Reopen an event to add dates or change rates, instructions and contact details. Existing links remain valid and booked or locked slots are protected. Archiving closes bookings while keeping orders and payment records.

### Group and retouching prices

The total combines a once-per-booking fee, a group price and two retouching tiers. Set a solo price, a two-person total and a fee for each additional person. Photo quantities apply to the whole order. Clients can adjust quantities with the plus and minus controls and see the updated total. Locking default photo counts still allows changes to group size. Photographers can adjust quantities later at the original rates.

For example, a ¥10 base fee, a ¥50 two-person shoot, three basic edits at ¥5 each and one detailed edit at ¥12.50 total **¥87.50**. With a ¥10 extra-person fee, the same edits for three people total **¥97.50**.

### Photographer dashboard

| Task | What you can do |
| --- | --- |
| Show examples | Add up to four JPG, PNG or WebP images. The gallery appears inside the shoot instructions above the submit button. |
| Track bookings | See a personalized greeting, valid bookings, received and outstanding amounts, and unique CNs. Choose a year and hover or tap a point to see monthly volume or receipts by shoot date. |
| Find a shoot | Open a schedule from the event list or dashboard. Filter by date and search by CN or character. |
| Record payments | The overview shows counts. Paid and unpaid lists show amounts. Track deposits, complimentary shoots, discounts and supporting images. Review and update up to 50 payment statuses together. |
| Reconcile totals | Deposits count toward receipts and remaining balances toward outstanding amounts. Free bookings count, cancellations are excluded, and missing historical amounts are flagged. |

The system records payments. A client's confirmation asks the photographer to verify receipt. It does not process payments.

### Choosing a deployment

Both options share the scheduling, pricing, booking and payment workflows above.

| Option | Account and data handling |
| --- | --- |
| [Hosted service](./public-service/README.md#english) | Photographers apply for an isolated workspace with quotas. Clients look up an order by ID and confirm the original phone number to cancel. In a browser, photographers can export events as CSV or JSON under **账户与额度 → 导出数据**. Save original images separately. |
| [Self-hosted instance](./paidan-booking/README.md#english) | Run your own instance and storage. Clients sign in with a CN and see past bookings under **我的预约**. A CN match alone gives limited details. Full access to a linked record requires the original phone number or order ID. Canceled orders cannot be linked. |

[Shared UI tests](./tests/shared-ui.test.cjs) compare key screens and interactions. [Hosted tests](./public-service/tests/account.test.cjs) check account isolation and order operations. Pull and redeploy updates to upgrade your own installation.

### Optional background notifications

Enable notifications in the admin settings to receive alerts for **new bookings, cancellations, and client-reported payments**. Delivery runs on the server, continues after the browser or your computer is closed, and uses bounded retries on failure.

| Channel | Your configuration |
| --- | --- |
| System notifications | Grant Web Push permission on one device. On iPhone and iPad, add the site to the Home Screen first. |
| My AI assistant | A public HTTPS receiver URL and a dedicated bearer token. |
| ChatGPT Dot | Run the [private relay](./paidan-booking/dot/README.md) and subscribe to `booking.notice`. |
| Generic Webhook | An HTTPS receiver URL and an optional authentication token. |
| WeCom | A group bot Webhook URL. |
| Feishu | A custom bot Webhook URL. |
| Telegram | A bot token and chat ID. |
| Email | A Resend API key, a sender address on a verified domain, and a recipient address. |
| Dedicated QQ bot | If enabled by the operator, send the binding code in a private QQ chat, then enter the reply code in the dashboard. Only the event type and time are sent. |
| QQ Bot (third-party) | Pair your QQ account through PushPlus and enter a dedicated message token. |
| Personal WeChat (third-party) | Pair and activate ClawBot through PushPlus. Use the agent option if you already have a bot paired. |

Open the draggable guide under any channel to find setup steps, links and testing instructions. Browser push omits client names and order IDs. The optional third-party QQ and personal WeChat integrations use PushPlus. Sending requires identity verification and may incur fees. Live delivery via PushPlus has not been verified. Each instance currently uses one channel chosen by its owner. No author's QQ or other personal account is required. Email can go to mailboxes such as QQ Mail, 163, or Gmail; sending uses Resend rather than a mailbox password or SMTP authorization code.

Notifications are off by default and credentials start blank. Automated tests cover simulated delivery and retries. **Verify actual receipt using your own destination.** An accepted email API request is not proof of inbox delivery. See [notification and email setup](./paidan-booking/WATCHER.md) (Chinese).

An optional AI agent can help configure a built-in channel or write your own Webhook receiver or polling script after asking where alerts should go. See the [agent integration guide](./paidan-booking/AGENT_SETUP.md) (Chinese). **Bookings and built-in notifications require no AI agent or AI API key.**

### Start with your own data

A fresh deployment includes no author's events, archives, client orders, payment evidence, contact details, admin passwords, or notification credentials. Configure your own secrets and publish your first event to open bookings.

### Use or install

| Your situation | Edition | Next step |
| --- | --- | --- |
| Use a service without deploying | Hosted website or Android client | [Apply for an account](https://public-paidan.nyachu.site/app) or [download the APK](https://public-paidan.nyachu.site/download/app.apk). Wait for operator approval and quota allocation; additional quota also requires approval. |
| Control your own deployment and data | Self-hosted web application | Follow the [manual installation guide](./paidan-booking/DEPLOYMENT.md) (Chinese) to create storage, deploy, configure secrets, and publish your first event. |
| Have an AI agent assist with installation | The same self-hosted application | Follow the [agent setup guide](./paidan-booking/AGENT_SETUP.md) (Chinese), confirm your account and notification destination, and enter credentials yourself. |

For hosted accounts and quotas, see [hosted service rules](./public-service/README.md#english). **The APK requires internet access and connects to the hosted service. It has no offline booking mode or native push notifications.** Clients can use a photographer's booking link without installing the app. Self-hosting uses your own resources and does not require hosted-service quotas.

Download the repository ZIP without a GitHub account, or clone it:

```sh
git clone https://github.com/birdisleeee/photography-booking-assistant.git
cd photography-booking-assistant/paidan-booking
```

Continue with the [deployment guide](./paidan-booking/DEPLOYMENT.md) (Chinese). A Cloudflare deployment example is included. Other servers and databases require backend adaptation; static HTML hosting alone cannot run bookings, accounts, or notifications. The application interface and detailed setup guides are currently in Chinese.

### Documentation

- [Self-hosted features and workflow](./paidan-booking/README.md#english)
- [Manual installation and upgrades](./paidan-booking/DEPLOYMENT.md) (Chinese)
- [AI agent setup and integration](./paidan-booking/AGENT_SETUP.md) (Chinese)
- [Notifications and email](./paidan-booking/WATCHER.md) (Chinese)
- [Private image storage](./IMAGE_STORAGE.md)
- [Hosted service](./public-service/README.md#english) · [Android client and build instructions](./android-app/README.md#english)

## License

[MIT](./LICENSE)
