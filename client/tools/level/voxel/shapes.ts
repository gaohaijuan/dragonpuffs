// 搭雕像用的画布和几何小工具（tools 专用，不进包）。坐标：x 右、y 上、z 朝前（z 大的一面是正面：yaw = 0 时朝着相机）。
// 颜色写一位字符：0 红 1 蓝 2 黄 3 绿 4 紫 5 橙 6 粉 7 青 8 白 9 炭黑 a 棕 b 青柠（和主题表 pieces 同序）。

/** 一块可以往里填方块的画布（x 右、y 上、z 朝前） */
export class Canvas3 {
  readonly cells: string[];
  constructor(readonly sx: number, readonly sy: number, readonly sz: number) {
    this.cells = new Array<string>(sx * sy * sz).fill('.');
  }

  private at(x: number, y: number, z: number): number {
    return (y * this.sz + z) * this.sx + x;
  }

  inside(x: number, y: number, z: number): boolean {
    return x >= 0 && y >= 0 && z >= 0 && x < this.sx && y < this.sy && z < this.sz;
  }

  get(x: number, y: number, z: number): string {
    return this.inside(x, y, z) ? this.cells[this.at(x, y, z)] : '.';
  }

  set(x: number, y: number, z: number, c: string): void {
    if (this.inside(x, y, z)) this.cells[this.at(x, y, z)] = c;
  }

  solid(x: number, y: number, z: number): boolean {
    return this.get(x, y, z) !== '.';
  }

  /** 每格过一遍：fn 返回字符就填上（返回 null 不动） */
  fill(fn: (x: number, y: number, z: number, cur: string) => string | null): void {
    for (let y = 0; y < this.sy; y++)
      for (let z = 0; z < this.sz; z++)
        for (let x = 0; x < this.sx; x++) {
          const c = fn(x, y, z, this.get(x, y, z));
          if (c !== null) this.set(x, y, z, c);
        }
  }

  /** 六面都被包住的格子（外面看不见） */
  buried(x: number, y: number, z: number): boolean {
    return this.solid(x, y, z) && this.solid(x + 1, y, z) && this.solid(x - 1, y, z) && this.solid(x, y + 1, z) && this.solid(x, y - 1, z) && this.solid(x, y, z + 1) && this.solid(x, y, z - 1);
  }

  /** 把现在被包住的格子全换成 c（做芯）；先算完再换，免得边换边变 */
  core(c: string, keep?: (x: number, y: number, z: number) => boolean): void {
    const hit: [number, number, number][] = [];
    this.fill((x, y, z) => {
      if (this.buried(x, y, z) && (!keep || keep(x, y, z))) hit.push([x, y, z]);
      return null;
    });
    for (const [x, y, z] of hit) this.set(x, y, z, c);
  }

  /** (x, z) 这一竖列最上面的那一格的 y（没有返回 -1） */
  top(x: number, z: number): number {
    for (let y = this.sy - 1; y >= 0; y--) if (this.solid(x, y, z)) return y;
    return -1;
  }

  layers(): string[][] {
    const out: string[][] = [];
    for (let y = 0; y < this.sy; y++) {
      const rows: string[] = [];
      for (let z = 0; z < this.sz; z++) {
        let r = '';
        for (let x = 0; x < this.sx; x++) r += this.get(x, y, z);
        rows.push(r);
      }
      out.push(rows);
    }
    return out;
  }
}

type Pred = (x: number, y: number, z: number) => boolean;

/** 实心长方块（两角都含） */
export function box(m: Canvas3, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: string): void {
  for (let y = Math.max(0, y0); y <= Math.min(m.sy - 1, y1); y++)
    for (let z = Math.max(0, z0); z <= Math.min(m.sz - 1, z1); z++) for (let x = Math.max(0, x0); x <= Math.min(m.sx - 1, x1); x++) m.set(x, y, z, c);
}

/** 椭球（中心可以是半格；only 给了就只填满足条件的格） */
export function ell(m: Canvas3, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, c: string, only?: Pred): void {
  m.fill((x, y, z) => {
    const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2;
    return d <= 1 && (!only || only(x, y, z)) ? c : null;
  });
}

