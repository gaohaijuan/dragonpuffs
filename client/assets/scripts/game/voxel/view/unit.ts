// 一个单位（规则层叫炮台；主题没定，docs/11 第 7 节：占位和最终图同尺寸、同锚点，换图只换文件）。
// 占位：程序画的光泽圆角块（投影 + 深色下沿 + 主体色 + 顶部高光）+ 大号白色数字（深色描边 = 字号 1/9）。
// 定了主题后：game/vx_unit_<颜色> 有图就用图（整张替换身体），数字照样由程序叠在上面。
// 小龙朝向（docs/01 第 3 节）：备选区用正面图、数字在肚子上；上了栖位换背面图 game/vx_unit_<颜色>_back（朝雕像），
// 半路左右翻一下，数字挪到栖位下沿的小牌子上（气流从头顶出去，不被数字挡）。没有背面图就一直用正面。
import { Color, Label, Node, Sprite, Tween, UITransform, Vec3, tween } from 'cc';
import { App } from '../../../services/app';
import * as fx from '../../../ui/fx';
import { at, box, img, opacity, rounded, setImg, text } from '../../../ui/kit';
import { hasFrame } from '../../../ui/res';
import { intCol } from '../../../ui/theme';
import { nestLip } from './stage';

/** 配置里可能没有的一段（tuning 是 unknown）：有就当 T 用 */
function opt<T>(v: unknown): T | undefined {
  return v === undefined || v === null ? undefined : (v as T);
}

/** 数字：白字、深藏青描边，12 种颜色的身体上都读得清（docs/11 第 1 节第 4 条） */
// 255,255,254 而不是纯白：弹窗的浅底上纯白字会被换成深色字（kit 的墨色替换），单位数字不能跟着变
const NUM_INK = new Color(255, 255, 254, 255);
const NUM_EDGE = new Color(36, 30, 72, 255);
/** 栖位上快用完（≤3）时数字的颜色（竞品 Hungry Birds FEW_INK） */
const FEW_INK = new Color(255, 232, 110, 255);
const ART_PLAIN = new Color(255, 255, 255, 255);
const ART_DOZE = new Color(150, 150, 170, 255);

/** 栖位上的龙的状态（docs/01 第 3 节）：在收 / 等转（摇头）/ 没活（变暗） */
export type Mood = 'busy' | 'look' | 'doze';
interface RigPart {
  x: number;
  y: number;
  w: number;
  h: number;
  rootX: number;
}
type RigParts = { size: number } & Record<string, RigPart | number>;

/** 栖位上的数字是备选区小龙数字的几倍大（v4 效果图：栖位下沿的小号数字） */
const DOCK_NUM = 0.62;

export function unitFrame(color: number): string {
  return `game/vx_unit_${color}`;
}

/** 备选区的龙蛋（docs/01 第 3 节）：有图时备选区显示蛋，点了破壳成小龙 */
export function eggFrame(color: number): string {
  return `game/vx_egg_${color}`;
}

/** 12 种颜色的背面图都在才转身：缺几张时一律保持正面，免得栖位上有的朝前有的朝后（用户 2026-12-02 复测提出） */
let allBacks: boolean | null = null;
function backsReady(): boolean {
  if (allBacks === null) {
    allBacks = true;
    for (let c = 0; c < 12; c++) if (!hasFrame(`${unitFrame(c)}_back`)) allBacks = false;
  }
  return allBacks;
}

/** 背面图比正面高一截（犄角翘得高），原样画转身那一下像突然变大：背面按这个比例缩、脚踩原位（tuning.json 的 backArt） */
let backArt = 0.9;
export function setBackArt(k: number): void {
  backArt = k;
}

/** 蛋上数字的位置和大小（身体边长的倍数；tuning.json 的 eggNumY / eggNumSize，照 v4 效果图还原） */
export interface EggLook {
  numY: number;
  numSize: number;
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
  /** 小龙图（有图时）：转身只翻这一层，数字不跟着镜像 */
  private art: Node | null = null;
  /** 上了栖位的数字底牌（有背面图时才有） */
  private tag: Node | null = null;
  private docked = false;
  /** 已经坐上栖位（不管有没有背面图） */
  private perched = false;

  /** 现在显示的是蛋（还没破壳） */
  private egg = false;

