# 后台记录（Play / AdMob / Firebase）

公开的编号可以写这里；密钥、密码、google-services.json 不进仓库（CLAUDE.md 第 17 条）。

| 项 | 值 | 时间、谁建 |
|---|---|---|
| Google Play 应用 | Dragon Loot: Block Puzzle，应用 ID 4976292453358598070，包名 `com.tengdagames.dragonloot`（建应用时已占，永久不改），游戏 / 免费 / 默认语言 en-US；Play 默认开了「自动保护」（安装来源检查） | 2026-12-02 项目会话（用户让项目会话自己建） |
| AdMob 应用 | Dragon Loot（Android，未上架商店），应用 ID `ca-app-pub-9619339310682073~4871560324` | 2026-12-02 项目会话 |
| AdMob 激励广告位 | Dragon Loot Rewarded，`ca-app-pub-9619339310682073/6210186014`（全部激励入口共用一个，入口在统计里按 placement 分；只有上架包用，其它包用 Google 测试广告位） | 2026-12-02 项目会话 |
| AdMob 同意消息 | 欧洲法规、美国州级：待建（建应用当天要建并发布，基准 07 第 6b 节） | — |
| app-ads.txt | 官网根目录 `https://www.tengdagames.com/app-ads.txt`，公司发布商行已在（2026-12-02 核对和本地一致）；Play 商店设置的「网站」要填官网，上架后 AdMob 里加商店 | — |
| Firebase | 待建 | — |
| 上传密钥 | 待生成：`C:\Vault\dragonpuffs-PlaySigning\`（CLAUDE.md 第 17 条），指纹填 `game.json` 的 `android.uploadCertSha256` | — |
