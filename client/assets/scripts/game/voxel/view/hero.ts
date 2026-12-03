// 首页和结算页中间的雕像（docs/11 第 3、5 节）：下一关 / 刚过的那一关的雕像，背后一团柔光，慢慢转。
// 关卡文件异步读，读到之前先空着；节点销毁时把网格和贴图一起释放。
import { Color, Node, Sprite, Tween, Vec3, tween } from 'cc';
import * as Meta from '../../../core/meta/meta';
import { App } from '../../../services/app';
import * as fx from '../../../ui/fx';
import { at, box, img, onTap, opacity } from '../../../ui/kit';
import { dragon } from './dragon';
import { frameAsync, hasFrame, peek } from '../../../ui/res';
import { gridOf } from '../rules/rules';
import { COLOR_CHARS, SAMPLE_FROM, type VoxelLevel } from '../rules/types';
import { GEM_BLOCKS, blockTiles, pieceRgb } from './field';
import { DEFAULT_LOOK, VoxelModel, type ModelLook } from './model3d';
import { unitFrame } from './unit';

/** 转一圈多少秒、往下看多少度 */
const TURN_SECONDS = 14;
const PITCH = 22;

/**
 * @param levelId 第几关（按关卡总数夹住）
 * @param fill 雕像（转起来最宽处、连同俯视看到的顶面）占 min(w, h) 的比例
 */