/** 竖着的圆台（y0 处半径 r0、y1 处 r1；r0 = r1 是圆柱） */
export function cylY(m: Canvas3, cx: number, cz: number, y0: number, y1: number, r0: number, r1: number = r0, c = '0', only?: Pred): void {
  for (let y = Math.max(0, y0); y <= Math.min(m.sy - 1, y1); y++) {
    const t = y1 === y0 ? 0 : (y - y0) / (y1 - y0);
    const r = r0 + (r1 - r0) * t;
    for (let z = 0; z < m.sz; z++)
      for (let x = 0; x < m.sx; x++) if ((x - cx) ** 2 + (z - cz) ** 2 <= r * r && (!only || only(x, y, z))) m.set(x, y, z, c);
  }
}

/** 横着（沿 z）的圆柱 */
export function cylZ(m: Canvas3, cx: number, cy: number, z0: number, z1: number, r: number, c: string): void {
  for (let z = Math.max(0, z0); z <= Math.min(m.sz - 1, z1); z++)
    for (let y = 0; y < m.sy; y++) for (let x = 0; x < m.sx; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) m.set(x, y, z, c);
}

/** 横着（沿 x）的圆柱 */
export function cylX(m: Canvas3, cy: number, cz: number, x0: number, x1: number, r: number, c: string): void {
  for (let x = Math.max(0, x0); x <= Math.min(m.sx - 1, x1); x++)
    for (let y = 0; y < m.sy; y++) for (let z = 0; z < m.sz; z++) if ((y - cy) ** 2 + (z - cz) ** 2 <= r * r) m.set(x, y, z, c);
}

/** 只改表面（外面看得见的）格子的颜色 */
export function skin(m: Canvas3, fn: (x: number, y: number, z: number, cur: string) => string | null): void {
  const hit: [number, number, number, string][] = [];
  m.fill((x, y, z, cur) => {
    if (cur === '.' || m.buried(x, y, z)) return null;
    const c = fn(x, y, z, cur);
    if (c !== null) hit.push([x, y, z, c]);
    return null;
  });
  for (const [x, y, z, c] of hit) m.set(x, y, z, c);
}

/** 把已有的某种颜色整体换掉（only 给了只换满足条件的） */
export function recolor(m: Canvas3, from: string, to: string, only?: Pred): void {
  m.fill((x, y, z, cur) => (cur === from && (!only || only(x, y, z)) ? to : null));
}

export type Side = '+z' | '-z' | '+x' | '-x' | '+y';

/**
 * 往某一面上「贴」一张像素图：图的每个字符沿视线找到这一面最前面的那个方块，换成对应颜色（空格、. 不贴）。
 * 图的第一行在最上面。+z / -z：图的列对应 x（-z 时左右反过来，从背面看也是正的）；+x / -x：列对应 z；+y：从上往下看，行对应 z
 * @param u0 图左上角对应的横坐标；v0 图第一行对应的 y（+y 时是 z）
 */
export function stamp(m: Canvas3, side: Side, art: string[], u0: number, v0: number, map: Record<string, string> = {}, depth = 1): void {
  art.forEach((row, r) => {
    for (let k = 0; k < row.length; k++) {
      const ch = row[k];
      if (ch === ' ' || ch === '.') continue;
      const c = map[ch] ?? ch;
      let hits = 0;
      if (side === '+y') {
        const x = u0 + k;
        const z = v0 + r;
        for (let y = m.sy - 1; y >= 0 && hits < depth; y--) if (m.solid(x, y, z)) (m.set(x, y, z, c), hits++);
        continue;
      }
      const y = v0 - r;
      if (side === '+z' || side === '-z') {
        const x = side === '+z' ? u0 + k : u0 - k;
        if (side === '+z') {
          for (let z = m.sz - 1; z >= 0 && hits < depth; z--) if (m.solid(x, y, z)) (m.set(x, y, z, c), hits++);
        } else for (let z = 0; z < m.sz && hits < depth; z++) if (m.solid(x, y, z)) (m.set(x, y, z, c), hits++);
      } else {
        const z = side === '+x' ? u0 - k : u0 + k;
        if (side === '+x') {
          for (let x = m.sx - 1; x >= 0 && hits < depth; x--) if (m.solid(x, y, z)) (m.set(x, y, z, c), hits++);
        } else for (let x = 0; x < m.sx && hits < depth; x++) if (m.solid(x, y, z)) (m.set(x, y, z, c), hits++);
      }
    }
  });
}

/** 一张像素图挤成有厚度的板（z 从 z0 到 z1），图第一行在 y = v0。用来做扁的东西（爱心、星星、招牌） */
export function extrude(m: Canvas3, art: string[], u0: number, v0: number, z0: number, z1: number, map: Record<string, string> = {}): void {
  art.forEach((row, r) => {
    for (let k = 0; k < row.length; k++) {
      const ch = row[k];
      if (ch === ' ' || ch === '.') continue;
      for (let z = z0; z <= z1; z++) m.set(u0 + k, v0 - r, z, map[ch] ?? ch);
    }
  });
}

