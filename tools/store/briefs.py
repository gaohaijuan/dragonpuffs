"""生成商店画面的正式简报。Dragon Loot 的标题以 art/prompts/store_headlines.json 为准，其他项目沿用旧模板。"""
import argparse
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / 'store/briefs/posters'

LANG_NAMES = {
    'en': 'English', 'zh_CN': 'Simplified Chinese', 'zh_TW': 'Traditional Chinese', 'ja': 'Japanese', 'ko': 'Korean',
    'de': 'German', 'fr': 'French', 'es': 'Spanish', 'pt': 'Brazilian Portuguese', 'it': 'Italian', 'ru': 'Russian', 'tr': 'Turkish',
}

COMMON = """Generate exactly one image (no drafts, no variations). Draw ONE finished vertical app-store screenshot poster for our own casual mobile puzzle game "Flower Sort", portrait 9:19.5 (about 1290x2796), as a single complete image. The picture MUST be tall and narrow like an iPhone screen (height more than twice the width), never 2:3 or square.
Style: glossy soft-3D candy casual game art exactly like the attached reference images (they are our own game): bright sky-blue background with soft clouds and green hills, a long rounded golden-orange wooden rail (a smooth varnished wooden bar, NOT bamboo, no green pole) with round colored flower pots standing on top of it, and below each pot a thick twisted colored rope (same color as its pot) hanging from the rail and ending in a small knot and tassel, flowers threaded one under another on the ropes. Flower kinds and colors: red poppy, yellow sunflower, blue daisy, pink cherry blossom, green four-leaf clover, purple flower, orange marigold, cyan bell flower. Wherever the board appears it looks exactly like the game screenshot on the left of the first reference image (wooden rail, twisted ropes with tassels); any bamboo pole in an older reference picture is outdated and must not be drawn. Top-left lighting, one small white highlight per object, no black outlines.
Make it look like a top-grossing casual game store screenshot that makes people want to download: bold, bright, clean, one clear focal point, lots of sparkle.
Layout: the headline and the main subject must stay inside the central 64% of the width (the left and right edges may be cropped later, put only background there). The main subject is BIG and close-up: it fills the picture from just below the headline down to about 92% of the height, no large empty sky. Leave the bottom 6% calm.
Headline: at the top third, write EXACTLY this text in {lang}, nothing more: “{text}”
The headline is the only text in the image: huge, bold, rounded cartoon letters, white with a thick dark-blue outline and soft drop shadow, readable on a small phone thumbnail, at most two lines, every character spelled exactly as given (check each letter and accent). No other words, no numbers, no UI buttons, no prices, no watermark, no logos.
Do not reference or imitate any existing game, brand or known character. Our mascot (optional) is the cute hedgehog gardener with a straw hat and green overalls from the reference.
Scene: {scene}"""

FEATURE = """Generate exactly one image (no drafts, no variations). Draw ONE finished Google Play feature graphic banner for our own casual mobile puzzle game "Flower Sort", landscape 1024x500 (about 2:1), as a single complete image.
Style: glossy soft-3D candy casual game art exactly like the attached reference images (our own game): bright sky-blue sky, soft clouds, green hills, a long rounded golden-orange wooden rail (NOT bamboo) with round colored flower pots on top and thick twisted colored ropes with knotted tassel ends hanging below, colorful flowers threaded on the ropes (red poppy, sunflower, blue daisy, pink cherry blossom, clover, purple flower), sparkles and flying petals. Our mascot, the cute hedgehog gardener with a straw hat and green overalls, waves happily on the right.
In the center-left, the game logo "Flower Sort" exactly as in the attached logo image (same letters, colors and flowers; spell it F-l-o-w-e-r S-o-r-t).
The logo is the only text. Keep logo and mascot inside the central 80% (edges may be cropped). No other words, no buttons, no watermark, no other logos. Do not reference or imitate any existing game, brand or known character."""

