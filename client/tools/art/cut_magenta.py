#!/usr/bin/env python3
"""Codex 品红底单图 → 透明底、裁到内容、缩到指定最长边（四周留 2 像素透明边，和 ui_kit_ready 的切图一样）。

抠法：离品红越近越透明（距离 < lo 全透明、> hi 全不透明，中间渐变），半透明的边去掉品红溢色（按透明度把颜色往回拉）。
画里自己有紫色、玫红的（宝箱的紫方块离品红不远，亮边甚至就是品红，整张按颜色抠会把它抠成半透明、发白）加 --band N：
只认「从图边连过来的品红底」，挨着它 N 像素以内的边才允许变透明，画里面的颜色原样留着；同时把 --lo 收到刚好盖住底色的起伏、--hi 收紧
（首页场景画：--lo 45 --hi 95 --band 3）。被画围死的品红小洞这个模式抠不掉，画的时候别留。
用法：python3 client/tools/art/cut_magenta.py <原图> <输出.png> [--max 196] [--lo 60] [--hi 150] [--band 0]
之后跑 ./run.sh art-compress、./run.sh meta。
"""
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def arg(key: str, default: float) -> float:
    a = sys.argv
    return float(a[a.index(key) + 1]) if key in a else default


def main() -> None:
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    src, out = sys.argv[1], sys.argv[2]
    mx, lo, hi = int(arg('--max', 196)), arg('--lo', 60), arg('--hi', 150)
    rgb = np.asarray(Image.open(src).convert('RGB'), dtype=np.float32)
    key = np.array([255, 0, 255], dtype=np.float32)
    d = np.sqrt(((rgb - key) ** 2).sum(-1))
    a = np.clip((d - lo) / (hi - lo), 0, 1)
    band = int(arg('--band', 0))
    if band > 0:
        # 从图边连过来的品红底：四周垫一圈品红，从角上灌一次
        h, w = d.shape
        m = np.full((h + 2, w + 2), 255, dtype=np.uint8)
        m[1:-1, 1:-1] = (d < lo) * 255
        mask = Image.fromarray(m, 'L').copy()  # fromarray 的图和数组共用内存、写不进去，先拷一份
        ImageDraw.floodfill(mask, (0, 0), 128)
        outside = Image.fromarray(((np.asarray(mask)[1:-1, 1:-1] == 128) * 255).astype(np.uint8), 'L')
        near = np.asarray(outside.filter(ImageFilter.MaxFilter(band * 2 + 1))) > 0
        a = np.where(near, a, 1.0).astype(np.float32)
    # 去溢色：观测色 = a·前景 + (1−a)·品红 → 前景 = (观测 − (1−a)·品红) / a
    safe = np.maximum(a, 1e-3)[..., None]
    fg = np.clip((rgb - (1 - a[..., None]) * key) / safe, 0, 255)
    rgba = np.dstack([fg, a * 255]).astype(np.uint8)
    im = Image.fromarray(rgba, 'RGBA')
    bbox = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    im = im.crop(bbox)
    k = (mx - 4) / max(im.size)
    im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    pad = Image.new('RGBA', (im.width + 4, im.height + 4), (0, 0, 0, 0))
    pad.paste(im, (2, 2))
    pad.save(out)
    print(f'✓ {out} {pad.size}')


if __name__ == '__main__':
    main()
