// 弧线飞行、数字滚动、错峰：纯函数，ui/motion.ts 每帧取样（docs/polish.md 第 2、3 节）。
import { clamp01, outCubic, outQuad, type Ease } from './easing';

export interface Pt {
  x: number;
  y: number;
}

export interface ArcOpts {
  /** 拱起高度；不给 = 距离的 30%，至少 60（设计单位） */
  height?: number;
  /** 水平方向倾斜的最大角度（度），中间最大、到位摆正；0 = 不倾斜 */
  tilt?: number;
  /** 位置的缓动（默认 outCubic：快出发、慢到达） */
  ease?: Ease;
}

export interface ArcSample extends Pt {
  /** 倾斜角（度，正 = 逆时针） */
  angle: number;
  /** 离地高度 0..1（影子按它变小变淡） */
  lift: number;
}

/**
 * 抛物线飞行：位置按 ease 插值，再加一条高度 H·4e(1−e)（e 是缓动后的进度）；Cocos 的 y 轴朝上，所以是加。
 * 竞品实测（Colony Flow）拿起→放下约 0.30 秒、走弧线
 */
export function arcAt(from: Pt, to: Pt, t: number, o: ArcOpts = {}): ArcSample {
  const e = (o.ease ?? outCubic)(clamp01(t));
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const H = o.height ?? Math.max(60, dist * 0.3);
  const lift = 4 * e * (1 - e);
  const tilt = o.tilt ?? 7;
  const dir = dx === 0 ? 0 : dx > 0 ? -1 : 1;
  return { x: from.x + dx * e, y: from.y + dy * e + H * lift, angle: dir * tilt * lift, lift };
}

/**
 * 奖励飞向计数器（金币、道具飞到顶栏）：先往外炸开 0.15 秒（burst 方向、距离），再沿二次贝塞尔飞向目标，控制点偏向一侧。
 * t 是整段 0..1；burstK 是炸开占整段的比例
 */
export function rewardFlightAt(from: Pt, burst: Pt, to: Pt, t: number, side = 1, burstK = 0.25): Pt & { scale: number } {
  if (t <= burstK) {
    const k = outQuad(t / burstK);
    return { x: from.x + (burst.x - from.x) * k, y: from.y + (burst.y - from.y) * k, scale: 0.6 + 0.5 * k };
  }
  const u = clamp01((t - burstK) / (1 - burstK));
  const e = u * u * (3 - 2 * u) * 0.35 + u * u * 0.65;
  const mx = (burst.x + to.x) / 2 + side * Math.abs(to.y - burst.y) * 0.35;
  const my = Math.max(burst.y, to.y) + 40;
  const a = 1 - e;
  return {
    x: a * a * burst.x + 2 * a * e * mx + e * e * to.x,
    y: a * a * burst.y + 2 * a * e * my + e * e * to.y,
    scale: 1.1 - 0.45 * e,
  };
}

/**
 * 数字滚动：前快后慢（outCubic），返回 t 时显示的整数。结尾停稳时界面再跳一下（bump）
 */
export function rollAt(from: number, to: number, t: number, ease: Ease = outCubic): number {
  return Math.round(from + (to - from) * ease(clamp01(t)));
}

/** 数字跳一下的缩放曲线：0.12–0.2 秒，放大到 peak 再回 1 */
export function bumpAt(t: number, peak = 1.3): number {
  const k = clamp01(t);
  return k < 0.35 ? 1 + (peak - 1) * outQuad(k / 0.35) : 1 + (peak - 1) * (1 - outQuad((k - 0.35) / 0.65));
}

/** 错峰：第 i 个的延迟（秒）。一组东西每个 30–80 毫秒；“一个一个数”的 150–200 毫秒 */
export function staggerDelay(i: number, step = 0.05, base = 0): number {
  return base + i * step;
}

/** 波浪：按离触发点的距离算延迟（每单位距离 perUnit 秒），比如消除从点的那格往外一圈圈走 */
export function waveDelay(p: Pt, origin: Pt, perUnit: number, cell = 1): number {
  return (Math.hypot(p.x - origin.x, p.y - origin.y) / cell) * perUnit;
}

/** 掉落时长按距离算：每掉一格约 0.1 秒，至少 minSec */
export function fallDuration(cells: number, perCell = 0.07, minSec = 0.16): number {
  return Math.max(minSec, Math.sqrt(Math.max(0, cells)) * perCell * 1.6);
}