/** 按 y 分段换色（条纹）：bands 从下往上循环，每段 h 层；只换 from 色（不给就全换） */
export function bandsY(m: Canvas3, bands: string[], h: number, from?: string, y0 = 0): void {
  m.fill((_x, y, _z, cur) => (cur !== '.' && (!from || cur === from) && y >= y0 ? bands[Math.floor((y - y0) / h) % bands.length] : null));
}

/** 数一下用了几种颜色、几块 */
export function stats(m: Canvas3): { colors: number; cubes: number } {
  const set = new Set<string>();
  let n = 0;
  for (const c of m.cells) if (c !== '.') (set.add(c), n++);
  return { colors: set.size, cubes: n };
}

/** 每个实心格离外面的空气几步（6 邻接；贴着空气的表面格 = 1）；空格 = 0 */
export function depthMap(m: Canvas3): Int16Array {
  const n = m.sx * m.sy * m.sz;
  const d = new Int16Array(n);
  const idx = (x: number, y: number, z: number): number => (y * m.sz + z) * m.sx + x;
  const q: number[] = [];
  for (let y = 0; y < m.sy; y++)
    for (let z = 0; z < m.sz; z++)
      for (let x = 0; x < m.sx; x++) {
        if (!m.solid(x, y, z)) continue;
        const edge = !m.solid(x + 1, y, z) || !m.solid(x - 1, y, z) || !m.solid(x, y + 1, z) || !m.solid(x, y - 1, z) || !m.solid(x, y, z + 1) || !m.solid(x, y, z - 1);
        if (edge) {
          d[idx(x, y, z)] = 1;
          q.push(x, y, z);
        }
      }
  for (let h = 0; h < q.length; h += 3) {
    const x = q[h];
    const y = q[h + 1];
    const z = q[h + 2];
    const v = d[idx(x, y, z)];
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      const nz = z + dz;
      if (!m.solid(nx, ny, nz)) continue;
      const k = idx(nx, ny, nz);
      if (d[k] === 0) {
        d[k] = v + 1;
        q.push(nx, ny, nz);
      }
    }
  }
  return d;
}

/**
 * 按深度分层换色（做「皮 → 肉 → 芯」）：rings = [[从第几层起, 颜色], …]，按起始层从小到大；表面是第 1 层。
 * only 给了只换满足条件的格（比如只换某一种颜色的里面）
 */
export function inner(m: Canvas3, rings: [number, string][], only?: (x: number, y: number, z: number, cur: string) => boolean): void {
  const d = depthMap(m);
  m.fill((x, y, z, cur) => {
    if (cur === '.') return null;
    if (only && !only(x, y, z, cur)) return null;
    const v = d[(y * m.sz + z) * m.sx + x];
    let c: string | null = null;
    for (const [from, col] of rings) if (v >= from) c = col;
    return c;
  });
}

/** 藏色：只在里面、表面一格都没有的颜色占全部方块的几成（难度的主要来源：这些颜色的单位要等别的颜色剥开才打得到） */
export function hiddenShare(m: Canvas3): { share: number; surface: Set<string> } {
  const d = depthMap(m);
  const surface = new Set<string>();
  const cnt: Record<string, number> = {};
  let total = 0;
  m.fill((x, y, z, cur) => {
    if (cur === '.') return null;
    total++;
    cnt[cur] = (cnt[cur] ?? 0) + 1;
    if (d[(y * m.sz + z) * m.sx + x] === 1) surface.add(cur);
    return null;
  });
  let hid = 0;
  for (const [k, n] of Object.entries(cnt)) if (!surface.has(k)) hid += n;
  return { share: total ? hid / total : 0, surface };
}

/** 换芯时按这个顺序挑表面没有的颜色 */
const INSIDE_PREF = ['4', '7', '1', '6', '2', 'b', '5', '0', '3', 'a', '9', '8'];

/**
 * 把藏色加到至少 min（0–1）：里面（第 2 层起）凡是和表面撞色的格子，换成表面没有的颜色（第 2–3 层一种、第 4 层起另一种，先剥一层再剥一层）。
 * 已经够了就不动（保留设计好的芯）。onion > 0 时改成 A、B 一层层交替（每层 onion 格厚）。返回之后的藏色占比
 */
