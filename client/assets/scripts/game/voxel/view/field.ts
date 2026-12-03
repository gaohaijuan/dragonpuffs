// 体素射击解谜的场地（玩法块，换玩法时整块替换）：上面是能转的 3D 方块雕像，中间一排栖位，下面是备选区（一列列小龙）。
//   点备选区每列最前面的小龙 → 飞上栖位 → 每隔 fire 秒朝「当前看得见的同色方块」喷一口；拖动雕像换角度；
//   数字喷到 0 飞走腾位；三条同色合成一条；方块打光过关，栖位停满又谁都打不到就卡住。
// 规则全在 rules/（瞬间完成），这里只按事件播动画：规则那边方块当场就没了，画面上等光球飞到才没（model3d 自己留一份格子）。
import { Color, EventTouch, Label, Node, Texture2D, Tween, UITransform, Vec3, tween } from 'cc';
import type { BotSkill, GameEvent, RoundResult, RoundStatus } from '../../../core/gameplay';
import * as E from '../../../core/fx/easing';
import { feedback, haptic, sound } from '../../../ui/feedback';
import * as fx from '../../../ui/fx';
import type { GameHost, GameView, GoalView } from '../../../ui/gameHost';
import { at, box, img, onTap, opacity, plate, rounded, text } from '../../../ui/kit';
import { tr } from '../../../ui/i18n';
import { jiggle, land } from '../../../ui/motion';
import { peek } from '../../../ui/res';
import { getTheme } from '../../../ui/theme';
import { chooseDeploy } from '../rules/bot';
import { PIECE_COLORS } from '../rules/level';
import { anyFielded, apply, bestView, canRevive, exposure, fielded, freeBay, newState, result, revive, rngStep, setView, sightOf } from '../rules/rules';
import { pitchDeg, pitchStepOf, yawDeg, yawStepOf } from '../rules/sight';
import {
  COLOR_CHARS,
  DEFAULT_BAYS,
  MAX_BAYS,
  MAX_SPARE,
  MOVE_BAY,
  MOVE_CLEAR,
  MOVE_TICK,
  PITCH_MIN_DEG,
  PITCH_STEPS,
  SPARE_SLOT,
  STEP_DEG,
  colorOfChar,
  pickMove,
  viewMove,
  type Unit,
  type VoxelLevel,
  type VoxelState,
} from '../rules/types';
import { collectBack, fingerAt, flyAway, hatchShell, landDust, mergeBurst, popCube, puff, swipeHint } from './fieldFx';
import { DEFAULT_LOOK, VoxelModel, type ModelLook, type ModelTiles } from './model3d';
import { UnitSprite, setBackArt, unitFrame, type EggLook, type Mood } from './unit';
import { bayPad, paintPad, type PadState } from './stage';

interface Shot {
  bay: number;
  id: number;
  cell: number;
  color: number;
  ammo: number;
}

interface Snap {
  cells: string;
  lanes: number[][];
  bays: (Unit | null)[];
  spare?: (Unit | null)[];
  yaw: number;
  pitch: number;
  ticks: number;
  shots: number;
  deploys: number;
  nextId: number;
  revived: number;
  rng: number;
}

const PITCH_MAX_DEG = PITCH_MIN_DEG + (PITCH_STEPS - 1) * STEP_DEG;

/** 第 i 种方块颜色（主题表 pieces；主题表不够 12 种时用规则层的默认色） */
/** 宝石块图集的图（ui/game/，进关前那一批里读好；首页的雕像自己先读） */
export const GEM_BLOCKS = 'game/gem_blocks';

/** 这一关雕像用的宝石块材质：图集 + 哪些颜色画成镶嵌宝石（关卡的 gems）。图集没读到返回 null（退回程序画的面） */
export function blockTiles(lv: { gems?: string }): ModelTiles | null {
  const tex = peek(GEM_BLOCKS)?.texture;
  if (!(tex instanceof Texture2D)) return null;
  const gems = new Uint8Array(COLOR_CHARS.length);
  const marks = lv.gems ?? '';
  for (let k = 0; k < marks.length; k++) {
    const i = COLOR_CHARS.indexOf(marks[k]);
    if (i >= 0) gems[i] = 1;
  }
  return { tex, gems };
}

export function pieceRgb(i: number): number {
  const list = getTheme().pieces;
  const hex = list[i] ?? PIECE_COLORS[i % PIECE_COLORS.length];
  return parseInt(hex.replace('#', ''), 16);
}

/** 卡到只剩 1 个空位时，按这个顺序提示能救场的道具（docs/11 第 3 节） */
const RESCUE = ['bay', 'pick', 'clear'];

/** 下排一排几个巢（开局的 5 个，docs/11 第 2 节）；多开的第 6、7 个在下排两端的正上方，上排中间是备用排 */
const ROW = DEFAULT_BAYS;

export class VoxelField implements GameView {
  readonly node: Node;
  private s: VoxelState;
  private readonly T: Record<string, unknown>;
  private model!: VoxelModel;
  private padLayer!: Node;
  private unitLayer!: Node;
  private shotLayer!: Node;
  private tipLayer!: Node;
  private readonly total: number;
  /** 画面上已经碎掉几块（进度条跟它走） */
  private gone = 0;
  /** 备选区里的小龙（键 = 备选区下标） */
  private readonly units = new Map<number, UnitSprite>();
  private bayUnits: (UnitSprite | null)[] = [];
  /** 备用排上的龙（复活时挪上来的，docs/01 1.7） */
  private spareUnits: (UnitSprite | null)[] = [];
  /** 备用排底下那条浅色台子（有龙才出现） */
  private ledge: Node | null = null;
  private pads: Node[] = [];
  /** 现在亮着几个栖位（加位时新亮的那格要弹一下） */
  private openPads = 0;
  private moreTags: Label[] = [];
  private clock = 0;
  private animEnd = 0;
  private fireT = 0;
  /** 栖位上有龙、却连着多久一口都喷不出（该提示转一转了） */
  private dry = 0;
  /** 画面上的角度（度，连续）；规则层只认取整后的格 */
  private yawF = 0;
  private pitchF = 0;
  /** 机器人 / 提示让它自己转过去的目标角度 */
  private aim: { yaw: number; pitch: number } | null = null;
  private dragging = false;
  private pending: { id: string; pay: () => boolean } | null = null;
  private hintNode: Node | null = null;
  private botRng = 0x51ed27;
  // ---- 版式（stage 坐标）
  private U = 112;
  private rows = 3;
  private rowGap = 90;
  private colW = 140;
  private lanesTop = 0;
  private baysY = 0;
  private baySize = 128;
  private modelY = 0;
  private modelH = 0;

  constructor(private readonly host: GameHost, private readonly level: VoxelLevel) {
    this.T = host.tuning;
    this.s = newState(level);
    this.total = this.s.total;
    this.node = box('voxel', host.stage);
    this.yawF = yawDeg(this.s.yaw);
    this.pitchF = pitchDeg(this.s.pitch);
    this.build();
  }

  private num(k: string, d: number): number {
    const v = this.T[k];
    return typeof v === 'number' ? v : d;
  }

  // ---------------------------------------------------------------- 搭场地

