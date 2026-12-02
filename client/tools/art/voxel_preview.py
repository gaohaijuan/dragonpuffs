#!/usr/bin/env python3
"""体素雕像预览（docs/01 第 2.5 节验收用）：每个造型一行四张——正面、侧面（右）、背面、斜 45° 俯视的立体图。
输入是 tools/level/voxel/pixel_dump.ts 导出的 JSON（{名字: {size, layers}}）。
用法：python3 client/tools/art/voxel_preview.py <模型.json> <预览.png>
"""
import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw

CLIENT = Path(__file__).resolve().parent.parent.parent
CHARS = '0123456789ab'


def palette():
    t = json.loads((CLIENT / 'assets/resources/config/theme.json').read_text(encoding='utf-8'))
    return [tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) for h in t['pieces']]


def shade(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c)


def voxels(m):
    sx, sy, sz = m['size']
    out = {}
    for y, rows in enumerate(m['layers']):
        for z, r in enumerate(rows):
            for x, ch in enumerate(r):
                if ch != '.':
                    out[(x, y, z)] = ch
    return out, sx, sy, sz


def ortho(vox, sx, sy, sz, pal, view, cell):
    """正交投影：front 从 +z 看、back 从 -z 看、side 从 +x 看"""
    if view == 'side':
        w, h = sz, sy
    else:
        w, h = sx, sy
    img = Image.new('RGB', (cell, cell), (60, 44, 120))
    k = max(1, int((cell - 10) / max(w, h)))
    ox = (cell - w * k) // 2
    oy = (cell - h * k) // 2
    best = {}
    for (x, y, z), ch in vox.items():
        if view == 'front':
            u, d = x, z
        elif view == 'back':
            u, d = sx - 1 - x, -z
        else:
            u, d = sz - 1 - z, x
        key = (u, y)
        if key not in best or d > best[key][0]:
            best[key] = (d, ch)
    dr = ImageDraw.Draw(img)
    for (u, y), (_, ch) in best.items():
        x0 = ox + u * k
        y0 = oy + (h - 1 - y) * k
        dr.rectangle([x0, y0, x0 + k - 1, y0 + k - 1], fill=pal[CHARS.index(ch)])
    return img


def iso(vox, sx, sy, sz, pal, cell, yaw=35):
    """斜着俯视（左上来光）：按离相机由远到近画每个方块露出来的三个面"""
    a = math.radians(yaw)
    ca, sa = math.cos(a), math.sin(a)
    pitch = math.radians(28)
    cp, sp = math.cos(pitch), math.sin(pitch)
    cx, cy, cz = sx / 2, sy / 2, sz / 2

    def proj(x, y, z):
        x, y, z = x - cx, y - cy, z - cz
        rx = x * ca + z * sa
        rz = -x * sa + z * ca
        ry = y * cp - rz * sp
        depth = y * sp + rz * cp
        return rx, ry, depth

    span = max(sx, sy, sz) * 1.5
    k = (cell - 10) / span
    img = Image.new('RGB', (cell, cell), (60, 44, 120))
    dr = ImageDraw.Draw(img)
    faces = []
    dirs = {
        'top': ((0, 1, 0), [(0, 1, 0), (1, 1, 0), (1, 1, 1), (0, 1, 1)], 1.08),
        'front': ((0, 0, 1), [(0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)], 0.9),
        'right': ((1, 0, 0), [(1, 0, 0), (1, 0, 1), (1, 1, 1), (1, 1, 0)], 0.72),
        'left': ((-1, 0, 0), [(0, 0, 0), (0, 0, 1), (0, 1, 1), (0, 1, 0)], 0.8),
    }
    # 看得见的面：法线朝相机（front、top，再按 yaw 是 right 或 left）
    side = 'left' if yaw > 0 else 'right'
    for (x, y, z), ch in vox.items():
        for name in ('top', 'front', side):
            (nx, ny, nz), quad, kk = dirs[name]
            if (x + nx, y + ny, z + nz) in vox:
                continue
            pts = [proj(x + qx, y + qy, z + qz) for qx, qy, qz in quad]
            d = sum(p[2] for p in pts) / 4
            faces.append((d, [(cell / 2 + p[0] * k, cell / 2 - p[1] * k) for p in pts], shade(pal[CHARS.index(ch)], kk)))
    faces.sort(key=lambda f: f[0])
    for _, pts, col in faces:
        dr.polygon(pts, fill=col, outline=shade(col, 0.82))
    return img


def main():
    src, dst = Path(sys.argv[1]), Path(sys.argv[2])
    models = json.loads(src.read_text())
    pal = palette()
    cell = 220
    sheet = Image.new('RGB', (cell * 4 + 180, cell * len(models)), (40, 30, 90))
    dr = ImageDraw.Draw(sheet)
    for i, (name, m) in enumerate(models.items()):
        vox, sx, sy, sz = voxels(m)
        for j, v in enumerate(('front', 'side', 'back')):
            sheet.paste(ortho(vox, sx, sy, sz, pal, v, cell), (j * cell, i * cell))
        sheet.paste(iso(vox, sx, sy, sz, pal, cell), (3 * cell, i * cell))
        dr.text((4 * cell + 8, i * cell + 10), f'{name}\n{sx}x{sy}x{sz}\n{len(vox)} blocks\nhidden {m.get("hidden", 0):.0%}', fill=(255, 255, 255))
    sheet.save(dst)
    print(f'✓ {len(models)} 个 → {dst}')


if __name__ == '__main__':
    main()
