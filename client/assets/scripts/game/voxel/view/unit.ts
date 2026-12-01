// 一条小龙（规则层叫炮台）：身体 + 肚皮上的数字（还能喷几口）。备选区、栖位上用的是同一个节点，派出去只是换位置。
// 图：game/vx_unit_<颜色> 是按主题色烘好的 12 张（./run.sh theme 从 art/approved 拷进来）；还没有图时用一个染色的圆顶着，不挡开发。
import { Color, Label, Node, Sprite } from 'cc';
import { at, box, img, text } from '../../../ui/kit';
import { hasFrame } from '../../../ui/res';
import { intCol } from '../../../ui/theme';

/** 数字用的墨色：深藏青字、白描边，12 种颜色的身体上都看得清 */
const NUM_INK = new Color(43, 42, 92, 255);
const NUM_EDGE = new Color(255, 255, 255, 255);

export function unitFrame(color: number): string {
  return `game/vx_unit_${color}`;
}

export class UnitSprite {
  readonly node: Node;
  /** 身体（缩放、压扁动它，数字跟着） */
  readonly body: Node;
  private readonly label: Label;
  private shown = -1;
  /** 这条龙落到栖位上的时刻（场地的钟）：落稳了才开始喷 */
  readyAt = 0;
  /** 画面上最后一口喷出去的时刻（离场要等它） */
  lastShotAt = 0;
  /** 几条合成的 */
  size = 1;

  /**
   * @param s 身体边长（设计单位）
   * @param rgb 这种颜色的主题色 0xRRGGBB（没有图时染圆用）
   */
  constructor(parent: Node, readonly id: number, readonly color: number, ammo: number, private readonly s: number, rgb: number) {
    this.node = box('unit', parent, s, s);
    this.body = box('body', this.node, s, s);
    const path = unitFrame(color);
    if (hasFrame(path)) {
      img(this.body, path, s, s, 'art');
    } else {
      const rim = img(this.body, 'kit/circle_white', s * 0.92, s * 0.92, 'rim');
      (rim.getComponent(Sprite) as Sprite).color = shade(rgb, 0.72);
      const face = img(this.body, 'kit/circle_white', s * 0.8, s * 0.8, 'face');
      (face.getComponent(Sprite) as Sprite).color = intCol(rgb);
      at(face, 0, s * 0.03);
    }
    this.label = text(this.body, '', Math.round(s * 0.36), { color: NUM_INK, outline: NUM_EDGE, outlineWidth: Math.max(3, Math.round(s * 0.045)), shadow: false, sharp: 2 });
    at(this.label.node, 0, -s * 0.2);
    this.setAmmo(ammo);
  }

  get side(): number {
    return this.s;
  }

  get ammo(): number {
    return this.shown;
  }

  setAmmo(n: number): void {
    if (n === this.shown) return;
    this.shown = n;
    this.label.string = String(Math.max(0, n));
  }

  /** 排在后面、点不了的：暗一点 */
  setDim(dim: boolean): void {
    const c = dim ? new Color(200, 204, 226, 255) : Color.WHITE;
    for (const ch of this.body.children) {
      const sp = ch.getComponent(Sprite);
      if (sp && ch.name === 'art') sp.color = c;
    }
  }
}

/** 主题色压暗 k 倍（描边、暗面用） */
export function shade(rgb: number, k: number): Color {
  return new Color(Math.round(((rgb >> 16) & 255) * k), Math.round(((rgb >> 8) & 255) * k), Math.round((rgb & 255) * k), 255);
}