  private build(): void {
    setBackArt(this.num('backArt', 0.9));
    // docs/11 第 2 节：雕像约 47%、栖位约 9%、备选区约 23%（道具栏、顶栏是外壳的）
    const a = this.host.area;
    const top = a.y + a.h / 2;
    const bottom = a.y - a.h / 2;
    const cols = this.level.cols;
    this.rows = a.h >= this.num('tallAt', 820) ? 3 : 2;
    this.colW = Math.min(this.num('colMax', 150), (a.w - 24) / cols);
    this.U = Math.min(this.num('unit', 112), this.colW - 18);
    this.rowGap = this.U * this.num('rowGap', 0.86);
    // lanesLift：龙蛋区离道具栏再抬高多少；bayGap：栖位行和第一排蛋之间多留多少（tuning.json；复测 1.3.7 按定稿
    // ui_page_game 量：9:16 下栖位中心约 46%、三排蛋约 58 / 67 / 76%，原来分别低了 6 和 2–3 个百分点）
    const lanesH = this.U + (this.rows - 1) * this.rowGap + 18;
    this.lanesTop = bottom + this.num('lanesLift', 0) + lanesH;
    // 下排一排 5 个巢（用户 2026-12-03：一排 5 个、放大）；上排两端的广告格和中间的备用排压在雕像下沿两边，只让出一部分高度
    this.baySize = Math.min(this.num('bay', 132), (a.w - 24) / ROW - 14);
    const baysH = this.baySize + 26;
    this.baysY = this.lanesTop + this.num('bayGap', 0) + baysH / 2;
    const modelBottom = this.baysY + this.baySize * (0.5 + this.num('topRowShare', 0.4)) + 8;
    const modelTop = top - 6;
    this.modelY = (modelTop + modelBottom) / 2;
    this.modelH = modelTop - modelBottom;

    // ---- 雕像：背后垫一团柔光（和背景拉开），下面一小片影子
    const g = this.s.grid;
    const R = Math.hypot(g.sx, g.sy, g.sz) / 2;
    const fit = this.num('modelFit', 0.86);
    const cell = Math.min(this.num('cellMax', 62), this.modelH / (2 * R * fit), (a.w - 30) / (2 * R * fit));
    const halo = img(this.node, 'kit/fx_glow', cell * R * 3.3, cell * R * 3.3, 'halo');
    at(halo, a.x, this.modelY);
    opacity(halo).opacity = this.num('haloAlpha', 70);
    const colors: number[] = [];
    for (let i = 0; i < COLOR_CHARS.length; i++) colors.push(pieceRgb(i));
    const extra: Partial<ModelLook> = typeof this.T.look === 'object' && this.T.look !== null ? (this.T.look as Partial<ModelLook>) : {};
    const look = { ...DEFAULT_LOOK, ...extra };
    this.model = new VoxelModel(this.node, g, colors, cell, look, blockTiles(this.level));
    at(this.model.node, a.x, this.modelY);
    this.model.setView(this.yawF, this.pitchF);

    // ---- 拖动转雕像：备选区上面整块都能拖（栖位上的龙不接触摸）
    const dragH = top - this.lanesTop;
    const drag = box('drag', this.node, a.w, dragH);
    at(drag, a.x, this.lanesTop + dragH / 2);
    drag.on(Node.EventType.TOUCH_START, () => this.onDragStart());
    drag.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => this.onDrag(e));
    drag.on(Node.EventType.TOUCH_END, () => (this.dragging = false));
    drag.on(Node.EventType.TOUCH_CANCEL, () => (this.dragging = false));

