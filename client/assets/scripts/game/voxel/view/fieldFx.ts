// 场地上的小演出（玩法块，换玩法时整块替换）：喷出去的光球、方块碎掉、小龙离场、合并、手指和转动提示。
// 全用 ui/fx.ts 那一套（对象池里的小图 + 补间），不另写粒子库（docs/polish.md）。
import { Color, Label, Node, Sprite, Vec3, tween } from 'cc';
import * as E from '../../../core/fx/easing';
import * as fx from '../../../ui/fx';
import { at, box, fxImg, img, opacity, recycleFx, text } from '../../../ui/kit';
import { hasFrame } from '../../../ui/res';
import type { UnitSprite } from './unit';

/** 0xRRGGBB → Color，往白里提 k（0 = 原色，1 = 纯白） */
export function tintOf(rgb: number, k = 0, a = 255): Color {
  const r = (rgb >> 16) & 255;
  const g = (rgb >> 8) & 255;
  const b = rgb & 255;
  return new Color(Math.round(r + (255 - r) * k), Math.round(g + (255 - g) * k), Math.round(b + (255 - b) * k), a);
}

/**
 * 一口光球：从 (fx0, fy0) 飞到 to() 算出的位置（每帧重算终点：飞的时候模型可能在转），到了调 hit。
 * 一团同色柔光 + 一个白芯
 */
export function puff(layer: Node, x0: number, y0: number, to: () => { x: number; y: number }, rgb: number, size: number, dur: number, hit: () => void): void {
  const glow = fxImg(layer, 'kit/fx_glow', size * 2.4, size * 2.4, 'puffGlow');
  (glow.getComponent(Sprite) as Sprite).color = tintOf(rgb, 0.25);
  const core = fxImg(layer, 'kit/circle_white', size, size, 'puff');
  (core.getComponent(Sprite) as Sprite).color = tintOf(rgb, 0.7);
  glow.setPosition(x0, y0, 0);
  core.setPosition(x0, y0, 0);
  const p = { t: 0 };
  tween(p)
    .to(dur, { t: 1 }, {
      easing: E.outQuad,
      onUpdate: () => {
        if (!layer.isValid) return;
        const e = to();
        const x = x0 + (e.x - x0) * p.t;
        const y = y0 + (e.y - y0) * p.t;
        if (glow.isValid) glow.setPosition(x, y, 0);
        if (core.isValid) core.setPosition(x, y, 0);
      },
    })
    .call(() => {
      recycleFx(glow);
      recycleFx(core);
      // 补间的目标是普通对象，离开这一关后照样跑完：场地已销毁就不再结算这一下
      if (layer.isValid) hit();
    })
    .start();
}

/** 方块碎掉：一块同色的亮方片鼓一下淡出 + 几粒碎星 */
export function popCube(layer: Node, x: number, y: number, rgb: number, cell: number, sparks: number): void {
  const f = fxImg(layer, 'kit/round_white', cell, cell, 'pop');
  (f.getComponent(Sprite) as Sprite).color = tintOf(rgb, 0.55);
  f.setPosition(x, y, 0);
  f.setScale(0.9, 0.9, 1);
  const op = opacity(f);
  op.opacity = 230;
  tween(f).to(0.2, { scale: new Vec3(1.55, 1.55, 1) }, { easing: E.outQuad }).call(() => recycleFx(f)).start();
  tween(op).to(0.2, { opacity: 0 }, { easing: E.inQuad }).start();
  if (sparks > 0) fx.sparkle(layer, x, y, sparks, cell * 1.1, tintOf(rgb, 0.35), cell * 0.42);
}

/**
 * 收走的方块飘回小龙（docs/11 第 1 节第 8 条：收走，不是打碎；v3 效果图）：同色小方块从雕像上浮起，
 * 沿弧线飞到小龙头顶，越飞越小，到了化成一点亮光。to 是飞到的位置（小龙在动也跟着算终点）
 */
export function collectBack(layer: Node, x: number, y: number, to: { x: number; y: number }, rgb: number, cell: number): void {
  const c = fxImg(layer, 'kit/round_white', cell * 0.82, cell * 0.82, 'chip');
  (c.getComponent(Sprite) as Sprite).color = tintOf(rgb);
  c.setPosition(x, y, 0);
  c.setScale(1, 1, 1);
  opacity(c).opacity = 255;
  const d = Math.hypot(to.x - x, to.y - y);
  const dur = Math.min(0.42, 0.18 + d / 2600);
  fx.flyArc(c, to.x, to.y, dur, Math.min(120, d * 0.18), 'quadIn', () => {
    recycleFx(c);
    // 碎块还在飞时离开了这一关（暂停回主页、跳关）：场地已销毁，不再加闪光（fx 里也兜了）
    if (layer.isValid) fx.sparkle(layer, to.x, to.y, 1, cell * 0.6, tintOf(rgb, 0.45), cell * 0.32);
  }, 0.35);
}

/** 喷完了：原地蹦一下，往右上飞走、越飞越小，飞没了销毁 */
export function flyAway(u: UnitSprite, layer: Node, rgb: number, done: () => void): void {
  const n = u.node;
  if (!n.isValid) return done();
  const x = n.position.x;
  const y = n.position.y;
  // 扇着翅膀飞走（活的小龙）
  u.fly(true);
  fx.sparkle(layer, x, y, 6, u.side * 0.9, tintOf(rgb, 0.5), u.side * 0.3);
  tween(n)
    .to(0.1, { scale: new Vec3(1.16, 0.86, 1) }, { easing: E.outQuad })
    .to(0.12, { scale: new Vec3(0.92, 1.12, 1), position: new Vec3(x, y + u.side * 0.25, 0) }, { easing: E.outQuad })
    .to(0.34, { scale: new Vec3(0.2, 0.2, 1), position: new Vec3(x + u.side * 1.6, y + u.side * 3.4, 0) }, { easing: E.inQuad })
    .call(() => {
      n.destroy();
      done();
    })
    .start();
  tween(opacity(n)).delay(0.36).to(0.2, { opacity: 0 }).start();
}

