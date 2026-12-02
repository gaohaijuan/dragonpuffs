"""Play 商店截图：游戏里截的真实画面 + 上方一条大标题（2026-12-02 起取代整张插画的竖图）。

为什么：Play 发布前检查报「屏幕截图展示的是营销插图或图形，而非应用内体验」（商品详情元数据政策），
整张插画的竖图只留作置顶大图和 App Store 宣传素材；Play 的手机截图必须是游戏里的真实画面，可以加标题。

画面：win-orca 上的调试网页包（静音最小化 Edge，CDP 9335），540x960 @2x 截成 1080x1920，
  放 store/shots/<语言>_<1..5>.png（不进仓库）。五张分别是：
  1 第 12 关小龙在喷（Hatch a dragon）  2 第 20 关城堡（Match the colors）  3 第 25 关转过的雕像（Turn the statue）
  4 选关页（Explore 100+ levels）  5 主页上的签到弹窗（Claim your daily gift）
标题：art/prompts/store_headlines.json（12 种语言，| 处换行）。字体用游戏自己的：LXGW 975 圆体；日语 M PLUS Rounded，韩语 Resource Han Rounded。
输出：store/images/google_play/<语言>/<1..5>.jpg（1080x1920，JPEG 92）。
用法：python tools/store/compose_shots.py [语言…]
"""
import json, math, os, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
UI = os.path.join(REPO, 'client/assets/resources/ui') + '/'
SHOTS = os.path.join(REPO, 'store/shots')
OUT = os.path.join(REPO, 'store/images/google_play')
FONTS = os.path.join(REPO, 'art/raw/fonts')
LANGS = ['en', 'zh_CN', 'zh_TW', 'ja', 'ko', 'de', 'fr', 'es', 'pt', 'it', 'ru', 'tr']
FONT = {'ja': 'MPLUSRounded1c-Bold.ttf', 'ko': 'ResourceHanRoundedKR-Bold.ttf'}
DEFAULT_FONT = 'LXGW975YuanSC-700W.ttf'
W, H = 1080, 1920
CARD_TOP, CARD_BOTTOM = 330, 1860
INK = (58, 20, 110)
# 繁中和简中只差几个字时，Play 会把两张几乎一样的截图当成同一张（后存的那种语言把另一种的挤掉；2026-12-03 实测第 1、3 张丢了）。
# 繁中这两张标题换说法、画面裁近一点，和简中拉开
CROP = {('zh_TW', 1): (0, 0, 1080, 1560), ('zh_TW', 3): (0, 0, 1080, 1560)}


def load(p):
    return Image.open(p).convert('RGBA')