# 画面：(说明, {语言: 标题})
SCENES = {
    'shot_1': (
        "close-up of the game board: six colored pots standing on the wooden rail, a twisted colored rope below each holding 3-4 mixed flowers. A big friendly cartoon glove hand drags a string of two red poppies from one rope toward the rope under the red pot, with a soft motion trail and a glowing dashed landing circle. Sparkles. The red pot rope is almost full of red poppies.",
        {
            'en': 'Sort flowers by color!', 'zh_CN': '拖花分色，轻松解压！', 'zh_TW': '拖花分色，輕鬆紓壓！', 'ja': '花を色ごとに並べよう！',
            'ko': '같은 색 꽃끼리 모아요!', 'de': 'Sortiere Blumen nach Farbe!', 'fr': 'Trie les fleurs par couleur !', 'es': '¡Ordena flores por color!',
            'pt': 'Organize flores por cor!', 'it': 'Ordina i fiori per colore!', 'ru': 'Сортируй цветы по цвету!', 'tr': 'Çiçekleri renge göre diz!',
        },
    ),
    'shot_2': (
        "the satisfying moment of collecting: a rope full of pink cherry blossoms turns into a full blooming pink pot that pops up with a burst of petals and golden sparkles, flying into a wooden shelf at the top that already holds several full flower pots of other colors. Warm glowing light rays behind. The hedgehog mascot cheers below.",
        {
            'en': 'Fill pots, chain combos!', 'zh_CN': '收满花盆，连击不停！', 'zh_TW': '收滿花盆，連擊不停！', 'ja': '鉢を満たしてコンボ連発！',
            'ko': '화분 채우고 콤보 연속!', 'de': 'Töpfe füllen, Combos jagen!', 'fr': 'Remplis les pots, enchaîne !', 'es': '¡Llena macetas y haz combos!',
            'pt': 'Complete vasos e faça combos!', 'it': 'Riempi i vasi, fai combo!', 'ru': 'Собирай горшки и комбо!', 'tr': 'Saksıları doldur, kombo yap!',
        },
    ),
    'shot_3': (
        "a cozy brain-teaser board: one rope wrapped in green leafy vines with a small round wooden sign showing a pink flower (a vine lock), and a soft gray mystery flower with a white question mark on another rope. The hedgehog mascot stands beside the board, finger on chin, a glowing light bulb above its head. Calm pastel sunset-pink sky.",
        {
            'en': '160 clever levels!', 'zh_CN': '160 关烧脑好玩！', 'zh_TW': '160 關燒腦好玩！', 'ja': '全160ステージの頭脳パズル！',
            'ko': '두뇌 퍼즐 160레벨!', 'de': '160 knifflige Level!', 'fr': '160 niveaux malins !', 'es': '¡160 niveles ingeniosos!',
            'pt': '160 fases desafiadoras!', 'it': '160 livelli geniali!', 'ru': '160 хитрых уровней!', 'tr': '160 zekâ dolu seviye!',
        },
    ),
    'shot_4': (
        "fast-paced timed play: a big shiny cartoon stopwatch hovers above the board, flowers and full pots fly quickly with speed lines and golden sparkles, energetic warm light rays. The hedgehog mascot runs excitedly holding a watering can.",
        {
            'en': 'Race the clock in Endless!', 'zh_CN': '无尽模式，限时挑战！', 'zh_TW': '無盡模式，限時挑戰！', 'ja': 'エンドレスで時間と勝負！',
            'ko': '무한 모드로 시간과 승부!', 'de': 'Endlos-Modus gegen die Uhr!', 'fr': 'Le mode Sans fin, chrono !', 'es': '¡Contra reloj en Infinito!',
            'pt': 'Corra contra o tempo!', 'it': 'Sfida il tempo in Infinito!', 'ru': 'Успей на время!', 'tr': 'Sonsuz modda zamana karşı!',
        },
    ),
    'shot_5': (
        "a fan of cute collectible flower cards with rounded white frames spreading out of an open blue-and-gold treasure chest: each card shows one glossy flower — a pink tulip, a sunflower, a pink lotus, a golden tulip, a white lily of the valley, a rainbow rose, a red hibiscus and a purple orchid. Each card glows softly by rarity (white, green, blue, purple, gold). Behind them a dreamy garden with a small cottage and a glass greenhouse.",
        {
            'en': 'Collect cute flower cards!', 'zh_CN': '收集可爱花朵卡片！', 'zh_TW': '收集可愛花朵卡片！', 'ja': 'お花カードを集めよう！',
            'ko': '귀여운 꽃 카드 수집!', 'de': 'Sammle süße Blumenkarten!', 'fr': 'Collectionne les fleurs !', 'es': '¡Colecciona cartas de flores!',
            'pt': 'Colecione cartas de flores!', 'it': 'Colleziona carte fiorite!', 'ru': 'Собирай цветочные карточки!', 'tr': 'Sevimli çiçek kartları topla!',
        },
    ),
}


