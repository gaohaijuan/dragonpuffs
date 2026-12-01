// 震屏（创伤值做法，Squirrel Eiserloh “Juicing Your Cameras With Math”）与单个物体的拒绝摇头。
// 事件只往 trauma 上加（小 0.2、大 0.4–0.75），线性衰减；幅度 = trauma²，小事件几乎不震、叠几次也不失控；
// 偏移和旋转用平滑噪声（各自不同种子），是连续的抖，不是每帧乱跳。休闲游戏收着用：只给失败、大连击、大爆炸。
// 纯逻辑；ui/motion.ts 的 screenShake 每帧读 offset 挪场景根节点。

/** 一维平滑噪声（值噪声 + 余弦插值），输出 -1..1；同 seed 同 x 结果固定（截图可复现） */
export function noise1(seed: number, x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const h = (n: number): number => {
    const s = Math.sin((n + seed * 101.3) * 127.1) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
  };
  const u = (1 - Math.cos(f * Math.PI)) / 2;
  return h(i) * (1 - u) + h(i + 1) * u;
}

export interface ShakeOpts {
  /** 满创伤时最大平移（设计单位）、最大旋转（度）、每秒衰减多少创伤、抖动频率（每秒几次） */
  maxOffset?: number;
  maxAngle?: number;
  decay?: number;
  freq?: number;
}

export class Shake {
  trauma = 0;
  private t = 0;
  maxOffset: number;
  maxAngle: number;
  decay: number;
  freq: number;

  constructor(o: ShakeOpts = {}) {
    this.maxOffset = o.maxOffset ?? 10;
    this.maxAngle = o.maxAngle ?? 1.6;
    this.decay = o.decay ?? 1.4;
    this.freq = o.freq ?? 22;
  }

  add(amount: number): void {
    this.trauma = Math.min(1, this.trauma + Math.max(0, amount));
  }

  update(dt: number): void {
    this.t += dt;
    this.trauma = Math.max(0, this.trauma - this.decay * dt);
  }

  get active(): boolean {
    return this.trauma > 0;
  }

  /** 这一帧的偏移：x、y 设计单位，rot 度 */
  get offset(): { x: number; y: number; rot: number } {
    const s = this.trauma * this.trauma;
    if (s <= 0) return { x: 0, y: 0, rot: 0 };
    const k = this.t * this.freq;
    return { x: this.maxOffset * s * noise1(1, k), y: this.maxOffset * s * noise1(2, k), rot: this.maxAngle * s * noise1(3, k) };
  }
}

/** 拒绝摇头：衰减正弦，默认 0.3 秒、最大 7 单位。返回 age 秒时的水平偏移（超出时长为 0） */
export function wobble(age: number, dur = 0.3, amp = 7, freq = 28): number {
  if (age < 0 || age > dur) return 0;
  return Math.sin(age * freq) * amp * (1 - age / dur);
}
