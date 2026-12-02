# Dragon Loot 1.3.9 首发界面复测

上轮 33 项差异逐项复拍，**已解决 12 项，部分解决 16 项，没变 5 项。另发现 1 处新断行。** “没变”中的选关解锁仅作已排期占位。本次实测未发现控件被遮住而无法操作。

优先处理三处。① 第 17 关仍在屏宽 43.1%，定稿为 76%，路线重心偏左。② 复活示意的第五个巢仍难以和前四个区分。③ 签到的普通领取已恢复主位，但玩家仍要靠底色判断今天能领哪一格。

Windows 网页包 VERSION.txt 为 `1.3.9 8ba46bb 20261202_191139`。主体在 Edge 英文界面、405×720、9:16 下复拍。正常启动取 417×897 原窗口，只和上轮同画幅比较条形和字级。百分比以屏幕左上角为原点，按钮位置取文字中心。选关进度为 17 并关闭全解锁；局内进第 12 关实际点蛋。结算、复活次数用尽后的扣命失败、配置下载失败均走对应运行分支。已解除网络拦截并关闭专用测试 Edge。关卡造型和已排期的五处改动按派单范围处理。[上轮报告](ui_retest_1.3.7.md) · [还原标准](../briefs/ui_restore_standard.md)

## 本版新增（1 项）

| 严重度 | 复现与证据 | 建议 |
| --- | --- | --- |
| 排版小偏差 | 英文打开 Privacy 且统计已开启。删除说明末尾的 “ID” 由上一版的一行变成单独占一行，紧跟上一组 32 位统计 ID，容易看成另一项标签。[旧版](ui_retest_1.3.7/privacy.jpg) · [本版](ui_retest_1.3.9/privacy.jpg) | 可改为 “Email us this ID to delete your data.”，保留独立的完整统计 ID。用同一屏宽复拍，确认两组信息分开。 |

## 部分解决（16 项）