export function deepen(m: Canvas3, min: number, onion = 0): number {
  const before = hiddenShare(m);
  if (before.share >= min) return before.share;
  const free = INSIDE_PREF.filter((c) => !before.surface.has(c));
  if (free.length === 0) return before.share;
  const a = free[0];
  const b = free[1] ?? a;
  const d = depthMap(m);
  m.fill((x, y, z, cur) => {
    if (cur === '.' || !before.surface.has(cur)) return null;
    const v = d[(y * m.sz + z) * m.sx + x];
    if (v < 2) return null;
    // onion > 0：一层 A、一层 B 交替（每层 onion 格厚），同色的单位打穿一层就要等另一种颜色，不会一路连着打进芯
    if (onion > 0) return Math.floor((v - 2) / onion) % 2 === 0 ? a : b;
    return v >= 4 ? b : a;
  });
  return hiddenShare(m).share;
}

/** 把现在所有藏色格子（表面没有的颜色）重新分成 A、B 一层层交替（每层 thick 格厚）：难关用，同色单位打穿一层就要等另一种 */
export function onionize(m: Canvas3, thick = 2): void {
  const hs = hiddenShare(m);
  const free = INSIDE_PREF.filter((c) => !hs.surface.has(c));
  if (free.length < 2) return;
  const d = depthMap(m);
  m.fill((x, y, z, cur) => {
    if (cur === '.' || hs.surface.has(cur)) return null;
    const v = d[(y * m.sz + z) * m.sx + x];
    return Math.floor((v - 2) / thick) % 2 === 0 ? free[0] : free[1];
  });
}

/**
 * 加厚一圈：四周和顶上各长一格（底面贴地不长），新格子取挨着它的实心格里最多的颜色。返回新画布（x、z 各大 2，y 大 1）。
 * 用在「浅」雕像上（最深只有 3 层、藏色一剥就露）：加厚以后原来的表面成了第 2 层，deepen 才有地方藏颜色（docs/01 第 2.3 节）
 */
export function thicken(m: Canvas3): Canvas3 {
  const c = new Canvas3(m.sx + 2, m.sy + 1, m.sz + 2);
  m.fill((x, y, z, cur) => {
    if (cur !== '.') c.set(x + 1, y, z + 1, cur);
    return null;
  });
  const add: [number, number, number, string][] = [];
  const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  for (let y = 0; y < c.sy; y++)
    for (let z = 0; z < c.sz; z++)
      for (let x = 0; x < c.sx; x++) {
        if (c.solid(x, y, z)) continue;
        const cnt = new Map<string, number>();
        for (const [dx, dy, dz] of dirs) {
          const v = c.get(x + dx, y + dy, z + dz);
          if (v && v !== '.') cnt.set(v, (cnt.get(v) ?? 0) + 1);
        }
        let best = '';
        let n = 0;
        for (const [k, v] of cnt) if (v > n || (v === n && k < best)) { best = k; n = v; }
        if (best) add.push([x, y, z, best]);
      }
  for (const [x, y, z, col] of add) c.set(x, y, z, col);
  return c;
}

/** 配色时按这个顺序挑还没用过的颜色（相邻两种尽量不像） */
const PART_PREF = ['0', '1', '2', '3', '4', '7', '6', '5', 'b', 'a', '8', '9'];

export interface PartOpts {
  /** 一共几种颜色（含藏色） */
  colors: number;
  /** 其中几种只在里面（表面一格都没有，剥开才露） */
  hidden: number;
  /** 每种颜色至少几块（太少的块并回邻居） */
  minCells?: number;
  /** 背面换色时只看 z 小于这个比例的格子（正面是 z 最大那一面） */
  backAt?: number;
}

/**
 * 按部位配色（docs/01 第 2.4 节，2026-12-03 用户：前期颜色要多，不能全靠一层包一层；参考游戏第 3–10 关 5–8 色、每关 1–3 种藏色）：
 * 1. 里面（第 2 层起）切成几块（按空间就近分块，不是一圈圈），每块一种藏色 —— 藏色混着放，剥开哪边露哪种；
 * 2. 表面还不够色时，先把大块颜色的背面（z 靠后那一半）换成另一种颜色 —— 不转过去看不到；
 * 3. 再不够，把最大的那块表面颜色按上下切成两种。
 * 结果固定（不用随机数）。返回最后几种颜色、藏色几种
 */