def background():
    bg = load(UI + 'bg/home.jpg')
    s = max(W / bg.width, H / bg.height)
    bg = bg.resize((math.ceil(bg.width * s), math.ceil(bg.height * s)), Image.LANCZOS)
    bg = bg.crop(((bg.width - W) // 2, 0, (bg.width - W) // 2 + W, H)).filter(ImageFilter.GaussianBlur(18))
    bg.alpha_composite(Image.new('RGBA', (W, H), (40, 10, 90, 60)))
    glow = load(UI + 'kit/fx_glow.png').resize((1000, 640), Image.LANCZOS)
    glow.putalpha(glow.getchannel('A').point(lambda a: int(a * 0.55)))
    bg.alpha_composite(glow, ((W - 1000) // 2, -120))
    return bg


def rounded(size, r):
    m = Image.new('L', size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), r, fill=255)
    return m


def card(canvas, shot, crop=None):
    sh = load(shot)
    if crop:
        sh = sh.crop(crop)
    s = min((CARD_BOTTOM - CARD_TOP) / sh.height, (W - 2 * 40) / sh.width)
    sh = sh.resize((round(sh.width * s), round(sh.height * s)), Image.LANCZOS)
    cw, chh = sh.size
    cx, b, r = (W - cw) // 2, 12, 48
    shadow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle((cx - b, CARD_TOP - b + 16, cx + cw + b, CARD_TOP + chh + b + 16), r + b, fill=(20, 0, 50, 140))
    canvas.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(18)))
    frame = Image.new('RGBA', (cw + 2 * b, chh + 2 * b), (255, 246, 228, 255))
    canvas.paste(frame, (cx - b, CARD_TOP - b), rounded(frame.size, r + b))
    canvas.paste(sh, (cx, CARD_TOP), rounded(sh.size, r))
    return cw * chh / (W * H)


def fit(lines, path, max_w, size):
    while size > 56:
        f = ImageFont.truetype(path, size)
        if all(f.getlength(l) <= max_w for l in lines):
            return f
        size -= 4
    return ImageFont.truetype(path, size)


def check_glyphs(lines, path):
    from fontTools.ttLib import TTFont
    cmap = TTFont(path).getBestCmap()
    miss = sorted({ch for l in lines for ch in l if ord(ch) not in cmap and ch not in '  '})
    if miss:
        raise SystemExit(f'{os.path.basename(path)} 缺字: {"".join(miss)}')


def headline(canvas, lines, path):
    lines = [l.replace(' ', ' ') for l in lines]
    check_glyphs(lines, path)
    f = fit(lines, path, 940, 128)
    asc, desc = f.getmetrics()
    lh = int((asc + desc) * 0.96)
    # 按字形实际外框居中（各字体的上下留白差很多，韩文字体的字会冒出 anchor 上方）
    y0 = min(f.getbbox(l, anchor='mt')[1] for l in lines[:1])
    y1 = max(f.getbbox(l, anchor='mt')[3] for l in lines[-1:]) + lh * (len(lines) - 1)
    top = 40 + (CARD_TOP - 40 - 34 - (y1 - y0)) // 2 - y0
    stroke = max(10, f.size // 9)
    edge = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(edge)
    for i, l in enumerate(lines):
        d.text((W / 2, top + i * lh), l, font=f, anchor='mt', fill=INK, stroke_width=stroke, stroke_fill=INK)
    sh = Image.new('RGBA', (W, H), (20, 0, 40, 0))
    sh.putalpha(edge.getchannel('A').point(lambda a: int(a * 0.5)))
    canvas.alpha_composite(ImageChops.offset(sh, 0, 10).filter(ImageFilter.GaussianBlur(8)))
    canvas.alpha_composite(edge)
    face = Image.new('L', (W, H), 0)
    fd = ImageDraw.Draw(face)
    for i, l in enumerate(lines):
        fd.text((W / 2, top + i * lh), l, font=f, anchor='mt', fill=255)
    grad = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grad)
    for i in range(len(lines)):
        y0 = top + i * lh
        for y in range(y0, y0 + lh):
            t = (y - y0) / lh
            gd.line((0, y, W, y), fill=(255, int(250 - 25 * t), int(225 - 150 * t), 255))
    col = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    col.paste(grad, (0, 0), face)
    canvas.alpha_composite(col)
    return f.size


def main(langs):
    titles = json.load(open(os.path.join(REPO, 'art/prompts/store_headlines.json'), encoding='utf-8'))
    bg = background()
    for lang in langs:
        out = os.path.join(OUT, lang)
        os.makedirs(out, exist_ok=True)
        font = os.path.join(FONTS, FONT.get(lang, DEFAULT_FONT))
        for i, t in enumerate(titles[lang], 1):
            c = bg.copy()
            area = card(c, os.path.join(SHOTS, f'{lang}_{i}.png'), CROP.get((lang, i)))
            size = headline(c, t.split('|'), font)
            p = os.path.join(out, f'{i}.jpg')
            c.convert('RGB').save(p, quality=92, optimize=True)
            print(p, f'画面 {area:.0%}', f'字号 {size}')


if __name__ == '__main__':
    main(sys.argv[1:] or LANGS)
