# 腾达底座 v3 / Tengda Base

> 腾达游戏（郑州腾达游戏科技有限公司 / Tengda Games）的 Cocos 手游底座第 3 版。新游戏从这里开：步骤见 `docs/new-game.md`。
>
> - 来历：2026-12-01 从果园集市（Orchard Bazaar，`/home/dev/orca/projects/claude-work/star-ring-mobile`）抽出来。**代码、系统、特效**照果园（规则层、出题器、连击、庆祝、结算原样搬，参数不动）；**界面部件和手感**照糖果屋（Sweet Candy House / Sweet Triple）实测的参数，做成主题表默认值（`docs/theme.md` 第 5 节）
> - 身份（2026-12-02）：代号 `dragonpuffs`（包名、存档前缀用它，不再改）；**名字 2026-12-02 定为 Dragon Loot（中文喷喷小龙），版本从 1.0.0 起、每处理一个问题末位 +1**（`docs/store/naming.md`、`docs/10` 第 3 节）；**题材 2026-12-02 定为小龙宝宝**（用户让项目负责人从猫咪咖啡馆、小龙宝宝、海洋水族馆三张效果图里选；小龙呼出同色泡泡收走雕像方块，雕像是宝箱等宝物，效果图 `art/raw/theme-baby-dragons*.png`、提示词 `art/prompts/theme-baby-dragons-v2.prompt.txt`）；**首版只做广告收益**（用户 2026-12-02：内购商品全部不上架，新手礼包等后续更新；去广告做成「免广告特权」也放后续）；包名 `com.tengdagames.placeholder`、AdMob 测试值、法律网址 PLACEHOLDER 仍是占位，建 Play 应用时再定（`docs/new-game.md` 第 1 步）
> - **本作的玩法块是 voxel**（喷喷消雕像：把单位点上栖位，自动收走雕像上看得见的同色方块，转雕像露出被挡的；照参考项目 `voxel-puzzle-reference`），规则在 `docs/01` 第 1–3 节，`Boot.ts` import `game/voxel`。底座的 **sort**（排序，规则搬到 `docs/gameplay-sort.md`）和 **tapclear**（点消，最小模板）留在仓库里当模板
> - 开发流程以本文件、`docs/05`（第 5 节 GitHub 流程）、`docs/12` 为准（用户 2026-12-04：不再按工作室手册 game-studio-pipeline 走，改照 `crazyniu/hungrybirds` 的标准 GitHub 流程）；那份手册只在查公司账号、合规、广告、统计、上架细节时当资料翻
> - **判断权（用户 2026-12-04）：「这次改动为了提高工作效率，去掉以前的工作室规则的约束，一切建立在这个基础上的操作都由你来判断……需要我定的内容由你根据新的要求去处理」**。项目里的事（画面、样板过不过、每批图、难度、经济、界面改版、真机排期）由 Claude 判断、直接做、做完汇报理由和数字，用户看结果、不行就说；只有下面「什么时候找用户」那几件事例外

竖屏休闲手游。一个仓库、一个主干出两端：Android 上 **Google Play**，iOS 上 **App Store**，都只上海外。外壳（界面、外围系统、平台层、打包、工具、文档）定版，新游戏只换**玩法块、主题表和图、数值、文案、身份**。

## 文档索引（动手前先读对应文档）

