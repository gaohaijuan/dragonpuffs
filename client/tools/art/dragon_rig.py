#!/usr/bin/env python3
"""把小龙图（game/vx_unit_<色>.png，384×384，12 种颜色同一个造型）切成会动的部件（docs/11 第 5 节「活的小龙」）。

每种颜色出正面 4 张 + 背面 3 张（放 resources/ui/game/；背面是 vx_rig_<色>_bbody / _bwl / _bwr，局内上了栖位、飞走时用）：
  vx_rig_<色>_body.png  去掉两只翅膀的身体（翅膀根部被头、身子挡着的那段留在身体上）
  vx_rig_<色>_wl.png    左翅膀（裁到外框，根部往身体那侧多补 3 像素，藏在身体后面，扇动时不露缝）
  vx_rig_<色>_wr.png    右翅膀
  vx_rig_<色>_lid.png   闭眼的两片眼皮（按眼睛上方的皮肤色填，下沿一道深色弧线），平时隐藏、眨眼时从上往下盖
几何（部件放在哪、翅根在哪）写进 config/game/voxel/tuning.json 的 rigParts 一行（只改这一行，别的手感数值不动；动作快慢在同一文件的 rig 里，手写），坐标以整张图中心为原点、y 朝上、单位是原图像素。
翅根是一条竖线（正面左 x≤100、右 x≥284，正好贴着头的左右边；背面见 VIEWS）：翅膀以这条线为轴横向收拢（scaleX），线上的像素不动，所以不露接缝。

用法：uv run --with pillow --with numpy python3 client/tools/art/dragon_rig.py
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
GAME = ROOT / 'assets/resources/ui/game'
CFG = ROOT / 'assets/resources/config/game/voxel/tuning.json'
COLORS = 12
SIZE = 384
# 翅膀范围（原图像素，y 朝下）。正面：左翅在头左边线 x≤100 以外，右翅在头右边线 x≥284 以外，
# 上边 y≥199 避开头侧的小耳鳍，下边避开尾巴和脚（尾巴从 x≥74、y≥288 开始，右脚从 x≤310、y≥287 开始）。
# 背面（vx_unit_<色>_back，上了栖位、飞走时用；头偏向右上）：左翅根 x≤118、右翅根 x≥276，两只脚从 y≥281 开始
VIEWS = {
    'front': {'src': 'vx_unit_{c}', 'out': 'vx_rig_{c}_', 'root': (100, 284), 'top': (199, 199), 'bottom': 300,
              'feet': ((74, 288), (310, 287))},
    'back': {'src': 'vx_unit_{c}_back', 'out': 'vx_rig_{c}_b', 'root': (118, 276), 'top': (199, 197), 'bottom': 300,
             'feet': ((86, 281), (300, 279))},
}
EXTEND = 3
# 眼睛（12 种颜色位置一样，从蓝色那只量）：深色像素的外框再往外扩一点，盖住眼眶的亮边
EYE_SEARCH = [(120, 155, 170, 200), (214, 155, 264, 200)]
EYE_PAD = 3
LASH = 3.6


def load(c: int, src: str = 'vx_unit_{c}') -> np.ndarray:
    return np.asarray(Image.open(GAME / (src.format(c=c) + '.png')).convert('RGBA')).astype(np.float32)


def wing_masks(alpha: np.ndarray, v: dict) -> tuple[np.ndarray, np.ndarray]:
    h, w = alpha.shape
    ys, xs = np.mgrid[0:h, 0:w]
    lr, rr = v['root']
    (lfx, lfy), (rfx, rfy) = v['feet']
    band = (ys < v['bottom']) & (alpha > 0)
    left = band & (ys >= v['top'][0]) & (xs <= lr) & ~((xs >= lfx) & (ys >= lfy))
    right = band & (ys >= v['top'][1]) & (xs >= rr) & ~((xs <= rfx) & (ys >= rfy))
    return left, right


def window(mask: np.ndarray, root: int, side: str) -> tuple[int, int, int, int]:
    """翅膀的裁剪框：按蓝色那只的翅膀外框、四边多留 2 像素（各色差一两像素也装得下），根部那边到翅根线再往里 EXTEND"""
    ys, xs = np.nonzero(mask)
    y0, y1 = max(0, ys.min() - 2), min(SIZE, ys.max() + 3)
    if side == 'l':
        return int(max(0, xs.min() - 2)), int(y0), root + 1 + EXTEND, int(y1)
    return root - EXTEND, int(y0), int(min(SIZE, xs.max() + 3)), int(y1)


def crop(img: np.ndarray, mask: np.ndarray, root: int, side: str, box: tuple[int, int, int, int]) -> Image.Image:
    """把翅膀像素抠出来，按 box 裁；根部那一列往里复制 EXTEND 列（画在身体后面，看不见，只防收拢时露缝）"""
    part = img.copy()
    part[..., 3] = np.where(mask, part[..., 3], 0)
    step = 1 if side == 'l' else -1
    for k in range(1, EXTEND + 1):
        col = part[:, root].copy()
        col[..., 3] = np.where(mask[:, root], img[:, root, 3], 0)
        part[:, root + step * k] = col
    x0, y0, x1, y1 = box
    return Image.fromarray(part[y0:y1, x0:x1].clip(0, 255).astype(np.uint8), 'RGBA')


def eye_boxes(img: np.ndarray) -> list[tuple[float, float, float, float]]:
    """深色（眼珠）像素的外框，扩 EYE_PAD：(cx, cy, rx, ry)"""
    lum = img[..., :3] @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    out = []
    for x0, y0, x1, y1 in EYE_SEARCH:
        sub = (lum[y0:y1, x0:x1] < 90) & (img[y0:y1, x0:x1, 3] > 200)
        ys, xs = np.nonzero(sub)
        bx0, bx1 = xs.min() + x0 - EYE_PAD, xs.max() + x0 + 1 + EYE_PAD
        by0, by1 = ys.min() + y0 - EYE_PAD, ys.max() + y0 + 1 + EYE_PAD
        out.append(((bx0 + bx1) / 2, (by0 + by1) / 2, (bx1 - bx0) / 2, (by1 - by0) / 2))
    # 小龙左右对称：右眼按左眼镜像（右眼那一窗容易框进鼻孔、腮红的深色，量出来偏宽）
    cx, cy, rx, ry = out[0]
    return [out[0], (SIZE - 1 - cx, cy, rx, ry)]


def lids(img: np.ndarray, eyes: list[tuple[float, float, float, float]], win: list[tuple[float, float, float, float]]) -> tuple[Image.Image, tuple[int, int, int, int]]:
    """两片眼皮画在一张图上：每列取眼睛上沿再往上 5 像素的皮肤色，往下逐渐压暗一点（光从上来）；下沿一道深色弧线。
    图的范围按蓝色那只的眼睛（win）定、四边多留 5 像素，各色都一样大、位置一样，眼皮在里面跟着各自的眼睛挪"""
    S = 4  # 超采样，边缘平滑
    x0 = int(min(cx - rx for cx, cy, rx, ry in win)) - 5
    x1 = int(max(cx + rx for cx, cy, rx, ry in win)) + 6
    y0 = int(min(cy - ry for cx, cy, rx, ry in win)) - 5
    y1 = int(max(cy + ry for cx, cy, rx, ry in win)) + 6
    w, h = x1 - x0, y1 - y0
    mask = Image.new('L', (w * S, h * S), 0)
    md = ImageDraw.Draw(mask)
    lash = Image.new('L', (w * S, h * S), 0)
    ld = ImageDraw.Draw(lash)
    for cx, cy, rx, ry in eyes:
        md.ellipse([(cx - rx - x0) * S, (cy - ry - y0) * S, (cx + rx - x0) * S, (cy + ry - y0) * S], fill=255)
        # 闭眼的弧线：眼睛中线略下、往下弯（笑眯眯）
        pts = []
        for i in range(25):
            t = -1 + 2 * i / 24
            px = cx + t * rx * 0.86
            py = cy + ry * 0.18 + (1 - t * t) * ry * 0.34
            pts.append(((px - x0) * S, (py - y0) * S))
        ld.line(pts, fill=255, width=int(LASH * S), joint='curve')
        r = LASH * S / 2
        for px, py in (pts[0], pts[-1]):
            ld.ellipse([px - r, py - r, px + r, py + r], fill=255)
    mask = np.asarray(mask.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255
    lash = np.asarray(lash.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255
    # 填色：每一行取眼睛左右两侧紧挨着的皮肤（3×3 平均），横向渐变过去，跟着脸上的明暗走
    rgb = np.zeros((h, w, 3), np.float32)
    for cx, cy, rx, ry in eyes:
        for y in range(int(cy - ry) - 2, int(cy + ry) + 3):
            t = max(-1.0, min(1.0, (y + 0.5 - cy) / ry))
            half = rx * (1 - t * t) ** 0.5
            xl, xr = int(round(cx - half - 4)), int(round(cx + half + 4))
            cl = img[y - 1 : y + 2, xl - 1 : xl + 2, :3].reshape(-1, 3).mean(axis=0)
            cr = img[y - 1 : y + 2, xr - 1 : xr + 2, :3].reshape(-1, 3).mean(axis=0)
            for x in range(int(cx - rx) - 2, int(cx + rx) + 3):
                k = max(0.0, min(1.0, (x - xl) / max(1, xr - xl)))
                rgb[y - y0, x - x0] = cl * (1 - k) + cr * k
    # 弧线颜色：眼珠最深的那种紫黑
    ink = np.array([34, 24, 64], np.float32)
    rgb = rgb * (1 - lash[..., None]) + ink * lash[..., None]
    a = np.maximum(mask, lash) * 255
    out = np.dstack([rgb, a]).clip(0, 255).astype(np.uint8)
    return Image.fromarray(out, 'RGBA'), (x0, y0, x1, y1)


def centered(box: tuple[int, int, int, int]) -> dict:
    """原图像素外框 → 以图中心为原点、y 朝上的中心点和宽高"""
    x0, y0, x1, y1 = box
    return {'x': (x0 + x1) / 2 - SIZE / 2, 'y': SIZE / 2 - (y0 + y1) / 2, 'w': x1 - x0, 'h': y1 - y0}


def align(im: np.ndarray, a0: np.ndarray, name: str) -> tuple[int, int]:
    """各色的图是分别抠的，边缘差一两像素：找让轮廓最重合的平移；差太多说明造型变了，停下"""
    a = im[..., 3] > 128
    best = min(((np.roll(np.roll(a, dy, 0), dx, 1) ^ a0).sum(), dx, dy) for dx in range(-3, 4) for dy in range(-3, 4))
    if best[0] > 0.02 * a0.sum():
        raise SystemExit(f'{name} 的轮廓和蓝色那只差太多（{best[0]} 像素），不能共用一套切法')
    return -best[1], -best[2]


def main() -> None:
    parts: dict = {'size': SIZE}
    for view, v in VIEWS.items():
        base = load(1, v['src'])
        a0 = base[..., 3] > 128
        lm0, rm0 = wing_masks(base[..., 3] > 8, v)
        lr, rr = v['root']
        lbox, rbox = window(lm0, lr, 'l'), window(rm0, rr, 'r')
        eyes0 = eye_boxes(base) if view == 'front' else None
        for c in range(COLORS):
            im = load(c, v['src'])
            dx, dy = align(im, a0, v['src'].format(c=c))
            lm, rm = wing_masks(im[..., 3] > 8, v)
            out = v['out'].format(c=c)
            body = im.copy()
            body[..., 3] = np.where(lm | rm, 0, body[..., 3])
            Image.fromarray(body.clip(0, 255).astype(np.uint8), 'RGBA').save(GAME / f'{out}body.png')
            crop(im, lm, lr, 'l', lbox).save(GAME / f'{out}wl.png')
            crop(im, rm, rr, 'r', rbox).save(GAME / f'{out}wr.png')
            if eyes0:
                eyes = [(cx + dx, cy + dy, rx, ry) for cx, cy, rx, ry in eyes0]
                lid, ebox = lids(im, eyes, eyes0)
                lid.save(GAME / f'{out}lid.png')
                parts['lid'] = centered(ebox)
        key = '' if view == 'front' else 'b'
        parts[key + 'wl'] = {**centered(lbox), 'rootX': lr + 0.5 - SIZE / 2}
        parts[key + 'wr'] = {**centered(rbox), 'rootX': rr - 0.5 - SIZE / 2}
    line = '  "rigParts": ' + json.dumps(parts, ensure_ascii=False, separators=(', ', ': '))
    text = CFG.read_text(encoding='utf-8')
    lines = text.rstrip().split('\n')
    lines = [l for l in lines if not l.startswith('  "rigParts":')]
    assert lines[-1] == '}'
    if not lines[-2].endswith(','):
        lines[-2] += ','
    lines.insert(len(lines) - 1, line)
    CFG.write_text('\n'.join(lines) + '\n', encoding='utf-8')
    json.loads(CFG.read_text(encoding='utf-8'))
    print('ok', COLORS, '种颜色；', json.dumps(parts, ensure_ascii=False))


if __name__ == '__main__':
    main()