  /** egg：备选区的单位传蛋的样子（有蛋图、有小龙图才生效）；首页配图、栖位上读档恢复的不传 */
  constructor(parent: Node, readonly id: number, readonly color: number, ammo: number, private readonly s: number, rgb: number, egg?: EggLook) {
    this.node = box('unit', parent, s, s);
    this.body = box('body', this.node, s, s);
    const path = unitFrame(color);
    this.egg = !!egg && hasFrame(path) && hasFrame(eggFrame(color));
    if (hasFrame(path)) {
      this.art = img(this.body, this.egg ? eggFrame(color) : path, s, s, 'art');
    } else {
      const w = s * 0.86;
      const h = s * 0.9;
      const r = s * 0.24;
      rounded(this.body, w * 0.96, h * 0.4, h * 0.2, new Color(0, 0, 0, 255), 60, 'shadow').setPosition(s * 0.03, -h / 2 + h * 0.08, 0);
      rounded(this.body, w, h, r, shade(rgb, 0.68), 255, 'lip');
      rounded(this.body, w, h * 0.88, r, intCol(rgb), 255, 'face').setPosition(0, h * 0.06, 0);
      rounded(this.body, w * 0.74, h * 0.28, h * 0.14, new Color(255, 255, 255, 255), 80, 'shine').setPosition(0, h * 0.3, 0);
      // 两只眼睛（占位也要像个角色，不像按钮）
      for (const ex of [-1, 1]) {
        const eye = img(this.body, 'kit/circle_white', s * 0.13, s * 0.15, 'eye');
        (eye.getComponent(Sprite) as Sprite).color = NUM_EDGE;
        at(eye, ex * s * 0.15, h * 0.2);
      }
    }
    const fs = Math.round(s * 0.4);
    this.label = text(this.body, '', fs, { color: NUM_INK, outline: NUM_EDGE, outlineWidth: Math.max(3, Math.round(fs / 9)), shadow: false, sharp: 2 });
    // 有小龙图：数字叠在肚子上（叠头顶时第 2 排的数字被前排小龙的脚挡住，docs/01 第 3 节）
    at(this.label.node, 0, this.art ? -s * 0.22 : -s * 0.16);
    this.sharpScale = Math.abs(this.label.node.scale.x);
    if (this.egg && egg) {
      // 蛋上的数字：位置、大小照 v4 效果图（缩放字的父节点比例，字本身仍是 2 倍渲染）
      at(this.label.node, 0, s * egg.numY);
      const k = (this.sharpScale * egg.numSize) / 0.4;
      this.label.node.setScale(k, k, 1);
    }
    this.setAmmo(ammo);
  }

  /** 数字节点原来的缩放（sharp 2 = 0.5） */
  private sharpScale = 1;

  get isEgg(): boolean {
    return this.egg;
  }

  /** 破壳：蛋换成小龙正面图，数字回到肚子上的大小和位置。没有蛋就什么都不做 */
  hatch(): void {
    if (!this.egg || !this.art?.isValid) return;
    this.egg = false;
    setImg(this.art, unitFrame(this.color), this.s, this.s);
    this.label.node.setScale(this.sharpScale, this.sharpScale, 1);
    at(this.label.node, 0, -this.s * 0.22);
  }

  /**
   * 上栖位：换背面图（朝雕像），数字挪到下沿的小牌子上。mirror = 镜像（栖位在右半边时，让小龙朝中间的雕像侧身）；
   * animate = 半路左右翻一下（先压扁到 0、换图、再展开），不带就直接换（读档恢复时）
   */
  /** 坐在巢里时叠在龙身前面的巢前沿（docs/11 7.1）；数字和小牌挪到它上面 */
  private lip: Node | null = null;

  /** 坐进巢（bay = 栖位边长）或离开巢（null：飞走、挪到备用排）。前沿挂在 node 上，不跟着身体动 */
  setNest(bay: number | null): void {
    this.lip?.destroy();
    this.lip = null;
    if (bay === null) return;
    this.lip = nestLip(this.node, bay);
    this.lip.setSiblingIndex(this.body.getSiblingIndex() + 1);
    this.liftNumber();
  }

  /** 数字（和它的底牌）挪到巢前沿上面：从 body 拿到 node 上，位置不变（body 平时在原点、不缩放） */
  private liftNumber(): void {
    if (!this.lip) return;
    for (const t of [this.tag, this.label.node]) {
      if (!t || t.parent === this.node) continue;
      const p = t.position;
      t.setParent(this.node);
      t.setPosition(p.x, p.y, 0);
    }
    // 底牌可能比数字晚挪上来（转身换图时才建）：数字永远在最上面
    this.tag?.setSiblingIndex(this.node.children.length - 1);
    this.label.node.setSiblingIndex(this.node.children.length - 1);
  }

