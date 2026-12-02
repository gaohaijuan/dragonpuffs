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

    SLICES.write_text(json.dumps(slices, indent=2) + '\n', encoding='utf-8')
    META.write_text(json.dumps({
        '_comment': '由 client/tools/art/import_ui_a.py 生成，不要手改：界面 A 正式切图（ui/a）里三宫格、九宫格部件的图尺寸和透明边（左 上 右 下，像素），和 skin.json 合在一起给 ui/kit.ts 摆皮',
        'pieces': pieces,
    }, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'✓ 界面 A：{copied} 张 → {OUT.relative_to(REPO)}，拉伸部件 {len(slices)} 个')


if __name__ == '__main__':
    main()
