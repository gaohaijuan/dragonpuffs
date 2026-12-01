// 粒子模拟（对象池，纯逻辑）：碎屑、闪光、软烟、光环、柔光、彩纸。显示在 ui/particles.ts（每颗粒子一个复用的 Sprite 节点）。
// 配方和数量见 docs/polish.md 第 5 节：普通反馈 3–10 个、大反馈 15–30、庆祝 50–120；寿命 0.3–0.8 秒，彩纸 2–3 秒；
// 粒子比主体小（主体的 15–35%），颜色取主体色或加白。同屏总数不超过 cap（默认 220，守住 docs/04 的性能预算）。
// 坐标按 Cocos 习惯 y 朝上：重力是负的 vy 加速度。随机用固定种子，截图能复现。

export type ParticleKind = 'debris' | 'spark' | 'dust' | 'ring' | 'glow' | 'confetti' | 'star';

export interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  /** 结束时的尺寸倍数 */
  grow: number;
  rot: number;
  spin: number;
  /** 0xRRGGBB */
  color: number;
  grav: number;
  drag: number;
  alive: boolean;
  /** 彩纸翻面的相位 */
  phase: number;
}

/** 可复现的随机数（xorshift32） */
export class FxRand {
  private s: number;
  constructor(seed = 7) {
    this.s = seed >>> 0 || 1;
  }
  next(): number {
    let s = this.s;
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    this.s = s >>> 0;
    return (this.s % 1000003) / 1000003;
  }
  range(a: number, b: number): number {
    return a + (b - a) * this.next();
  }
  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.next() * list.length) % list.length];
  }
}

/** 一帧里某颗粒子该怎么画（显示层照着摆 Sprite） */
export interface ParticleLook {
  x: number;
  y: number;
  /** 宽、高（彩纸翻面时宽在变） */
  w: number;
  h: number;
  /** 角度（度） */
  angle: number;
  /** 0..255 */
  alpha: number;
  color: number;
  /** 彩纸背面颜色深一点 */
  dark: boolean;
}

export class ParticleSim {
  readonly pool: Particle[] = [];
  readonly rnd: FxRand;
  /** 同时活着的上限：再多就不生（先来先得），手机上稳 60 帧 */
  cap: number;

  constructor(seed = 7, cap = 220) {
    this.rnd = new FxRand(seed);
    this.cap = cap;
  }

  get count(): number {
    let n = 0;
    for (const p of this.pool) if (p.alive) n++;
    return n;
  }

  private spawn(): Particle | null {
    let free: Particle | null = null;
    let alive = 0;
    for (const q of this.pool) {
      if (q.alive) alive++;
      else if (!free) free = q;
    }
    if (alive >= this.cap) return null;
    const p = free ?? this.make();
    p.alive = true;
    p.age = 0;
    p.rot = 0;
    p.spin = 0;
    p.grow = 1;
    p.drag = 0;
    p.grav = 0;
    p.phase = 0;
    return p;
  }

  private make(): Particle {
    const p: Particle = { kind: 'spark', x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 1, size: 1, grow: 1, rot: 0, spin: 0, color: 0xffffff, grav: 0, drag: 0, alive: false, phase: 0 };
    this.pool.push(p);
    return p;
  }

  /** 方块碎屑：往上半圈炸开，带重力，边飞边转、边缩小。n 3–6；size = 方块的 20–25% */
  debris(x: number, y: number, color: number, n = 5, size = 14, speed = 380): number {
    let made = 0;
    for (let i = 0; i < n; i++) {
      const p = this.spawn();
      if (!p) break;
      const a = Math.PI / 2 + this.rnd.range(-1.25, 1.25);
      const v = speed * this.rnd.range(0.45, 1);
      Object.assign(p, { kind: 'debris', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: this.rnd.range(0.42, 0.66), size: size * this.rnd.range(0.6, 1.1), grow: 0.3, color, grav: -1500, spin: this.rnd.range(-720, 720) });
      made++;
    }
    return made;
  }

  /** 四角星闪光：不受重力，快速放大再缩没（显示层用加亮混合） */
  sparkle(x: number, y: number, n = 4, size = 26, spread = 50, color = 0xfff6c8): number {
    let made = 0;
    for (let i = 0; i < n; i++) {
      const p = this.spawn();
      if (!p) break;
      const a = this.rnd.range(0, Math.PI * 2);
      const v = this.rnd.range(40, 160);
      const r = this.rnd.range(0, spread);
      Object.assign(p, { kind: 'spark', x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 40, life: this.rnd.range(0.35, 0.6), size: size * this.rnd.range(0.6, 1.2), color, drag: 3, spin: this.rnd.range(-180, 180) });
      made++;
    }
    return made;
  }

  /** 落地扬起的软烟：贴地往两边散，变大变淡 */
  dust(x: number, y: number, n = 6, size = 20, color = 0xffffff): number {
    let made = 0;
    for (let i = 0; i < n; i++) {
      const p = this.spawn();
      if (!p) break;
      const dir = i % 2 ? 1 : -1;
      Object.assign(p, { kind: 'dust', x: x + dir * this.rnd.range(0, 20), y, vx: dir * this.rnd.range(80, 220), vy: this.rnd.range(10, 60), life: this.rnd.range(0.38, 0.55), size: size * this.rnd.range(0.7, 1.2), grow: 1.8, color, drag: 5 });
      made++;
    }
    return made;
  }

