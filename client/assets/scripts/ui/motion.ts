// 统一动效库（Cocos 这一层，docs/polish.md 第 2 节）：缓动、弹簧、压扁拉长、错峰入场、弧线飞行、奖励飞向计数器、数字滚动、震屏、呼吸。
// 数学全在 core/fx（纯函数、有单测）；这里只把它们接到节点上。所有动画按真实时间推进（dt），掉帧也不会变慢。
// 规矩：同一个节点的同一个属性同时只让一个动画改（用 tag 打断旧的）；位移 outCubic、出现 outBack、消失更快、两头慢用 inOutCubic。
import { _decorator, Component, Label, Node, Tween, UIOpacity, UITransform, Vec3, tween } from 'cc';
import * as E from '../core/fx/easing';
import { arcAt, bumpAt, rewardFlightAt, rollAt, staggerDelay, type Pt } from '../core/fx/path';
import { Shake } from '../core/fx/shake';
import { Spring, pivotOffset, squash } from '../core/fx/spring';

const { ccclass } = _decorator;

// ---------------------------------------------------------------- 每帧回调（弹簧、震屏、粒子共用一个驱动）

type TickFn = (dt: number) => boolean;
const ticks: TickFn[] = [];

/** 每帧调 fn(dt)，返回 false 就摘掉 */
export function onTick(fn: TickFn): void {
  ticks.push(fn);
}

/** 挂在 Boot 节点上：驱动 onTick 的回调 */
@ccclass('MotionTicker')
export class MotionTicker extends Component {
  protected override update(dt: number): void {
    const d = Math.min(dt, 0.1);
    for (let i = ticks.length - 1; i >= 0; i--) {
      let keep = false;
      try {
        keep = ticks[i](d);
      } catch (e) {
        console.error(e);
      }
      if (!keep) ticks.splice(i, 1);
    }
  }
}

const V = (x: number, y: number, z = 1): Vec3 => new Vec3(x, y, z);

export function opacityOf(n: Node): UIOpacity {
  return n.getComponent(UIOpacity) ?? n.addComponent(UIOpacity);
}

// tag：同一个节点上不同用途的动画互不打断
const TAG_SCALE = 7101;
const TAG_POS = 7102;
const TAG_FADE = 7103;

// ---------------------------------------------------------------- 出现、消失

/** 出现：从 from 倍弹到 to 倍（outBack，s 越大冲得越多：1.7 ≈ 10%，3 ≈ 25%），同时淡入；0.25–0.4 秒 */
export function popIn(n: Node, delay = 0, dur = 0.32, from = 0.6, s = 1.9, to = 1): void {
  Tween.stopAllByTag(TAG_SCALE, n);
  n.setScale(from * to, from * to, 1);
  const op = opacityOf(n);
  op.opacity = 0;
  tween(n).tag(TAG_SCALE).delay(delay).to(dur, { scale: V(to, to) }, { easing: E.outBack(s) }).start();
  tween(op).delay(delay).to(Math.min(0.12, dur * 0.4), { opacity: 255 }).start();
}

/** 消失：比出现快（0.15–0.2 秒），先往回缩一点再没（inBack） */
export function popOut(n: Node, dur = 0.16, done?: () => void): void {
  Tween.stopAllByTag(TAG_SCALE, n);
  const s = n.scale.x || 1;
  tween(n)
    .tag(TAG_SCALE)
    .to(dur, { scale: V(s * 0.6, s * 0.6) }, { easing: E.inBack(1.6) })
    .call(() => done?.())
    .start();
  tween(opacityOf(n)).to(dur, { opacity: 0 }, { easing: E.inQuad }).start();
}

export function fadeTo(n: Node, to: number, dur: number, delay = 0, done?: () => void): void {
  const op = opacityOf(n);
  Tween.stopAllByTag(TAG_FADE, op);
  tween(op)
    .tag(TAG_FADE)
    .delay(delay)
    .to(dur, { opacity: to }, { easing: E.outQuad })
    .call(() => done?.())
    .start();
}

/** 从下面滑上来 + 淡入（列表、按钮入场） */
export function slideIn(n: Node, dy = 40, delay = 0, dur = 0.3): void {
  const p = n.position.clone();
  n.setPosition(p.x, p.y - dy, p.z);
  const op = opacityOf(n);
  op.opacity = 0;
  tween(n).tag(TAG_POS).delay(delay).to(dur, { position: p }, { easing: E.outCubic }).start();
  tween(op).delay(delay).to(dur * 0.6, { opacity: 255 }).start();
}