| 文档 | 内容 |
|---|---|
| `docs/new-game.md` | **从 v3 做新游戏的步骤**：身份、玩法、关卡、数值、主题和美术、文案、试玩、上架 |
| `docs/gameplay-block.md` | **玩法块**：外壳和玩法的接口（`GameRules`、`GameplayModule`、`GameView`、`GameHost`），换玩法的 10 步，sort / tapclear 对照 |
| `docs/theme.md` | **主题表**：`config/theme.json` 每个字段管什么、`./run.sh theme` 画哪些图、换主题的步骤、糖果屋实测参数 |
| `docs/levels-format.md` | **数据格式**：玩法数值表 CSV、关卡 JSON、像素图 PNG、关卡索引、经济和界面数值表；`./run.sh level-import` |
| `docs/polish.md` | **质感与动效**：材质（一个光源）、动效库（`ui/fx.ts` 一条主线）、反馈链、庆祝和结算、失败复活、自查清单、性能预算 |
| `docs/00-新游戏开工清单.md` | 旧版清单，指向 `docs/new-game.md` |
| `docs/01-玩法与外围系统.md` | 第 1–3 节是本作玩法（voxel）的规则、关卡排布、局内表现；后面是外围系统（4.22 内购）：金币、生命、技能、星级、宝箱、签到、任务、转盘、收藏、每日挑战、连击、关卡类型、广告位、可选系统 |
| `docs/02-玩法接入与关卡.md` | 关卡节奏与难度曲线（前 20 关出完玩法、第 41 关起持平、新鲜感靠收集）、难度怎么量（机器人、level-pick、game-tuner） |
| `docs/03-美术规范.md` | 画风要求、资源规格、Codex 出图流程、清晰度 |
| `docs/04-技术架构.md` | 目录、分层、启动流程、平台层、存档、包体与加载 |
| `docs/05-开发规范.md` | 代码、测试、CI、**GitHub 流程（第 5 节：分支、PR、issue、发版）**、性能、完成标准、开发机分工 |
| `docs/06-平台发布.md` | 两端资质、包体、合规、提审前检查 |
| `docs/07-里程碑.md` | 新游戏的开发顺序和验收（模板） |
| `docs/08-界面规格流程.md` | 新界面先写规格、后写代码；审查清单 |
| `docs/09-界面设计系统.md` | 界面定版：部件（`ui/kit.ts`）、外壳、各页和弹窗的版式 |
| `docs/10-开发底座.md` | 底座和游戏内容的分界、两端打包、`game.json`、广告开关、多语言、Windows 网页构建 |
| `docs/11-界面与美术标准.md` | **本作的界面和美术标准**（参照竞品重定：局内版式、流程、失败与付费点、首页商城、部件质感、出图变化、开发顺序）；和 03 / 09 / polish / theme 冲突时以它为准 |
| `docs/12-开发基准.md` | **开发基准第 3 版**（2026-12-03 定、12-04 改：Claude 判断、同一时间只做一个项目、先概念图再样板再铺开、决定怎么记、出图、局内质感、关卡造型、做事节奏） |
| `docs/campaign-sort-order.md`、`docs/gameplay-sort.md` | 底座排序玩法（sort）的规则和 160 关元素顺序（模板，本作不用） |

文档是唯一事实来源：改规则或数值时，先改文档再改代码，同一次提交里完成。

## 分工

- **AI（Claude）**：全部代码、配置表、关卡工具、文档；写出图需求。
- **Codex**：全部位图美术（玩法元素、角色、图标、场景、上架图）。**出图走「一份英文提示词文件 + 附自己的图 + 一条命令画一张」（`docs/12` 第 4 节），不给它发要自己拿主意的任务单**；要整套一致的东西画一张母版、脚本派生。**本作界面美术也由 Codex 出**（用户 2026-12-02：先出首页界面效果图定基调，再出全部页面、按钮、弹窗的美术，和接入工作并行）；底座的程序画部件（主题表 + `./run.sh theme`）留作没有图时的备用。
- **用户**：玩法和美术方向、界面验收、平台账号与资质、上架提交。

## 硬性约束