  /** 一圈往外扩、越扩越淡的光环：半径从 0.35R 扩到 R */
  ring(x: number, y: number, radius: number, color = 0xffffff, life = 0.38): number {
    const p = this.spawn();
    if (!p) return 0;
    Object.assign(p, { kind: 'ring', x, y, vx: 0, vy: 0, life, size: radius * 0.35 * 2, grow: 1 / 0.35, color });
    return 1;
  }

  /** 一团柔光闪一下（加亮混合） */
  glow(x: number, y: number, radius: number, color = 0xfff3b0, life = 0.32): number {
    const p = this.spawn();
    if (!p) return 0;
    Object.assign(p, { kind: 'glow', x, y, vx: 0, vy: 0, life, size: radius * 2 * 0.7, grow: 1.45, color });
    return 1;
  }

  /** 小星星往外散（星级落定、奖励到账） */
  stars(x: number, y: number, n = 6, size = 30, speed = 320, color = 0xffd23f): number {
    let made = 0;
    for (let i = 0; i < n; i++) {
      const p = this.spawn();
      if (!p) break;
      const a = (i / n) * Math.PI * 2 + this.rnd.range(-0.3, 0.3);
      const v = speed * this.rnd.range(0.6, 1);
      Object.assign(p, { kind: 'star', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: this.rnd.range(0.45, 0.7), size: size * this.rnd.range(0.7, 1.1), grow: 0.2, color, drag: 4, spin: this.rnd.range(-360, 360) });
      made++;
    }
    return made;
  }

  /** 彩纸雨：从 (x..x+w, y) 一带往下飘，边飘边翻面 */
  confettiRain(x: number, y: number, w: number, n: number, colors: readonly number[]): number {
    let made = 0;
    for (let i = 0; i < n; i++) {
      const p = this.spawn();
      if (!p) break;
      Object.assign(p, { kind: 'confetti', x: x + this.rnd.next() * w, y: y + this.rnd.next() * 200, vx: this.rnd.range(-70, 70), vy: -this.rnd.range(120, 300), life: this.rnd.range(2.2, 3.2), size: this.rnd.range(16, 26), color: colors[i % colors.length], grav: -120, drag: 0.6, spin: this.rnd.range(-400, 400), phase: this.rnd.range(5, 11) });
      made++;
    }
    return made;
  }

  /** 从 (x,y) 朝 deg 方向（0 = 右，90 = 上）喷一蓬彩纸（过关时从两个下角往中间喷） */
  confettiBurst(x: number, y: number, n: number, colors: readonly number[], deg = 90, spreadDeg = 40, speed = 1500): number {
    let made = 0;
    for (let i = 0; i < n; i++) {
      const p = this.spawn();
      if (!p) break;
      const a = ((deg + this.rnd.range(-spreadDeg, spreadDeg)) * Math.PI) / 180;
      const v = speed * this.rnd.range(0.55, 1);
      Object.assign(p, { kind: 'confetti', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: this.rnd.range(2, 3), size: this.rnd.range(16, 26), color: colors[i % colors.length], grav: -1100, drag: 2.2, spin: this.rnd.range(-600, 600), phase: this.rnd.range(5, 11) });
      made++;
    }
    return made;
  }

  update(dt: number): void {
    dt = Math.min(Math.max(dt, 0), 0.1);
    for (const p of this.pool) {
      if (!p.alive) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.alive = false;
        continue;
      }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vy = p.vy * k + p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
    }
  }

  clear(): void {
    for (const p of this.pool) p.alive = false;
  }
}

/** 一颗粒子这一帧的样子（显示层不用懂各类粒子的曲线） */
export function lookOf(p: Particle): ParticleLook {
  const t = p.life > 0 ? p.age / p.life : 1;
  const size = p.size * (1 + (p.grow - 1) * t);
  let alpha = 1;
  let w = size;
  let h = size;
  let dark = false;
  switch (p.kind) {
    case 'debris':
      alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      break;
    case 'spark': {
      alpha = Math.sin(Math.PI * Math.min(1, t * 1.2));
      const r = t < 0.3 ? t / 0.3 : 1 - (t - 0.3) * 0.6;
      w = h = size * Math.max(0.05, r);
      break;
    }
    case 'star':
      alpha = t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25;
      break;
    case 'dust':
      alpha = 0.55 * (1 - t);
      break;
    case 'ring':
    case 'glow':
      alpha = 1 - t;
      break;
    case 'confetti': {
      alpha = t > 0.85 ? (1 - t) / 0.15 : 1;
      const flip = Math.abs(Math.cos(p.age * p.phase));
      w = size * Math.max(0.08, flip);
      h = size * 0.6;
      dark = flip < 0.5;
      break;
    }
  }
  return { x: p.x, y: p.y, w, h, angle: p.rot, alpha: Math.round(Math.max(0, Math.min(1, alpha)) * 255), color: p.color, dark };
}
