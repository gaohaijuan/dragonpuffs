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
| 内容分级（IARC） | 游戏；无暴力、恐怖、性、粗话、毒品、赌博；无用户互动、不分享位置、无数字购买（首版）；预期 IARC 3+ / PEGI 3 / ESRB E |
| 目标受众 | 9–12、13–15、16–17、18+；「是否吸引儿童」是（可爱画风）→ 家庭政策：AdMob 是 Families 认证 SDK，未满 18 标 CHILD + G，隐私政策有儿童一节 |
| 数据安全 | 收集：设备或其他 ID（广告、分析）、应用互动（分析）、崩溃日志和诊断（分析）；与第三方共享：设备或其他 ID（AdMob，广告）；传输加密：是；可申请删除：是（设置 → 隐私与条款里的统计 ID 发邮件到 tengdagames@gmail.com）；不收集位置、个人信息、照片、联系人、金融信息 |
| 隐私政策 | https://www.tengdagames.com/games/dragonloot/privacy/en/ |
| 新闻应用 / 政府应用 / 金融 / 健康 | 否 |
| 类别 | 游戏 → 解谜；标签：休闲、解谜 |
| 联系方式 | tengdagames@gmail.com；网站 https://www.tengdagames.com/（放 app-ads.txt 的网站） |
| 发行地区 | 176 个国家 / 地区 + 其他国家 / 地区，不含中国大陆 |
| 托管式发布 | 关（审核通过即上线；首版公开前项目负责人确认） |

## 商店素材
- 文案：`store/listing.md`（12 种语言；`python3 tools/store/check_listing.py` 查字数）。
- 图标 512：`store/images/icon/`；置顶大图 1024×500、手机截图：`store/images/google_play/<语言>/`。
