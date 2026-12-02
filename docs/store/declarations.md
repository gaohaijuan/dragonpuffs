# Play 后台申报依据（Dragon Loot 1.4.x，首版）

依据 `docs/06` 第 4 节、`game.json`、实际接入的 SDK。SDK 或数据流变了，同次改这里、数据安全表和隐私政策。

## 包里有什么
| 项 | 实际 |
|---|---|
| 广告 | AdMob 激励视频（玩家自己点），UMP 同意；不接中介；没有插屏、横幅 |
| 统计 | Firebase Analytics + Crashlytics；只对 18 岁及以上、问过同意之后开；不设用户 ID；不读广告 ID 做统计 |
| 内购 | 首版没有（`iap.enabled = false`，清单删掉 BILLING 权限） |
| 账号 / 登录 | 没有；没有自建服务器 |
| 云存档 | 没有（`playGamesAppId` 空） |
| 权限 | 网络、广告 ID（`AD_ID`）；Privacy Sandbox 权限删掉；`allowBackup=false` |
| 年龄题 | 第 1 关通关前问一次（12 及以下 / 13–17 / 18+）；未满 18 只出儿童待遇广告（CHILD + G）、不统计 |

## 各表怎么填
| 表 | 填法 |
|---|---|
| 应用访问权限 | 全部功能无需登录或特殊权限即可使用（年龄题是游戏内三选一，审核员选任一档即可继续） |
| 广告 | 含广告 |
| 广告 ID | 用：广告（AdMob），统计不用 |
| 内容分级（IARC） | 邮箱 tengdagames@gmail.com；游戏；无暴力、恐怖、性、粗话、毒品、赌博；无用户互动、不分享位置、无数字购买（首版）；2026-12-02 提交结果：IARC 3+、PEGI 3、ESRB 适合所有人、USK 全年龄、ClassInd 全年龄 |
| 目标受众 | 9–12、13–15、16–17、18+（含 9–12 即自动适用家庭政策，不再单问「是否吸引儿童」）；勾 COPPA/GDPR 合规保证；「广告是否全部适合儿童」答**否**（成人看普通广告，用无倾向年龄题、未满 18 只出 CHILD + G）；不加入教师认可计划。AdMob 是 Families 认证 SDK，隐私政策有儿童一节 |
| 数据安全 | 按官方披露页（AdMob 25.x：developers.google.com/admob/android/privacy/play-data-disclosure；Firebase：firebase.google.com/docs/android/play-data-disclosure）逐项填。五种数据都选「收集 + 分享」、非临时处理、必须收集（广告 SDK 一直在收，用户关不掉；统计虽可在设置关，但同类数据广告也收），用途都是「分析 + 广告或营销 + 欺诈防范、安全和法规遵从」：位置 → 大致位置（AdMob 用 IP 推算）；应用活动 → 应用互动（AdMob、GA）；应用信息和性能 → 崩溃日志、诊断信息（Crashlytics、AdMob）；设备 ID 或其他 ID（广告 ID、app set ID、Firebase 实例 ID）。传输加密：是；账号：不允许创建账号、也不能用外部账号登录；可申请删除：是，网址填隐私政策（「Your rights and deleting data」一节：设置 → 隐私与条款里的统计 ID 发邮件到 tengdagames@gmail.com）；家庭政策承诺徽章：显示。不收集精确位置、个人信息、照片、联系人、金融信息 |
| 隐私政策 | https://www.tengdagames.com/games/dragonloot/privacy/en/ |
| 新闻应用 / 政府应用 / 金融 / 健康 | 否 |
| 类别 | 游戏 → 解谜；标签：休闲、解谜 |
| 联系方式 | tengdagames@gmail.com；网站 https://www.tengdagames.com/（放 app-ads.txt 的网站） |
| 发行地区 | 176 个国家 / 地区 + 其他国家 / 地区，不含中国大陆 |
| 托管式发布 | 关（审核通过即上线；首版公开前项目负责人确认） |

## 商店素材
- 文案：`store/listing.md`（12 种语言；`python3 tools/store/check_listing.py` 查字数）。
- 图标 512：`store/images/icon/`；置顶大图 1024×500、手机截图：`store/images/google_play/<语言>/`。