| 状态 | 定稿和实包 | 复核结果 | 建议 |
| --- | --- | --- | --- |
| 选关 | [定稿](../raw/ui_page_levels_v2.png) · [旧版](ui_retest_1.3.7/levelsRetail.jpg) · [本版](ui_retest_1.3.9/levelsRetail.jpg) | 进度 17 初始进场，20 号从屏高 12.4% 移到 18.8%，紫门关号完整。17 号仍在 (43.1%,63.8%)，定稿为 (76%,53%)，本应向右展开的路线落到了左半屏。 | 保留顶部安全距离，重排 16–20 关的横向锚点，再按进度 17 直接进场拍一张。 |
| 复活 | [定稿](../raw/ui_page_revive.png) · [旧版](ui_retest_1.3.7/revive.jpg) · [本版](ui_retest_1.3.9/revive.jpg) | 广告与金币键已对齐屏高 54.2%、63.7%。最右空巢背后有淡光，但巢沿和前四巢仍同色，缩小时看不出新增位置。 | 只给末格加清楚的绿色边或加号，在五巢缩略图上验收。 |
| 签到 | [定稿](../raw/ui_page_signin.png) · [旧版](ui_retest_1.3.7/signin.jpg) · [本版](ui_retest_1.3.9/signin.jpg) | Claim 从与广告并排改为居中的绿色主键，广告在下。第一天只靠黄底标识，缺少 Today，首行仍挤了四天。 | 给当前格加 Today，给日期与奖品留出第三行布局的空间。 |
| 隐私 | [定稿](../raw/ui_page_privacy.png) · [旧版](ui_retest_1.3.7/privacy.jpg) · [本版](ui_retest_1.3.9/privacy.jpg) | 统计 ID 已能单独成行，正文比旧版大。联系方式、ID 与删除说明的组间距仍接近普通行距；删除说明另有本版断行问题。 | 给三组各留段距，试用下表的短句再拍英文页。 |
| 章节地图 | [定稿](../raw/ui_page_chapters.png) · [旧版](ui_retest_1.3.7/mapRetail.jpg) · [本版](ui_retest_1.3.9/mapRetail.jpg) | 首章章名在 14.9%，范围从 40.1% 移到 19.1%，三张锁章也恢复各自场景色。Map 标题仍在 5.5%，与上一版相同。 | 保留章图和范围位置，为章节标题恢复定稿的纵向空间。 |
| 失败 | [定稿](../raw/ui_page_fail.png) · [旧版](ui_retest_1.3.7/fail.jpg) · [本版](ui_retest_1.3.9/fail.jpg) | Retry 从 60.5% 移到 64.1%，已接近 65%。Home 从 69.2% 移到 73.7%，距定稿约 77% 仍差 3.3 个百分点。扣命已独立成牌。 | 保留主键，单独下移 Home，给两键留出间距。 |
| 功能锁页 | [定稿](../raw/ui_page_feature_lock.png) · [旧版](ui_retest_1.3.7/lock.jpg) · [本版](ui_retest_1.3.9/lock.jpg) | 已补品牌 Logo 和勾选日历。Check-in 仍在 5.5% 的小标题牌上，位于 Logo 上方，定稿为 Logo 在上、页名在下。 | 交换两者顺序，给页名独立的标题区。 |
| 设置 | [定稿](../raw/ui_page_settings.png) · [旧版](ui_retest_1.3.7/settings.jpg) · [本版](ui_retest_1.3.9/settings.jpg) | 底部操作文字已加大。标题仍在 16%，三条开关行仍在 26.4%、34.9%、43.3%，标题牌和开关文字与旧版接近。 | 优先扩大开关行文字和标题牌，保留当前按钮序列。 |
| 暂停 | [定稿](../raw/ui_page_pause.png) · [旧版](ui_retest_1.3.7/pause.jpg) · [本版](ui_retest_1.3.9/pause.jpg) | Home、Retry 文字比旧版大；上方三条开关的行名仍明显小于操作键。 | 统一开关行的阅读字号。 |
| 离开确认 | [定稿](../raw/ui_page_leave.png) · [旧版](ui_retest_1.3.7/leave.jpg) · [本版](ui_retest_1.3.9/leave.jpg) | Keep Playing 从 55.8% 移到 57.0%，Quit 从 63.8% 移到 66.2%，仍比定稿的 69% 高约 2.8 个百分点。 | 将次键再下移，保留扣命提示的空间。 |
| 金币不足 | [定稿](../raw/ui_page_need_coins.png) · [旧版](ui_retest_1.3.7/needCoins.jpg) · [本版](ui_retest_1.3.9/needCoins.jpg) | 金币和视频键内文字比旧版大，+100 coins 可辨；主币背后还缺少定稿的光晕，和紫底的层次偏弱。 | 在主币下增加局部光晕。 |
| 年龄选择 | [定稿](../raw/ui_page_age.png) · [旧版](ui_retest_1.3.7/age.jpg) · [本版](ui_retest_1.3.9/age.jpg) | 三项仍等大、同色，选项字略大；面板标题和三条选择整体仍比定稿紧凑。 | 等量增加三档行高与标题字号。 |
| 帮助翻页 | [定稿](../raw/ui_page_help.png) · [旧版](ui_retest_1.3.7/help.jpg) · [本版](ui_retest_1.3.9/help.jpg) | 正文与翻页箭头加大，第一页前箭头禁用态清楚。插图仍占原来那一小条高度。 | 扩大插图可用高度，保留最长文案的三行空间。 |
| 语言 | [定稿](../raw/ui_page_language.png) · [旧版](ui_retest_1.3.7/language.jpg) · [本版](ui_retest_1.3.9/language.jpg) | 六行双列完整，按钮内字已加大。标题仍靠上，行高与旧版相同。 | 增加行高，向下调整标题与列表的组合位置。 |
| 加栖位 | [定稿](../raw/ui_page_slot.png) · [旧版](ui_retest_1.3.7/slot.jpg) · [本版](ui_retest_1.3.9/slot.jpg) | +1 Perch 与 300 更容易读。两键中心仍在 52.5%、61.7%，底部留白比例与旧版相同。 | 下移按钮组并按参考图校准底边距。 |
| 新玩法说明 | [定稿](../raw/ui_page_new_rule.png) · [旧版](ui_retest_1.3.7/tipDeploy.jpg) · [本版](ui_retest_1.3.9/tipDeploy.jpg) · [tipRotate](ui_retest_1.3.9/tipRotate.jpg) · [tipAmmo](ui_retest_1.3.9/tipAmmo.jpg) · [tipMerge](ui_retest_1.3.9/tipMerge.jpg) | 部署、旋转、弹量、合并四种说明的正文和 Got it 已放大；主图仍沿用旧图的显示面积，旋转页的宝箱尤其小。 | 按各图实际可见轮廓调整缩放，给三行正文预留空间。 |

