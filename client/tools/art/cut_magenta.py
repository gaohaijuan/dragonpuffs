#!/usr/bin/env python3
"""Codex 品红底单图 → 透明底、裁到内容、缩到指定最长边（四周留 2 像素透明边，和 ui_kit_ready 的切图一样）。

抠法：离品红越近越透明（距离 < lo 全透明、> hi 全不透明，中间渐变），半透明的边去掉品红溢色（按透明度把颜色往回拉）。
用法：python3 client/tools/art/cut_magenta.py <原图> <输出.png> [--max 196] [--lo 60] [--hi 150]
之后跑 ./run.sh art-compress、./run.sh meta。
"""
import sys

import numpy as np
from PIL import Image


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
