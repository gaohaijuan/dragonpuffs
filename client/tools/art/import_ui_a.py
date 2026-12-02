#!/usr/bin/env python3
"""界面 A（果冻糖果，Codex 出的正式切图）进包：art/raw/ui_kit_ready → client/assets/resources/ui/a/。

art/briefs/ui_restore_standard.md「素材和质感怎么进引擎」：
- 来源清单 art/raw/ui_kit_ready/manifest.json（按钮、面板、小部件、图标）、extra/manifest.json（栖位、道具底座、首页入口）、
  level_map/manifest.json（选关岛、桥）、art/raw/game_ready_extra/manifest.json（头像、失败插画等）。
- 清单的 cap_insets_ltrb_px（左 上 右 下）转成 Cocos .meta 的上 下 左 右，写进 client/tools/art/slices_art.json（meta.mjs 读它）。
  三宫格（按钮、胶囊、彩带、进度条、页签）只要左右；九宫格（弹窗框、商品卡）四边都要。
- 每张图四周留了 2 像素透明边：登记成影子边，ui/kit.ts 摆皮时不算进布局框（config/art_skin.json）。
- 这个目录不归 ./run.sh theme 管（theme 会清空 ui/skin、ui/icon），重画主题不会冲掉它。
- 原图原尺寸拷进来，之后跑 ./run.sh art-compress 量化成调色板、./run.sh meta 补 .meta。
用法：python3 client/tools/art/import_ui_a.py
"""
import json
import shutil
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
CLIENT = HERE.parent.parent
REPO = CLIENT.parent
RAW = REPO / 'art/raw'
OUT = CLIENT / 'assets/resources/ui/a'
SLICES = HERE / 'slices_art.json'
META = CLIENT / 'assets/resources/config/art_skin.json'
PAD = 2

# 三宫格（只横向拉伸、按高度等比缩放）
PLATES = {'buttons/wide_', 'panels/ribbon_', 'panels/hud_counter', 'panels/level_', 'widgets/progress_', 'widgets/tab_'}
# 九宫格
NINES = {'panels/popup_frame', 'panels/shop_card'}


def kind_of(rel: str) -> str:
    stem = rel[:-4]
    if stem in NINES:
        return 'nine'
    if any(stem.startswith(p) for p in PLATES):
        return 'plate'
    return 'image'


def out_name(rel: str) -> str:
    """buttons/wide_green.png → btn_green；icons/coin.png → icon_coin；其余 → 去掉目录"""
    d, f = rel.split('/', 1)
    stem = f[:-4]
    if d == 'buttons':
        return 'btn_' + stem.replace('wide_', '') if stem.startswith('wide_') else 'key_' + stem.replace('round_', '')
    if d == 'icons':
        return 'icon_' + stem
    return stem


def mint(path: Path) -> None:
    """按亮度把绿色键映射到薄荷色（暗边 → 青绿、主体 → 薄荷、高光 → 近白），透明度不动"""
    import numpy as np
    im = Image.open(path).convert('RGBA')
    a = np.asarray(im).astype(np.float32) / 255
    lum = 0.3 * a[..., 0] + 0.59 * a[..., 1] + 0.11 * a[..., 2]
    xs = [0.0, 0.25, 0.5, 0.62, 0.85, 1.0]
    cols = np.array([[0.05, 0.35, 0.32], [0.16, 0.58, 0.52], [0.40, 0.82, 0.70], [0.55, 0.90, 0.79], [0.85, 0.98, 0.93], [1, 1, 1]])
    rgb = np.stack([np.interp(lum, xs, cols[:, i]) for i in range(3)], -1)
    out = np.concatenate([rgb, a[..., 3:]], -1)
    Image.fromarray((out * 255 + 0.5).astype(np.uint8), 'RGBA').save(path)