  setDocked(mirror: boolean, animate: boolean): void {
    this.perched = true;
    this.ink();
    const art = this.art;
    const back = `${unitFrame(this.color)}_back`;
    if (!art || this.docked || !backsReady() || !hasFrame(back)) return;
    this.docked = true;
    const k = backArt;
    const sx = (mirror ? -1 : 1) * k;
    const swap = () => {
      if (!this.body.isValid || !art.isValid) return; // 转身半路离开了这一关
      setImg(art, back, this.s, this.s);
      // 飞到半路转身：翅膀换成背面那一套（fly 按 docked 选正 / 背面）
      if (this.flying) {
        this.flying = false;
        this.fly(true);
      }
      // 缩小后脚踩原位：图是贴底摆的，脚在 -0.46s；绕中心缩 k 后脚会上移，往下补回来
      art.setPosition(0, -this.s * 0.46 * (1 - k), 0);
      // 栖位上的数字照 v4 效果图：比蛋上的小一号，贴在栖位下沿正中（不挡气流）
      const n = this.sharpScale * DOCK_NUM;
      this.label.node.setScale(n, n, 1);
      // 字是 sharp 2 渲染的（fontSize 是显示字号的 2 倍、节点缩到一半）：牌子按显示字号算
      const fs = this.label.fontSize * Math.abs(this.label.node.scale.x);
      this.tag = rounded(this.body, Math.max(fs * 1.5, fs * 0.62 * this.label.string.length + fs * 0.7), fs * 1.12, fs * 0.56, NUM_EDGE, 220, 'tag');
      this.tag.setSiblingIndex(this.label.node.getSiblingIndex());
      at(this.tag, 0, -this.s * 0.5);
      at(this.label.node, 0, -this.s * 0.5);
      this.liftNumber();
    };
    if (!animate) {
      swap();
      art.setScale(sx, k, 1);
      return;
    }
    tween(art)
      .to(0.07, { scale: new Vec3(0, 1, 1) })
      .call(swap)
      .to(0.09, { scale: new Vec3(sx, k, 1) })
      .start();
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
    this.ink();
  }

  private mood: Mood = 'busy';
  /** 摇头的进度（补间这个对象，art 跟着转） */
  private readonly jolt = { u: 0 };

  /** 悬停吐息（docs/11 7.1 第二步）：在收方块时蹬巢起飞、悬在巢口上方轻轻起伏，停了就落回巢里。只动身体（数字、巢前沿不动） */
  private readonly hov = { y: 0 };
  hovering = false;
  /** 到这个时刻还没再喷就落回去（field 每口喷息往后推） */
  hoverUntil = 0;

  get nested(): boolean {
    return this.lip !== null;
  }

  /** 身体现在被抬起多高（喷息的出口跟着它） */
  get lifted(): number {
    return this.hov.y;
  }

  hover(on: boolean, lift: number): void {
    if (on === this.hovering || !this.node.isValid) return;
    this.hovering = on;
    Tween.stopAllByTarget(this.hov);
    const set = (): void => {
      if (this.body.isValid) this.body.setPosition(0, this.hov.y, 0);
    };
    if (on) {
      this.fly(true);
      // 蹬巢：先往下一沉，再弹起来，悬住后慢慢上下飘
      tween(this.hov)
        .to(0.07, { y: -lift * 0.08 }, { onUpdate: set })
        .to(0.16, { y: lift }, { easing: 'quadOut', onUpdate: set })
        .call(() => {
          if (!this.hovering) return;
          tween(this.hov)
            .repeatForever(tween(this.hov).to(0.45, { y: lift * 0.86 }, { easing: 'sineInOut', onUpdate: set }).to(0.45, { y: lift }, { easing: 'sineInOut', onUpdate: set }))
            .start();
        })
        .start();
    } else {
      // 回落：落进巢里压扁一下
      tween(this.hov)
        .to(0.16, { y: 0 }, { easing: 'quadIn', onUpdate: set })
        .call(() => {
          this.fly(false);
          if (this.body.isValid) fx.squash(this.body, 0.88);
        })
        .start();
    }
  }

  /** 在空中（扇翅膀）：整张图换成去掉翅膀的身体，身后两只翅膀快速扇（docs/11 第 5 节「活的小龙」） */
  private flying = false;
  private wingBox: Node | null = null;
  private readonly flap = { f: 0 };