1. **外壳 / 玩法块分界**：外壳（`pages/`、`ui/`、`services/`、`core/meta/`、工具）不 import `game/`，只认 `ui/gameHost.ts` 的 `gameplay()`；换玩法 = 换 `game/<玩法>/` + `config/game/<玩法>/` + `Boot.ts` 的一行 import（`docs/gameplay-block.md`）。
2. **引擎**：Cocos Creator 3.8.8 + TypeScript 严格模式，工程在 `client/`。界面全部由代码生成（`ui/kit.ts`），不拖 prefab。
3. **分层**：`client/assets/scripts/core/` 是纯逻辑：不 import `cc`，不碰节点、存储、时间、`Math.random`（时间由调用方传入，随机用传入种子的 `Rng`）。依赖只能向下：`pages / game → ui → services → core`，`services → platform`。玩法块的规则层（`GameRules`）同样是纯逻辑，工具在 Node 里跑它。
4. **平台隔离**：原生桥等平台调用只允许出现在 `client/assets/scripts/platform/`；其它代码走 `App.platform`，按能力（`hasCapability`）而不是按平台 id 分支。
5. **数值不进代码**：关卡、经济、广告频控、界面手感全部放 `client/assets/resources/config/` 的 JSON；玩法的放 `config/game/<玩法>/`。
6. **颜色和手感走主题表**：颜色、部件形状、按钮手感、弹窗动效只在 `config/theme.json`；改完 `./run.sh theme` 重画，`check` 查戳。
7. **特效只有一条主线**：`ui/fx.ts`（果园原样）+ `ui/motion.ts`（弹簧、页面切换）；不另写粒子 / 震屏库（`docs/polish.md`）。
8. **文案不进代码**：玩家可见的文字都走 `tr('KEY')`；翻译在 `i18n/strings.csv`（每种语言一列），`node client/tools/i18n.mjs` 生成 `strings.json`；改了文案跑 `./run.sh font-subset`。
9. **关卡必须可解**：进包的关卡都要过 `./run.sh level-verify`。
10. **无自建服务器**：存档本地 + 平台云存档，排行榜用平台能力。
11. **变现 = 内购 + 广告**（用户 2026-12-01：工作室现在的游戏都是内购 + 广告，底座「不做内购」的写法已过时）：**本作首版只做广告收益**（用户 2026-12-02：`game.json` 的 `iap.enabled` 关掉、商品全部不上架；第一次更新上「免广告特权」（买了看广告领的奖励直接领）和新手礼包，留存达标再上金币包、失败礼包，docs/01 4.23）；经济、卡死 / 复活弹窗从现在起按带内购来设计（礼包位置预留），商品 ID 一经上线不改。支付走 `platform/`（Android Play Billing、iOS StoreKit，iOS 必须有「恢复购买」），还没接。广告：总开关 `game.json` 的 `ads.enabled`。iOS、Android 接 AdMob（真实广告位只有上架包 IPA、AAB 用，其它包用 Google 测试广告位）。界面按 `hasCapability('ads')` 决定入口在不在、按 `adsAvailable()` 决定能不能点。金币按「不看广告不够用，看广告加倍」设计。
12. **语言**：App 带 12 种（英、简中、繁中、日、韩、德、法、西、葡（巴西）、意、俄、土耳其），见 `game.json` 的 `languages.app`。**每种语言按当地休闲游戏的说法写，不直译**；字号不缩，放不下就改短（`docs/10` 第 8 节）。
13. **界面按 `docs/11-界面与美术标准.md` 做**（用户 2026-12-01：底座布局太普通，本作参照优秀竞品重定布局、质感和流程）：局内、首页、商城、结算、失败弹窗的版式以 docs/11 为准，和 docs/09 冲突时听 docs/11；docs/11 以外要改版自己判断，改了同步写进 docs/11。
14. **测试与 CI 从简**：只给 `core/` 的规则、关卡生成、外围系统、玩法块的规则层、导入工具和配置对齐写测试（`client/tests/`）；界面、服务、平台层不写单测。CI 只有一条 PR 流水线，三分钟内。
15. **包体**：界面能用代码画的就不用图片；进包的 PNG 压成 256 色调色板（`./run.sh art-compress`，`check` 会查；程序画的部件和元素保持真彩）。
16. **两端一个仓库、一个主干**：不为平台开分支、不复制工程；平台差异只放 `platform/`、`client/native/engine/`、`game.json`。
17. **密钥和 Firebase 配置不进仓库**：签名密钥在 `C:\Vault\<代号>-PlaySigning\`，`google-services.json` 在 `C:\work\secrets\<代号>\`。

## 工作方式（用户 2026-12-02：「所有项目里，只有和你沟通是最顺畅和舒服的，希望可以延续」；照喷喷小龙项目的做法定下来）

**和用户说话**
- 用中文，先说结论。每段工作的最后一条回复固定三块：做了什么、结论（带实测数字或审过的图）、下一步。
- 项目里的判断自己拍板、直接做，汇报里讲清理由和数字，不反过来问（12-04 起难度、经济、核心规则、界面改版、样板过不过、选图也一样）。拿不准的选一个最稳的先做，汇报里说备选是什么。
- **什么时候找用户**（只有这些）：① 要他本人动手（手机上点「继续安装」、要他登录或验证的账号操作）；② 花钱；③ 送审、公开发布、建 Play 应用定包名这类对外、改不回来的事，动手前说一句；④ 他交代过的方向要推翻（换题材、换玩法）。别的自己想办法。
- 做不到的直接说，并说清原因和替代办法（例：旁装包买不成 Play 内购，要内部测试轨道的包），不报喜不报忧。
- 被外部卡住时（出图窗口用量用完、等构建、等设备）不空等，先做不依赖它的活，再把卡在哪、什么时候能恢复告诉用户。

**做事的节奏**
1. 先文档后代码，同一个 PR。规则和数值的唯一来源是 docs/ 和 config/。
2. 每改完一块就 `./run.sh check`，全绿了再提交。**一件事一个分支、一个 PR，做完主动推送、开 PR、CI 绿了合并**（下面「GitHub 流程」）；提交说明和 PR 正文写清改了什么、为什么、怎么验证的。
3. 自己测，不让用户点：功能用 `check`；画面用 Windows 网页包 + 静音最小化的 Edge + 调试接口 `window.__game` 跳页、跳关、截图，自己看图审（docs/10 第 9 节）；真机只抽样（新手、第 1–3 关、新机制首关、一个难关、本次改过的页面、付费和广告），红米现在只给本项目用，要用就用，装包要人点同意时叫用户。
4. 发现问题顺手修掉，修完在汇报里说一句；改了就要验证（重新出包截图、真机复测），不写「应该好了」。
5. 用别的窗口干活（Codex 出图、打包）时：任务单写全（输入、参考图、输出路径、一次画几张、不用自查），用 `orca orchestration send` 发；回来的结果自己逐张看过、量过才交给用户；不合格附原因重做。
6. 机器资源守规矩：252 / win-orca 同一时间一个重活，开跑前看内存；开的窗口、服务、转发、模拟器测完都关掉。

**美术定方向的流程（喷喷小龙实测顺）**
1. 同一画面出 3 个题材的效果图 → 按「题材和名字对不对得上、玩法读不读得懂、能不能长期出内容」选一个，讲理由。
2. 把选中的那张逐条挑问题（颜色和玩法对不对得上、动作是不是「收走」而不是破坏、背景抢不抢、主次清不清楚、界面和实际游戏一致不一致），写成下一版提示词，重画。
3. 自己挑完没毛病，这张就是风格锚图；之后每批（角色整套 → 背景 → 图标和 Logo）都附它画，每批拼总览放桌面文件夹给用户看。

**真机和平台的坑（都踩过）**
- 小米安装：每次 `adb install` 手机上弹「USB 安装提示」，约 5 秒不点就拒绝。让用户点「继续安装」，脚本重试到成功为止。
- 安卓返回键：Cocos 3.8 没接手柄时不映射成 MOBILE_BACK，要认原始键码 4 和 BACKSPACE（docs/09）。
- 原生动态网格：新建后要 `updateSubMesh` + `onGeometryChanged`，不要开关挂网格的节点（用缩放到 0 藏起来），否则某些角度出乱三角面。
- Play 内购：旁装包就算账号是许可测试员也买不成，只有从 Play 测试轨道下载的包能买（docs/06）。
- 最小化的浏览器窗口里 Cocos 一帧不跑：测试前先 `cdp.mjs keepalive`（docs/10 第 9 节）。

## GitHub 流程（用户 2026-12-04 定，细则 `docs/05` 第 5 节）

仓库 `gaohaijuan/dragonpuffs`（私有），远端 `origin`。**主干 `master` 是唯一主干、始终能跑，不直接往主干提交。**

1. **一件事一个分支、一个 PR**：`git checkout master && git pull` → `git checkout -b claude/<主题>-<月日>` → 提交（`类型(范围): 说明`，中文）→ `./run.sh check` 全绿 → `git push -u origin <分支>` → `gh pr create`（标题同提交格式；正文三块：改了什么 / 怎么验证的（跑了什么命令、结果数字）/ `Closes #n`）→ CI 绿了 `gh pr merge --squash --delete-branch` → `git checkout master && git pull`。
2. **一件能单独验收的事做完就主动开 PR 并合并**，不等用户催；不攒大 PR、不混无关改动；规则或数值的文档和代码放同一个 PR。做到一半要换机器可以先推分支、不合并。
3. **看得见的东西**（概念图、样板、每批图、图标、上架图）和难度、经济的改动：自己验过（截图并排比、跑模拟）就合并，对比图放桌面文件夹、汇报里写数字；用户说不行就再开一个 PR 改或回退。
4. **版本号**：玩家看得见的问题一个 PR 末位 +1（`game.json`、`platform.json` 一起改）；只动文档、流程、工具的 PR 不升。
5. **Issue**：审查、回归、真机测试发现的问题开 issue；一次复核一个总单，按 P1 / P2 / P3 分级，每条写现象、复现、期望、验收标准，附带提交号的源码链接；PR 用 `Closes #n` 关闭。
6. **CI**：`.github/workflows/ci.yml` 只在向 `master` 提 PR 时跑 `check` + `level-verify`，三分钟内；红了在同一分支修到绿，不绕过。
7. **发版**：送审的包打 tag `v主.次.修`，GitHub Release 写构建号和这一版改了什么。
8. **不提交**：构建产物、缓存、`node_modules`、`art/raw/` 这类原图、任何密钥和签名文件。