def legacy_briefs() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    n = 0
    for name, (scene, texts) in SCENES.items():
        assert set(texts) == set(LANG_NAMES), name
        for lang, text in texts.items():
            (OUT / f'{name}_{lang}.txt').write_text(COMMON.format(lang=LANG_NAMES[lang], text=text, scene=scene) + '\n', encoding='utf-8')
            n += 1
    # 置顶大图只有 logo，各语言共用英文那张（tools/store/export.py 找不到别的语言就用 feature_en）
    (OUT / 'feature_en.txt').write_text(FEATURE + '\n', encoding='utf-8')
    print(f'写了 {n + 1} 份到 {OUT}')


PROMPTS = REPO / 'art/prompts'
RAW = REPO / 'art/raw/store'
SUBJECTS = (
    'a hatchling emerges from a cracking egg and flies toward the puzzle',
    'dragons and matching visible colored blocks form a single continuous collection action',
    'a three-dimensional rotated sculpture reveals new blocks to the collector',
    'an epic voxel-landscape journey through more than one hundred game levels',
    'a dragon discovers the daily treasure gift',
)
SCRIPT_NOTES = {
    'tr': 'In Turkish, carefully distinguish dotted i from dotless ı, and ğ from g.',
    'ja': 'Use the supplied Japanese characters exactly, including punctuation.',
    'ko': 'Use the supplied Hangul blocks exactly.',
    'zh_CN': 'Use authentic Simplified Chinese stroke forms.',
    'zh_TW': 'Use authentic Traditional Chinese stroke forms.',
    'pt': 'Keep every tilde, cedilla and acute accent.',
    'ru': 'Use correct Cyrillic letters and preserve the supplied punctuation.',
}
GAME_ART = 'client/assets/resources/ui/game'
MASTER_REFS = {
    1: (f'{GAME_ART}/vx_unit_0.png', f'{GAME_ART}/vx_egg_0.png', f'{GAME_ART}/vx_unit_7.png'),
    2: (f'{GAME_ART}/vx_unit_7_back.png', f'{GAME_ART}/vx_unit_2_back.png'),
    3: ('art/raw/tip_vox_rotate.png', 'art/raw/theme-baby-dragons-v4.png'),
    4: ('art/raw/ui_page_levels_v2.png', 'art/raw/chapter_1.png'),
    5: ('art/raw/ui_page_signin.png', 'art/raw/icon_c.png'),
}


def illustrated_project() -> bool:
    game = REPO / 'game.json'
    return ((PROMPTS / 'store_painted_1.prompt.txt').is_file()
            or (game.is_file() and json.loads(game.read_text(encoding='utf-8')).get('codeName') == 'dragonpuffs'))


def headlines() -> dict[str, list[str]]:
    data = json.loads((PROMPTS / 'store_headlines.json').read_text(encoding='utf-8'))
    if not isinstance(data, dict) or set(data) != set(LANG_NAMES):
        raise ValueError('store_headlines.json 必须列出游戏支持的 12 种语言')
    for lang, items in data.items():
        if not isinstance(items, list) or len(items) != len(SUBJECTS):
            raise ValueError(f'{lang} 缺少五张海报中的标题')
        for index, title in enumerate(items, 1):
            if not isinstance(title, str) or not re.fullmatch(r'[^|\n]+\|[^|\n]+', title):
                raise ValueError(f'shot_{index}_{lang} 标题需要用 | 标注一次断行')
    return data