## 没变（5 项）

| 状态 | 定稿和实包 | 复核结果 | 建议 |
| --- | --- | --- | --- |
| 首页 | [定稿](../raw/ui_page_home_launch.png) · [旧版](ui_retest_1.3.7/home.jpg) · [本版](ui_retest_1.3.9/home.jpg) | 左右入口标签仍在 61.8%，主键两行仍在 87.0% 和 91.4%。入口挤在模型下半部，和旧版相同。 | 将两侧入口上提至展示区腰部，整体对齐底部主键。 |
| 生命 | [定稿](../raw/ui_page_lives.png) · [旧版](ui_retest_1.3.7/lives.jpg) · [本版](ui_retest_1.3.9/lives.jpg) | 红心、倒计时及视频键在两版的位置和比例基本一致。黄色大键里的 +1 和 5 left 仍缩成中间一小组。 | 扩大视频图标、奖励文字与剩余次数的组合。 |
| 启动加载 | [定稿](../raw/ui_page_loading.png) · [旧版](ui_retest_1.3.7/loading.jpg) · [本版](ui_retest_1.3.9/loading.jpg) | 正常启动实拍到 37%，百分比仍压在细条内。与旧版同一启动画幅比，进度条和字的厚度未见明显改善。 | 加厚进度胶囊，放大百分比，并在加载途中复拍。 |
| 选关解锁 | [定稿](../raw/ui_page_shared_states.png) · [旧版](ui_retest_1.3.7/unlockLevels.jpg) · [本版](ui_retest_1.3.9/unlockLevels.jpg) | 已走到真实选关解锁状态。上轮登记的唯一问题是已排期的图标替换，图仍是地图卷轴。 | 仅用于对齐上轮编号，本轮不派修。 |
| 道具首次教学 | [定稿](../raw/ui_page_booster_tutorial.png) · [旧版](ui_retest_1.3.7/tutor.jpg) · [本版](ui_retest_1.3.9/tutor.jpg) | 真实首次点名教学中，光圈内的按钮副本仍只显示小图标，未达到底层点名键的尺寸。 | 直接复用底层键的图标尺寸与锚点。 |

## 已解决（12 项）

