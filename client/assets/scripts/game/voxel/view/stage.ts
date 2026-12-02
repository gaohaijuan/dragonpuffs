// 场地的底子（玩法块，docs/11 第 2 节）：局内背景（深、静、暗角、几团淡彩光）和栖位垫子（凹下去的深色圆角方块、锁着的「+」位）。
// 全部程序画：竖向渐变用运行时生成的一张小贴图拉伸（不占包体）。
import { Color, Node, Sprite, SpriteFrame, Texture2D } from 'cc';
import type { LevelKind } from '../../../core/gameplay';
import { at, box, img, lazyImg, opacity, plate, text } from '../../../ui/kit';
import { hasFrame } from '../../../ui/res';

/** 三种关卡的背景色（上、下）：普通深紫灰，难关偏红，超难偏紫（docs/11 第 2 节） */
const BACK: Record<LevelKind, [number, number]> = {
  normal: [0x3a3557, 0x221f38],
  hard: [0x52303f, 0x2a1724],
  boss: [0x45306a, 0x22163d],
};

let gradCache: { key: string; frame: SpriteFrame } | null = null;

/** 一张 4×64 的竖向渐变贴图（上 → 下），同色只建一次 */
function gradient(top: number, bottom: number): SpriteFrame {
  const key = `${top}-${bottom}`;
  if (gradCache && gradCache.key === key) return gradCache.frame;
  const H = 64;
  const px = new Uint8Array(4 * H * 4);
  for (let y = 0; y < H; y++) {
    const t = y / (H - 1);
    const r = Math.round(((top >> 16) & 255) * (1 - t) + ((bottom >> 16) & 255) * t);
    const g = Math.round(((top >> 8) & 255) * (1 - t) + ((bottom >> 8) & 255) * t);
    const b = Math.round((top & 255) * (1 - t) + (bottom & 255) * t);
    for (let x = 0; x < 4; x++) {
      const o = (y * 4 + x) * 4;
      px[o] = r;
      px[o + 1] = g;
      px[o + 2] = b;
      px[o + 3] = 255;
    }
  }
  const tex = new Texture2D();
  tex.reset({ width: 4, height: H, format: Texture2D.PixelFormat.RGBA8888 });
  tex.uploadData(px);
  tex.setFilters(Texture2D.Filter.LINEAR, Texture2D.Filter.LINEAR);
  const frame = new SpriteFrame();
  frame.texture = tex;
  gradCache = { key, frame };
  return frame;
}