## 开发流程

玩法先写进 `docs/01` → 写规则层和测试 → 场地（玩法块界面）→ 关卡 → 数值（先讲方案）→ 主题表和美术 → 文案 → 试玩、截图审查 → 打包上架（送审前说一句）。新界面先写 `docs/ux/` 规格（`docs/08`）。

大改（难度、经济、核心规则）自己想清楚、跑模拟和机器人核对合理就做，汇报里讲清改了什么、从几到几、为什么；实现细节更不用说。

## 常用命令

```bash
# Mac 上（需要 Cocos Creator 3.8.8）
./run.sh                       # 拉最新代码 → 构建网页版 → 起本地服务 → 独立 Chrome 窗口打开（试玩模式：资源加满、所有关能点开）
./run.sh level 12              # 直接进第 12 关
./run.sh auto [起] [止]        # 机器人代打
./run.sh page shop             # 启动后直接打开某一页
./run.sh real                  # 按真实存档进度
./run.sh serve | lan | editor  # 不重新构建 / 开到内网给别的设备测 / 打开 Cocos Creator
./run.sh record 12 60 en       # 录广告视频素材：机器人快打，1080×1920 mp4 到 recordings/
./run.sh cdp logs | eval '<表达式>' | shot <文件> | burst <目录> <张数> <间隔毫秒> | watch
./package.sh                   # 打包：1 iOS · 2 Android · 3 网页版（docs/10 第 4 节）

# Linux 上（Node 22+）；GAME=tapclear 切到点消模板，默认 sort
./run.sh check                 # 类型检查 + .meta / 图片压缩 / 主题戳 / 存档前缀检查 + 单测（和 CI 相同）
./run.sh test                  # 只跑单测
./run.sh theme [--preview p]   # 按主题表重画全部部件和占位图（结果要提交）
./run.sh level-gen [起] [止]    # 排序玩法出题（config/game/sort/gen.json → levels/、levels.json；结果要提交）
./run.sh level-import <文件> [--pick] [--dry]   # 导入数值表 CSV / 关卡 JSON / 像素图 PNG（docs/levels-format.md）
./run.sh level-pick [起] [止] [--probe]          # 按目标过关率挑摆法
./run.sh level-verify          # 全部关卡按参考解能过
./run.sh tuner audit|check|report               # game-tuner 难度体检（client/tools/tuner.json）
./run.sh eco-sim               # 金币的账（--no-ads、--win=0.5 …）
./run.sh native-apply | native-icons | meta | art-compress | font-subset
node client/tools/i18n.mjs     # strings.csv → strings.json
```

