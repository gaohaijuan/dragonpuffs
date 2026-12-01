// 场地的底子（玩法块，docs/11 第 2 节）：局内背景（深、静、暗角、几团淡彩光）和栖位垫子（凹下去的深色圆角方块、锁着的「+」位）。
// 全部程序画：竖向渐变用运行时生成的一张小贴图拉伸（不占包体）。
import { Color, Node, Sprite, SpriteFrame, Texture2D } from 'cc';
import type { LevelKind } from '../../../core/gameplay';
import { at, box, img, opacity, slice } from '../../../ui/kit';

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

/**
 * 局内背景：竖向渐变 + 四边暗角 + 两团淡彩光（颜色给关卡的头两种方块颜色，没有就用默认）
 * @param glows 柔光颜色 0xRRGGBB
 */
export function backdrop(parent: Node, w: number, h: number, kind: LevelKind, glows: number[] = [0x6f5cff, 0xff5ca8]): Node {
  const root = box('backdrop', parent, w, h);
  const [top, bottom] = BACK[kind] ?? BACK.normal;
  const g = box('grad', root, w, h);
  const sp = g.addComponent(Sprite);
  sp.sizeMode = Sprite.SizeMode.CUSTOM;
  sp.spriteFrame = gradient(top, bottom);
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

/** 一个栖位垫子：浅一点的外圈 + 凹下去的深色里面 + 上沿一道内阴影；锁着的位暗一点、中间一个「+」 */
export function bayPad(parent: Node, s: number, state: PadState): Node {
  const n = box('pad', parent, s, s);
  paintPad(n, s, state);
  return n;
}

/** 换垫子的状态（加位亮起、快满变红） */
export function paintPad(n: Node, s: number, state: PadState): void {
  n.destroyAllChildren();
  const rim = slice(n, 'kit/round_white', s, s, 'rim');
  (rim.getComponent(Sprite) as Sprite).color = state === 'warn' ? new Color(255, 90, 110, 255) : new Color(255, 255, 255, 255);
  opacity(rim).opacity = state === 'warn' ? 150 : state === 'locked' ? 22 : 36;
  const well = slice(n, 'kit/round_white', s - 8, s - 8, 'well');
  (well.getComponent(Sprite) as Sprite).color = new Color(14, 11, 28, 255);
  opacity(well).opacity = state === 'locked' ? 120 : 190;
  const inner = slice(n, 'kit/round_white', s - 14, (s - 8) * 0.28, 'inner');
  (inner.getComponent(Sprite) as Sprite).color = new Color(0, 0, 0, 255);
  opacity(inner).opacity = 70;
  at(inner, 0, (s - 8) / 2 - (s - 8) * 0.14 - 2);
  if (state === 'locked') {
    const plus = img(n, 'kit/ic_plus', s * 0.34, s * 0.34, 'plus');
    opacity(plus).opacity = 150;
  }
}