function col(rgb: number, a = 255): Color {
  return new Color((rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255, a);
}

/** 背景图整张染色：难关偏红、超难偏紫（docs/11 第 2 节） */
const ART_TINT: Record<LevelKind, Color> = {
  normal: new Color(255, 255, 255, 255),
  hard: new Color(255, 196, 200, 255),
  boss: new Color(218, 196, 255, 255),
};
/** 背景图的原尺寸比例（宽 / 高，9:16） */
const ART_ASPECT = 1125 / 2001;

/**
 * 局内背景：竖向渐变 + 四边暗角 + 两团淡彩光（颜色给关卡的头两种方块颜色，没有就用默认）。
 * 小龙宝宝的背景图（bg/game 暮色云海，docs/11 第 2 节）进包以后：渐变上面铺一张图（art 给了且有就用它，首页、章节页；
 * 否则 bg/game），按难度染色，再叠暗角和柔光。bg/game 没进包时一律只用渐变（底座的旧章节占位图不翻出来）
 * @param glows 柔光颜色 0xRRGGBB
 */
export function backdrop(parent: Node, w: number, h: number, kind: LevelKind, glows: number[] = [0x6f5cff, 0xff5ca8], art?: string): Node {
  const root = box('backdrop', parent, w, h);
  const [top, bottom] = BACK[kind] ?? BACK.normal;
  const g = box('grad', root, w, h);
  const sp = g.addComponent(Sprite);
  sp.sizeMode = Sprite.SizeMode.CUSTOM;
  sp.spriteFrame = gradient(top, bottom);
  if (hasFrame('bg/game')) {
    const path = art && hasFrame(art) ? art : 'bg/game';
    // 盖满：按宽、高里缺得多的那边放大
    const ih = Math.max(h, w / ART_ASPECT);
    const pic = lazyImg(root, path, ih * ART_ASPECT, ih);
    (pic.getComponent(Sprite) as Sprite).color = ART_TINT[kind] ?? ART_TINT.normal;
  }
  // 两团淡彩光：左上、右下，很大、很淡
  const s = Math.max(w, h) * 0.9;
  glows.slice(0, 2).forEach((c, i) => {
    const glow = img(root, 'kit/fx_glow', s, s, 'glow');
    (glow.getComponent(Sprite) as Sprite).color = col(c);
    opacity(glow).opacity = 46;
    at(glow, (i === 0 ? -0.45 : 0.45) * w, (i === 0 ? 0.22 : -0.12) * h);
  });
  // 暗角：四边各一条黑色柔光
  for (const sx of [-1, 1]) {
    const v = img(root, 'kit/fx_glow', w * 0.7, h * 1.3, 'vig');
    (v.getComponent(Sprite) as Sprite).color = new Color(0, 0, 0, 255);
    opacity(v).opacity = 110;
    at(v, (sx * w) / 2, 0);
  }
  for (const sy of [-1, 1]) {
    const v = img(root, 'kit/fx_glow', w * 1.4, h * 0.42, 'vig');
    (v.getComponent(Sprite) as Sprite).color = new Color(0, 0, 0, 255);
    opacity(v).opacity = 90;
    at(v, 0, (sy * h) / 2);
  }
  return root;
}

export type PadState = 'open' | 'locked' | 'warn';

/** 空巢图（后层 + 前沿合成，client/tools/art/import_ui_a.py）的像素尺寸和巢心；锁着、快满的整巢按同样的比例摆 */
const NEST = { w: 369, h: 282, cx: 185, cy: 167 };
/** 巢前沿那一层的像素尺寸和巢心 */
const LIP = { w: 369, h: 187, cx: 185, cy: 72 };

/** 栖位边长 s 时：巢显示多宽、巢心离栖位中心多远（往下为负） */
export function nestGeom(s: number): { w: number; cy: number } {
  // 巢心放低一点：龙露出大半个身子，巢前沿只挡住肚子和腿（定稿坐巢近景）
  return { w: s * 1.14, cy: -s * 0.33 };
}

/** 龙坐进巢时叠在龙身前面的巢前沿（parent 的原点是栖位中心）；数字要另放在它上面 */
export function nestLip(parent: Node, s: number): Node {
  const g = nestGeom(s);
  const k = g.w / LIP.w;
  const n = img(parent, 'a/nest_front', g.w, LIP.h * k, 'lip');
  at(n, (LIP.w / 2 - LIP.cx) * k, g.cy - (LIP.h / 2 - LIP.cy) * k);
  return n;
}

/** 一个栖位垫子：浅一点的外圈 + 凹下去的深色里面 + 上沿一道内阴影；锁着的位暗一点、中间一个「+」 */
export function bayPad(parent: Node, s: number, state: PadState): Node {
  const n = box('pad', parent, s, s);
  paintPad(n, s, state);
  return n;
}

/** 换垫子的状态（加位亮起、快满变红） */
export function paintPad(n: Node, s: number, state: PadState): void {
  n.destroyAllChildren();
  // 编织龙巢（docs/11 7.1，art/raw/ui_kit_ready/nests）：空巢、锁着的巢、快满的巢；巢心（龙坐的点）对到 nestGeom 的位置
  const art = state === 'warn' ? 'a/nest_warning' : state === 'locked' ? 'a/nest_locked' : 'a/nest_open';
  const g = nestGeom(s);
  const k = g.w / NEST.w;
  const nest = img(n, art, g.w, NEST.h * k, 'rim');
  at(nest, (NEST.w / 2 - NEST.cx) * k, g.cy - (NEST.h / 2 - NEST.cy) * k);
  if (state === 'locked') {
    // 锁着的巢就是「看广告 +1」的入口（docs/01 1.6）：巢前沿压一块黄色小牌「▶ +1」（收在格子里，不出界）
    const pill = plate(n, 'a/btn_yellow', s * 0.78, s * 0.32, 'pill');
    at(pill, 0, g.cy - s * 0.3);
    const ic = img(pill, 'a/icon_video', s * 0.26, s * 0.2, 'video');
    at(ic, -s * 0.16, 1);
    const l = text(pill, '+1', Math.round(s * 0.22), { color: new Color(255, 255, 255, 255), outline: new Color(180, 90, 0, 255), outlineWidth: 3 });
    at(l.node, s * 0.12, 1);
  }
}