## 测试环境分工

- **Linux 开发机（252）写代码**：检查、单测、关卡工具、金币模拟、game-tuner 在这里跑。
- **Windows（win-orca）网页构建 + Orca 浏览器点测**：代码走 git（Windows 那边把 252 当远程 fetch），`CocosCreator.exe --project <仓库>\client --build "configPath=<仓库>\client\build-config\web-mobile.json"`（退出码 36 = 成功，用真实盘符路径，不走联接），构建完 `git checkout -- client`；`node tools\windows\static-server.cjs <web 目录> <端口>` 隐藏窗口起服务，`orca tab create --environment win-orca …` 打开、`orca mouse` / `orca screenshot` / `orca eval` 点测，测完关标签、停服务（`docs/10` 第 4 节）。不抢主人桌面：能命令行就不开编辑器，窗口最小化或放后台，用完关掉。
- **Mac（Mac-Image-Worker）**：iOS 打包、`./run.sh` 试玩；除 git 同步、`./run.sh`、`./package.sh` 外不改文件、不装软件。
- **252 上的重活限量**（2026-12-01 定）：win-orca 和 252 是同一台机器（WSL），整台同一时间只跑 1 个重活（game-tuner 体检 / 调关 `--parallel` 最多 4、无窗口浏览器批量截图或试玩、Cocos 网页导出、大批量出图后处理）；开跑前看可用内存（`awk '/MemAvailable/{print $2/1048576}' /proc/meminfo`），低于 8GB 就等；跑完马上关浏览器、node 服务等子进程。内存每分钟记在 `/home/dev/memlog/`。
- **测试**：关卡难度交给 game-tuner，功能靠 `./run.sh check`，画面用网页包截图；测多少自己判断，开的浏览器、模拟器用完就关。真玩在红米上抽样（新手引导、第 1–3 关、每种新机制第一关、一个难关、中后期各一关）；用户不在旁边时不卸手机上的应用（小米重装要人点同意，用户 2026-12-03）。
- **汇报**（用户 2026-12-03：大总管不再处理任何事、同一时间只做一个项目；12-04：判断都交给 Claude）：进度和结果在本会话里直接报给用户，看得见的东西放桌面文件夹；Play 后台操作归本会话做，送审、公开、花钱前说一句。每段工作结束时最后一条回复写清做了什么、结论、下一步、还有哪些没处理。基准见 `docs/12-开发基准.md`。