def approved_headline(title: str, lang: str) -> tuple[str, str, str]:
    first, second = title.split('|')
    joiner = '' if lang in ('ja', 'zh_CN', 'zh_TW') else ' '
    return first + joiner + second, first, second


def read_approved(path: Path, title: str, lang: str) -> str:
    headline, first, second = approved_headline(title, lang)
    approved = path.read_text(encoding='utf-8')
    if f'headline is "{headline}"' not in approved or f'between "{first}" and "{second}"' not in approved:
        raise ValueError(f'{path} 与 store_headlines.json 的标题或断行不一致，请核对获批文案')
    return approved


def illustrated_briefs() -> None:
    titles = headlines()
    template = (PROMPTS / 'store_illustrated_localization.template.txt').read_text(encoding='utf-8')
    missing = {}
    for lang, lines in titles.items():
        for number, title in enumerate(lines, 1):
            if not (PROMPTS / f'store_painted_{number}.prompt.txt').is_file():
                raise ValueError(f'缺少英文母图提示词 store_painted_{number}.prompt.txt')
            path = OUT / f'shot_{number}_{lang}.txt'
            if path.is_file():
                read_approved(path, title, lang)
            else:
                headline, first, second = approved_headline(title, lang)
                missing[path] = template.format(
                    language=LANG_NAMES[lang], subject=SUBJECTS[number - 1], headline=headline, first=first, second=second,
                    script_note=SCRIPT_NOTES.get(lang, 'Retain any diacritics in the exact phrase.'))
    OUT.mkdir(parents=True, exist_ok=True)
    for path, content in missing.items():
        with path.open('x', encoding='utf-8') as brief:
            brief.write(content)
    print(f'正式简报 {len(titles)*len(SUBJECTS)} 份，本次补写 {len(missing)} 份')


def png_size(path: Path) -> tuple[int, int]:
    with path.open('rb') as f:
        header = f.read(24)
        f.seek(-12, os.SEEK_END)
        end = f.read(12)
    if header[:16] != bytes.fromhex('89504e470d0a1a0a0000000d49484452') or end != bytes.fromhex('0000000049454e44ae426082'):
        raise ValueError(f'PNG 不完整或格式不符：{path}')
    return struct.unpack('>II', header[16:24])


def generated_file(work: Path) -> Path:
    message = work / 'result.txt'
    if message.is_file():
        for line in reversed(message.read_text(encoding='utf-8').splitlines()):
            line = line.strip().strip('`')
            link = re.fullmatch(r'!?\[[^\]]*\]\(<?(.+?\.png)>?\)', line)
            path = Path(link.group(1) if link else line).expanduser()
            if path.is_absolute() and path.suffix.lower() == '.png' and path.is_file():
                return path
    # 部分 Codex 版本仅返回会话号。只到本次会话找，避免并行出图串图。
    with (work / 'events.jsonl').open(encoding='utf-8') as events:
        for line in events:
            try:
                item = json.loads(line)
            except ValueError:
                continue
            session = item.get('thread_id') if isinstance(item, dict) and item.get('type') == 'thread.started' else None
            if isinstance(session, str) and re.fullmatch('[a-fA-F0-9-]{32,36}', session):
                home = Path(os.environ.get('CODEX_HOME', Path.home() / '.codex'))
                candidates = list((home / 'generated_images' / session).glob('*.png'))
                if candidates:
                    return max(candidates, key=lambda p: p.stat().st_mtime_ns)
    raise ValueError('Codex 未返回可读取的 PNG')