def calendar_check(src: Path, check: Path, dst: Path) -> None:
    """签到日历换成定稿的「带勾日历」：部件表的日历中间是星星，按行把星星那块用两侧的日历面色补平，再贴绿勾"""
    im = Image.open(src).convert('RGBA')
    px = im.load()
    for y in range(68, 154):
        l, r = px[44, y], px[150, y]
        for x in range(50, 144):
            t = (x - 44) / (150 - 44)
            px[x, y] = tuple(int(l[i] * (1 - t) + r[i] * t) for i in range(4))
    c = Image.open(check).convert('RGBA')
    c = c.resize((100, round(c.height * 100 / c.width)), Image.LANCZOS)
    im.alpha_composite(c, (97 - c.width // 2, 114 - c.height // 2))
    im.save(dst)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    slices: dict[str, list[int]] = {}
    pieces: dict[str, dict] = {}
    copied = 0

    def put(src: Path, name: str, kind: str = 'image', caps=None) -> None:
        nonlocal copied
        dst = OUT / f'{name}.png'
        shutil.copyfile(src, dst)
        copied += 1
        w, h = Image.open(src).size
        if kind == 'image':
            return
        l, t, r, b = caps
        # 三宫格也写上下边距：平时按高度等比缩放用不到，按钮窄到放不下左右圆角时 kit 改按九宫格摆（设置、选关这种方键）
        slices[name] = [t, b, l, r]
        pieces[f'a/{name}'] = {'kind': kind, 'w': w, 'h': h, 'm': [PAD, PAD, PAD, PAD]}

    kit = json.loads((RAW / 'ui_kit_ready/manifest.json').read_text(encoding='utf-8'))
    for a in kit['assets']:
        rel = a['path']
        k = kind_of(rel)
        caps = a.get('cap_insets_ltrb_px')
        if k != 'image' and not caps:
            raise SystemExit(f'{rel} 是拉伸部件但清单没有 cap_insets_ltrb_px')
        put(RAW / 'ui_kit_ready' / rel, out_name(rel), k, caps)

    extra = json.loads((RAW / 'ui_kit_ready/extra/manifest.json').read_text(encoding='utf-8'))
    for a in extra['assets']:
        put(RAW / 'ui_kit_ready/extra' / a['file'], a['file'][:-4])

    lm = json.loads((RAW / 'ui_kit_ready/level_map/manifest.json').read_text(encoding='utf-8'))
    for a in lm['assets']:
        put(RAW / 'ui_kit_ready/level_map' / a['file'], 'map_' + a['file'][:-4])

    ge = json.loads((RAW / 'game_ready_extra/manifest.json').read_text(encoding='utf-8'))
    for a in ge['assets']:
        f = a['file']
        if f.startswith('result_dragon'):
            continue  # 结算用的就是局内已有的正面小龙图
        put(RAW / 'game_ready_extra' / f, 'x_' + f[:-4])

    # 龙巢（docs/11 7.1，art/raw/ui_kit_ready/nests）：空巢 = 后层 + 前沿合成一张；前沿单独一张（龙坐进来时叠在龙身前面）；
    # 锁着、快满各一张整巢；石台三宫格（左右各 60 像素不拉）
    nd = RAW / 'ui_kit_ready/nests'
    if nd.exists():
        nm = json.loads((nd / 'manifest.json').read_text(encoding='utf-8'))
        al = {a['file']: a.get('align_point_px') for a in nm['assets']}
        back = Image.open(nd / 'nest_back.png').convert('RGBA')
        front = Image.open(nd / 'nest_front.png').convert('RGBA')
        bx, by = al['nest_back.png']
        fx_, fy = al['nest_front.png']
        left = max(bx, fx_)
        top = max(by, fy)
        w = left + max(back.width - bx, front.width - fx_)
        h = top + max(back.height - by, front.height - fy)
        comp = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        comp.alpha_composite(back, (left - bx, top - by))
        comp.alpha_composite(front, (left - fx_, top - fy))
        comp.save(OUT / 'nest_open.png')
        copied += 1
        print(f'  nest_open {w}×{h}，巢心（龙坐的点）在 ({left}, {top})；nest_front 巢心 ({fx_}, {fy})')
        for f in ('nest_front', 'nest_locked', 'nest_warning'):
            put(nd / f'{f}.png', f)
        led = next(a for a in nm['assets'] if a['file'] == 'ledge.png')
        put(nd / 'ledge.png', 'nest_ledge', 'plate', led['cap_insets_ltrb_px'])

    # 薄荷色按钮（效果图里次一级的金币键、语言行：补满生命、加栖位 300、2 倍速 150）：部件表没有这一色，
    # 从绿色键按亮度重新上色（高光、下沿、圆角都是原图的），边距同绿色键
    green = next(a for a in kit['assets'] if a['path'] == 'buttons/wide_green.png')
    mint_src = RAW / 'ui_kit_ready/buttons/wide_green.png'
    put(mint_src, 'btn_mint', 'plate', green['cap_insets_ltrb_px'])
    mint(OUT / 'btn_mint.png')
    # 锁页、解锁弹窗的签到图（定稿是带勾的日历）
    calendar_check(OUT / 'icon_calendar.png', OUT / 'check.png', OUT / 'icon_calendar_check.png')

    SLICES.write_text(json.dumps(slices, indent=2) + '\n', encoding='utf-8')
    META.write_text(json.dumps({
        '_comment': '由 client/tools/art/import_ui_a.py 生成，不要手改：界面 A 正式切图（ui/a）里三宫格、九宫格部件的图尺寸和透明边（左 上 右 下，像素），和 skin.json 合在一起给 ui/kit.ts 摆皮',
        'pieces': pieces,
    }, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'✓ 界面 A：{copied} 张 → {OUT.relative_to(REPO)}，拉伸部件 {len(slices)} 个')


if __name__ == '__main__':
    main()