| 状态 | 定稿和实包 | 复核结果 | 建议 |
| --- | --- | --- | --- |
| 启动重试 | [定稿](../raw/ui_page_loading_retry.png) · [旧版](ui_retest_1.3.7/retry.jpg) · [本版](ui_retest_1.3.9/retry.jpg) | 英文存档模拟关键配置下载失败，约 33 秒出现英文错误说明和 Retry。上一版相同状态显示中文。 | 保留英文冷启动失败用例。 |
| 结算 | [定稿](../raw/ui_page_result.png) · [旧版](ui_retest_1.3.7/resultNew.jpg) · [本版](ui_retest_1.3.9/resultNew.jpg) · [result](ui_retest_1.3.9/result.jpg) | 首通的金币 +40、礼盒 +35、首三星 +50 各与图标成对，同处屏高 64.9%。First 3 stars 在条外，Next 仍在 75.5%。 | 保留首通及复玩两种状态。 |
| 局内 | [定稿](../raw/ui_page_game.png) · [旧版](ui_retest_1.3.7/game.jpg) · [本版](ui_retest_1.3.9/game.jpg) · [gameActive](ui_retest_1.3.9/gameActive.jpg) | 第 12 关三排蛋的数字从 61.0%、69.6%、78.3% 移到 58.4%、67.1%、75.8%，贴合定稿。编织巢整体上移，两只已登位的小龙及数字可辨。 | 维持当前锚点。 |
| 首发商城 | [定稿](../raw/ui_page_shop_launch.png) · [旧版](ui_retest_1.3.7/shop.jpg) · [本版](ui_retest_1.3.9/shop.jpg) | 已补 Logo，三个道具的卡片和图案占用高度增加，金币与生命卡随之下移。405 像素宽度下库存字号约 13 CSS 像素，可完整读出。 | 保留该宽度的库存和价格检查。 |
| 奖励 | [定稿](../raw/ui_page_reward.png) · [旧版](ui_retest_1.3.7/reward.jpg) · [本版](ui_retest_1.3.9/reward.jpg) | 金币单独居中，三个道具另成一排。绿色 Claim 在 62.8%，金色广告次键在 70.7%，动作顺序明确。 | 维持该顺序。 |
| 资料 | [定稿](../raw/ui_page_profile.png) · [旧版](ui_retest_1.3.7/profile.jpg) · [本版](ui_retest_1.3.9/profile.jpg) | 八格已换成圆角紫卡，数字大于说明，百分比和带斜线的统计值都能完整读出。 | 保留八格样式。 |
| 头像 | [定稿](../raw/ui_page_avatar.png) · [旧版](ui_retest_1.3.7/avatar.jpg) · [本版](ui_retest_1.3.9/avatar.jpg) | 默认头像变成较大的圆角金框，已拥有的额外头像可辨，选中项明显。 | 保留这种选中态。 |
| 功能解锁 | [定稿](../raw/ui_page_feature_unlock.png) · [旧版](ui_retest_1.3.7/unlock.jpg) · [本版](ui_retest_1.3.9/unlock.jpg) | 签到解锁已换勾选日历，主图放大并增加放射光，Go 仍是独立主键。 | 保留签到解锁状态图。 |
| 新道具礼包 | [定稿](../raw/ui_page_booster_pack.png) · [旧版](ui_retest_1.3.7/gift.jpg) · [本版](ui_retest_1.3.9/gift.jpg) | 三种道具已放大且分开，各数量牌与道具对齐，绿色 Got it 加宽，完整说明可读。 | 保留现有图标与键宽。 |
| 道具补购 | [定稿](../raw/ui_page_booster_buy.png) · [旧版](ui_retest_1.3.7/buySkill.jpg) · [本版](ui_retest_1.3.9/buySkill.jpg) | 中央交换图已放大，两枚蛋和交换箭头可辨，金币 300 与广告 +1 两键独立。 | 保持该主图尺寸。 |
| 断局续玩 | [定稿](../raw/ui_page_resume.png) · [旧版](ui_retest_1.3.7/resume.jpg) · [本版](ui_retest_1.3.9/resume.jpg) | 原底部粉字换为浅色扣命牌配红心和 −1，与两项操作分开。 | 保留付费续局状态的扣命牌。 |
| 两倍速 | [定稿](../raw/ui_page_speed.png) · [旧版](ui_retest_1.3.7/speed.jpg) · [本版](ui_retest_1.3.9/speed.jpg) | 白色 2x 与箭头已放大，两个时长及花费可读。按本轮范围，主视觉大小已改善到可辨。 | 保留当前阅读尺寸。 |
