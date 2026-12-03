#!/usr/bin/env python3
"""Build 12-colour voxel face textures, two padded atlases and the review sheets.

Run from any directory with Python 3, Pillow >= 10.1 and NumPy:
    python art/tools/gem_blocks.py

Each source rectangle is a measured straight side of an image-generated tile, excluding
the magenta gutter. Numbering runs left to right, top row first. The active pair is
plain 1 + inset 1; the alternate uses plain 5 + inset 5.
"""
from pathlib import Path
import random

import numpy as np
from PIL import Image, ImageColor, ImageDraw, ImageFilter, ImageFont

DEST = Path(__file__).resolve().parents[1] / 'raw' / 'blocks_gem'
NAMES = ('red', 'blue', 'yellow', 'green', 'purple', 'orange',
         'pink', 'cyan', 'cream', 'navy', 'brown', 'lime')
KINDS = ('face', 'top', 'gem', 'gemtop')
# (left, top, right exclusive, bottom exclusive)
CROPS = {
    ('face', 1): (69, 52, 491, 471),
    ('face', 5): (557, 544, 979, 962),
    ('gem', 1):  (83, 70, 468, 452),
    ('gem', 5):  (575, 566, 961, 949),
}


def registered_master(sheet, rect, inset):
    """Register opposite edges to equal widths, preserving the painted interior."""
    cut = np.asarray(sheet.crop(rect), dtype=np.float32)
    height, width = cut.shape[:2]
    red, green, blue = cut.transpose(2, 0, 1)
    chroma = (red > 165) & (green < 85) & (blue > 145) & (abs(red - blue) < 85)
    # Only exposed gutter in the corner can become the dark corner of this full-bleed UV.
    yy, xx = np.indices((height, width))
    corner = (np.minimum(xx, width - 1 - xx) < width * 0.09) & (np.minimum(yy, height - 1 - yy) < height * 0.09)
    seam_color = np.median(cut[2:5, width // 3:2 * width // 3], axis=(0, 1)) * 0.80
    cut[corner & chroma] = seam_color
    texture = Image.fromarray(np.uint8(cut))
    # These landmarks come from the painted rim at the midpoint of each side.
    # Register the original master at its painted bounds before applying the small-size
    # material profile. In particular, retain the exact positions of the ruby cuts.
    source = (0.0015, 0.028, 0.07) if inset else (0.002, 0.013, 0.070)
    destination = (0.0, 4/128, 10/128)
    stops = (*destination, *(1 - v for v in reversed(destination)))
    mapped = (*source, *(1 - v for v in reversed(source)))
    # Four interior boundaries define a 5x5 piecewise affine warp. Its middle square
    # is linear; opposite margins receive exactly the same registration.
    side = 512
    divisions = [round(v * side) for v in stops]
    mesh = []
    for j, (y0, y1) in enumerate(zip(divisions, divisions[1:])):
        for i, (x0, x1) in enumerate(zip(divisions, divisions[1:])):
            sx0, sx1 = width * mapped[i], width * mapped[i + 1]
            sy0, sy1 = height * mapped[j], height * mapped[j + 1]
            quad = (sx0, sy0, sx0, sy1, sx1, sy1, sx1, sy0)
            mesh.append(((x0, y0, x1, y1), quad))
    warped = texture.transform((side, side), Image.Transform.MESH, mesh, Image.Resampling.BICUBIC)
    return warped.resize((128, 128), Image.Resampling.LANCZOS)


# Five stops: hairline seam, shaded bevel, face body, transmitted light, specular glint.
# The following reference readings are median RGB on 3x3 pixels of ref_home_chest_zoom.png.
# Purple (434,454), (461,488), (446,511), (337,486); gold (632,375), (703,398), (652,382);
# cyan (370,373), (392,347), (330,261); ruby (702,660), (680,626), (658,581), (664,590).
# Golden body and seam have been moved toward yellow to distinguish them from orange at 24px.
GEM_COLOR_RAMPS = {
    'red':    ('#760918', '#b40817', '#f52032', '#ff6577', '#fff5eb'),
    'blue':   ('#142e73', '#214ec5', '#287ef6', '#48bdff', '#e4f8ff'),
    'yellow': ('#b04e08', '#ff9612', '#ffb60a', '#ffc820', '#fff3a0'),
    'green':  ('#075346', '#087b48', '#23af50', '#5dd95a', '#e4fbb1'),
    'purple': ('#3a1478', '#5a05b8', '#8408f2', '#b63dff', '#ffe3ff'),
    'orange': ('#963416', '#d0440c', '#ff8516', '#ffb932', '#fff0b9'),
    'pink':   ('#ad4885', '#d966a2', '#ff9bc6', '#ffb9d1', '#fff2e7'),
    'cyan':   ('#065f85', '#008fab', '#00ccdb', '#42f6f0', '#edfff8'),
    'cream':  ('#ac8b9d', '#ccb3ba', '#f7efdf', '#fff5dd', '#fffdf1'),
    'navy':   ('#151831', '#20243b', '#2e314b', '#484a70', '#aaa8df'),
    'brown':  ('#45233b', '#603044', '#804426', '#ae7338', '#f6d18d'),
    'lime':   ('#3f7328', '#71a124', '#a6da35', '#d2ed57', '#f4fcc0'),
}

GEM_GAME_COLORS = {
    'red':'#e62739', 'blue':'#2e86f5', 'yellow':'#ffd62b', 'green':'#22b14c',
    'purple':'#8a3fe6', 'orange':'#ff8a1c', 'pink':'#ff9cc6', 'cyan':'#25c9d6',
    'cream':'#f7f2e8', 'navy':'#2d3048', 'brown':'#7d4526', 'lime':'#a6d934',
}


# Dimensions are fractions of one unpadded material face. At 28px the shared seam
# is 2.8px, the lit bevel 2.8px, and the shaded bevel 2.4px.
SEAM = .05
CORNER_RADIUS = .12
LIT_BEVEL = .10
SHADED_BEVEL = .085
# 2026-12-03 实机对比：.37 顶面发白（金色顶成了奶白）；首页宝箱的顶面只比正面亮一点、饱和度不掉（金顶 #FCB814、紫顶 #E96FFD）
TOP_WHITE = .13


def smoothstep(lo, hi, x):
    t = np.clip((x - lo) / (hi - lo), 0., 1.)
    return t * t * (3 - 2 * t)


def relief_geometry(shape):
    """Signed distance inside the rounded face and outward normal to its curved lip."""
    rows, cols = shape
    y, x = np.indices(shape, dtype=np.float64)
    u, v = (x + .5) / cols, (y + .5) / rows
    qx = np.abs(u - .5) - (.5 - SEAM - CORNER_RADIUS)
    qy = np.abs(v - .5) - (.5 - SEAM - CORNER_RADIUS)
    ax, ay = np.maximum(qx, 0), np.maximum(qy, 0)
    length = np.hypot(ax, ay)
    depth = CORNER_RADIUS - length - np.minimum(np.maximum(qx, qy), 0)
    nx = np.where(length > 0, ax / np.maximum(length, 1e-9), qx >= qy) * np.sign(u - .5)
    ny = np.where(length > 0, ay / np.maximum(length, 1e-9), qy > qx) * np.sign(v - .5)
    light = -.60*nx - .80*ny
    return u, v, depth, light


def cushion_tone(luma, tone, geometry, name):
    """Retain the painted transmission. Broaden the rolled lip and the upper shoulder."""
    u, v, depth, light = geometry
    lo, center, hi = np.percentile(luma[19:-19, 19:-19], [12, 50, 92])
    transmission = np.clip((luma - center) / max(hi - lo, .015), -.45, 1)
    strength = {'purple': .11, 'cyan': .07, 'yellow': .065, 'navy': .13}.get(name, .095)
    shoulder = np.exp(-.5*((v-.21)/.15)**2) * (1-.33*u)
    # A broad raised shoulder fades towards the centre. A slight right falloff
    # lets the body turn towards the bevel without leaving a flat keycap face.
    side_roll = smoothstep(.58, .95, u) * (.045 + .030*v)
    body = .48 + .68*(tone-.50) + strength*transmission + .205*shoulder - side_roll
    # Opposing highlights and shadows meet continuously around a rounded corner.
    lit = smoothstep(-.54, .62, light)
    width = SHADED_BEVEL + (LIT_BEVEL-SHADED_BEVEL)*lit
    box = 1 - smoothstep(width*.62, width+.018, depth)
    along = np.where(light > 0, .54*u + .46*v, 0)
    roll = np.exp(-.5*((depth-.036)/.031)**2)
    crest = .835 + .145*roll - .13*along + .045*np.maximum(light, 0)
    shade = .22 + .11*(np.clip(depth, 0, SHADED_BEVEL)/SHADED_BEVEL)
    edge = shade + (crest-shade)*lit
    # A rounded bevel first rises from the seam, then rolls into the body.
    rise = smoothstep(-.007, .019, depth)
    tone = body*(1-box) + (.38 + (edge-.38)*rise)*box
    glint = np.exp(-.5*(((u-.106)/.027)**2 + ((v-.106)/.027)**2))
    return tone + (1-tone)*glint


def color_seam(rgb, ramp, depth, inset):
    # The narrow straight seam and the deeper four-way junction share the local hue.
    junction = 1-smoothstep(-.087, -.046, depth)
    slope = .32*smoothstep(-SEAM, .002, depth)[..., None]
    edge_color = (ramp[0] + slope*(ramp[1]-ramp[0])) * (1 - .35*junction[..., None])
    blend = smoothstep(-.003, .006 if inset else .009, depth)[..., None]
    return edge_color + (rgb-edge_color)*blend


def lighten_top(rgb, geometry, name, tone, inset):
    """Mix neutral white in a gamma-2 working space, then apply the bevel lighting."""
    u, v, depth, illumination = geometry
    # The exposed surface receives 35-39% white. The recessed grout remains
    # coloured and the shoulder catches more skylight than the lower half.
    white = TOP_WHITE + .02*np.cos(np.pi*v)
    white = (.018 + (white-.018)*smoothstep(-.002, .026, depth))[..., None]
    srgb = np.clip(rgb / 255., 0., 1.)
    lifted = np.sqrt(srgb**2*(1-white) + white)
    dark, light = lifted.min(axis=2, keepdims=True), lifted.max(axis=2, keepdims=True)
    cmin = srgb.min(axis=2, keepdims=True)
    chroma = (srgb-cmin) / np.maximum(srgb.max(axis=2, keepdims=True)-cmin, 1e-8)
    if name == 'purple':
        # Ground the lid in the gameplay violet, including over the warmer painted stripe.
        violet = np.array(ImageColor.getrgb(GEM_GAME_COLORS[name]), dtype=float)
        violet = (violet - violet.min()) / (violet.max() - violet.min())
        grip = .94*smoothstep(.01, .06, depth)[..., None]
        chroma = chroma*(1-grip) + violet*grip
    rgb = 255 * (dark + chroma*(light-dark))
    if not inset:
        # A neutral mix alone compresses the top surface's contrast. Apply directional
        # bevel light after the white pigment so its sidewalls and glint stay readable.
        bevel = 1-smoothstep(SHADED_BEVEL*.62, SHADED_BEVEL+.032, depth)
        visible = smoothstep(.0, .018, depth)
        shadow = bevel * visible * (1-smoothstep(-.65, .25, illumination))
        # Roll the broad inner shoulder into the field; this soft reflection is
        # separate from the narrow upper/left crest at native phone size.
        inner = smoothstep(.062, .13, depth)
        reflected = np.exp(-.5*((v-.217)/.100)**2) * (1-.48*u) * inner
        receding = smoothstep(.31, .87, u*.36+v*.64) * inner
        rgb *= (1-.145*shadow-.067*receding)[..., None]
        rgb += (255-rgb)*(.32*reflected[..., None])
        highlight = smoothstep(.80, 1., tone)**1.45
        rgb += (255-rgb)*(.69*highlight[..., None])
    if name == 'purple':
        # The lavender lid pigment reaches full blue at the table. Preserve its hue
        # through the final exposure adjustment, including the lighter inset variant.
        rgb += (1.6 + 8.7*chroma) * smoothstep(.055, .13, depth)[..., None]
    return np.clip(rgb, 0, 255)


def render_tile(master, name, kind):
    """Re-light a registered 128px AI master with the material's hue-dependent five-stop ramp."""
    inset = kind in ('gem', 'gemtop')
    upward = kind in ('top', 'gemtop')
    pixels = np.asarray(master.convert('RGB'), dtype=np.float32) / 255.0
    # Purple/pink light and rich red both plateau in HSV value; luma retains the
    # painted facets and pink transmission even where the dominant channel is clipped.
    luma = pixels @ np.array([0.253, 0.613, 0.134], dtype=np.float32)
    # Use the true bright glint, not the broad bright bevel, for the whitest stop.
    # The middle is registered from the usable face, independent of the AI sheet's exposure.
    low, high = np.percentile(luma, [0.8, 99.7])
    mid = np.clip(np.median(luma[12:-12, 12:-12]), low + 0.01, high - 0.01)
    mid_tone = 0.55 if inset else 0.53
    tone = np.interp(luma, [low, mid, high], [0.0, mid_tone, 1.0])
    geometry = relief_geometry(luma.shape)
    depth = geometry[2]
    if not inset:
        tone = cushion_tone(luma, tone, geometry, name)
    else:
        # Expand the red upper facet while preserving the glint from the AI master.
        tone += .10 * np.clip((tone-.54)/.18, 0, 1) * np.clip((1-tone)/.16, 0, 1)
        # Locate the painted table by its falling upper-edge luminance. A softened
        # catchlight follows that cut: the inset reads as polished when reduced to 24px.
        y, x = np.indices(luma.shape)
        middle_column = luma[:, 48:80].mean(axis=1)
        ridge_y = 28 + np.argmax(-np.diff(middle_column)[28:48])
        middle_row = luma[55:73].mean(axis=0)
        ridge_x = 26 + np.argmax(np.abs(np.diff(middle_row))[26:48])
        along = np.clip((x-ridge_x+4)/5, 0, 1) * np.clip((128-ridge_x-x+3)/5, 0, 1)
        ridge = np.exp(-.5*((y-ridge_y+.7)/1.55)**2) * along
        tone += ridge * (.96-tone).clip(0) * (.79-.28*x/127)
    ramp = np.asarray([ImageColor.getrgb(c) for c in GEM_COLOR_RAMPS[name]], dtype=np.float32)
    if inset:
        # The body keeps its colour identity, while the recess and lower cuts gain depth.
        ramp[1] = ramp[1] * 0.78 + ramp[0] * 0.22
    stops = [0.0, 0.21, 0.50, 0.77, 1.0]
    rgb = np.stack([np.interp(tone, stops, channel) for channel in ramp.T], axis=-1)
    if name == 'yellow' and not inset:
        # Warm transmission below the middle of the gold face.
        v = geometry[1]
        lower = smoothstep(.46, .82, v) * smoothstep(.05, .13, depth)
        rgb += (ramp[1] - rgb) * (.22*lower[..., None])
    if not inset:
        u, v = geometry[:2]
        shoulder = np.exp(-.5*((v-.214)/.086)**2) * (.98-.53*u)
        shoulder *= smoothstep(.073, .13, depth)
        rgb += (ramp[4]-rgb)*(.12*shoulder[..., None])
    # Keep the original normalisation of the inset faceting, then change only its seam.
    # Only intervene outside the game palette's +/-8% V tolerance; preserve highlights.
    game_v = max(ImageColor.getrgb(GEM_GAME_COLORS[name])) / 255.0
    value = np.max(rgb.mean(axis=(0, 1))) / 255.0
    target = np.clip(value, game_v - 0.074, game_v + 0.074)
    if abs(value - target) > 0.0001:
        # Scale HSV value without moving any pixel's hue or saturation. A gamma
        # lift recovers V in bright saturated colours without clipping the bevels.
        peak = np.maximum(rgb.max(axis=-1, keepdims=True), 0.01) / 255.0
        lo, hi = 0.35, 2.5
        for _ in range(12):
            gamma = (lo + hi) * 0.5
            trial = rgb * peak ** (gamma - 1)
            if np.max(trial.mean(axis=(0, 1))) / 255.0 > target:
                lo = gamma
            else:
                hi = gamma
        rgb *= peak ** ((lo + hi) * 0.5 - 1)
    tile = Image.fromarray(np.uint8(np.clip(rgb + 0.5, 0, 255)))
    if inset:
        tile = tile.filter(ImageFilter.GaussianBlur(.65))
    rgb = color_seam(np.asarray(tile, dtype=float), ramp, depth, inset)
    if not inset:
        # The small specular patch is reflected white, even on dark or gold pigment.
        glint = np.exp(-.5*(((geometry[0]-.103)/.025)**2+((geometry[1]-.103)/.025)**2))
        rgb += (255-rgb) * (.85*glint[..., None])
    if upward:
        rgb = lighten_top(rgb, geometry, name, tone, inset)
    # 2026-12-03 实机对比后关掉：这一步把黄色整格的平均色相硬拉到 44°，边上是橙的，中间就被补成柠檬黄（实测中心 50°）；
    # 首页宝箱的金色整体 41°，现在直接由色带定（中心约 43°）
    if name == 'yellow' and False:
        # Adjust the midtones that set perceived gold hue; keep the seam and cream glint.
        weight = smoothstep(.006, .055, depth) * (1-smoothstep(.86, .98, tone))
        if upward:
            # On the lid, spread colour compensation into the sidewalls as well.
            # Concentrating it on the pale table alone makes the gold read lemon.
            weight = (.14+.86*smoothstep(-.040, .06, depth)) * (1-.8*smoothstep(.86, .98, tone))
        elif not inset:
            # Keep the orange-gold of the lower roll and right bevel.
            weight *= .12 + .88*smoothstep(.28, .55, tone)*(1-.73*smoothstep(.56,.89,geometry[1]))
        r, g, b = rgb.mean(axis=(0, 1))
        weighted_chroma = np.mean(weight*(rgb[..., 0]-rgb[..., 2]))
        if weighted_chroma > 0:
            correction = ((44/60)*(r-b) - (g-b)) / weighted_chroma
            rgb[..., 1] += correction * weight * (rgb[..., 0]-rgb[..., 2])
    return Image.fromarray(np.uint8(np.clip(rgb + .5, 0, 255)))


_REVIEW_BG = '#1B2A5C'
_REVIEW_TEXT = '#F3F5FF'
_REVIEW_CAPTION = '#BECCEF'
_REVIEW_COLORS = (
    'Red', 'Blue', 'Yellow', 'Green', 'Purple', 'Orange',
    'Pink', 'Cyan', 'Cream', 'Navy', 'Brown', 'Lime',
)


def write_atlas(tiles, path):
    """Store four 12-color families with 8 px of nearest-edge extrusion per cell."""
    atlas = Image.new('RGB', (1024, 1024))
    for group, kind in enumerate(('face', 'top', 'gem', 'gemtop')):
        for index in range(16):
            color = index if index < 12 else 0
            face = tiles[kind, color].resize((112, 112), Image.Resampling.LANCZOS)
            padded = np.pad(np.asarray(face.convert('RGB')), ((8, 8), (8, 8), (0, 0)), mode='edge')
            atlas.paste(Image.fromarray(padded), ((index % 8) * 128, (2 * group + index // 8) * 128))
    atlas.save(path)


def _review_label(draw, xy, text, size=16, color=_REVIEW_CAPTION):
    draw.text(xy, text, font=ImageFont.load_default(size=size), fill=color)


def _check_tiling(tiles):
    sizes = (24, 40, 64)
    gap, margin, column_gap = 13, 22, 32
    row_h = 302
    group_w = sum(4 * size for size in sizes) + 2 * gap
    board = Image.new('RGB', (2 * margin + 2 * group_w + column_gap,
                              18 + 6 * row_h), _REVIEW_BG)
    draw = ImageDraw.Draw(board)
    for i, name in enumerate(_REVIEW_COLORS):
        x = margin + (i % 2) * (group_w + column_gap)
        y = 12 + (i // 2) * row_h
        _review_label(draw, (x, y), f'{i:02d}  {name}', 17, _REVIEW_TEXT)
        # Use identical gem positions at all three sizes to isolate scale differences.
        settings = set(random.Random(948 + i).sample(range(16), 2))
        for size in sizes:
            face = tiles['face', i].resize((size, size), Image.Resampling.LANCZOS)
            gem = tiles['gem', i].resize((size, size), Image.Resampling.LANCZOS)
            top = y + 26 + (4 * 64 - 4 * size) // 2
            for index in range(16):
                tile = gem if index in settings else face
                board.paste(tile, (x + index % 4 * size, top + index // 4 * size))
            _review_label(draw, (x, top + 4 * size + 3), f'{size} px', 12)
            x += 4 * size + gap
    return board


def _check_chest(tiles, reference_path):
    cell = 40
    front = Image.new('RGB', (13 * cell, 9 * cell))
    red_insets = {(2, 2), (6, 4), (8, 6)}
    materials = {key: tiles[key].resize((cell, cell), Image.Resampling.LANCZOS)
                 for key in (('face', 4), ('face', 2), ('face', 7), ('gem', 0))}
    for y in range(9):
        for x in range(13):
            key = ('face', 4)
            if x in (2, 3, 7, 8) or y == 4:
                key = ('face', 2)
            if x in (0, 1, 11, 12) and y in (0, 1, 7, 8):
                key = ('face', 7)
            if (x, y) in red_insets:
                key = ('gem', 0)
            front.paste(materials[key], (x * cell, y * cell))

    # On the reference the front purple/gold tiles average ~91 px across; keep its
    # perspective and hue intact. Retain all four materials and trim the UI-free margins.
    with Image.open(reference_path) as source:
        reference = source.convert('RGB').crop((7, 3, 927, 695))
    scale = cell / 91
    reference = reference.resize(tuple(round(v * scale) for v in reference.size),
                                 Image.Resampling.LANCZOS)
    margin, gap = 18, 20
    top = 43
    board = Image.new('RGB', (2 * margin + front.width + gap + reference.width,
                              top + front.height + margin), _REVIEW_BG)
    draw = ImageDraw.Draw(board)
    right = margin + front.width + gap
    _review_label(draw, (margin, 13), 'Texture assembly  /  40 px', 18, _REVIEW_TEXT)
    _review_label(draw, (right, 13), 'Home artwork  /  same tile scale', 18, _REVIEW_TEXT)
    board.paste(front, (margin, top))
    board.paste(reference, (right, top + (front.height - reference.height) // 2))
    return board


def _check_colors(tiles):
    # Adjacent hue families expose the common gameplay mix-ups; numbers are atlas IDs.
    sequence = (10, 0, 5, 2, 11, 3, 7, 1, 4, 6, 8, 9)
    cell, left, top = 24, 51, 41
    board = Image.new('RGB', (left + 12 * cell + 10, top + 2 * cell + 10), _REVIEW_BG)
    draw = ImageDraw.Draw(board)
    _review_label(draw, (7, 3), 'Native size  /  24 px', 13, _REVIEW_TEXT)
    for col, i in enumerate(sequence):
        x = left + col * cell
        _review_label(draw, (x + 3, top - 17), f'{i:02d}', 12)
        for row, kind in enumerate(('face', 'gem')):
            tile = tiles[kind, i].resize((cell, cell), Image.Resampling.LANCZOS)
            board.paste(tile, (x, top + row * cell))
    _review_label(draw, (7, top + 4), 'Face', 13, _REVIEW_TEXT)
    _review_label(draw, (7, top + cell + 4), 'Gem', 13, _REVIEW_TEXT)
    return board


def _check_small(tiles, reference_path):
    """Compare the filtered 112px atlas interiors with the home chest at 28px pitch."""
    cell, cols, face_rows, lid_rows = 28, 12, 8, 4
    sample = {
        key: tile.resize((112, 112), Image.Resampling.LANCZOS).resize((cell, cell), Image.Resampling.LANCZOS)
        for key, tile in tiles.items()
    }
    wall = Image.new('RGB', (cell*cols, cell*(face_rows+lid_rows)))
    for row in range(-lid_rows, face_rows):
        for col in range(cols):
            kind = 'top' if row < 0 else 'face'
            color = 2 if col in (5, 6) or row in (3, 4) else 4
            if 0 <= row < 2 and col < 2:
                color = 7
            if (row, col) == (3, 5):
                kind, color = 'gem', 0
            wall.paste(sample[kind, color], (col*cell, (row+lid_rows)*cell))
    with Image.open(reference_path) as source:
        size = tuple(round(n*cell/91) for n in source.size)
        reference = source.convert('RGB').resize(size, Image.Resampling.LANCZOS)
    pad, gap, top = 16, 22, 37
    right = pad + wall.width + gap
    board = Image.new('RGB', (right+reference.width+pad, top+wall.height+pad), _REVIEW_BG)
    draw = ImageDraw.Draw(board)
    _review_label(draw, (pad, 10), 'Material v2  /  28 px', 16, _REVIEW_TEXT)
    _review_label(draw, (right, 10), 'Home artwork  /  28 px', 16, _REVIEW_TEXT)
    board.paste(wall, (pad, top))
    board.paste(reference, (right, top+(wall.height-reference.height)//2))
    return board


def write_checks(tiles, out_dir):
    out_dir = Path(out_dir)
    _check_tiling(tiles).save(out_dir / 'check_tiling.png')
    _check_chest(tiles, out_dir / 'ref_home_chest_zoom.png').save(out_dir / 'check_chest.png')
    _check_colors(tiles).save(out_dir / 'check_colors.png')


def main():
    with Image.open(DEST/'master_face_candidates.png') as source:
        face_sheet = source.convert('RGB')
    with Image.open(DEST/'master_gem_candidates.png') as source:
        gem_sheet = source.convert('RGB')
    for face_id, gem_id, atlas_name in ((1, 1, 'gem_blocks_atlas.png'),
                                        (5, 5, 'gem_blocks_atlas_alt.png')):
        face = registered_master(face_sheet, CROPS['face', face_id], False)
        gem = registered_master(gem_sheet, CROPS['gem', gem_id], True)
        tiles = {}
        for kind in KINDS:
            master = gem if kind in ('gem', 'gemtop') else face
            for i, name in enumerate(NAMES):
                tiles[kind, i] = render_tile(master, name, kind)
        write_atlas(tiles, DEST / atlas_name)
        if atlas_name == 'gem_blocks_atlas.png':
            for (kind, i), tile in tiles.items():
                tile.save(DEST / f'{kind}_{i:02d}_{NAMES[i]}.png')
            _check_small(tiles, DEST / 'ref_home_chest_zoom.png').save(DEST / 'check_small.png')


if __name__ == '__main__':
    main()
