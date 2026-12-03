"""清色道具的临时图标（docs/01 1.6）：Codex 出正式图之前用现成的小龙图拼一张，和点名、加栖位的图标同尺寸。
和点名、洗牌同样的贴纸样式：亮紫色大泡泡里装着同一种颜色的小方块，同色小龙（vx_unit_3）在左下吹泡泡，白色粗描边。
用法：uv run -q --with pillow --with numpy python3 client/tools/art/clear_icon.py
输出 client/assets/resources/ui/a/icon_skill_clear.png（之后跑 ./run.sh art-compress）
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2] / 'assets/resources/ui'
N = 512  # 和 icon_skill_pick 一样大（不一样时按它缩放）
ref = Image.open(ROOT / 'a/icon_skill_pick.png')
N = ref.width * 3  # 先画三倍大再缩小，边缘干净


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def main() -> None:
    # 和点名、洗牌图标同一种「贴纸」：透明底、白色粗描边、亮紫色圆泡泡（顶上高光）
    im = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    cx, cy, r = N * 0.56, N * 0.44, N * 0.4
    sh = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse([cx - r - N * 0.04, cy - r - N * 0.02, cx + r + N * 0.04, cy + r + N * 0.07], fill=(30, 10, 60, 120))
    im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(N // 50)))
    g = ImageDraw.Draw(im)
    g.ellipse([cx - r - N * 0.035, cy - r - N * 0.035, cx + r + N * 0.035, cy + r + N * 0.035], fill=(255, 255, 255, 255))
    yy, xx = np.mgrid[0:N, 0:N]
    d = np.clip(np.sqrt((xx - cx + r * 0.3) ** 2 + (yy - cy + r * 0.35) ** 2) / (r * 1.6), 0, 1)[..., None]
    c0 = np.array([214, 150, 255]); c1 = np.array([118, 46, 200])
    col = (c0 * (1 - d) + c1 * d).astype(np.uint8)
    mask = ((xx - cx) ** 2 + (yy - cy) ** 2 <= r * r).astype(np.uint8) * 255
    im.alpha_composite(Image.fromarray(np.dstack([col, mask]), 'RGBA'))
    layer = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    g = ImageDraw.Draw(layer)
    # 泡泡里的同色方块（绿色，和小龙同色；亮面、暗面、高光）
    cube = N * 0.1
    for ox, oy in [(-0.12, -0.1), (0.05, -0.17), (0.14, -0.02), (-0.02, 0.02), (0.2, 0.13), (0.06, 0.15)]:
        x0, y0 = cx + ox * N - cube / 2, cy + oy * N - cube / 2
        g.rounded_rectangle([x0, y0 + cube * 0.2, x0 + cube, y0 + cube * 1.2], radius=cube * 0.22, fill=(28, 120, 40, 255))
        g.rounded_rectangle([x0, y0, x0 + cube, y0 + cube], radius=cube * 0.22, fill=(84, 214, 70, 255))
        g.rounded_rectangle([x0 + cube * 0.16, y0 + cube * 0.14, x0 + cube * 0.52, y0 + cube * 0.38], radius=cube * 0.1, fill=(200, 255, 180, 255))
    # 高光
    g.ellipse([cx - r * 0.7, cy - r * 0.82, cx - r * 0.2, cy - r * 0.5], fill=(255, 255, 255, 190))
    g.ellipse([cx + r * 0.45, cy + r * 0.45, cx + r * 0.62, cy + r * 0.62], fill=(255, 255, 255, 110))
    im.alpha_composite(layer)

    # 小泡泡串：从龙嘴连到大泡泡
    g2 = ImageDraw.Draw(im)
    for t, rr in [(0.0, 0.022), (0.33, 0.03), (0.66, 0.038)]:
        x = N * (0.33 + 0.06 * t); y = N * (0.66 - 0.08 * t)
        g2.ellipse([x - rr * N, y - rr * N, x + rr * N, y + rr * N], fill=(255, 255, 255, 120), outline=(255, 255, 255, 230), width=max(2, N // 200))

    # 小龙：左下（绿色那只，和方块同色）
    dragon = Image.open(ROOT / 'game/vx_unit_3.png').convert('RGBA')
    s = int(N * 0.58)
    dragon = dragon.resize((s, s), Image.LANCZOS)
    # 白色描边：龙的轮廓往外扩一圈白（贴纸的边）
    a = np.array(dragon)[..., 3]
    edge = Image.fromarray(a).filter(ImageFilter.MaxFilter(2 * (N // 60) + 1))
    white = Image.new('RGBA', (s, s), (255, 255, 255, 255)); white.putalpha(edge)
    pos = (int(-N * 0.03), int(N * 0.44))
    im.alpha_composite(white, pos)
    im.alpha_composite(dragon, pos)

    # 闪光
    def star(x, y, k):
        pts = []
        for j in range(8):
            a = j * np.pi / 4
            rr = k if j % 2 == 0 else k * 0.25
            pts.append((x + rr * np.cos(a), y + rr * np.sin(a)))
        g2.polygon(pts, fill=(255, 255, 255, 235))
    star(N * 0.14, N * 0.2, N * 0.06); star(N * 0.93, N * 0.86, N * 0.045)
    im.resize((ref.width, ref.height), Image.LANCZOS).save(ROOT / "a/icon_skill_clear.png")
    print('ok', N)


main()
