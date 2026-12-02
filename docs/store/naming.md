# 取名（工作室基准 10b C0）

2026-12-02 定，用户把取名交给项目负责人。

| 名字 | 定的是 |
|---|---|
| 品牌名（英文，图标下、Logo、商店标题冒号前） | **Dragon Loot** |
| 中文名（简中 / 繁中界面里显示） | 喷喷小龙 / 噴噴小龍 |
| 商店标题（英文，草案） | `Dragon Loot: Block Puzzle`（25 字符）；备选 `Dragon Loot: Color Block Puzzle`（30） |
| 代号 / 包名 | `dragonpuffs` / `com.tengdagames.dragonpuffs`（包名用代号，不跟品牌名走；建 Play 应用时定） |

## 为什么是 Dragon Loot

- 工作名 Dragon Puffs 不用了：Google Play 上搜 "Dragon Puffs"，结果大半是电子烟应用（"puff" 现在主要是抽电子烟的意思），而且已经有一款 "Puff Dragon"。
- Dragon Loot 说的就是玩法：小龙把宝物雕像上的方块收走，"loot" 就是收来的宝物。两个小学词，11 个字符。
- 8 条逐条看：
  1. 11 字符，过。
  2. 小龙、宝物都是游戏里真有的东西，过。
  3. 好读好拼，过。
  4. 撞名初筛 2026-12-02：App Store（美、英、日、德、巴西）同名 0 个、包含 0 个；Google Play 搜索同名和近似 0 个。过。
  5. 不碰知名游戏的标志词，过。
  6. 12 种语言没查到不好的意思（日文读作ドラゴンルート，有「路线」的同音，但没有坏意思）。过。
  7. 没有商店禁词，过。
  8. 不绑某个功能，过。
- 商标库（WIPO、USPTO 第 9、41 类，EUIPO）要人工看，上架前补：`node <技能>/tools/name_check.mjs "Dragon Loot"` 会打印网址。

## 落选

| 名字 | 为什么没选 |
|---|---|
| Bubble Dragons、Dragon Bubbles | 同名和近似的泡泡龙游戏一大堆，还会让人想到 Bubble Bobble |
| Puff Dragons、Puffy Dragons | "puff" 的问题同上 |
| Block Dragons | 干净，但更像「方块做的龙」；"Block" 留给商店标题当关键词更值 |
| Dragon Chest | 绑死在宝箱上，后面的雕像不只是宝箱 |
| Dragon Stash、Dragon Haul | stash 有俚语坏意思；haul 不是小学词 |

## 应用图标（2026-12-02 定）

用 Codex 出的三个方向里的 **C**（`art/raw/icon_c.png`，提示词 `art/prompts/icon_c.prompt.txt`）：黄色小龙从打开的方块宝箱里探出头，几块方块飞出来。用户更喜欢这款，项目负责人复核同意，理由：

- 缩到 48 像素（手机桌面、商店列表的大小）还认得出：大脸 + 紫宝箱 + 蓝底，颜色对比最强；A 也能认，B 三只小龙缩小后挤成一团。
- 和名字对得上：Dragon（小龙）+ Loot（宝箱），一眼就是「小龙和宝藏」。
- 宝箱是方块拼的，就是游戏里的体素雕像；飞出的方块提示「收方块」。

定稿文件 `art/approved/logo/logo_1024.png`，`./run.sh native-icons` 生成 iOS、Android、商店（`store/images/icon/`）和 Windows 图标；安卓 8+ 自适应图标两层（`icon_fg_1024.png` 小龙 + 宝箱透明底、整体在中间 61% 圆里，`icon_bg_1024.png` 蓝底；Codex 出、品红底按和边连着的抠，宝箱的紫色不动）2026-12-02 补齐。