/**
 * 破壳（docs/01 第 3 节）：蛋壳上半往左上弹飞、下半往下掉，转着淡出 + 一圈亮片。
 * 蛋壳图 game/vx_eggshell_top / _bottom 是中性灰白，程序染成蛋的颜色；没有图就只出亮片
 */
export function hatchShell(layer: Node, x: number, y: number, rgb: number, s: number): void {
  if (!layer.isValid) return;
  fx.sparkle(layer, x, y + s * 0.05, 7, s * 0.8, tintOf(rgb, 0.5), s * 0.28);
  const pieces: [string, number, number, number][] = [
    // 角度正 = 逆时针：上半往左上顶出去，壳顶跟着朝左歪（用户 2026-12-02：原来顺时针转，壳顶朝右，不对）
    ['game/vx_eggshell_top', -s * 0.55, s * 0.75, 70],
    ['game/vx_eggshell_bottom', s * 0.25, -s * 0.55, -35],
  ];
  for (const [path, dx, dy, spin] of pieces) {
    if (!hasFrame(path)) continue;
    const n = fxImg(layer, path, s * 0.8, s * 0.8, 'shell');
    (n.getComponent(Sprite) as Sprite).color = tintOf(rgb);
    n.setPosition(x, y + (dy > 0 ? s * 0.15 : -s * 0.1), 0);
    fx.flyArc(n, x + dx, y + dy, 0.42, dy > 0 ? s * 0.4 : s * 0.15, 'quadOut', () => recycleFx(n));
    tween(n).by(0.42, { angle: spin }).start();
    tween(opacity(n)).delay(0.18).to(0.24, { opacity: 0 }).start();
  }
}

/**
 * 落位扬尘（竞品 Hungry Birds slots.ts puff 的做法）：脚下左右各一团白烟，
 * 0.32 秒从脚边散到两侧、略往上飘、放大到原来两倍，晚 0.1 秒开始淡出。s = 栖位边长，y = 脚底
 */
export function landDust(layer: Node, x: number, y: number, s: number): void {
  if (!layer.isValid) return;
  for (const side of [-1, 1]) {
    const n = fxImg(layer, 'kit/fx_glow', s * 0.42, s * 0.38, 'dust');
    (n.getComponent(Sprite) as Sprite).color = new Color(255, 255, 255, 255);
    n.setPosition(x + side * s * 0.2, y, 0);
    n.setScale(0.5, 0.5, 1);
    const op = opacity(n);
    op.opacity = 220;
    tween(n)
      .to(0.32, { position: new Vec3(x + side * s * 0.55, y + s * 0.12, 0), scale: new Vec3(1, 1, 1) }, { easing: E.outQuad })
      .call(() => recycleFx(n))
      .start();
    tween(op).delay(0.1).to(0.22, { opacity: 0 }).start();
  }
}

/** 合并那一下的光：一圈光环 + 一团柔光 + 碎星 */
export function mergeBurst(layer: Node, x: number, y: number, rgb: number, s: number): void {
  fx.ring(layer, x, y, s * 0.5, s * 1.9, tintOf(rgb, 0.4), 0.4);
  fx.glowPop(layer, x, y, s * 2, tintOf(rgb, 0.6), 0.32, 220);
  fx.sparkle(layer, x, y, 8, s * 1.1, tintOf(rgb, 0.5), s * 0.3);
}

/** 手指点一点（提示点哪条龙）：2.4 秒后自己收起；返回节点（提前收起就 destroy） */
export function fingerAt(parent: Node, x: number, y: number): Node {
  const f = img(parent, 'skin/j_finger', 84, 120, 'finger');
  const fx0 = x + 22;
  const fy0 = y - 64;
  at(f, fx0, fy0);
  f.angle = 18;
  tween(f)
    .repeat(
      3,
      tween(f)
        .to(0.35, { position: new Vec3(fx0, fy0 + 18, 0), scale: new Vec3(0.92, 0.92, 1) }, { easing: 'quadOut' })
        .to(0.35, { position: new Vec3(fx0, fy0, 0), scale: new Vec3(1, 1, 1) }, { easing: 'quadIn' }),
    )
    .call(() => f.destroy())
    .start();
  return f;
}

/** 「拖动转一转」：一只手指在模型上左右滑 + 一行字；返回节点（玩家一拖就 destroy） */
export function swipeHint(parent: Node, x: number, y: number, w: number, label: string): Node {
  const root = box('swipe', parent, w, 160);
  at(root, x, y);
  const f = img(root, 'skin/j_finger', 84, 120, 'finger');
  f.angle = 12;
  at(f, -w / 2, -10);
  tween(f)
    .repeat(
      3,
      tween(f)
        .to(0.7, { position: new Vec3(w / 2, -10, 0) }, { easing: 'sineInOut' })
        .to(0.7, { position: new Vec3(-w / 2, -10, 0) }, { easing: 'sineInOut' }),
    )
    .call(() => root.destroy())
    .start();
  const l: Label = text(root, label, 30, { color: new Color(255, 255, 255, 255), outline: new Color(43, 42, 92, 255) });
  at(l.node, 0, -96);
  fx.fadeIn(root, 0.2);
  return root;
}
