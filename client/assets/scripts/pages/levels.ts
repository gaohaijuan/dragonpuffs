// 选关（docs/09；界面 A 定稿 art/raw/ui_page_levels_v2.png，art/briefs/ui_restore_standard.md 第 4 条）。
// 一页一章：从下往上一条横向折返的空中路线，竖着滚。普通关是一块小浮岛 + 石板桥，困难关先跨金色直桥到双灯红矮台，
// 超难关前一段浅色直阶、上独立的紫晶门。远看也分得出三种轮廓。关号、难度（关卡索引的 kind）、星数（存档）都按运行数据叠在岛的 overlay_center 上。
// 已过关金牌 + 星；当前关绿牌、会呼吸；没到的灰牌带锁（困难红、超难紫照样露出来，提前看得到哪关难）。左右划换章，打开时停在当前关。
import { Color, EventTouch, Label, Node, Sprite, Tween } from 'cc';
import * as Daily from '../core/meta/daily';
import * as Chapters from '../core/meta/chapters';
import * as Stars from '../core/meta/stars';
import type { LevelKind } from '../core/gameplay';
import { App } from '../services/app';
import { sfx } from '../services/audio';
import { today } from '../services/clock';
import * as Flow from './flow';
import * as fx from '../ui/fx';
import { tr } from '../ui/i18n';
import { at, box, fit, img, onTap, opacity, plate, text } from '../ui/kit';
import { Screen } from '../ui/screen';
import { Scroller } from '../ui/scroll';
import { HEAD_BOTTOM, PAGE_BOTTOM, Page, pageHead, ui } from '../ui/shell';
import { KIND_STYLE, levelKind } from '../ui/levelKind';
import { pageBackdrop } from '../ui/stage';

/** 手指横着划过这么远就换章 */
const SWIPE = 90;

/** 岛的切图（client/tools/art/import_ui_a.py ← art/raw/ui_kit_ready/level_map/manifest.json）：像素尺寸、关号叠在哪（像素，左上原点）、显示多宽（设计单位） */
interface IslandArt {
  path: string;
  w: number;
  h: number;
  ox: number;
  oy: number;
  show: number;
}
const ISLAND: Record<LevelKind, IslandArt> = {
  normal: { path: 'a/map_island_normal', w: 407, h: 313, ox: 201, oy: 99, show: 262 },
  hard: { path: 'a/map_island_hard_forge', w: 505, h: 350, ox: 256, oy: 136, show: 400 },
  boss: { path: 'a/map_island_super_hard_portal', w: 516, h: 501, ox: 252, oy: 228, show: 420 },
};

/** 桥：像素尺寸、近端 / 远端接点（像素，左上原点；图里是从左下往右上走） */
interface BridgeArt {
  path: string;
  w: number;
  h: number;
  near: [number, number];
  far: [number, number];
}
const BRIDGE: Record<'stone' | 'gold' | 'stairs', BridgeArt> = {
  stone: { path: 'a/map_bridge_stone', w: 411, h: 319, near: [45, 244], far: [352, 27] },
  gold: { path: 'a/map_bridge_gold', w: 413, h: 350, near: [68, 264], far: [351, 65] },
  stairs: { path: 'a/map_stairs_pale', w: 402, h: 418, near: [64, 325], far: [350, 83] },
};

/** 关号牌：普通关椭圆牌，困难 / 超难大一号 */
const BADGE: Record<LevelKind, [number, number]> = { normal: [124, 100], hard: [144, 114], boss: [150, 118] };

/** 普通关横向折返的几个落点（占半屏可用宽的比例，从下往上依次取）；困难、超难的岛大，收在中间一些 */
const LANES = [-0.66, -0.2, 0.3, 0.66, 0.22, -0.28];
const BIG_LANE = 0.36;

/** show 的参数里的 sea（从地图点进来时有）；Cocos 的 Babel 不认 as X | Y，用函数收窄 */
function seaArg(arg: unknown): number | undefined {
  if (typeof arg !== 'object' || arg === null) return undefined;
  const v = (arg as Record<string, unknown>).sea;
  return typeof v === 'number' ? v : undefined;
}

interface Stop {
  n: number;
  kind: LevelKind;
  x: number;
  /** 离路线底边多高（设计单位，往上为正） */
  y: number;
}

export class LevelsPage extends Page {
  private bg!: Node;
  private sea = '';
  private root!: Node;
  private view: Node | null = null;
  private replay: Label | null = null;
  private chapter = 0;
  private downX = 0;

  build(root: Node): void {
    this.root = root;
    this.bg = box('bg', root);
    root.on(Node.EventType.TOUCH_START, (e: EventTouch) => (this.downX = e.getUILocation().x), null, true);
    root.on(
      Node.EventType.TOUCH_END,
      (e: EventTouch) => {
        const dx = e.getUILocation().x - this.downX;
        if (Math.abs(dx) >= SWIPE) this.turn(dx < 0 ? 1 : -1);
      },
      null,
      true,
    );
  }