def generate_poster(item: tuple[str, int, str, str]) -> None:
    name, number, lang, title = item
    feature = number == 0
    folder = RAW / ('posters' if feature else 'illustrated')
    target = folder / f'{name}.png'
    if target.is_file():
        png_size(target)
        print(f'skip {name}', flush=True)
        return
    if feature:
        prompt_file = 'store_feature' if lang == 'en' else f'store_feature_{lang}'
        prompt = (PROMPTS / f'{prompt_file}.prompt.txt').read_text(encoding='utf-8')
        references = ([REPO / 'art/raw' / f'{p}.png' for p in ('logo', 'icon_c', 'theme-baby-dragons-v4')]
                      if lang == 'en' else [folder / 'feature_en.png'])
    else:
        prompt = read_approved(OUT / f'{name}.txt', title, lang)
        if lang == 'en':
            painting = (PROMPTS / f'store_painted_{number}.prompt.txt').read_text(encoding='utf-8')
            prompt = painting + '\n\nApproved headline and typography brief:\n' + prompt
            references = [REPO / p for p in MASTER_REFS[number]]
        else:
            references = [target.with_name(f'shot_{number}_en.png')]
    for reference in references:
        if not reference.is_file():
            raise ValueError(f'{name} 缺少参考图：{reference}')
        png_size(reference)

    codex = shutil.which('codex')
    if not codex:
        raise ValueError('缺少 codex 可执行文件，无法生成新图')
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='store-poster-') as tmp:
        work = Path(tmp)
        message = work / 'result.txt'
        args = [codex, 'exec', '--json', '--skip-git-repo-check', '--sandbox', 'workspace-write', '--output-last-message', str(message)]
        for reference in references:
            args.extend(['--image', str(reference)])
        prompt += '\nUse your image generation tool once. Reply with only the absolute path of the saved PNG.'
        with (work / 'events.jsonl').open('w', encoding='utf-8') as events:
            subprocess.run([*args, '--', '-'], input=prompt, text=True, cwd=work, stdout=events, check=True)
        source = generated_file(work)
        w, h = png_size(source)
        low, high = (1.85, 2.15) if feature else (0.43, 0.50)
        if not w or not h or not low <= w / h <= high:
            raise ValueError(f'{name} 的 {w}×{h} 与要求比例不符，原图保留在 {source}')
        # 同文件系统的硬链原子发布。另一个生成进程已经发布时保留它的成品。
        with tempfile.NamedTemporaryFile(dir=target.parent, prefix=f'.{name}-', suffix='.png') as staging:
            with source.open('rb') as generated:
                shutil.copyfileobj(generated, staging)
            staging.flush()
            os.chmod(staging.name, 0o644)
            try:
                os.link(staging.name, target)
            except FileExistsError:
                png_size(target)
    print(f'done {name}', flush=True)


def generate(names: list[str]) -> None:
    titles = headlines()
    jobs = {f'shot_{i}_{lang}': (f'shot_{i}_{lang}', i, lang, titles[lang][i - 1])
            for i in range(1, len(SUBJECTS) + 1) for lang in titles}
    requested = list(dict.fromkeys(names or jobs))
    for lang in ('en', 'zh_CN', 'zh_TW'):
        name = f'feature_{lang}'
        jobs[name] = (name, 0, lang, '')
    invalid = set(names) - jobs.keys()
    if invalid:
        raise ValueError('未识别的海报名：' + ', '.join(sorted(invalid)))
    chosen = [jobs[name] for name in requested]
    # 先完成本次包含的英文母图，本地化才可以附上对应的母图。
    with ThreadPoolExecutor(max_workers=3) as pool:
        for is_master in (True, False):
            list(pool.map(generate_poster, [item for item in chosen if (item[2] == 'en') == is_master]))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--mode', action='store_true', help='显示使用的商店美术流程')
    group.add_argument('--generate', nargs='*', metavar='shot_N_LANG', help='生成缺失的插画')
    args = parser.parse_args()
    try:
        illustrated = illustrated_project()
        if args.mode:
            print('illustrated' if illustrated else 'legacy')
        elif args.generate is not None:
            if not illustrated:
                raise ValueError('旧项目请通过 store/gen.sh 生成')
            generate(args.generate)
        elif illustrated:
            illustrated_briefs()
        else:
            legacy_briefs()
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        parser.exit(1, f'{exc}\n')


if __name__ == '__main__':
    main()
