# 后台记录（Play / AdMob / Firebase）

公开的编号可以写这里；密钥、密码、google-services.json 不进仓库（CLAUDE.md 第 17 条）。

| 项 | 值 | 时间、谁建 |
|---|---|---|
| Google Play 应用 | Dragon Loot: Block Puzzle，应用 ID 4976292453358598070，包名 `com.tengdagames.dragonloot`（建应用时已占，永久不改），游戏 / 免费 / 默认语言 en-US；Play 默认开了「自动保护」（安装来源检查） | 2026-12-02 项目会话（用户让项目会话自己建） |
| AdMob 应用 | Dragon Loot（Android，未上架商店），应用 ID `ca-app-pub-9619339310682073~4871560324` | 2026-12-02 项目会话 |
| AdMob 激励广告位 | Dragon Loot Rewarded，`ca-app-pub-9619339310682073/6210186014`（全部激励入口共用一个，入口在统计里按 placement 分；只有上架包用，其它包用 Google 测试广告位） | 2026-12-02 项目会话 |
| AdMob 同意消息 | 「Dragon Loot – European regulations」已发布：只挂 Dragon Loot、隐私网址 `https://www.tengdagames.com/games/dragonloot/privacy/en/`（也填进了 AdMob 应用设置）、「不同意」所有地区开、英语 + 德俄法葡（葡萄牙）日土西意简中 9 种（后台欧洲消息没有韩语、巴西葡语、繁中）；「Dragon Loot – US state regulations」已发布：英语（美国）+ 西班牙语、西班牙语（拉美）。发布后最多 1 小时生效 | 2026-12-02 项目会话 |
| app-ads.txt | 官网根目录 `https://www.tengdagames.com/app-ads.txt`，公司发布商行已在（2026-12-02 核对和本地一致）；Play 商店设置的「网站」要填官网，上架后 AdMob 里加商店 | — |
| Firebase | 项目 `dragon-loot-e0540`（Dragon Loot），GA 媒体资源 566763077（Default Account for Firebase，账号级数据共享已关）；Android 应用 `com.tengdagames.dragonloot`（数据流 16462654058）、`com.tengdagames.dragonloot.qa`（16462719761）；事件和用户数据都只保留 2 个月，Google 信号关，Gemini 关；已和 AdMob 应用关联。`google-services.json`（两个包都在里面）放 `C:\work\secrets\dragonpuffs\`，不进仓库。Play 应用签名密钥的 SHA-1 等第一次上传 AAB 后再登记到 Firebase | 2026-12-02 项目会话 |
| 上传密钥 | `C:\Vault\dragonpuffs-PlaySigning\`（dragonpuffs-upload.p12、passphrase.dpapi 用 DPAPI 加密、upload-cert.der；`tools/windows/make-upload-key.ps1` 生成，别名 upload，RSA 4096）。上传证书 SHA-256 `8F:1D:41:B0:5C:2A:83:FE:B6:7A:D9:1B:72:7D:6D:A4:92:8F:A6:10:76:42:76:1B:0C:31:41:E6:EF:10:D3:9B`，SHA-1 `15:8A:38:1A:5E:79:09:9A:6D:8E:50:A2:06:EE:F6:31:AB:96:DE:72`（已填 `game.json` 的 `android.uploadCertSha256`，打 AAB 时核对） | 2026-12-02 项目会话 |