  /** 每章第几关到第几关；起始关超过总关数的章不出（关卡不循环，docs/01 4.12） */
  private ranges(): [number, number][] {
    const total = App.config.levelCount;
    const list = Chapters.list(App.config.eco).filter((c) => c.levelFrom <= total);
    if (list.length === 0) return [[1, total]];
    return list.map((c, i) => [c.levelFrom, Math.min((list[i + 1]?.levelFrom ?? total + 1) - 1, total)]);
  }

  /** 能翻到第几章：到当前关所在章为止，再往后多给一章（让人看到后面还有） */
  private get chapters(): number {
    const r = this.ranges();
    const reach = Math.min(App.reach(), App.config.levelCount);
    let at = 0;
    r.forEach(([from], i) => {
      if (reach >= from) at = i;
    });
    return Math.min(r.length, at + 2);
  }

  /** arg.sea：从地图点进来的那个章节；不给就停在当前关那一章 */
  override show(arg?: unknown): void {
    const sea = seaArg(arg);
    const r = this.ranges();
    if (sea !== undefined) this.chapter = sea;
    else {
      const lvl = App.save.data.level;
      this.chapter = Math.max(0, r.findIndex(([from, to]) => lvl >= from && lvl <= to));
    }
    this.chapter = Math.max(0, Math.min(this.chapter, this.chapters - 1));
    this.render();
  }

  override refresh(): void {
    const s = App.save.data;
    Daily.roll(s, today());
    const left = Math.max(0, App.config.eco.replay.rewardedPerDay - s.daily.replay);
    if (this.replay?.isValid) this.replay.string = tr('LV_REPLAY_LEFT', left, App.config.eco.replay.rewardedPerDay);
  }

  private turn(d: number): void {
    const next = Math.max(0, Math.min(this.chapters - 1, this.chapter + d));
    if (next === this.chapter) return;
    this.chapter = next;
    sfx('tab');
    this.render();
  }

  /** 这一章的路线：每关一个落点（x 横向折返，y 从下往上累加；困难、超难前后多留一段路） */
  private route(from: number, to: number): { stops: Stop[]; height: number } {
    const half = Screen.W / 2 - ISLAND.normal.show / 2 + 14;
    const stops: Stop[] = [];
    let y = ISLAND.normal.show * 0.5 + 30;
    let lane = 0;
    for (let n = from; n <= to; n++) {
      const kind = levelKind(n);
      const prev = stops[stops.length - 1];
      if (prev) {
        // 1.3.8 收紧（复测：进度 17 时第 20 关紫门被顶出屏幕；定稿 ui_page_levels_v2 普通关之间约 9% 屏高）
        let step = 150;
        if (kind === 'hard') step = 240;
        else if (kind === 'boss') step = 300;
        if (prev.kind === 'hard') step += 60;
        else if (prev.kind === 'boss') step += 120;
        y += step;
      }
      let x: number;
      if (kind === 'normal') x = LANES[lane++ % LANES.length] * half;
      else x = (prev && prev.x < 0 ? 1 : -1) * BIG_LANE * half;
      stops.push({ n, kind, x, y });
    }
    const top = stops[stops.length - 1];
    return { stops, height: y + (top && top.kind === 'boss' ? ISLAND.boss.show * 0.9 : ISLAND.normal.show * 0.7) + 30 };
  }

