// 粒子层（docs/polish.md 第 5 节）：core/fx/particles 的模拟 + 一池复用的 Sprite 节点。每帧把活着的粒子摆到节点上，死了的节点藏起来留着下次用。
// 同屏上限 cap（默认 220），守住 docs/04 的性能预算（局内 Draw Call ≤ 40：粒子贴图都来自 ui/kit，一层里按种类排在一起画）。
// 用法：const fx = new ParticleLayer(parent); fx.sim.debris(x, y, 0xff4757, 5); 坐标是 parent 的本地坐标。
import { Color, Node, Sprite, UIOpacity, UITransform } from 'cc';
import { FxRand, lookOf, ParticleSim, type ParticleKind } from '../core/fx/particles';
import { box } from './kit';
import { frame } from './res';
import { onTick } from './motion';

const TEX: Record<ParticleKind, string> = {
  debris: 'kit/fx_debris',
  spark: 'kit/fx_spark',
  dust: 'kit/fx_dust',
  ring: 'kit/fx_ring',
  glow: 'kit/fx_glow',
  confetti: 'kit/confetti',
  star: 'kit/fx_star',
};

interface Slot {
  node: Node;
  sp: Sprite;
  op: UIOpacity;
  tr: UITransform;
  kind: ParticleKind | '';
}

const tmp = new Color();

export class ParticleLayer {
  readonly node: Node;
  readonly sim: ParticleSim;
  private slots: Slot[] = [];
  /** 停顿（hit-stop）：这段时间里粒子不动 */
  private freeze = 0;

  constructor(parent: Node, seed = 7, cap = 220, name = 'particles') {
    this.node = box(name, parent);
    this.sim = new ParticleSim(seed, cap);
    onTick((dt) => {
      if (!this.node.isValid) return false;
      if (this.freeze > 0) this.freeze -= dt;
      else this.sim.update(dt);
      this.draw();
      return true;
    });
  }

  get rand(): FxRand {
    return this.sim.rnd;
  }

  hold(sec: number): void {
    this.freeze = Math.max(this.freeze, sec);
  }

  private slot(i: number): Slot {
    let s = this.slots[i];
    if (!s) {
      const n = box('p', this.node, 10, 10);
      const sp = n.addComponent(Sprite);
      sp.sizeMode = Sprite.SizeMode.CUSTOM;
      const op = n.addComponent(UIOpacity);
      s = { node: n, sp, op, tr: n.getComponent(UITransform) as UITransform, kind: '' };
      this.slots[i] = s;
    }
    return s;
  }

  private draw(): void {
    const pool = this.sim.pool;
    let used = 0;
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.alive) continue;
      const s = this.slot(used++);
      if (s.kind !== p.kind) {
        s.kind = p.kind;
        s.sp.spriteFrame = frame(TEX[p.kind]);
      }
      const k = lookOf(p);
      s.node.active = true;
      s.node.setPosition(k.x, k.y, 0);
      s.node.angle = k.angle;
      s.tr.setContentSize(Math.max(1, k.w), Math.max(1, k.h));
      const c = k.dark ? shadeInt(k.color, -0.25) : k.color;
      tmp.set((c >> 16) & 255, (c >> 8) & 255, c & 255, 255);
      s.sp.color = tmp;
      s.op.opacity = k.alpha;
    }
    for (let i = used; i < this.slots.length; i++) if (this.slots[i].node.active) this.slots[i].node.active = false;
  }

  clear(): void {
    this.sim.clear();
    this.draw();
  }
}

function shadeInt(c: number, k: number): number {
  const f = (v: number): number => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k));
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
}