/** 错峰入场：一组东西每个晚 step 秒（一组 30–80 毫秒；“一个一个数”的 150–200 毫秒） */
export function staggerIn(nodes: Node[], step = 0.05, kind: 'pop' | 'slide' = 'pop', base = 0): void {
  nodes.forEach((n, i) => (kind === 'pop' ? popIn(n, staggerDelay(i, step, base)) : slideIn(n, 40, staggerDelay(i, step, base))));
}

// ---------------------------------------------------------------- 弹簧：按下、回弹、着陆

interface SpringState {
  s: Spring;
  base: Vec3;
  h: number;
  pivot: boolean;
}
const springs = new WeakMap<Node, SpringState>();

function driveSpring(n: Node, st: SpringState): void {
  if ((st as SpringState & { on?: boolean }).on) return;
  (st as SpringState & { on?: boolean }).on = true;
  onTick((dt) => {
    if (!n.isValid) return false;
    st.s.update(dt);
    const { sx, sy } = squash(st.s.value);
    n.setScale(st.base.x * sx, st.base.y * sy, 1);
    if (st.pivot) n.setPosition(n.position.x, st.base.z + pivotOffset(st.h, sy), 0);
    if (st.s.settled && st.s.target === 0) {
      n.setScale(st.base.x, st.base.y, 1);
      if (st.pivot) n.setPosition(n.position.x, st.base.z, 0);
      (st as SpringState & { on?: boolean }).on = false;
      return false;
    }
    return true;
  });
}

function springOf(n: Node, k: number, c: number, pivot: boolean): SpringState {
  let st = springs.get(n);
  if (!st) {
    const h = n.getComponent(UITransform)?.height ?? 0;
    st = { s: new Spring(0, { stiffness: k, damping: c }), base: V(n.scale.x || 1, n.scale.y || 1, n.position.y), h, pivot };
    springs.set(n, st);
  }
  st.s.stiffness = k;
  st.s.damping = c;
  st.pivot = pivot;
  return st;
}

/** 马上停掉这个节点上的弹簧（接下来要用补间动它的缩放或位置：比如刚落地又要接着往下落）。缩放回到基准，位置不动 */
export function stopSpring(n: Node): void {
  const st = springs.get(n);
  if (!st) return;
  st.s.value = 0;
  st.s.vel = 0;
  st.s.target = 0;
  st.pivot = false;
  n.setScale(st.base.x, st.base.y, 1);
}

/** 按下：立刻压扁（0.05 秒内给反馈），保体积 */
export function press(n: Node, q = 0.1): void {
  const st = springOf(n, 600, 28, false);
  st.s.target = q;
  st.s.vel = 0;
  st.s.value = q * 0.6;
  driveSpring(n, st);
}

/** 松开：弹簧回到 0，带一点过冲（按钮 600/28 干脆） */
export function release(n: Node, kick = -4): void {
  const st = springOf(n, 600, 28, false);
  st.s.target = 0;
  st.s.kick(kick);
  driveSpring(n, st);
}

/**
 * 着陆：以底边为轴压扁 q（0.2–0.25）再用弹簧回弹（400/13，晃两三下）。y 是这个节点停稳时的 y。
 * 小东西形变量减半
 */
export function land(n: Node, y: number, q = 0.22, k = 400, c = 13): void {
  const st = springOf(n, k, c, true);
  st.base.z = y;
  st.s.value = q;
  st.s.vel = 0;
  st.s.target = 0;
  driveSpring(n, st);
}

/** 果冻抖（被碰到的东西轻轻一颤）：给一个速度冲量 */
export function jiggle(n: Node, kick = 6): void {
  const st = springOf(n, 420, 12, false);
  st.s.target = 0;
  st.s.kick(kick);
  driveSpring(n, st);
}

/** 节点停稳的基准缩放、位置变了（重新排版后）：告诉弹簧 */
export function resetSpring(n: Node): void {
  springs.delete(n);
}

// ---------------------------------------------------------------- 跳一下、呼吸、摇头

/** 数字/计数器跳一下：0.18 秒放大到 peak 再回 */
export function bump(n: Node, peak = 1.3, dur = 0.18): void {
  Tween.stopAllByTag(TAG_SCALE, n);
  const base = 1;
  const p = { t: 0 };
  tween(p)
    .tag(TAG_SCALE)
    .to(dur, { t: 1 }, {
      onUpdate: () => {
        if (!n.isValid) return;
        const k = bumpAt(p.t, peak) * base;
        n.setScale(k, k, 1);
      },
    })
    .call(() => n.isValid && n.setScale(base, base, 1))
    .start();
}

