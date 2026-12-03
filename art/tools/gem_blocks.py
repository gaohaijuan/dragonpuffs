#!/usr/bin/env python3
"""Build 12-colour voxel face textures, two padded atlases and the three review sheets.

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
    # Pin the four outer seams to four output texels (3.1%). The upper-left bevel is
    # resampled at four times the output resolution so the thin specular catch survives minification.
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
    'yellow': ('#a84506', '#e98402', '#ffca0a', '#ffe659', '#fff7d5'),
    'green':  ('#075346', '#087b48', '#23af50', '#5dd95a', '#e4fbb1'),
    'purple': ('#3a1478', '#6105bb', '#920af4', '#d329ff', '#ffe3ff'),
    'orange': ('#963416', '#d0440c', '#ff8516', '#ffb932', '#fff0b9'),
    'pink':   ('#ad4885', '#d966a2', '#ff9bc6', '#ffb9d1', '#fff2e7'),
    'cyan':   ('#065f85', '#008fab', '#00ccdb', '#42f6f0', '#edfff8'),
    'cream':  ('#ac8b9d', '#ccb3ba', '#f7efdf', '#fff5dd', '#fffdf1'),
    'navy':   ('#151831', '#20243b', '#2e314b', '#484a70', '#aaa8df'),
    'brown':  ('#45233b', '#603044', '#804426', '#ae7338', '#f6d18d'),
    'lime':   ('#3f7328', '#71a124', '#a6da35', '#d2ed57', '#f4fcc0'),
}

# Reflected light on upward-facing facets. These tint each of the five stops by a
# different amount, keeping the seam legible and leaving the darkest game colours saturated.
GEM_SKYLIGHT = {
    'red': '#ffb2a2', 'blue': '#b0eaff', 'yellow': '#fff59b', 'green': '#bded9a',
    'purple': '#ff91ff', 'orange': '#ffdb85', 'pink': '#ffd9df', 'cyan': '#acffed',
    'cream': '#fffee9', 'navy': '#777ba5', 'brown': '#d9a86c', 'lime': '#eff994',
}

GEM_GAME_COLORS = {
    'red':'#e62739', 'blue':'#2e86f5', 'yellow':'#ffd62b', 'green':'#22b14c',
    'purple':'#8a3fe6', 'orange':'#ff8a1c', 'pink':'#ff9cc6', 'cyan':'#25c9d6',
    'cream':'#f7f2e8', 'navy':'#2d3048', 'brown':'#7d4526', 'lime':'#a6d934',
}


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
    if not inset:
        y, x = np.indices(luma.shape)
        side = luma.shape[0]
        d = np.minimum.reduce((x, y, side - 1 - x, side - 1 - y))
        # The face's transmitted-light stripe barely changes luma at full saturation.
        # Expand its recorded midtones within the flat body only, without brightening
        # the seam or fabricating a round highlight. The source supplies its shape.
        p15, core, p95 = np.percentile(luma[14:-14, 14:-14], [15, 50, 95])
        inner = np.clip((d - 8) / 7, 0, 1)
        recovery = np.clip((luma - core) / max(p95 - p15, .015), -.55, 1)
        transmission = {'purple': .105, 'cyan': .078, 'yellow': .062, 'navy': .135}.get(name, .096)
        tone += inner * recovery * transmission
        # The crest on the master sits eight texels in; a controlled broader shoulder
        # keeps the specular hairline visible after filtering to a single phone pixel.
        top_band = np.exp(-.5*((y - 7.25)/1.75)**2) * (.96 - .54*x/(side-1))
        left_band = np.exp(-.5*((x - 7.25)/1.65)**2) * (.92 - .55*y/(side-1))
        specular = np.maximum(top_band, left_band) * np.clip((d-3.0)/2, 0, 1)
        tone += specular * np.maximum(.99-tone, 0)
        # A small rounded shoulder concentrates the reflected strip near the upper left.
        # The dark corner remains opaque, including at the intersection of four tiles.
        nearest_x = np.minimum(x, side - 1 - x)
        nearest_y = np.minimum(y, side - 1 - y)
        radius = 12.0
        arc = radius - np.hypot(np.maximum(0, radius-nearest_x),
                                np.maximum(0, radius-nearest_y))
        corner_mask = np.clip((radius-np.maximum(nearest_x, nearest_y))/3, 0, 1)
        corner_shade = corner_mask * np.clip((4.2-arc)/2.25, 0, 1)
        tone = tone * (1-corner_shade) + .03*corner_shade
        glint = np.exp(-((x-8.5)**2+(y-8.5)**2)/(2*2.7**2))
        tone += glint * (1-tone)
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
    if upward:
        sky = np.asarray(ImageColor.getrgb(GEM_SKYLIGHT[name]), dtype=np.float32)
        strength = np.array([0.08, 0.14, 0.24, 0.16, 0.0])[:, None]
        # Chest lid swatches reach #EC59FD in purple and #FAFC91 in gold.
        # Their top faces pick up noticeably more light than the saturated walls.
        extra_light = {'purple': 1.65, 'yellow': 1.55, 'cyan': 1.25}.get(name, 1.0)
        strength *= extra_light
        ramp += (sky - ramp) * strength
        tone += 0.085 * 4 * tone * (1.0 - tone)

    stops = [0.0, 0.21, 0.50, 0.77, 1.0]
    rgb = np.stack([np.interp(tone, stops, channel) for channel in ramp.T], axis=-1)
    if name == 'yellow':
        # A ruby master contains large dark facets. Keep amber at their edges without
        # letting the area-weighted gold slide into the neighbouring orange game colour.
        r, g, b = rgb.mean(axis=(0, 1))
        hue = 60 * (g-b) / (r-b)
        rgb[:, :, 1] += (46.5 - hue) / 60 * (rgb[:, :, 0] - rgb[:, :, 2])
        rgb = np.clip(rgb, 0, 255)
    if not upward:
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
    return tile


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
            write_checks(tiles, DEST)


if __name__ == '__main__':
    main()