  /**
   * 起飞 / 落地：用户 2026-12-03「游戏里在空中时翅膀也加上扇动动画」。飞上栖位、挪到备用排、蹬巢悬停、收完飞走时开，落稳关。
   * 翅膀和身体是 dragon_rig.py 切的（正面 vx_rig_<色>_wl/wr、背面 _bwl/_bwr，位置在 tuning.json 的 rigParts）；
   * 翅膀放在身体图的前一个兄弟节点（画在身体后面），每帧照抄身体图的缩放、位置（转身翻面、背面缩小都跟着）
   */
  fly(on: boolean): void {
    if (on === this.flying || !this.node.isValid) return;
    const art = this.art;
    const P = opt<RigParts>(App.config.tuning.rigParts);
    const M = opt<{ flutter: number[] }>(App.config.tuning.rig);
    const back = this.docked;
    const pre = back ? 'b' : '';
    if (on && (!art || this.egg || !P || !M || !P[`${pre}wl`] || !hasFrame(`game/vx_rig_${this.color}_${pre}body`))) return;
    this.flying = on;
    Tween.stopAllByTarget(this.flap);
    this.wingBox?.destroy();
    this.wingBox = null;
    if (!art?.isValid) return;
    const full = back ? `${unitFrame(this.color)}_back` : unitFrame(this.color);
    if (!on) {
      setImg(art, full, this.s, this.s);
      return;
    }
    const parts = P as RigParts;
    setImg(art, `game/vx_rig_${this.color}_${pre}body`, this.s, this.s);
    const wb = box('wings', this.body, this.s, this.s);
    wb.setSiblingIndex(art.getSiblingIndex());
    this.wingBox = wb;
    const k = this.s / parts.size;
    const wings: [Node, number][] = [];
    const sides: [string, number][] = [
      ['wl', -1],
      ['wr', 1],
    ];
    for (const [side, sign] of sides) {
      const p = parts[`${pre}${side}`] as RigPart;
      const n = img(wb, `game/vx_rig_${this.color}_${pre}${side}`, p.w * k, p.h * k, side);
      (n.getComponent(UITransform) as UITransform).setAnchorPoint((p.rootX - (p.x - p.w / 2)) / p.w, 0.5);
      at(n, p.rootX * k, p.y * k);
      wings.push([n, sign]);
    }
    // 扑翅：flutter 的「一下多少秒、收到几成、抬起角度」，空中比待机扑得快一点
    const half = Math.max(0.05, (M as { flutter: number[] }).flutter[3] * 0.8);
    const fold = (M as { flutter: number[] }).flutter[4];
    const deg = (M as { flutter: number[] }).flutter[5];
    const sync = (): void => {
      // 飞走销毁了、合并掉了：自己停（tween 挂在普通对象上，不会跟着节点停）
      if (!wb.isValid || !art.isValid) return void Tween.stopAllByTarget(this.flap);
      wb.setScale(art.scale);
      wb.setPosition(art.position);
      for (const [n, sign] of wings) {
        n.setScale(1 - (1 - fold) * this.flap.f, 1, 1);
        n.angle = sign * deg * this.flap.f;
      }
    };
    this.flap.f = 0;
    sync();
    tween(this.flap)
      .repeatForever(tween(this.flap).to(half, { f: 1 }, { easing: 'sineOut', onUpdate: sync }).to(half, { f: 0 }, { easing: 'sineIn', onUpdate: sync }))
      .start();
  }

  /** 栖位上的状态：等转的每 1.8 秒摇一下头（前 0.9 秒左右摆、越摆越小），没活的变暗 */
  setMood(m: Mood): void {
    if (m === this.mood || !this.node.isValid) return;
    this.mood = m;
    const art = this.art;
    if (art?.isValid) {
      const sp = art.getComponent(Sprite);
      if (sp) sp.color = m === 'doze' ? ART_DOZE : ART_PLAIN;
    }
    Tween.stopAllByTarget(this.jolt);
    if (art?.isValid) art.angle = 0;
    if (m === 'look' && art) {
      this.jolt.u = 0;
      tween(this.jolt)
        .repeatForever(
          tween(this.jolt)
            .set({ u: 0 })
            .to(1.8, { u: 1 }, {
              onUpdate: () => {
                if (!art.isValid) {
                  Tween.stopAllByTarget(this.jolt); // 离开这一关、合并销毁了：自己停
                  return;
                }
                const u = this.jolt.u;
                art.angle = u < 0.5 ? Math.sin(u * Math.PI * 8) * 5 * (1 - u * 2) : 0;
              },
            }),
        )
        .start();
    }
    this.ink();
  }

  /** 数字颜色：栖位上在收、只剩 ≤3 时变黄 */
  private ink(): void {
    this.label.color = this.perched && this.mood === 'busy' && this.shown > 0 && this.shown <= 3 ? FEW_INK : NUM_INK;
  }


  /** 排在后面、点不了的：半透明（docs/11 第 1 节第 5 条），不显示数字（用户 2026-12-02 加难度：只有第一排的蛋显示数字，docs/01 第 3 节） */
  setDim(dim: boolean): void {
    opacity(this.node).opacity = dim ? 128 : 255;
    this.label.node.active = !dim;
  }
}