/** 呼吸：告诉玩家“这里能点”。周期 1–1.5 秒，幅度 3–5%（大了烦人） */
export function breathe(n: Node, amp = 0.04, period = 1.3, delay = 0): void {
  const s = n.scale.x || 1;
  Tween.stopAllByTag(TAG_SCALE, n);
  tween(n)
    .tag(TAG_SCALE)
    .delay(delay)
    .repeatForever(
      tween(n)
        .to(period / 2, { scale: V(s * (1 + amp), s * (1 + amp)) }, { easing: E.inOutSine })
        .to(period / 2, { scale: V(s, s) }, { easing: E.inOutSine }),
    )
    .start();
}

/** 慢慢飘（背景装饰、首页主视觉）：上下 amp、周期 period，phase 错开 */
export function drift(n: Node, amp = 8, period = 3.2, phase = 0, dx = 0): void {
  const p0 = n.position.clone();
  tween(n)
    .delay(phase)
    .repeatForever(
      tween(n)
        .to(period / 2, { position: V(p0.x + dx, p0.y + amp, 0) }, { easing: E.inOutSine })
        .to(period / 2, { position: V(p0.x - dx, p0.y - amp, 0) }, { easing: E.inOutSine }),
    )
    .start();
}

/** 拒绝：只摇被点的那一个（衰减正弦 0.3 秒、7 单位），不震整屏 */
export function wobbleNode(n: Node, amp = 7, dur = 0.3): void {
  const x0 = n.position.x;
  let age = 0;
  onTick((dt) => {
    if (!n.isValid) return false;
    age += dt;
    if (age >= dur) {
      n.setPosition(x0, n.position.y, 0);
      return false;
    }
    n.setPosition(x0 + Math.sin(age * 28) * amp * (1 - age / dur), n.position.y, 0);
    return true;
  });
}

// ---------------------------------------------------------------- 飞行

export interface FlyOpts {
  /** 拱起高度（不给 = 距离 30%、至少 60） */
  height?: number;
  tilt?: number;
  /** 飞到终点时的缩放 */
  scaleTo?: number;
  delay?: number;
  /** 贴地的影子节点：留在地上走直线，越高越小越淡 */
  shadow?: Node | null;
  ease?: E.Ease;
}

/** 弧线飞：从当前位置飞到 to（同一父节点坐标），outCubic + 抛物线 + 倾斜；影子分离体现高度 */
export function flyArc(n: Node, to: Pt, dur: number, o: FlyOpts = {}, done?: () => void): void {
  const from = { x: n.position.x, y: n.position.y };
  const s0 = n.scale.x || 1;
  const p = { t: 0 };
  tween(p)
    .delay(o.delay ?? 0)
    .to(dur, { t: 1 }, {
      onUpdate: () => {
        if (!n.isValid) return;
        const a = arcAt(from, to, p.t, { height: o.height, tilt: o.tilt, ease: o.ease });
        n.setPosition(a.x, a.y, 0);
        n.angle = a.angle;
        if (o.scaleTo !== undefined) {
          const s = s0 + (o.scaleTo - s0) * E.outCubic(p.t);
          n.setScale(s, s, 1);
        }
        if (o.shadow?.isValid) {
          const e = E.outCubic(p.t);
          o.shadow.setPosition(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e - 6, 0);
          const k = 1 - a.lift * 0.45;
          o.shadow.setScale(k, k, 1);
          opacityOf(o.shadow).opacity = Math.round(255 * (1 - a.lift * 0.6));
        }
      },
    })
    .call(() => {
      if (n.isValid) n.angle = 0;
      done?.();
    })
    .start();
}

/**
 * 奖励飞向计数器（金币、道具、收集物飞到顶栏）：先往外炸开、再沿弧线飞过去，到了回调（计数器跳一下、数字加）。
 * from/to 用同一父节点坐标；side 控制弧往哪边弯
 */
