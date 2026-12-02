# 后台记录（Play / AdMob / Firebase）

公开的编号可以写这里；密钥、密码、google-services.json 不进仓库（CLAUDE.md 第 17 条）。

| 项 | 值 | 时间、谁建 |
|---|---|---|
| Google Play 应用 | Dragon Loot: Block Puzzle，应用 ID 4976292453358598070，包名 `com.tengdagames.dragonloot`（建应用时已占，永久不改），游戏 / 免费 / 默认语言 en-US；Play 默认开了「自动保护」（安装来源检查） | 2026-12-02 项目会话（用户让项目会话自己建） |
| AdMob 应用 | Dragon Loot（Android，未上架商店），应用 ID `ca-app-pub-9619339310682073~4871560324` | 2026-12-02 项目会话 |
| AdMob 激励广告位 | Dragon Loot Rewarded，`ca-app-pub-9619339310682073/6210186014`（全部激励入口共用一个，入口在统计里按 placement 分；只有上架包用，其它包用 Google 测试广告位） | 2026-12-02 项目会话 |
| AdMob 同意消息 | 「Dragon Loot – European regulations」已发布：只挂 Dragon Loot、隐私网址 `https://www.tengdagames.com/games/dragonloot/privacy/en/`（也填进了 AdMob 应用设置）、「不同意」所有地区开、英语 + 德俄法葡（葡萄牙）日土西意简中 9 种（后台欧洲消息没有韩语、巴西葡语、繁中）；「Dragon Loot – US state regulations」已发布：英语（美国）+ 西班牙语、西班牙语（拉美）。发布后最多 1 小时生效 | 2026-12-02 项目会话 |
| app-ads.txt | 官网根目录 `https://www.tengdagames.com/app-ads.txt`，公司发布商行已在（2026-12-02 核对和本地一致）；Play 商店设置的「网站」要填官网，上架后 AdMob 里加商店 | — |
| Firebase | 项目 `dragon-loot-e0540`（Dragon Loot），GA 媒体资源 566763077（Default Account for Firebase，账号级数据共享已关）；Android 应用 `com.tengdagames.dragonloot`（数据流 16462654058）、`com.tengdagames.dragonloot.qa`（16462719761）；事件和用户数据都只保留 2 个月，Google 信号关，Gemini 关；已和 AdMob 应用关联。`google-services.json`（两个包都在里面）放 `C:\work\secrets\dragonpuffs\`，不进仓库。Play 应用签名密钥（Google 管，2026-12-02 生成）SHA-256 `7D:07:D7:FC:FE:BB:58:37:11:A4:A7:4E:82:39:31:4F:03:E4:94:37:5A:A3:75:B9:F4:A0:6A:31:74:5A:A3:0E`（Play 后台 → 应用签名）；Analytics、Crashlytics 不需要登记 SHA，以后接 Google 登录 / App Check 时再登记到 Firebase | 2026-12-02 项目会话 |
| 上传密钥 | `C:\Vault\dragonpuffs-PlaySigning\`（dragonpuffs-upload.p12、passphrase.dpapi 用 DPAPI 加密、upload-cert.der；`tools/windows/make-upload-key.ps1` 生成，别名 upload，RSA 4096）。上传证书 SHA-256 `8F:1D:41:B0:5C:2A:83:FE:B6:7A:D9:1B:72:7D:6D:A4:92:8F:A6:10:76:42:76:1B:0C:31:41:E6:EF:10:D3:9B`，SHA-1 `15:8A:38:1A:5E:79:09:9A:6D:8E:50:A2:06:EE:F6:31:AB:96:DE:72`（已填 `game.json` 的 `android.uploadCertSha256`，打 AAB 时核对） | 2026-12-02 项目会话 |
| Play 内部测试 | 轨道 4701617194231044817；测试人员列表沿用「Candy House - Internal QA」（2 人）；加入链接 `https://play.google.com/apps/internaltest/4701617194231044817`。第一版 1.4.1（versionCode 1）2026-12-02 20:28 发布：签名 AAB `C:\work\dragonpuffs-android\1.4.1\dragonpuffs-v1.4.1-play-upload.aab`，60,867,283 字节，SHA-256 `9FD773CF25036316D9F5A8A7490C848703B80AB1B2AA861A75680653C079B4CE`；Play 显示 minSdk 24、targetSdk 36、支持 19,712 种设备、新装 26.2 MB。**每次上传 versionCode（`game.json` 的 `build`）必须比上次大**，上传后马上 +1（现在是 2） | 2026-12-02 项目会话 |
| Play 应用内容 | 隐私政策、广告、广告 ID、应用访问权限、政府、金融、健康、内容分级、目标受众、数据安全、交易者身份全部提交（填法见 `declarations.md`）；商店设置：游戏 / 益智，标签 休闲、方块益智游戏、益智、脑力训练、逻辑解谜，邮箱 tengdagames@gmail.com，网站 https://www.tengdagames.com/ | 2026-12-02 项目会话 |
| Play 商品详情 | 默认 en-US + 12 种翻译（zh-CN zh-TW ja-JP ko-KR de-DE fr-FR es-ES es-419 pt-BR it-IT ru-RU tr-TR；es-419 用西语同一套），文字取 `store/listing.md`，图取 `store/images/google_play/<语言>/`（Windows 副本 `C:\work\dragonpuffs-store\`）；图标、置顶大图、截图都按实情标了「AI 生成」 | 2026-12-02 项目会话 |
