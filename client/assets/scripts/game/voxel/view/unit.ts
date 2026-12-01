// 一个单位（规则层叫炮台；主题没定，docs/11 第 7 节：占位和最终图同尺寸、同锚点，换图只换文件）。
// 占位：程序画的光泽圆角块（投影 + 深色下沿 + 主体色 + 顶部高光）+ 大号白色数字（深色描边 = 字号 1/9）。
// 定了主题后：game/vx_unit_<颜色> 有图就用图（整张替换身体），数字照样由程序叠在上面。
import { Color, Label, Node, Sprite } from 'cc';
import { at, box, img, opacity, slice, text } from '../../../ui/kit';
import { hasFrame } from '../../../ui/res';
import { intCol } from '../../../ui/theme';

/** 数字：白字、深藏青描边，12 种颜色的身体上都读得清（docs/11 第 1 节第 4 条） */
const NUM_INK = new Color(255, 255, 255, 255);
const NUM_EDGE = new Color(36, 30, 72, 255);

export function unitFrame(color: number): string {
  return `game/vx_unit_${color}`;
}

/** 主题色压暗 k 倍（下沿、暗面用） */
export function shade(rgb: number, k: number): Color {
  return new Color(Math.round(((rgb >> 16) & 255) * k), Math.round(((rgb >> 8) & 255) * k), Math.round((rgb & 255) * k), 255);
}

export class UnitSprite {
  readonly node: Node;
  /** 身体（缩放、压扁动它，数字跟着） */
  readonly body: Node;
  private readonly label: Label;
  private shown = -1;
  /** 这个单位落到栖位上的时刻（场地的钟）：落稳了才开始打 */
  readyAt = 0;
  /** 画面上最后一下打出去的时刻（离场要等它） */
  lastShotAt = 0;
  /** 几个合成的 */
  size = 1;

  /**
   * @param s 身体边长（设计单位）
   * @param rgb 这种颜色的主题色 0xRRGGBB
   */
  constructor(parent: Node, readonly id: number, readonly color: number, ammo: number, private readonly s: number, rgb: number) {
    this.node = box('unit', parent, s, s);
    this.body = box('body', this.node, s, s);
    const path = unitFrame(color);
    if (hasFrame(path)) {
      img(this.body, path, s, s, 'art');
    } else {
      const w = s * 0.86;
      const h = s * 0.9;
      const shadow = slice(this.body, 'kit/round_white', w * 0.96, h * 0.4, 'shadow');
      (shadow.getComponent(Sprite) as Sprite).color = new Color(0, 0, 0, 255);
      opacity(shadow).opacity = 60;
      at(shadow, s * 0.03, -h / 2 + h * 0.08);
      const lip = slice(this.body, 'kit/round_white', w, h, 'lip');
      (lip.getComponent(Sprite) as Sprite).color = shade(rgb, 0.68);
      const face = slice(this.body, 'kit/round_white', w, h * 0.88, 'face');
      (face.getComponent(Sprite) as Sprite).color = intCol(rgb);
      at(face, 0, h * 0.06);
      const shine = slice(this.body, 'kit/round_white', w * 0.78, h * 0.3, 'shine');
      at(shine, 0, h * 0.3);
      opacity(shine).opacity = 80;
      // 两只眼睛（占位也要像个角色，不像按钮）
      for (const ex of [-1, 1]) {
        const eye = img(this.body, 'kit/circle_white', s * 0.13, s * 0.15, 'eye');
        (eye.getComponent(Sprite) as Sprite).color = NUM_EDGE;
        at(eye, ex * s * 0.15, h * 0.2);
      }
    }
    const fs = Math.round(s * 0.4);
    this.label = text(this.body, '', fs, { color: NUM_INK, outline: NUM_EDGE, outlineWidth: Math.max(3, Math.round(fs / 9)), shadow: false, sharp: 2 });
    at(this.label.node, 0, -s * 0.16);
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

  /** 排在后面、点不了的：半透明（docs/11 第 1 节第 5 条），数字照样看得见 */
  setDim(dim: boolean): void {
    opacity(this.node).opacity = dim ? 128 : 255;
  }
}