export function flyReward(n: Node, to: Pt, dur = 0.55, delay = 0, side = 1, done?: () => void, spread = 70, seed = 0): void {
  const from = { x: n.position.x, y: n.position.y };
  const a = seed * 2.399 + Math.atan2(to.y - from.y, to.x - from.x) + Math.PI;
  const burst = { x: from.x + Math.cos(a) * spread, y: from.y + Math.sin(a) * spread * 0.7 + 20 };
  const s0 = n.scale.x || 1;
  const p = { t: 0 };
  n.setScale(s0 * 0.6, s0 * 0.6, 1);
  tween(p)
    .delay(delay)
    .to(dur, { t: 1 }, {
      onUpdate: () => {
        if (!n.isValid) return;
        const q = rewardFlightAt(from, burst, to, p.t, side);
        n.setPosition(q.x, q.y, 0);
        n.setScale(s0 * q.scale, s0 * q.scale, 1);
      },
    })
    .call(() => done?.())
    .start();
}

/** 世界坐标 → 某个节点下的本地坐标 */
export function toLocal(parent: Node, world: Vec3): Pt {
  const t = parent.getComponent(UITransform);
  if (!t) return { x: world.x, y: world.y };
  const v = t.convertToNodeSpaceAR(world);
  return { x: v.x, y: v.y };
}

export function worldOf(n: Node): Vec3 {
  const t = n.getComponent(UITransform);
  return t ? t.convertToWorldSpaceAR(V(0, 0, 0)) : n.worldPosition.clone();
}

// ---------------------------------------------------------------- 数字滚动

/** 数字滚动：前快后慢（outCubic），停稳时数字跳一下 */
export function rollNumber(l: Label, from: number, to: number, dur = 0.7, fmt: (v: number) => string = String, delay = 0, done?: () => void): void {
  const p = { t: 0 };
  l.string = fmt(from);
  let last = from;
  tween(p)
    .delay(delay)
    .to(dur, { t: 1 }, {
      onUpdate: () => {
        if (!l.isValid) return;
        const v = rollAt(from, to, p.t);
        if (v !== last) {
          last = v;
          l.string = fmt(v);
        }
      },
    })
    .call(() => {
      if (!l.isValid) return;
      l.string = fmt(to);
      bump(l.node.parent ?? l.node, 1.22, 0.2);
      done?.();
    })
    .start();
}

// ---------------------------------------------------------------- 震屏

const shakers = new WeakMap<Node, { sh: Shake; x: number; y: number; on: boolean }>();

/**
 * 震屏（创伤值，幅度 = 创伤²）：只给大事件（失败 0.6–0.75、大连击 0.3–0.45、炸弹 0.3）。只动传进来的节点（局内的 stage），
 * 震完准确回到原位；多次触发累加不打架。maxOffset 设计单位、maxAngle 度
 */
export function screenShake(n: Node, trauma: number, maxOffset = 12, maxAngle = 1.6): void {
  if (trauma <= 0) return;
  let st = shakers.get(n);
  if (!st) {
    st = { sh: new Shake({ maxOffset, maxAngle }), x: n.position.x, y: n.position.y, on: false };
    shakers.set(n, st);
  }
  if (!st.on) {
    st.x = n.position.x;
    st.y = n.position.y;
  }
  st.sh.maxOffset = maxOffset;
  st.sh.maxAngle = maxAngle;
  st.sh.add(trauma);
  if (st.on) return;
  st.on = true;
  const s = st;
  onTick((dt) => {
    if (!n.isValid) return false;
    s.sh.update(dt);
    const o = s.sh.offset;
    n.setPosition(s.x + o.x, s.y + o.y, 0);
    n.angle = o.rot;
    if (!s.sh.active) {
      n.setPosition(s.x, s.y, 0);
      n.angle = 0;
      s.on = false;
      return false;
    }
    return true;
  });
}

/** 方向冲击：往冲击的反方向退一下再弹回（比随机抖更有后坐力） */
export function recoil(n: Node, dx: number, dy: number): void {
  const p0 = n.position.clone();
  Tween.stopAllByTag(TAG_POS, n);
  tween(n)
    .tag(TAG_POS)
    .to(0.05, { position: V(p0.x - dx, p0.y - dy, 0) }, { easing: E.outQuad })
    .to(0.28, { position: p0 }, { easing: E.outBack(2.2) })
    .start();
}

// ---------------------------------------------------------------- 计时

/** 等 sec 秒再做（挂在 owner 上：owner 销毁了就不做） */
export function after(owner: Node, sec: number, fn: () => void): void {
  let t = 0;
  onTick((dt) => {
    if (!owner.isValid) return false;
    t += dt;
    if (t < sec) return true;
    fn();
    return false;
  });
}