    // ---- 备选区：不画底板，每列一道很淡的轨（docs/11 第 2 节）+ 每个位置一个点击区
    this.padLayer = box('pads', this.node);
    for (let c = 0; c < cols; c++) {
      const x = this.lanePos(c, 0).x;
      const rail = rounded(this.padLayer, this.U * 0.9, lanesH - 4, this.U * 0.3, new Color(255, 255, 255, 255), this.num('railAlpha', 14), 'rail');
      at(rail, x, bottom + lanesH / 2);
    }
    for (let c = 0; c < cols; c++) {
      for (let k = 0; k < this.rows; k++) {
        const p = this.lanePos(c, k);
        const zone = box(`lane${c}_${k}`, this.node, this.colW - 6, k === 0 ? this.U : this.rowGap);
        at(zone, p.x, p.y);
        // 手指一落就有回应（竞品 Hungry Birds：按下压到 0.94）：压这一格最前面那颗蛋，抬手才算点
        onTap(zone, () => this.tapUnit(c, k), { press: 0, sound: null, onPress: (down) => this.pressUnit(c, k, down) });
      }
      const tag = text(this.padLayer, '', 24, { sharp: 2 });
      const last = this.lanePos(c, this.rows - 1);
      at(tag.node, last.x + this.U * 0.36, last.y - this.U * 0.3);
      this.moreTags.push(tag);
    }
    // 下排五只巢下面一条石台（docs/11 7.1；定稿 ui_page_game_nests_v2.png）
    const l0 = this.bayPos(0);
    const l1 = this.bayPos(ROW - 1);
    const ledgeH = this.baySize * 0.36;
    const ledge = plate(this.padLayer, 'a/nest_ledge', l1.x - l0.x + this.baySize * 1.3, ledgeH, 'ledge');
    at(ledge, this.host.area.x, this.baysY - this.baySize * 0.62);
    this.unitLayer = box('units', this.node);
    this.shotLayer = box('shots', this.node);
    this.tipLayer = box('tips', this.node);
    this.buildBays(false);
    this.buildUnits();
  }

  /** 栖位的垫子：一直画满 MAX_BAYS 个位置，开着的亮、没开的是锁着的「+」（点了走加栖位道具）；加位时那一格亮起来 */
  private buildBays(pop: boolean): void {
    const n = this.s.bays.length;
    const had = this.openPads;
    this.stopWarn();
    for (const p of this.pads) p.destroy();
    this.pads = [];
    // 锁着的「+1」位只在加栖位解锁以后画（第 1、2 关点了没反应，干脆不画，docs/01 1.6）
    const shown = this.host.skillOpen('bay') ? MAX_BAYS : n;
    for (let b = 0; b < shown; b++) {
      const p = this.bayPos(b);
      const pad = bayPad(this.padLayer, this.baySize, b < n ? 'open' : 'locked');
      at(pad, p.x, p.y);
      this.pads.push(pad);
      if (b >= n) onTap(pad, () => this.tapLocked(), { press: 0.92, sound: null });
      if (pop && b < n && b >= had) {
        fx.popIn(pad, 0.05, 0.4);
        fx.ring(this.shotLayer, p.x, p.y, this.baySize * 0.4, this.baySize * 1.3, undefined, 0.4);
      }
    }
    this.openPads = n;
    while (this.bayUnits.length < n) this.bayUnits.push(null);
  }

  /** 点了锁着的栖位：交给外壳走「加栖位」道具（有货直接用、没货去买 / 看广告） */
  private tapLocked(): void {
    if (this.host.isPaused() || this.s.status !== 'playing') return;
    this.host.requestSkill('bay');
  }

  /** 栖位垫子换状态（快满变红、复活还原） */
  private padState(b: number, state: PadState): void {
    const pad = this.pads[b];
    if (pad) paintPad(pad, this.baySize, state);
  }

  /** 按局面把备选区和栖位上的龙全部重建（开局、续局） */
  private buildUnits(): void {
    for (const u of this.units.values()) u.node.destroy();
    for (const u of this.bayUnits) u?.node.destroy();
    for (const u of this.spareUnits) u?.node.destroy();
    this.units.clear();
    this.bayUnits = this.s.bays.map(() => null);
    this.spareUnits = this.s.spare.map(() => null);
    this.s.lanes.forEach((lane) => {
      for (const qi of lane) {
        const def = this.level.queue[qi];
        this.units.set(qi, new UnitSprite(this.unitLayer, qi, def.color, def.ammo, this.U, pieceRgb(def.color), this.eggLook()));
      }
    });
    this.s.bays.forEach((unit, b) => {
      if (!unit) return;
      const u = new UnitSprite(this.unitLayer, unit.id, unit.color, unit.ammo, this.U, pieceRgb(unit.color));
      u.size = unit.size;
      const p = this.bayPos(b);
      at(u.node, p.x, p.y);
      u.setDocked(this.mirrorBay(b), false);
      u.setNest(this.baySize / this.nestK());
      const k = this.nestK() * (unit.size > 1 ? this.bigScale() : 1);
      u.node.setScale(k, k, 1);
      this.bayUnits[b] = u;
    });
    this.s.spare.forEach((unit, j) => {
      if (!unit) return;
      const u = new UnitSprite(this.unitLayer, unit.id, unit.color, unit.ammo, this.U, pieceRgb(unit.color));
      u.size = unit.size;
      const p = this.sparePos(j);
      at(u.node, p.x, p.y);
      u.setDocked(p.x > this.host.area.x + 1, false);
      const k = this.spareScale() * (unit.size > 1 ? this.bigScale() : 1);
      u.node.setScale(k, k, 1);
      this.spareUnits[j] = u;
    });
    this.updateLedge();
    this.layoutLanes(false);
  }

  private bigScale(): number {
    return this.num('mergeScale', 1.22);
  }

  /** 坐巢的龙比备选区的蛋放大多少：龙高 ≈ 巢宽 × nestUnit（巢放大了，龙跟着大，用户 2026-12-03） */
  private nestK(): number {
    return Math.max(1, (this.baySize * this.num('nestUnit', 1.35)) / this.U);
  }

  /** 右半边的栖位：小龙背面图镜像，侧身朝中间的雕像（背面图本身朝右上） */
  private mirrorBay(b: number): boolean {
    return this.bayPos(b).x > this.host.area.x + 1;
  }

  /** 第 b 个栖位：0–4 下排一排；5、6 是多开的两格，在下排最左、最右那只的正上方（先开左边） */
  private bayPos(b: number): { x: number; y: number } {
    const gap = Math.min(this.baySize + 16, (this.host.area.w - 16) / ROW);
    if (b >= ROW) {
      const under = b === ROW ? 0 : ROW - 1;
      return { x: this.bayPos(under).x, y: this.topRowY() };
    }
    return { x: this.host.area.x + (b - (ROW - 1) / 2) * gap, y: this.baysY };
  }

  /** 上排（两端的广告格、中间的备用排）的高度 */
  private topRowY(): number {
    return this.baysY + this.baySize * this.num('topRowUp', 1.08);
  }

  /** 备用排第 j 格：上排中间 3 格（夹在两端的广告格之间），小一号 */
  private sparePos(j: number): { x: number; y: number } {
    const first = Math.round((ROW - MAX_SPARE) / 2);
    return { x: this.bayPos(first + j).x, y: this.topRowY() - this.baySize * 0.1 };
  }

  private spareScale(): number {
    return this.num('spareScale', 0.68);
  }

  /** 位号（栖位 0–5，备用排 SPARE_SLOT + j）→ 画面上的龙 */
  private unitAt(slot: number): UnitSprite | null {
    return slot >= SPARE_SLOT ? (this.spareUnits[slot - SPARE_SLOT] ?? null) : (this.bayUnits[slot] ?? null);
  }

  private setUnitAt(slot: number, u: UnitSprite | null): void {
    if (slot >= SPARE_SLOT) this.spareUnits[slot - SPARE_SLOT] = u;
    else this.bayUnits[slot] = u;
  }

  private slotPos(slot: number): { x: number; y: number } {
    return slot >= SPARE_SLOT ? this.sparePos(slot - SPARE_SLOT) : this.bayPos(slot);
  }

  /** 备用排的台子：备用排有龙时出现，空了收起 */
  private updateLedge(): void {
    const on = this.s.spare.some((u) => u !== null);
    if (on && !this.ledge) {
      const a = this.sparePos(0);
      const b = this.sparePos(MAX_SPARE - 1);
      const h = this.U * this.spareScale() * 0.42;
      this.ledge = rounded(this.padLayer, b.x - a.x + this.U * 0.8, h, h / 2, new Color(255, 255, 255, 255), this.num('ledgeAlpha', 60), 'ledge');
      at(this.ledge, this.host.area.x, a.y - this.U * this.spareScale() * 0.36);
      fx.popIn(this.ledge, 0, 0.3);
    } else if (!on && this.ledge) {
      this.ledge.destroy();
      this.ledge = null;
    }
  }

  private lanePos(c: number, k: number): { x: number; y: number } {
    const cols = this.level.cols;
    return { x: this.host.area.x + (c - (cols - 1) / 2) * this.colW, y: this.lanesTop - 16 - this.U / 2 - k * this.rowGap };
  }

  /** 备选区按局面排好：每列前 rows 条看得见（最前面的大、亮，后面的小、暗），再往后的收成「+N」 */
  private layoutLanes(anim: boolean): void {
    this.s.lanes.forEach((lane, c) => {
      for (let k = lane.length - 1; k >= 0; k--) {
        const u = this.units.get(lane[k]);
        if (!u) continue;
        const shown = k < this.rows;
        u.node.active = shown;
        if (!shown) continue;
        const p = this.lanePos(c, k);
        const sc = k === 0 ? 1 : this.num('backScale', 0.9);
        u.setDim(k > 0);
        u.node.setSiblingIndex(this.unitLayer.children.length - 1);
        if (anim) tween(u.node).to(0.18, { position: new Vec3(p.x, p.y, 0), scale: new Vec3(sc, sc, 1) }, { easing: E.outBack(1.4) }).start();
        else {
          at(u.node, p.x, p.y);
          u.node.setScale(sc, sc, 1);
        }
      }
      const more = lane.length - this.rows;
      this.moreTags[c].string = more > 0 ? `+${more}` : '';
    });
  }

  private mark(t: number): void {
    this.animEnd = Math.max(this.animEnd, this.clock + t);
  }

  // ---------------------------------------------------------------- 输入

  private onDragStart(): void {
    if (this.host.isPaused()) return;
    this.dragging = true;
    this.aim = null;
    this.clearHint();
  }

  private onDrag(e: EventTouch): void {
    if (!this.dragging || this.host.isPaused()) return;
    const d = e.getUIDelta();
    const k = this.num('dragDeg', 0.42);
    this.yawF += d.x * k;
    this.pitchF = Math.max(PITCH_MIN_DEG, Math.min(PITCH_MAX_DEG, this.pitchF - d.y * k));
    this.model.setView(this.yawF, this.pitchF);
    // 规则层只认整格：跨了格才告诉它（看得见哪些方块跟着变）
    setView(this.s, yawStepOf(this.yawF), pitchStepOf(this.pitchF));
    this.dry = 0;
  }

  /** 按下 / 松开时压一下被按的那颗蛋（只是表现，不改规则） */
  private pressUnit(c: number, k: number, down: boolean): void {
    const id = this.s.lanes[c]?.[k];
    const u = id === undefined ? null : this.units.get(id);
    if (!u?.body.isValid) return;
    const q = down ? this.num('pressScale', 0.94) : 1;
    tween(u.body).to(down ? 0.06 : 0.08, { scale: new Vec3(q, q, 1) }, { easing: E.outQuad }).start();
  }

  /** 每列上一次接受点击的时刻（场地的钟）：同一列 0.25 秒内不接第二下，快速连点不会派出两条 */
  private lastTap: number[] = [];

  private tapUnit(c: number, k: number): void {
    if (this.host.isPaused() || this.s.status !== 'playing') return;
    const lane = this.s.lanes[c];
    if (!lane || k >= lane.length) return;
    if (this.clock - (this.lastTap[c] ?? -9) < this.num('tapGap', 0.25)) return;
    this.lastTap[c] = this.clock;
    const skill = this.pending;
    // 清色：点哪颗蛋就清哪种颜色
    if (skill?.id === 'clear') return this.clearPick(this.level.queue[lane[k]].color);
    if (skill && k > 0) {
      // 点名道具：后排的也能叫出来；真能叫才扣次数
      if (freeBay(this.s) < 0) return this.reject(c, k);
      if (!skill.pay()) return this.cancelSkill();
      this.cancelSkill();
      this.send(pickMove(c, k), false);
      return;
    }
    if (skill) this.cancelSkill();
    if (k > 0) return this.reject(c, k);
    if (!this.send(c, true)) this.reject(c, 0);
  }

  /** 派一条龙（m = 列号，或点名的那一步）；派不了返回 false */
  private send(m: number, move: boolean): boolean {
    const ev = apply(this.s, m);
    if (ev.length === 0) return false;
    this.clearHint();
    this.play(ev);
    this.host.onEvents(ev, move);
    this.host.skillsChanged();
    return true;
  }

  /** 点不了：这条龙晃一晃；是因为没空位就让栖位闪一下（不震整屏、不弹窗） */
  private reject(c: number, k: number): void {
    feedback('reject');
    const u = this.units.get(this.s.lanes[c][k]);
    if (u) fx.shake(u.node, 7);
    if (k > 0) {
      const front = this.units.get(this.s.lanes[c][0]);
      if (front) jiggle(front.body, 6);
      return;
    }
    if (freeBay(this.s) >= 0) return;
    for (let b = 0; b < this.s.bays.length; b++) {
      this.padState(b, 'warn');
      fx.delay(this.pads[b], 0.4, () => this.padState(b, 'open'));
    }
  }

  // ---------------------------------------------------------------- 播事件

  private play(ev: GameEvent[]): void {
    for (const e of ev) {
      switch (e.type) {
        case 'deploy':
          this.playDeploy(e.id as number, e.bay as number);
          break;
        case 'merge':
          this.playMerge(e.from as number[], e.bay as number, e.color as number, e.ammo as number, e.size as number);
          break;
        case 'shots':
          if (e.sweep === true) this.playSweep(e.list as Shot[]);
          else this.playShots(e.list as Shot[]);
          break;
        case 'leave':
          this.playLeave(e.bay as number);
          break;
        case 'view':
          this.aim = { yaw: yawDeg(e.yaw as number), pitch: pitchDeg(e.pitch as number) };
          break;
        case 'bay':
          this.buildBays(true);
          feedback('success', 0.4);
          break;
        case 'revive':
          this.buildBays(true);
          this.playRevive((e.moved as { from: number; to: number }[] | undefined) ?? []);
          feedback('success', 0.4);
          break;
        case 'clear':
          this.playClear(e.color as number, e.cells as number[], e.units as { slot: number; id: number }[], e.queued as number[]);
          break;
        case 'lost':
          for (let b = 0; b < this.s.bays.length; b++) this.padState(b, 'warn');
          break;
      }
    }
    this.updateWarn();
  }

  /** 正在红闪的那个空栖位（-1 = 没有） */
  private warned = -1;

  /**
   * 快满预警（docs/11 第 3 节）：只剩 1 个空栖位、栖位上的龙在这个角度都收不到时，那个空位红色呼吸（0.4 秒变淡、0.4 秒回来），
   * 告诉玩家「再放错一个就卡住」。做法照竞品 Hungry Birds（slots.ts warn）
   */
  private updateWarn(): void {
    const free: number[] = [];
    this.s.bays.forEach((u, b) => {
      if (!u) free.push(b);
    });
    const at0 = this.s.status === 'playing' && free.length === 1 && !this.anyInSight() ? free[0] : -1;
    if (at0 === this.warned) return;
    this.stopWarn();
    this.warned = at0;
    // 救场道具发光、小手指第一个（竞品 Hungry Birds 的 nudge；外壳只亮已解锁的）：加栖位 → 点名 → 洗牌。
    // 还能加栖位时，小手直接指场地里那个「+1」位（docs/01 1.6：玩家想要的那一刻就在眼前），道具栏只亮点名、洗牌
    const slot = at0 >= 0 && this.host.skillOpen('bay') && !this.skillOff('bay') && this.pads[this.s.bays.length];
    if (slot) {
      const q = slot.position;
      this.padFinger = fingerAt(this.tipLayer, q.x, q.y);
    }
    this.host.skillsChanged(at0 >= 0 ? RESCUE.filter((id) => !this.skillOff(id) && !(slot && id === 'bay')) : null);
    if (at0 < 0 || !this.pads[at0]) return;
    this.padState(at0, 'warn');
    const op = opacity(this.pads[at0]);
    const half = this.num('warnPulse', 0.4);
    tween(op).repeatForever(tween(op).to(half, { opacity: 150 }).to(half, { opacity: 255 })).start();
    haptic(1);
  }

  /** 栖位上的龙在当前视角下还有没有收得到的方块（有就不算卡住，不闪） */
  private anyInSight(): boolean {
    const sight = sightOf(this.s);
    return fielded(this.s).some(([, u]) => sight.byColor[u.color].length > 0);
  }

  /** 快满时指着「+1」位的小手 */
  private padFinger: Node | null = null;

  /** 停掉红闪，那个栖位还原成普通空位 */
  private stopWarn(): void {
    if (this.padFinger?.isValid) this.padFinger.destroy();
    this.padFinger = null;
    const b = this.warned;
    this.warned = -1;
    const pad = this.pads[b];
    if (b < 0 || !pad?.isValid) return;
    Tween.stopAllByTarget(opacity(pad));
    opacity(pad).opacity = 255;
    if (b < this.openPads && this.s.status === 'playing') this.padState(b, 'open');
  }

  /** 蛋上数字的位置和大小（tuning.json，照 v4 效果图） */
  private eggLook(): EggLook {
    return { numY: this.num('eggNumY', -0.09), numSize: this.num('eggNumSize', 0.3) };
  }

  /** 复活：最后放上的几条龙一条接一条跳到上面的备用排（缩小一号），腾出的栖位亮回来 */
  private playRevive(moved: { from: number; to: number }[]): void {
    const dur = this.num('spareFly', 0.32);
    const gap = this.num('spareGap', 0.08);
    moved.forEach((m, i) => {
      const u = this.bayUnits[m.from];
      this.bayUnits[m.from] = null;
      if (!u) return;
      this.setUnitAt(m.to, u);
      const p = this.slotPos(m.to);
      const k = this.spareScale() * (u.size > 1 ? this.bigScale() : 1);
      const wait = 0.15 + i * gap;
      u.readyAt = this.clock + wait + dur + 0.05;
      fx.delay(u.node, wait, () => {
        if (!u.node.isValid) return;
        u.setNest(null);
        u.setDocked(p.x > this.host.area.x + 1, true);
        u.fly(true);
        tween(u.node).to(dur, { scale: new Vec3(k, k, 1) }).start();
        fx.flyArc(u.node, p.x, p.y, dur, this.U * 0.4, 'quadOut', () => {
          if (!u.node.isValid) return;
          u.fly(false);
          land(u.body, 0, 0.2);
          sound('land');
        });
      });
    });
    while (this.spareUnits.length < this.s.spare.length) this.spareUnits.push(null);
    this.updateLedge();
    this.mark(0.15 + moved.length * gap + dur + 0.2);
  }

  private playDeploy(id: number, bay: number): void {
    const u = this.units.get(id);
    if (!u) return;
    this.units.delete(id);
    this.bayUnits[bay] = u;
    u.node.active = true;
    u.setDim(false);
    u.node.setSiblingIndex(this.unitLayer.children.length - 1);
    const p = this.bayPos(bay);
    const dur = this.num('deployFly', 0.26) / this.speed;
    feedback('tap');
    // 龙蛋（docs/01 第 3 节）：原地破壳——蛋壳上下两半飞开、小龙正面蹦出来招呼一下，再起飞
    let wait = 0;
    if (u.isEgg) {
      // 壳一碎就起飞，不原地停（竞品研究：点到落位压到 ≤0.32 秒）；蹦一下的弹跳放在飞行途中做完
      wait = this.num('hatch', 0.06) / this.speed;
      const pop = this.num('hatchPop', 0.2);
      const x = u.node.position.x;
      const y = u.node.position.y;
      hatchShell(this.shotLayer, x, y, pieceRgb(u.color), this.U);
      u.hatch();
      Tween.stopAllByTarget(u.body);
      u.body.setScale(0.7, 0.7, 1);
      tween(u.body)
        .to(pop * 0.55, { scale: new Vec3(1.12, 1.12, 1) }, { easing: E.outBack() })
        .to(pop * 0.45, { scale: new Vec3(1, 1, 1) })
        .start();
      sound('land');
    }
    const go = (): void => {
      if (!u.node.isValid) return;
      // 空中扇翅膀（活的小龙），落进巢收起；飞的途中放大到坐巢的大小
      u.fly(true);
      const nk = this.nestK();
      tween(u.node).to(dur, { scale: new Vec3(nk, nk, 1) }).start();
      // 飞到一半转身：背面朝玩家、脸朝雕像（docs/01 第 3 节）
      fx.delay(u.node, dur * 0.4, () => u.node.isValid && u.setDocked(this.mirrorBay(bay), true));
      // 落进巢：前沿在快落地时叠上来（飞行途中不挡）
      fx.delay(u.node, dur * 0.85, () => u.node.isValid && u.setNest(this.baySize / this.nestK()));
      fx.flyArc(u.node, p.x, p.y, dur, this.U * 0.5, 'quadOut', () => {
        if (!u.node.isValid) return;
        u.fly(false);
        land(u.body, 0, 0.2);
        landDust(this.shotLayer, p.x, p.y - this.baySize * 0.32, this.baySize);
        sound('land');
      });
    };
    if (wait > 0) fx.delay(u.node, wait, go);
    else go();
    u.readyAt = this.clock + wait + dur + 0.04;
    this.mark(wait + dur + 0.2);
    this.layoutLanes(true);
  }

  private playMerge(from: number[], bay: number, color: number, ammo: number, size: number): void {
    const three = from.map((b) => this.bayUnits[b]);
    const keep = three[0];
    if (!keep) return;
    for (const b of from) this.bayUnits[b] = null;
    this.bayUnits[bay] = keep;
    const p = this.bayPos(bay);
    let wait = 0;
    for (const u of three) if (u) wait = Math.max(wait, u.readyAt - this.clock);
    wait = Math.max(0, wait) + 0.06;
    const slide = 0.2;
    three.forEach((u, i) => {
      if (!u) return;
      tween(u.node)
        .delay(wait)
        .to(slide, { position: new Vec3(p.x, p.y, 0) }, { easing: E.inQuad })
        .call(() => {
          if (i > 0) u.node.destroy();
        })
        .start();
    });
    const big = this.bigScale() * this.nestK();
    fx.delay(this.node, wait + slide, () => {
      if (!keep.node.isValid) return;
      keep.size = size;
      keep.setAmmo(ammo);
      keep.node.setScale(big * 0.6, big * 0.6, 1);
      tween(keep.node).to(0.3, { scale: new Vec3(big, big, 1) }, { easing: E.outBack(2) }).start();
      mergeBurst(this.shotLayer, p.x, p.y, pieceRgb(color), this.U);
      feedback('big', 0.4, this.host.stage);
    });
    keep.readyAt = this.clock + wait + slide + 0.3;
    this.mark(wait + slide + 0.4);
  }

  private playShots(list: Shot[]): void {
    const stagger = this.num('shotStagger', 0.045) / this.speed;
    list.forEach((sh, i) => {
      const u = this.unitAt(sh.bay);
      if (!u) {
        // 没有对应的节点（不该发生）：直接让方块没掉，画面和规则别对不上
        this.impact(sh.cell, sh.color);
        return;
      }
      const wait = Math.max(0, u.readyAt - this.clock) + i * stagger;
      u.lastShotAt = this.clock + wait;
      fx.delay(this.node, wait, () => this.fire(u, sh));
      this.mark(wait + this.num('shotMax', 0.2) / this.speed + 0.12);
    });
  }

  /**
   * 收尾一口气收完（docs/01 1.4）：剩下的方块各自从雕像上朝收它的那条龙飞，在 块数 × sweepPer 秒（夹在 sweepMin–sweepMax）里错开，不喷光球。
   * 用户 2026-12-03：原来 0.3 秒全飞完，「没反应过来就结束了」，改成按块数拉长：比一口一口喷快，但看得清
   * 飞的碎块最多 sweepChips 块（再多手机吃不消），多出来的只闪一下就没；声音每几块响一下
   */
  private playSweep(list: Shot[]): void {
    const spread = Math.min(this.num('sweepMax', 2), Math.max(this.num('sweepMin', 0.8), list.length * this.num('sweepPer', 0.03))) / this.speed;
    const chips = this.num('sweepChips', 160);
    let last = 0;
    list.forEach((sh, i) => {
      const u = this.unitAt(sh.bay);
      // 错开用固定的散列（不用随机数）：同一局重放画面一样
      const jitter = (((i * 2654435761) >>> 0) % 1000) / 1000;
      const wait = Math.max(0, (u?.readyAt ?? 0) - this.clock) + jitter * spread;
      last = Math.max(last, wait);
      if (u) u.lastShotAt = Math.max(u.lastShotAt, this.clock + wait);
      fx.delay(this.node, wait, () => {
        if (!this.node.isValid || !this.model.has(sh.cell)) return;
        const p = this.model.placeCell(sh.cell);
        this.model.remove(sh.cell);
        this.gone++;
        const rgb = pieceRgb(sh.color);
        if (u?.node.isValid && i < chips) {
          const q = u.node.position;
          collectBack(this.shotLayer, p.x, p.y, { x: q.x, y: q.y + u.side * 0.3 * u.node.scale.y }, rgb, this.model.cellSize);
          if (i % 4 === 0) fx.punch(u.body, 1.06, 0.1);
          u.setAmmo(Math.min(u.ammo, sh.ammo));
        } else {
          popCube(this.shotLayer, p.x, p.y, rgb, this.model.cellSize, 0);
        }
        if (i % 6 === 0) sound('pop1', Math.min(6, Math.floor(i / 6)), 0.6);
      });
    });
    for (const sh of list) {
      const u = this.unitAt(sh.bay);
      if (u) fx.delay(this.node, last + 0.05, () => u.node.isValid && u.setAmmo(Math.min(u.ammo, sh.ammo)));
    }
    this.mark(last + 0.6);
  }

  /** 一条龙喷一口：数字减一、身体一顿、光球飞向那块方块 */
  private fire(u: UnitSprite, sh: Shot): void {
    if (!u.node.isValid) return this.impact(sh.cell, sh.color);
    u.setAmmo(sh.ammo);
    fx.punch(u.body, 1.09, 0.12);
    // 坐巢的龙收方块时蹬巢起飞、悬在巢口上方吐息（docs/11 7.1；tuning hoverBreath，0 = 关）
    if (u.nested && this.num('hoverBreath', 1) > 0) {
      u.hoverUntil = this.clock + this.num('hoverHold', 0.5) / this.speed;
      u.hover(true, u.side * this.num('hoverLift', 0.26));
    }
    const x0 = u.node.position.x;
    const y0 = u.node.position.y + (u.side * 0.34 + u.lifted) * u.node.scale.y;
    const end = this.model.placeCell(sh.cell);
    const d = Math.hypot(end.x - x0, end.y - y0);
    const dur = Math.max(this.num('shotMin', 0.08), Math.min(this.num('shotMax', 0.2), d / this.num('shotSpeed', 3200))) / this.speed;
    const rgb = pieceRgb(sh.color);
    puff(this.shotLayer, x0, y0, () => this.model.placeCell(sh.cell), rgb, Math.max(14, this.model.cellSize * 0.42), dur, () => this.impact(sh.cell, sh.color, u));
  }

  /** 光球到了：这块方块被收走（一团柔光 + 亮片），同色小方块飘回喷它的那条龙 */
  private impact(cell: number, color: number, by?: UnitSprite): void {
    if (!this.node.isValid || !this.model.has(cell)) return;
    const p = this.model.placeCell(cell);
    this.model.remove(cell);
    this.gone++;
    popCube(this.shotLayer, p.x, p.y, pieceRgb(color), this.model.cellSize, this.num('popSparks', 2));
    if (by?.node.isValid) {
      const q = by.node.position;
      collectBack(this.shotLayer, p.x, p.y, { x: q.x, y: q.y + by.side * 0.3 * by.node.scale.y }, pieceRgb(color), this.model.cellSize);
    }
    sound('pop1', 0, 0.7);
  }

  private playLeave(bay: number): void {
    const u = this.unitAt(bay);
    if (!u) return;
    this.setUnitAt(bay, null);
    u.setMood('busy');
    fx.delay(this.node, Math.max(0, u.lastShotAt - this.clock) + 0.1, () => u.node.isValid && u.setNest(null));
    const wait = Math.max(0, u.lastShotAt - this.clock) + this.num('shotMax', 0.2) / this.speed + 0.05;
    this.mark(wait + 0.5);
    fx.delay(this.node, wait, () => {
      sound('fly', 0, 0.6);
      flyAway(u, this.shotLayer, pieceRgb(u.color), () => undefined);
    });
    if (bay >= SPARE_SLOT) fx.delay(this.node, wait + 0.3, () => this.node.isValid && this.updateLedge());
    // 一条龙喷完算一次「命中」（连击）
    const p = this.slotPos(bay);
    fx.delay(this.node, wait, () => {
      if (!this.node.isValid) return;
      this.host.hit((this.node.getComponent(UITransform) as UITransform).convertToWorldSpaceAR(new Vec3(p.x, p.y, 0)), 0.4);
    });
  }

  // ---------------------------------------------------------------- 每帧

  tick(dt: number): void {
    this.clock += dt;
    if (this.aim) this.turnToAim(dt);
    this.model.flush();
    this.moodT += dt;
    if (this.moodT >= this.num('moodEvery', 0.3)) {
      this.moodT = 0;
      this.updateMoods();
    }
    if (this.s.status !== 'playing' || this.aim) return;
    this.fireT += dt * this.speed;
    const every = this.num('fire', 0.3);
    if (this.fireT < every) return;
    this.fireT = Math.min(this.fireT - every, every);
    if (!anyFielded(this.s)) return;
    const ev = apply(this.s, MOVE_TICK);
    const fired = ev.some((e) => e.type === 'shots');
    if (ev.length > 0) this.play(ev);
    if (fired) {
      this.dry = 0;
    } else if (this.s.status === 'playing') {
      // 有龙却喷不出：等一小会儿还这样，就提示「转一转」（换个角度才打得到）
      this.dry += every;
      if (this.dry >= this.num('rotateHintAfter', 1.5) && !this.dragging && !this.hintNode && bestView(this.s)) {
        this.showRotateHint();
        this.dry = -this.num('rotateHintGap', 5);
      }
    }
    // 腾位、结束才交给外壳（存续局现场）；每一轮齐射都交太勤
    if (ev.some((e) => e.type === 'leave' || e.type === 'won' || e.type === 'lost')) {
      this.host.onEvents(ev, false);
      this.host.skillsChanged();
    }
  }

  private moodT = 0;

  /** 2 倍速（docs/01 4.24）：出手间隔、光球和小龙的飞行、上栖位前的停顿都除以它；界面动画、手感不变 */
  private speed = 1;

  setSpeed(k: number): void {
    this.speed = k >= 2 ? 2 : 1;
  }

  /**
   * 栖位上的龙的状态（docs/01 第 3 节，参考竞品 Hungry Birds）：这个角度看得见同色 = 在收；
   * 看不见但别的面露着 = 等转（摇头）；哪面都没露 = 没活（变暗）。转动雕像不走 play()，快满预警也在这里跟着刷
   */
  private updateMoods(): void {
    if (this.s.status !== 'playing') return;
    const sight = sightOf(this.s);
    let exp: number[] | null = null;
    for (const [b, unit] of fielded(this.s)) {
      const v = this.unitAt(b);
      if (v?.hovering && this.clock > v.hoverUntil) v.hover(false, 0);
      if (!v || this.clock < v.readyAt) continue;
      let m: Mood = 'busy';
      if (sight.byColor[unit.color].length === 0) {
        exp ??= exposure(this.s);
        m = exp[unit.color] > 0 ? 'look' : 'doze';
      }
      v.setMood(m);
    }
    this.updateWarn();
  }

  private turnToAim(dt: number): void {
    const aim = this.aim;
    if (!aim) return;
    const dy = ((((aim.yaw - this.yawF) % 360) + 540) % 360) - 180;
    const dp = aim.pitch - this.pitchF;
    const k = 1 - Math.exp(-dt * this.num('aimRate', 9));
    this.yawF += dy * k;
    this.pitchF += dp * k;
    if (Math.abs(dy) < 0.8 && Math.abs(dp) < 0.8) {
      this.yawF = aim.yaw;
      this.pitchF = aim.pitch;
      this.aim = null;
    }
    this.model.setView(this.yawF, this.pitchF);
  }

  private clearHint(): void {
    if (this.hintNode?.isValid) this.hintNode.destroy();
    this.hintNode = null;
  }

  private showRotateHint(): void {
    this.clearHint();
    const w = Math.min(300, this.host.area.w * 0.45);
    // 放在雕像中间偏上：上排中间是复活的备用排，放低了字压在备用排的龙上
    this.hintNode = swipeHint(this.tipLayer, this.host.area.x, this.modelY + this.modelH * 0.02, w, tr('VOX_HINT_ROTATE'));
  }

  // ---------------------------------------------------------------- GameView

  start(intro: boolean): void {
    if (!intro) return;
    const m = this.model.node;
    m.setScale(0.6, 0.6, 0.6);
    tween(m).to(0.45, { scale: new Vec3(1, 1, 1) }, { easing: E.outBack(1.6) }).start();
    this.pads.forEach((p, i) => fx.popIn(p, 0.12 + i * 0.04, 0.32));
    let i = 0;
    for (const u of this.units.values()) if (u.node.active) fx.popIn(u.body, 0.2 + (i++ % 6) * 0.03, 0.32);
    this.mark(0.6);
  }

  status(): RoundStatus {
    return this.s.status;
  }

  counter(): number {
    return 0;
  }

  goals(): GoalView[] {
    return [];
  }

  result(): RoundResult {
    return result(this.s);
  }

  /** 复活 = 最后放上的 3 条龙挪到备用排（docs/01 1.7）；挪不动、备选区也空了时复活没用，不让玩家白付 */
  canRevive(): boolean {
    return canRevive(this.s);
  }

  revive(): void {
    const ev = revive(this.s);
    for (let b = 0; b < this.pads.length; b++) if (b < this.openPads) this.padState(b, 'open');
    this.play(ev);
    this.host.onEvents(ev, false);
    this.host.skillsChanged();
  }

  useSkill(id: string, pay: () => boolean): string | null {
    if (this.s.status !== 'playing') return 'UI_SKILL_NO_EFFECT';
    if (this.skillOff(id)) return 'UI_SKILL_NO_EFFECT';
    if (id === 'pick') {
      this.pending = { id, pay };
      this.host.targetHint('SKILL_TARGET_PICK');
      this.glowPickable(true);
      return 'target';
    }
    if (id === 'clear') {
      this.pending = { id, pay };
      this.host.targetHint('SKILL_TARGET_CLEAR');
      this.showPalette();
      return 'target';
    }
    if (id !== 'bay') return 'UI_SKILL_NO_EFFECT';
    if (!pay()) return null;
    const ev = apply(this.s, MOVE_BAY);
    this.play(ev);
    this.host.onEvents(ev, false);
    this.host.skillsChanged();
    return null;
  }

  /** 加栖位是救场道具：第一次教它要等快满预警亮起来（只剩 1 个空栖位、谁都收不到）的那一刻（docs/01 1.6）；别的道具一开局就教 */
  quietHints(on: boolean): void {
    for (const n of [this.padFinger, this.hintNode]) if (n?.isValid) n.active = !on;
  }

  tutorReady(id: string): boolean {
    if (id !== 'bay') return true;
    return this.warned >= 0 && !this.skillOff('bay');
  }

  skillOff(id: string): boolean {
    if (id === 'pick') return freeBay(this.s) < 0 || !this.s.lanes.some((l) => l.length > 1);
    if (id === 'clear') return this.s.total === 0;
    if (id === 'bay') return this.s.bays.length >= MAX_BAYS;
    return true;
  }

  cancelSkill(): void {
    this.pending = null;
    this.host.targetHint(null);
    this.glowPickable(false);
    this.hidePalette();
  }

  /** 点名等着点目标时：后排看得见的蛋全亮起来（不再半透明，数字照样藏着）、一跳一跳（用户 2026-12-03：原来点了像没反应） */
  private glowing: UnitSprite[] = [];

  private glowPickable(on: boolean): void {
    for (const u of this.glowing) {
      if (!u.node.isValid) continue;
      Tween.stopAllByTarget(u.body);
      u.body.setScale(1, 1, 1);
    }
    this.glowing = [];
    if (!on) {
      this.layoutLanes(false);
      return;
    }
    this.s.lanes.forEach((lane) => {
      for (let k = 1; k < Math.min(lane.length, this.rows); k++) {
        const u = this.units.get(lane[k]);
        if (!u?.node.isValid) continue;
        // 不再半透明，但数字照样不露（只有第一排显示数字，docs/01 第 3 节）
        opacity(u.node).opacity = 255;
        const d = k * 0.08;
        tween(u.body)
          .delay(d)
          .repeatForever(
            tween(u.body)
              .to(0.22, { scale: new Vec3(1.1, 1.1, 1) }, { easing: E.outQuad })
              .to(0.28, { scale: new Vec3(1, 1, 1) }, { easing: E.inQuad })
              .delay(0.25),
          )
          .start();
        this.glowing.push(u);
      }
    });
  }

  /** 清色的选色条：场地上方一排还剩的颜色（每色一条小龙），点一条就清这种颜色 */
  private palette: Node | null = null;

  private showPalette(): void {
    this.hidePalette();
    const colors: number[] = [];
    for (let c = 0; c < this.s.left.length; c++) if (this.s.left[c] > 0) colors.push(c);
    const cell = Math.min(this.num('paletteCell', 104), (this.host.area.w - 40) / Math.max(1, colors.length));
    const w = cell * colors.length + 24;
    const h = cell + 24;
    const bar = box('palette', this.tipLayer, w, h);
    const bg = rounded(bar, w, h, h * 0.3, new Color(30, 20, 60, 255), 200, 'bg');
    bg.setSiblingIndex(0);
    // 放在栖位行和雕像之间偏上：不挡备选区（蛋也能点来选色）
    at(bar, this.host.area.x, this.modelY - this.modelH * 0.36);
    colors.forEach((c, i) => {
      const x = (i - (colors.length - 1) / 2) * cell;
      const d = img(bar, unitFrame(c), cell * 0.92, cell * 0.92, `c${c}`);
      at(d, x, 0);
      fx.popIn(d, i * 0.03, 0.25);
      onTap(d, () => this.clearPick(c), { press: 0.9 });
    });
    fx.popIn(bar, 0, 0.2);
    this.palette = bar;
  }

  private hidePalette(): void {
    if (this.palette?.isValid) this.palette.destroy();
    this.palette = null;
  }

  /** 选定了要清的颜色：真清得掉才扣次数 */
  private clearPick(color: number): void {
    const skill = this.pending;
    if (!skill || skill.id !== 'clear' || this.host.isPaused() || this.s.status !== 'playing') return;
    if (this.s.left[color] <= 0) return;
    if (!skill.pay()) return this.cancelSkill();
    this.cancelSkill();
    const ev = apply(this.s, MOVE_CLEAR + color);
    if (ev.length === 0) return;
    this.clearHint();
    this.play(ev);
    this.host.onEvents(ev, true);
    this.host.skillsChanged();
  }

  /**
   * 清色（docs/01 1.6）：一圈大光环从雕像中心散开，这种颜色的方块在 0.5–1.2 秒里错开着一块块炸成亮片；
   * 栖位、备用排上这种颜色的龙欢呼着飞走，备选区里这种颜色的蛋缩没，后面的往前补
   */
  private playClear(color: number, cells: number[], units: { slot: number; id: number }[], queued: number[]): void {
    const rgb = pieceRgb(color);
    feedback('big', 0.5, this.host.stage);
    sound('fly', 0, 0.8);
    fx.ring(this.shotLayer, this.host.area.x, this.modelY, this.modelH * 0.1, this.modelH * 0.7, undefined, 0.5);
    const spread = Math.min(this.num('clearMax', 1.2), Math.max(this.num('clearMin', 0.5), cells.length * 0.01));
    const chips = this.num('sweepChips', 160);
    let last = 0;
    cells.forEach((cell, i) => {
      const jitter = (((i * 2654435761) >>> 0) % 1000) / 1000;
      const wait = 0.15 + jitter * spread;
      last = Math.max(last, wait);
      fx.delay(this.node, wait, () => {
        if (!this.node.isValid || !this.model.has(cell)) return;
        const p = this.model.placeCell(cell);
        this.model.remove(cell);
        this.gone++;
        if (i < chips) popCube(this.shotLayer, p.x, p.y, rgb, this.model.cellSize, i % 3 === 0 ? 1 : 0);
        if (i % 6 === 0) sound('pop1', Math.min(6, Math.floor(i / 6)), 0.5);
      });
    });
    for (const { slot } of units) {
      const u = this.unitAt(slot);
      if (!u) continue;
      this.setUnitAt(slot, null);
      u.setNest(null);
      fx.delay(this.node, 0.2, () => u.node.isValid && flyAway(u, this.shotLayer, rgb, () => undefined));
    }
    for (const qi of queued) {
      const u = this.units.get(qi);
      this.units.delete(qi);
      if (!u?.node.isValid) continue;
      if (u.node.active) puff(this.shotLayer, u.node.position.x, u.node.position.y, () => ({ x: this.host.area.x, y: this.modelY }), rgb, this.U * 0.3, 0.35, () => undefined);
      tween(u.node)
        .to(0.18, { scale: new Vec3(0, 0, 1) }, { easing: E.inBack() })
        .call(() => u.node.destroy())
        .start();
    }
    fx.delay(this.node, 0.2, () => this.node.isValid && this.layoutLanes(true));
    if (units.some((x) => x.slot >= SPARE_SLOT)) fx.delay(this.node, 0.5, () => this.node.isValid && this.updateLedge());
    this.mark(last + 0.6);
  }

  /** 闲着不点：有龙等着换角度就提示转一转，不然指一条该派的龙 */
  hint(): void {
    if (this.s.status !== 'playing' || this.hintNode) return;
    const sight = sightOf(this.s);
    if (fielded(this.s).some(([, u]) => sight.byColor[u.color].length > 0)) return;
    if (anyFielded(this.s) && bestView(this.s)) return this.showRotateHint();
    const c = chooseDeploy(this.s, 'expert', () => this.rnd());
    if (c < 0) return;
    const u = this.units.get(this.s.lanes[c][0]);
    if (!u) return;
    jiggle(u.body, 6);
    this.hintNode = fingerAt(this.tipLayer, u.node.position.x, u.node.position.y);
  }

  private rnd(): number {
    const [a, v] = rngStep(this.botRng);
    this.botRng = a;
    return v;
  }

  /** 机器人替玩家走一步：现在打得到就等；换个角度打得到就转过去；都打不到才派下一条 */
  botStep(skill: BotSkill): boolean {
    if (this.s.status !== 'playing') return false;
    const sight = sightOf(this.s);
    if (fielded(this.s).some(([, u]) => sight.byColor[u.color].length > 0)) return true;
    const v = anyFielded(this.s) ? bestView(this.s) : null;
    if (v) {
      this.play(apply(this.s, viewMove(v.yaw, v.pitch)));
      return true;
    }
    const c = chooseDeploy(this.s, skill, () => this.rnd());
    if (c < 0) return false;
    return this.send(c, true);
  }

  busy(): boolean {
    return this.clock < this.animEnd || this.aim !== null;
  }

  snapshot(): unknown {
    const s = this.s;
    let cells = '';
    for (let i = 0; i < s.grid.cells.length; i++) cells += s.grid.cells[i] < 0 ? '.' : COLOR_CHARS[s.grid.cells[i]];
    const snap: Snap = {
      cells,
      lanes: s.lanes.map((l) => l.slice()),
      bays: s.bays.map((u) => (u ? { ...u } : null)),
      spare: s.spare.map((u) => (u ? { ...u } : null)),
      yaw: s.yaw,
      pitch: s.pitch,
      ticks: s.ticks,
      shots: s.shots,
      deploys: s.deploys,
      nextId: s.nextId,
      revived: s.revived,
      rng: s.rng,
    };
    return snap;
  }

  restore(snap: unknown): void {
    const o: Partial<Snap> | null = typeof snap === 'object' && snap !== null ? (snap as Partial<Snap>) : null;
    const s = this.s;
    if (!o || typeof o.cells !== 'string' || o.cells.length !== s.grid.cells.length || !Array.isArray(o.lanes) || !Array.isArray(o.bays)) return;
    s.left.fill(0);
    s.total = 0;
    for (let i = 0; i < o.cells.length; i++) {
      const c = colorOfChar(o.cells[i]);
      s.grid.cells[i] = c >= 0 ? c : -1;
      if (c >= 0) {
        s.left[c]++;
        s.total++;
      }
    }
    s.lanes = o.lanes.map((l) => l.slice());
    s.bays = o.bays.map((u) => (u ? { ...u } : null));
    s.spare = Array.isArray(o.spare) ? o.spare.map((u) => (u ? { ...u } : null)) : [];
    s.yaw = o.yaw ?? s.yaw;
    s.pitch = o.pitch ?? s.pitch;
    s.ticks = o.ticks ?? 0;
    s.shots = o.shots ?? 0;
    s.deploys = o.deploys ?? 0;
    s.nextId = o.nextId ?? s.nextId;
    s.revived = o.revived ?? 0;
    s.rng = o.rng ?? s.rng;
    s.version++;
    s.status = s.total === 0 ? 'won' : 'playing';
    this.model.reset(s.grid);
    this.yawF = yawDeg(s.yaw);
    this.pitchF = pitchDeg(s.pitch);
    this.aim = null;
    this.model.setView(this.yawF, this.pitchF);
    this.gone = this.total - s.total;
    this.buildBays(false);
    this.buildUnits();
  }

  steps(): number {
    return this.s.deploys;
  }

  doneRatio(): number {
    return this.total > 0 ? 1 - this.s.total / this.total : 1;
  }

  cleared(): number {
    return this.s.shots;
  }

  destroy(): void {
    this.model.destroy();
    if (this.node.isValid) this.node.destroy();
  }
}

/** 给首页、说明配图用：一条小龙（不带规则） */
export function unitImg(parent: Node, color: number, ammo: number, s: number): Node {
  return new UnitSprite(parent, -1, color, ammo, s, pieceRgb(color)).node;
}
