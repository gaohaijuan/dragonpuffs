#!/usr/bin/env python3
"""降噪配色（docs/11 第 1.1 节）：按 client/tools/art/tone.json 把界面图和背景的饱和度、亮度压下来。

原图从 tone.json 的 base 那次提交里取（git show），所以跑几遍结果都一样、参数随时能回调；
调法：rgb → 往灰度（亮度）收 sat 成，乘 val，再往 tint 色偏几成；透明度不动。PNG 跑完要 ./run.sh art-compress（check 会查）。
用法：uv run --with pillow --with numpy python3 client/tools/art/tone.py [--dry]
"""
import io
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
UI = 'client/assets/resources/ui/'


def original(base: str, rel: str) -> Image.Image:
    data = subprocess.run(['git', '-C', str(REPO), 'show', f'{base}:{UI}{rel}'], check=True, capture_output=True).stdout
    return Image.open(io.BytesIO(data))


def tone(im: Image.Image, sat: float, val: float, tint: list | None) -> Image.Image:
    rgba = np.asarray(im.convert('RGBA')).astype(np.float32)
    rgb = rgba[..., :3]
    lum = (rgb @ np.array([0.299, 0.587, 0.114], np.float32))[..., None]
    rgb = lum + (rgb - lum) * sat
    rgb = rgb * val
    if tint:
        r, g, b, k = tint
        rgb = rgb * (1 - k) + np.array([r, g, b], np.float32) * k
    rgba[..., :3] = rgb.clip(0, 255)
    return Image.fromarray(rgba.astype(np.uint8), 'RGBA')


def main() -> None:
    cfg = json.loads((HERE / 'tone.json').read_text(encoding='utf-8'))
    dry = '--dry' in sys.argv
    n = 0
    for g in cfg['groups']:
        for rel in g['files']:
            src = original(cfg['base'], rel)
            out = tone(src, g['sat'], g['val'], g.get('tint'))
            dst = REPO / UI / rel
            if dry:
                print('会改', rel, g['name'])
                continue
            if rel.endswith('.jpg'):
                out.convert('RGB').save(dst, quality=82, optimize=True)
            else:
                out.save(dst)
            n += 1
    print(f'ok {n} 张（原图来自 {cfg["base"]}）')


if __name__ == '__main__':
    main()