export function variegate(m: Canvas3, o: PartOpts): { colors: number; hidden: number } {
  const minCells = o.minCells ?? 8;
  const d = depthMap(m);
  const idx = (x: number, y: number, z: number): number => (y * m.sz + z) * m.sx + x;
  const used = new Set<string>();
  for (const c of m.cells) if (c !== '.') used.add(c);
  const fresh = (): string | null => {
    const c = PART_PREF.find((k) => !used.has(k));
    if (c) used.add(c);
    return c ?? null;
  };
  // ---- 1. 藏色：第 2 层起的格子，按种子点就近分 hidden 块
  const inside: [number, number, number][] = [];
  m.fill((x, y, z, cur) => {
    if (cur !== '.' && d[idx(x, y, z)] >= 2) inside.push([x, y, z]);
    return null;
  });
  const wantHidden = Math.min(o.hidden, Math.floor(inside.length / minCells));
  if (wantHidden > 0) {
    // 种子：沿最长的轴均匀取（固定），每块一种新颜色
    const span = [m.sx, m.sy, m.sz];
    const ax = span.indexOf(Math.max(...span));
    const sorted = inside.slice().sort((a, b) => a[ax] - b[ax] || a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    const seeds: [number, number, number][] = [];
    for (let i = 0; i < wantHidden; i++) seeds.push(sorted[Math.floor(((i + 0.5) / wantHidden) * sorted.length)]);
    const cols: string[] = [];
    for (let i = 0; i < wantHidden; i++) {
      const c = fresh();
      if (c) cols.push(c);
    }
    for (const [x, y, z] of inside) {
      let best = 0;
      let bd = Infinity;
      seeds.forEach((s, i) => {
        // 竖直方向放大一点：块更像「上半截 / 下半截」，不是细条
        const dd = (s[0] - x) ** 2 + 1.3 * (s[1] - y) ** 2 + (s[2] - z) ** 2;
        if (dd < bd) {
          bd = dd;
          best = i;
        }
      });
      if (cols[best]) m.set(x, y, z, cols[best]);
    }
  }
  const count = (): Map<string, number> => {
    const n = new Map<string, number>();
    for (const c of m.cells) if (c !== '.') n.set(c, (n.get(c) ?? 0) + 1);
    return n;
  };
  // ---- 2. 背面换色：表面格（第 1 层）里 z 靠后的那一半，大块颜色一种换一种新颜色
  const back = Math.floor(m.sz * (o.backAt ?? 0.5));
  const surfaceBig = (): string[] => {
    const n = new Map<string, number>();
    m.fill((x, y, z, cur) => {
      if (cur !== '.' && d[idx(x, y, z)] === 1 && z < back) n.set(cur, (n.get(cur) ?? 0) + 1);
      return null;
    });
    return [...n.entries()].filter(([, v]) => v >= minCells * 2).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([k]) => k);
  };
  for (const from of surfaceBig()) {
    if (count().size >= o.colors) break;
    const to = fresh();
    if (!to) break;
    m.fill((x, y, z, cur) => (cur === from && d[idx(x, y, z)] === 1 && z < back ? to : null));
  }
  // ---- 3. 还不够：最大的表面颜色按上下切两半
  for (let guard = 0; guard < 6 && count().size < o.colors; guard++) {
    const n = new Map<string, number[]>();
    m.fill((x, y, z, cur) => {
      if (cur !== '.' && d[idx(x, y, z)] === 1) (n.get(cur) ?? n.set(cur, []).get(cur))?.push(y);
      return null;
    });
    const big = [...n.entries()].sort((a, b) => b[1].length - a[1].length)[0];
    if (!big || big[1].length < minCells * 2) break;
    const ys = big[1].slice().sort((a, b) => a - b);
    const mid = ys[Math.floor(ys.length / 2)];
    const to = fresh();
    if (!to) break;
    const from = big[0];
    m.fill((x, y, z, cur) => (cur === from && d[idx(x, y, z)] === 1 && y > mid ? to : null));
  }
  // ---- 太少的颜色并回邻居里最多的那种（一种颜色少于 minCells 块，配不出一条像样的龙）
  for (const [c, v] of count()) {
    if (v >= minCells) continue;
    m.fill((x, y, z, cur) => {
      if (cur !== c) return null;
      const nb = new Map<string, number>();
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const k = m.get(x + dx, y + dy, z + dz);
        if (k && k !== '.' && k !== c) nb.set(k, (nb.get(k) ?? 0) + 1);
      }
      const best = [...nb.entries()].sort((a, b) => b[1] - a[1])[0];
      return best ? best[0] : null;
    });
  }
  const hs = hiddenShare(m);
  const all = count();
  return { colors: all.size, hidden: [...all.keys()].filter((k) => !hs.surface.has(k)).length };
}