export function statueHero(parent: Node, w: number, h: number, levelId: number, fill = 0.92, crew: boolean | 'duo' = false): Node {
  const root = box('statue', parent, w, h);
  const side = Math.min(w, h);
  // 首页：雕像背后一圈很淡的光芒慢慢转（40 秒一圈），把中间撑满、不显空
  if (crew === 'duo') {
    const rays = img(root, 'kit/fx_rays', side * 1.9, side * 1.9, 'rays');
    opacity(rays).opacity = 140;
    tween(rays).repeatForever(tween(rays).by(40, { angle: 360 })).start();
  }
  const halo = img(root, 'kit/fx_glow', side * 1.5, side * 1.5, 'halo');
  opacity(halo).opacity = crew === 'duo' ? 120 : 80;
  const spinner = { yaw: 0 };
  let model: VoxelModel | null = null;
  root.on(Node.EventType.NODE_DESTROYED, () => {
    Tween.stopAllByTarget(spinner);
    model?.destroy();
    model = null;
  });
  const cfg = App.config;
  // 雕像的材质和局内同一套：宝石块图集 + tuning.json 的 look（原来这里用默认质感，和局内不是一个样）
  // 样板关（编号 900 起）不在主线里，文件号原样用
  const file = levelId >= SAMPLE_FROM ? levelId : Meta.levelFile(levelId, cfg.levelCount);
  const ready = Promise.all([cfg.loadLevel(file), frameAsync(GEM_BLOCKS).catch(() => null)]);
  void ready.then(([lv]) => {
    if (!root.isValid) return;
    const level = lv as VoxelLevel;
    const grid = gridOf(level);
    const colors: number[] = [];
    for (let i = 0; i < COLOR_CHARS.length; i++) colors.push(pieceRgb(i));
    // 按转起来最宽的地方（水平对角线）和高度定格子大小，比外接球紧，雕像显得大
    const wide = Math.hypot(grid.sx, grid.sz);
    const cell = Math.min((side * fill) / wide, (side * fill) / (grid.sy + wide * Math.sin((PITCH * Math.PI) / 180)));
    // 影子贴在雕像脚下
    const foot = (grid.sy * cell * Math.cos((PITCH * Math.PI) / 180)) / 2 + (wide * cell * Math.sin((PITCH * Math.PI) / 180)) / 2;
    // 软影子：一团压扁的黑色柔光（硬边圆角块像一块台子）
    const sw = wide * cell * 1.3;
    const shadow = img(root, 'kit/fx_glow', sw, sw * 0.26, 'shadow');
    (shadow.getComponent(Sprite) as Sprite).color = new Color(0, 0, 0, 255);
    opacity(shadow).opacity = 150;
    at(shadow, 0, -foot + cell * 0.2);
    model = new VoxelModel(root, grid, colors, cell, { ...DEFAULT_LOOK, ...((cfg.tuning.look ?? {}) as Partial<ModelLook>) }, blockTiles(level));
    const m = model;
    m.setView(-30, PITCH);
    m.node.setScale(0.6, 0.6, 1);
    tween(m.node).to(0.45, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
    spinner.yaw = -30;
    tween(spinner)
      .by(TURN_SECONDS, { yaw: 360 }, { onUpdate: () => m.setView(spinner.yaw % 360, PITCH) })
      .repeatForever()
      .start();
    fx.bob(m.node, 6, 3.2, 0);
    if (crew === 'duo') homeDuo(root, level, side, -foot);
    else if (crew) crewFlyIn(root, level, side, -foot);
  });
  return root;
}

/**
 * 首页主视觉用一张画好的场景图（用户 2026-12-03：「我要的是那一张效果图，不是关卡图」；首页定稿 A：浮岛 + 宝箱 + 两只小龙）：
 * 图按原比例放进主视觉区，背后一圈很淡的光芒慢慢转、一团柔光，整张图轻轻上下浮
 */
export function sceneHero(parent: Node, w: number, h: number, art: string): Node {
  const root = box('scene', parent, w, h);
  const side = Math.min(w, h);
  const rays = img(root, 'kit/fx_rays', side * 1.9, side * 1.9, 'rays');
  opacity(rays).opacity = 140;
  tween(rays).repeatForever(tween(rays).by(40, { angle: 360 })).start();
  const halo = img(root, 'kit/fx_glow', side * 1.5, side * 1.5, 'halo');
  opacity(halo).opacity = 120;
  const size = peek(art)?.originalSize;
  const ratio = size && size.height > 0 ? size.width / size.height : 1;
  // 照定稿：这幅画几乎占满屏宽，上下可以稍微伸出主视觉区一点（上面是 logo 下沿的空、下面是章节条上面的空）
  const pw = Math.min(w * 1.06, h * ratio * 1.18);
  const pic = img(root, art, pw, pw / ratio, 'pic');
  fx.popIn(pic, 0.05, 0.45);
  fx.delay(pic, 0.6, () => fx.bob(pic, 8, 3.4, 0));
  return root;
}

/**
 * 首页（定稿 ui_page_home_launch.png；2026-12-03 用户嫌单薄后放大）：下一关最先出场的两种颜色的小龙坐在雕像脚下，
 * 压住雕像底边一截。小龙是活的（dragon.ts）：呼吸、眨眼、扑翅、歪头、小跳，点它会开心地扑翅蹦一下
 */
function homeDuo(root: Node, level: VoxelLevel, side: number, footY: number): void {
  const colors: number[] = [];
  for (const u of level.queue) if (!colors.includes(u.color)) colors.push(u.color);
  const duo = colors.slice(0, 2).filter((c) => hasFrame(unitFrame(c)));
  const s = side * 0.48;
  duo.forEach((c, i) => {
    const x = (duo.length === 1 ? 0 : i === 0 ? -1 : 1) * s * 0.6;
    const d = dragon(root, c, s, 'duo');
    at(d.node, x, footY + s * 0.26);
    fx.popIn(d.node, 0.25 + i * 0.1, 0.4);
    onTap(d.node, () => d.cheer(), { press: 0.94 });
  });
}

/**
 * 结算页：这关出场的小龙飞进来（docs/01 第 3 节）。每种颜色一只（按出场顺序，最多 6 只），从下方沿弧线飞到雕像四周，
 * 落地压扁一下，挨个开心地扑翅（活的小龙，dragon.ts），之后自己呼吸、眨眼。
 * 2026-12-03 用户：「过关页这 3 个金色圆饼可以换成下边的小龙」——小龙坐到原来 3 枚金币那道弧上（左下 → 顶上 → 右下，
 * 和外壳 result.ts 的 ARC_FROM 215°、ARC_SPAN 250° 一样；外壳有结算主视觉时不再摆金币），雕像下面腾空。footY 不再用
 */
function crewFlyIn(root: Node, level: VoxelLevel, side: number, _footY: number): void {
  const colors: number[] = [];
  for (const u of level.queue) if (!colors.includes(u.color)) colors.push(u.color);
  const crew = colors.slice(0, 6).filter((c) => hasFrame(unitFrame(c)));
  const n = crew.length;
  if (n === 0) return;
  // root 是 ringR × 2.1 见方（result.ts），弧半径 = 原来金币那道弧，稍往外一点免得压住雕像
  const r = (side / 2.1) * 1.06;
  const s = side * (n > 4 ? 0.24 : 0.3);
  const startY = -side * 0.95;
  crew.forEach((c, i) => {
    const deg = n > 1 ? 215 - (i * 250) / (n - 1) : 90;
    const a = (deg * Math.PI) / 180;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    // 活的小龙（dragon.ts）：落地后开心地扑一下翅膀，之后自己呼吸、眨眼、扑翅
    const pet = dragon(root, c, s, 'crew');
    const u = pet.node;
    u.setPosition(x * 0.4, startY, 0);
    u.setScale(0.5, 0.5, 1);
    const op = opacity(u);
    op.opacity = 0;
    const delay = 0.35 + i * 0.07;
    fx.delay(u, delay, () => {
      op.opacity = 255;
      fx.flyArc(u, x, y, 0.4, s * 1.1, 'quadOut', () => {
        if (!u.isValid) return;
        fx.squash(u, 0.84);
        fx.delay(u, 0.3 + i * 0.12, () => u.isValid && pet.cheer());
      }, 1);
    });
  });
}