  private render(): void {
    this.view?.destroy();
    const v = box('view', this.root, Screen.W, Screen.H);
    this.view = v;
    const [from, to] = this.ranges()[this.chapter];
    const sea = App.config.eco.chapters?.[this.chapter]?.id ?? 'shore';
    if (sea !== this.sea) {
      this.sea = sea;
      this.bg.destroyAllChildren();
      pageBackdrop(this.bg, `bg/chapter_${sea}`);
    }
    pageHead(v, tr(`CHAPTER_${this.chapter + 1}`));
    const top = Screen.headTop - HEAD_BOTTOM - 4;
    // 今日重玩奖励还剩几次：页头下面一行小字
    this.replay = text(v, '', 24);
    at(this.replay.node, 0, top - 14);
    this.refresh();
    const y0 = top - 34;
    const y1 = Screen.bottom + PAGE_BOTTOM;
    const sc = new Scroller(v, Screen.W, y0 - y1);
    at(sc.node, 0, (y0 + y1) / 2);
    const { stops, height } = this.route(from, to);
    const H = Math.max(height, y0 - y1);
    sc.setContentHeight(H);
    // 先画桥（压在岛下面，两头藏进岛里），再画岛
    const bridges = box('bridges', sc.content);
    const islands = box('islands', sc.content);
    const cy = (st: Stop): number => -H + st.y;
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1];
      const b = stops[i];
      const art = b.kind === 'boss' ? BRIDGE.stairs : b.kind === 'hard' ? BRIDGE.gold : BRIDGE.stone;
      this.bridge(bridges, art, a.x, cy(a), b.x, cy(b));
    }
    let curY = 0;
    for (let i = stops.length - 1; i >= 0; i--) {
      const st = stops[i];
      this.island(islands, st, cy(st));
      if (st.n === App.save.data.level) curY = st.y;
    }
    // 停在当前关：它在视口约 60% 高的地方（上面露出后面几关）；离章末不到一屏时直接停到顶，章末的紫门整个露出来、
    // 当前关落在下半屏（复测 1.3.7：进度 17 时第 20 关号被顶栏裁掉）
    const view = y0 - y1;
    const near = curY > 0 && H - curY <= view - ISLAND.normal.show * 0.6;
    sc.scrollTo(curY <= 0 ? H - view : near ? 0 : Math.max(0, H - curY - view * 0.6));
    fx.fadeIn(sc.node, 0.2);
  }

  /** 一段桥：把桥图的近端接点放到 (ax, ay)、远端放到 (bx, by)；往左走就左右翻过来 */
  private bridge(parent: Node, art: BridgeArt, ax: number, ay: number, bx: number, by: number): void {
    const mx = bx < ax ? -1 : 1;
    const dix = (art.far[0] - art.near[0]) * mx;
    const diy = -(art.far[1] - art.near[1]);
    const dx = bx - ax;
    const dy = by - ay;
    const s = Math.hypot(dx, dy) / Math.hypot(dix, diy);
    const rot = Math.atan2(dy, dx) - Math.atan2(diy, dix);
    const n = img(parent, art.path, art.w, art.h, 'bridge');
    n.setScale(s * mx, s, 1);
    n.angle = (rot * 180) / Math.PI;
    // 图中心相对近端接点的偏移（翻转、缩放、转角之后）
    const cx = (art.w / 2 - art.near[0]) * mx * s;
    const cyy = -(art.h / 2 - art.near[1]) * s;
    const c = Math.cos(rot);
    const sn = Math.sin(rot);
    at(n, ax + cx * c - cyy * sn, ay + cx * sn + cyy * c);
  }

  /** 一关：浮岛 + 关号牌（+ 星 / 锁 / 难度小牌） */
  private island(parent: Node, st: Stop, y: number): void {
    const s = App.save.data;
    const n = st.n;
    const art = ISLAND[st.kind];
    const k = art.show / art.w;
    const done = n < s.level;
    const cur = n === s.level;
    // 试玩模式下后面没打的关也能点开（App.reach）：和打过的一样上色，不打勾、不上锁
    const open = n <= App.reach();
    // 岛的位置：关号叠点（overlay_center）落在路线点上，桥也接在这里
    const holder = box(`lv${n}`, parent, art.show, art.h * k);
    at(holder, st.x - (art.ox - art.w / 2) * k, y + (art.oy - art.h / 2) * k);
    const isl = img(holder, art.path, art.show, art.h * k, 'island');
    if (!open && !cur) (isl.getComponent(Sprite) as Sprite).color = new Color(215, 210, 235, 255);
    const badgeAt = { x: (art.ox - art.w / 2) * k, y: -(art.oy - art.h / 2) * k };
    const [bw, bh] = BADGE[st.kind];
    const skin = cur ? 'a/btn_green' : st.kind === 'hard' ? 'a/btn_red' : st.kind === 'boss' ? 'a/btn_violet' : open ? 'a/btn_yellow' : 'a/btn_gray';
    const badge = plate(holder, skin, bw, bh, 'badge');
    at(badge, badgeAt.x, badgeAt.y);
    const big = done ? 44 : 52;
    const num = text(badge, String(n), big);
    at(num.node, 0, done ? 14 : 4);
    fit(num, bw - 24, big, 22);
    if (done) {
      // 过了的关：牌子下半三颗小星，拿到几颗亮几颗。加星级之前过的关没有记录，按一颗算
      const got = Math.max(1, Stars.best(s, n));
      for (let i = 0; i < 3; i++) {
        const star = img(badge, 'a/star_gold', 30, 30, `star${i}`);
        at(star, (i - 1) * 29, -22 + (i === 1 ? -2 : 0));
        if (i >= got) {
          (star.getComponent(Sprite) as Sprite).grayscale = true;
          opacity(star).opacity = 160;
        }
      }
    } else if (!open) {
      const lock = img(badge, 'a/lock', 32, 32, 'lock');
      at(lock, bw / 2 - 12, -bh / 2 + 12);
    }
    if (cur) fx.breathe(badge, 0.05, 1.2);
    if (st.kind !== 'normal') {
      // 难度小牌：压在台子前沿（困难红、超难紫）
      const tag = plate(holder, st.kind === 'hard' ? 'a/level_red' : 'a/level_violet', 170, 46, 'kindTag');
      at(tag, badgeAt.x, badgeAt.y - bh / 2 - 30);
      const l = text(tag, tr(KIND_STYLE[st.kind].label), 24);
      at(l.node, 0, 2);
      fit(l, 140, 24, 14);
    }
    onTap(holder, () => this.open(n, badge), { sound: null, press: 0.96 });
  }

  private open(n: number, badge: Node): void {
    if (n > App.reach()) {
      fx.shake(badge, 8);
      sfx('blocked');
      ui.toast(tr('LV_LOCKED'));
      return;
    }
    sfx('tap');
    Tween.stopAllByTarget(badge);
    Flow.startLevel(n);
  }
}
