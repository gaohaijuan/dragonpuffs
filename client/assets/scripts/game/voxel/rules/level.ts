// 体素射击解谜的关卡：校验关卡 JSON、把数值表一行 / 像素图展开成一关、按模型自动配炮台（格式见 docs/levels-format.md）。纯逻辑。
// 配炮台的铁律：每种颜色的弹量加起来正好等于这种颜色的方块数（多一发少一发都过不了关）。
import type { ImportIssue, LevelKind, PixelGrid } from '../../../core/gameplay';
import { distance } from '../../../core/theme';
import { autoRun, exposure, gridOf, newState, rngStep } from './rules';
import {
  COLOR_CHARS,
  DEFAULT_BAYS,
  DEFAULT_VIEW,
  MAX_AMMO,
  MAX_BAYS,
  MAX_COLORS,
  MAX_COLS,
  MAX_SIDE,
  PITCH_STEPS,
  YAW_STEPS,
  colorOfChar,
  type UnitDef,
  type VoxelLevel,
} from './types';

/** 没写时的默认值 */
export const DEFAULTS = { cols: 2, bays: DEFAULT_BAYS, cap: 40, minAmmo: 6, bury: 0, mix: 0, depth: 3 };

/** 方块的默认颜色（像素图转关卡时按最近的颜色归类；和主题表 pieces 的默认值一致） */
export const PIECE_COLORS = ['#E62739', '#2E86F5', '#FFD62B', '#22B14C', '#8A3FE6', '#FF8A1C', '#FF9CC6', '#25C9D6', '#F7F2E8', '#2D3048', '#7D4526', '#A6D934'];

const KINDS: LevelKind[] = ['normal', 'hard', 'boss'];

function num(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
}

/** 炮台列表的简写：「0:45 1:45 0:31」= 颜色 0 带 45 发、颜色 1 带 45 发……（数值表 CSV 里用） */
export function parseQueue(s: string): { queue: UnitDef[]; bad: string[] } {
  const queue: UnitDef[] = [];
  const bad: string[] = [];
  for (const part of s.split(/[\s;|,]+/).filter(Boolean)) {
    const m = /^([0-9a-b]):(\d+)$/i.exec(part);
    if (!m) bad.push(part);
    else queue.push({ color: colorOfChar(m[1]), ammo: Number(m[2]) });
  }
  return { queue, bad };
}

/** 模型的简写：层之间用 |，行之间用 /（数值表 CSV 里用）→ layers */
export function parseLayers(s: string): string[][] {
  return s
    .split('|')
    .map((layer) => layer.split('/').map((r) => r.trim()).filter((r) => r !== ''))
    .filter((l) => l.length > 0);
}

/** 每种颜色有几块 */
export function colorCounts(layers: string[][]): number[] {
  const n = new Array<number>(MAX_COLORS).fill(0);
  for (const layer of layers) for (const row of layer) for (const ch of row) {
    const c = colorOfChar(ch);
    if (c >= 0) n[c]++;
  }
  return n;
}

/** 把一关的字段收齐、查一遍（parseLevel、fromParams、fromPixels 共用） */
function finish(raw: Record<string, unknown>, issues: ImportIssue[], where: string): VoxelLevel | null {
  const err = (msg: string): void => void issues.push({ level: 'error', where, msg });
  const warn = (msg: string): void => void issues.push({ level: 'warn', where, msg });
  const int = (k: string, v: unknown, lo: number, hi: number, def?: number): number => {
    const x = v === undefined || v === '' || v === null ? def : num(v);
    if (x === null || x === undefined) {
      err(`${k} 必须是数字`);
      return lo;
    }
    if (!Number.isInteger(x) || x < lo || x > hi) err(`${k} 要是 ${lo}–${hi} 的整数：${x}`);
    return x;
  };
  const id = int('id', raw.id, 1, 99999);
  const kind = (raw.kind ?? 'normal') as LevelKind;
  if (!KINDS.includes(kind)) err(`kind 只能是 normal / hard / boss：${String(raw.kind)}`);
  const seed = int('seed', raw.seed, 0, 0xffffffff, (id * 7919 + 13) >>> 0);
  // 模型
  const size = raw.size;
  let sx = 0;
  let sy = 0;
  let sz = 0;
  if (!Array.isArray(size) || size.length !== 3) err('size 要是 [x, y, z]');
  else {
    sx = int('size[0]', size[0], 1, MAX_SIDE);
    sy = int('size[1]', size[1], 1, MAX_SIDE);
    sz = int('size[2]', size[2], 1, MAX_SIDE);
  }
  let layers: string[][] = [];
  if (!Array.isArray(raw.layers) || raw.layers.some((l) => !Array.isArray(l) || (l as unknown[]).some((r) => typeof r !== 'string'))) err('layers 要是「层 → 行」的字符串数组（从下往上一层一层）');
  else {
    layers = (raw.layers as string[][]).map((l) => l.map((r) => r.replace(/\s+/g, '')));
    if (layers.length !== sy) err(`layers 有 ${layers.length} 层，size 的高是 ${sy}`);
    layers.forEach((l, y) => {
      if (l.length !== sz) err(`第 ${y + 1} 层有 ${l.length} 行，size 的深是 ${sz}`);
      l.forEach((r, z) => {
        if (r.length !== sx) err(`第 ${y + 1} 层第 ${z + 1} 行有 ${r.length} 格，size 的宽是 ${sx}`);
        for (const ch of r) if (colorOfChar(ch) === -2) err(`第 ${y + 1} 层第 ${z + 1} 行有不认识的字符「${ch}」（${COLOR_CHARS} = 颜色，. = 空）`);
      });
    });
  }
  const counts = colorCounts(layers);
  const cubes = counts.reduce((a, b) => a + b, 0);
  if (cubes < 1 && issues.every((x) => x.level !== 'error')) err('模型里一块方块都没有');
  // 炮台
  const cols = int('cols', raw.cols, 1, MAX_COLS, DEFAULTS.cols);
  const bays = int('bays', raw.bays, 1, MAX_BAYS, DEFAULTS.bays);
  const queue: UnitDef[] = [];
  if (!Array.isArray(raw.queue) || raw.queue.length === 0) err('queue 至少一台炮台');
  else
    (raw.queue as unknown[]).forEach((u, i) => {
      const pair = Array.isArray(u) ? u : typeof u === 'object' && u !== null ? [(u as Record<string, unknown>).color, (u as Record<string, unknown>).ammo] : [];
      const color = num(pair[0]);
      const ammo = num(pair[1]);
      if (color === null || !Number.isInteger(color) || color < 0 || color >= MAX_COLORS) err(`queue[${i}] 的颜色要是 0–${MAX_COLORS - 1}`);
      else if (ammo === null || !Number.isInteger(ammo) || ammo < 1 || ammo > MAX_AMMO) err(`queue[${i}] 的弹量要是 1–${MAX_AMMO} 的整数`);
      else queue.push({ color, ammo });
    });
  // 弹量和方块数逐色配平
  const ammoBy = new Array<number>(MAX_COLORS).fill(0);
  for (const u of queue) ammoBy[u.color] += u.ammo;
  if (issues.every((x) => x.level !== 'error'))
    for (let c = 0; c < MAX_COLORS; c++) if (ammoBy[c] !== counts[c]) err(`颜色 ${COLOR_CHARS[c]}：方块 ${counts[c]} 块，弹量一共 ${ammoBy[c]} 发，对不上（必须正好相等）`);
  const merge = raw.merge === undefined ? true : raw.merge === true || raw.merge === 1 || raw.merge === '1' || raw.merge === 'true';
  const view: [number, number] = [DEFAULT_VIEW[0], DEFAULT_VIEW[1]];
  if (raw.view !== undefined) {
    if (!Array.isArray(raw.view) || raw.view.length !== 2) err('view 要是 [转几格, 俯仰第几格]');
    else {
      view[0] = int('view[0]', raw.view[0], 0, YAW_STEPS - 1);
      view[1] = int('view[1]', raw.view[1], 0, PITCH_STEPS - 1);
    }
  }
  if (queue.length > 0 && queue.length < cols) warn(`炮台只有 ${queue.length} 台，备选区却有 ${cols} 列`);
  const pass = num(raw.pass);
  if (pass !== null && !(pass > 0 && pass <= 1)) err(`pass（目标过关率）要在 0–1 之间：${pass}`);
  if (issues.some((x) => x.level === 'error')) return null;
  const lv: VoxelLevel = { id, kind, seed, size: [sx, sy, sz], layers, cols, queue, bays, merge, view };
  const reward = raw.reward ?? (num(raw.coins) !== null ? { coins: num(raw.coins) } : undefined);
  if (reward && typeof reward === 'object') lv.reward = reward as { coins?: number };
  if (pass !== null) lv.pass = pass;
  if (Array.isArray(raw.solution)) lv.solution = raw.solution as number[];
  if (typeof raw.gems === 'string' && raw.gems !== '') {
    if (raw.gems.split('').some((ch) => !COLOR_CHARS.includes(ch))) err(`gems 只能写颜色字符：${raw.gems}`);
    else lv.gems = raw.gems;
  }
  const mech: string[] = [];
  // 机制名 = 说明弹窗的文案键 TIP_<名字大写>（TIP_VOX_MERGE）
  if (merge) mech.push('vox_merge');
  lv.mechanics = Array.isArray(raw.mechanics) ? (raw.mechanics as string[]) : mech;
  return lv;
}

/** 关卡 JSON → 关卡 */
export function parseLevel(raw: unknown): { level: VoxelLevel | null; issues: ImportIssue[] } {
  const issues: ImportIssue[] = [];
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { level: null, issues: [{ level: 'error', where: '?', msg: '一关要是一个 JSON 对象' }] };
  const o = raw as Record<string, unknown>;
  return { level: finish(o, issues, `第 ${String(o.id ?? '?')} 关`), issues };
}

// ---------------------------------------------------------------- 自动配炮台

/** 一种颜色 n 块 → 几台炮各带多少发：尽量整台 cap 发，余下的单独一台；余数太小就并进最后一台 */
export function splitAmmo(n: number, cap: number, minAmmo: number): number[] {
  if (n <= 0) return [];
  const out: number[] = [];
  let left = n;
  while (left > cap) {
    out.push(cap);
    left -= cap;
  }
  if (out.length > 0 && left < minAmmo && out[out.length - 1] + left <= MAX_AMMO) out[out.length - 1] += left;
  else out.push(left);
  return out;
}

/**
 * 按模型自动配一套打得通的炮台。
 * 做法（正着搭）：按真实规则模拟一个耐心的玩家，每次从「现在露在外面的颜色」里挑一台派上去、自动打到停，记下这个顺序；
 * 顺序一行一行发进备选区，所以每列从前往后就是能打通的顺序。bury 越大，越把靠后才用得上的炮台往前埋（越难）。
 * 返回 null = 搭不出来（模型里有从哪个角度都看不见的死角）。
 */
export function buildQueue(base: Omit<VoxelLevel, 'queue'>, opts: { cap: number; minAmmo: number; bury: number; seed: number; mix?: number }): { queue: UnitDef[]; order: UnitDef[] } | null {
  const counts = colorCounts(base.layers);
  const pool: number[][] = counts.map((n) => splitAmmo(n, opts.cap, opts.minAmmo));
  const total = pool.reduce((a, p) => a + p.length, 0);
  if (total === 0) return null;
  // 借规则跑模拟：备选区留空，炮台直接放上射击位（合并先关掉，顺序才是「一台一台打完」的顺序）
  const sim = newState({ ...base, queue: [], merge: false, bays: Math.max(base.bays, 1) });
  let rng = (opts.seed >>> 0) ^ 0x7f4a7c15;
  const order: UnitDef[] = [];
  let id = 0;
  for (let guard = 0; guard < total * 4 && order.length < total; guard++) {
    autoRun(sim);
    if (sim.status === 'won') break;
    const bay = sim.bays.indexOf(null);
    if (bay < 0) return null;
    const open = exposure(sim);
    // 候选：还有炮没发的颜色；优先现在露得多、一台能打完的，同分看随机数
    let best = -1;
    let bestV = -Infinity;
    for (let c = 0; c < MAX_COLORS; c++) {
      if (pool[c].length === 0) continue;
      const ammo = pool[c][0];
      const waiting = sim.bays.reduce((a, u) => a + (u && u.color === c ? u.ammo : 0), 0);
      const can = Math.max(0, open[c] - waiting);
      const [a, r] = rngStep(rng);
      rng = a;
      const v = (can >= ammo ? 100 : can > 0 ? 50 * (can / ammo) : -100) + r;
      if (v > bestV) {
        bestV = v;
        best = c;
      }
    }
    if (best < 0) return null;
    const ammo = pool[best].shift() as number;
    order.push({ color: best, ammo });
    sim.bays[bay] = { id: id++, color: best, ammo, size: 1 };
    sim.version++;
    // 新局面在这一步之后还是「进行中」（上面 autoRun 判过卡死的话，这里放了新炮要改回来）
    sim.status = 'playing';
  }
  autoRun(sim);
  if (order.length < total || sim.status !== 'won') return null;
  // 发牌：bury = 0 原样；越大越把后面的往前挪
  const n = order.length;
  const keyed = order.map((u, k) => {
    const [a, r] = rngStep(rng);
    rng = a;
    // mix：每台随机往前、往后挪最多 mix × n 个位置（把要等里面露出来才打得到的炮台混到前排，bury 只是整体倒序）
    const mix = opts.mix ?? 0;
    let r2 = 0.5;
    if (mix > 0) {
      const [a2, x] = rngStep(rng);
      rng = a2;
      r2 = x;
    }
    return { u, key: k * (1 - opts.bury) + (n - 1 - k) * opts.bury + (opts.bury > 0 ? r * 1.5 : 0) + (mix > 0 ? (r2 - 0.5) * 2 * mix * n : 0), k };
  });
  keyed.sort((p, q2) => p.key - q2.key || p.k - q2.k);
  return { queue: keyed.map((x) => x.u), order };
}

/** 用到的字段准备好（模型、列数……），没给 queue 就自动配 */
function withQueue(o: Record<string, unknown>, issues: ImportIssue[], where: string, seed: number): void {
  if (o.queue !== undefined && o.queue !== '') return;
  const probe: ImportIssue[] = [];
  const cap = num(o.cap) ?? DEFAULTS.cap;
  const minAmmo = num(o.minAmmo) ?? DEFAULTS.minAmmo;
  const bury = num(o.bury) ?? DEFAULTS.bury;
  const mix = num(o.mix) ?? DEFAULTS.mix;
  if (!(mix >= 0 && mix <= 1)) return void issues.push({ level: 'error', where, msg: `mix（随机打乱多少）要在 0–1 之间：${mix}` });
  if (!(cap >= 1 && cap <= MAX_AMMO)) return void issues.push({ level: 'error', where, msg: `cap（一台炮最多几发）要在 1–${MAX_AMMO} 之间：${cap}` });
  if (!(bury >= 0 && bury <= 1)) return void issues.push({ level: 'error', where, msg: `bury（把后用的炮台往前埋多少）要在 0–1 之间：${bury}` });
  // 先拿一个占位的炮台列表过一遍校验，只看模型对不对
  const counts = Array.isArray(o.layers) ? colorCounts((o.layers as string[][]).map((l) => (Array.isArray(l) ? l.map((r) => String(r).replace(/\s+/g, '')) : []))) : [];
  const stub: [number, number][] = [];
  counts.forEach((n, c) => {
    for (const a of splitAmmo(n, MAX_AMMO, 1)) stub.push([c, a]);
  });
  const base = finish({ ...o, queue: stub }, probe, where);
  if (!base) {
    for (const x of probe) issues.push(x);
    return;
  }
  const built = buildQueue(base, { cap, minAmmo, bury, seed, mix });
  if (!built) return void issues.push({ level: 'error', where, msg: '自动配炮台没配出来：模型里有从哪个角度都打不到的方块（被包死的空腔、太深的窄缝）' });
  o.queue = built.queue.map((u) => [u.color, u.ammo]);
}

/**
 * 玩法数值表的一行 → 一关。列：id、kind、size（如 6x7x6）、layers（层用 | 行用 / 隔开）、cols、bays、merge、view（如 5,10）、
 * queue（如「0:45 1:45」；不写就自动配）、cap、minAmmo、bury、mix、pass、coins（docs/levels-format.md）
 */
export function fromParams(row: Record<string, unknown>, seed: number): { level: VoxelLevel | null; issues: ImportIssue[] } {
  const issues: ImportIssue[] = [];
  const where = `第 ${String(row.id ?? '?')} 关`;
  const o: Record<string, unknown> = { ...row, seed: row.seed !== undefined && row.seed !== '' ? row.seed : seed };
  if (typeof o.size === 'string') o.size = o.size.split(/[x×*,\s]+/).filter(Boolean).map(Number);
  if (typeof o.layers === 'string') o.layers = parseLayers(o.layers);
  if (typeof o.view === 'string') o.view = o.view.split(/[,\s]+/).filter(Boolean).map(Number);
  if (typeof o.queue === 'string' && o.queue.trim() !== '') {
    const { queue, bad } = parseQueue(o.queue);
    if (bad.length) issues.push({ level: 'error', where, msg: `queue 写法不对：${bad.join(' ')}（例：0:45 1:45 0:31）` });
    o.queue = queue.map((u) => [u.color, u.ammo]);
  }
  if (issues.length) return { level: null, issues };
  withQueue(o, issues, where, Number(o.seed) >>> 0);
  if (issues.some((x) => x.level === 'error')) return { level: null, issues };
  return { level: finish(o, issues, where), issues };
}

/**
 * 像素图 → 关卡（docs/levels-format.md 第 3 节）：一张图立起来、往后加厚 depth 层，做成一块浮雕；
 * 透明 = 空，其余按最近的方块颜色归类。图的上边是模型的顶。opts：id、depth（厚几层）、core（夹在中间那几层换成的颜色，做「里面还有一层」）、cols、cap、bury……
 */
export function fromPixels(grid: PixelGrid, opts: Record<string, unknown>): { level: VoxelLevel | null; issues: ImportIssue[] } {
  const issues: ImportIssue[] = [];
  const where = `像素图（第 ${String(opts.id ?? '?')} 关）`;
  const depth = num(opts.depth) ?? DEFAULTS.depth;
  if (grid.w < 2 || grid.h < 2 || grid.w > MAX_SIDE || grid.h > MAX_SIDE) {
    issues.push({ level: 'error', where, msg: `格子 ${grid.w}×${grid.h} 超出范围（2–${MAX_SIDE}）；导入时用 --cols/--rows 缩到合适大小` });
    return { level: null, issues };
  }
  if (!Number.isInteger(depth) || depth < 1 || depth > MAX_SIDE) {
    issues.push({ level: 'error', where, msg: `depth（厚几层）要是 1–${MAX_SIDE} 的整数：${depth}` });
    return { level: null, issues };
  }
  const map = grid.palette.map((p) => {
    let best = 0;
    let bd = Infinity;
    PIECE_COLORS.forEach((c, i) => {
      const d = distance(p.hex, c);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    return best;
  });
  const core = opts.core === undefined || opts.core === '' ? -1 : colorOfChar(String(opts.core));
  if (core === -2) {
    issues.push({ level: 'error', where, msg: `core 要是一个颜色字符（${COLOR_CHARS}）：${String(opts.core)}` });
    return { level: null, issues };
  }
  const layers: string[][] = [];
  for (let y = 0; y < grid.h; y++) {
    const rows: string[] = [];
    for (let z = 0; z < depth; z++) {
      let r = '';
      for (let x = 0; x < grid.w; x++) {
        const c = grid.cells[(grid.h - 1 - y) * grid.w + x];
        if (c < 0) r += '.';
        else r += COLOR_CHARS[core >= 0 && z > 0 && z < depth - 1 ? core : map[c]];
      }
      rows.push(r);
    }
    layers.push(rows);
  }
  const raw: Record<string, unknown> = { ...opts, id: opts.id ?? 1, kind: opts.kind ?? 'normal', size: [grid.w, grid.h, depth], layers };
  delete raw.depth;
  delete raw.core;
  const seed = num(opts.seed) ?? ((Number(raw.id) * 7919 + 13) >>> 0);
  raw.seed = seed;
  withQueue(raw, issues, where, seed >>> 0);
  if (issues.some((x) => x.level === 'error')) return { level: null, issues };
  return { level: finish(raw, issues, where), issues };
}

/** 关卡写成 JSON 时的字段顺序（人看着顺；parseLevel 能原样读回） */
export function levelToJson(lv: VoxelLevel): Record<string, unknown> {
  const o: Record<string, unknown> = { id: lv.id, kind: lv.kind, seed: lv.seed, size: lv.size, cols: lv.cols, bays: lv.bays, merge: lv.merge, view: lv.view, queue: lv.queue.map((u) => [u.color, u.ammo]), layers: lv.layers };
  if (lv.reward) o.reward = lv.reward;
  if (lv.pass !== undefined) o.pass = lv.pass;
  if (lv.mechanics?.length) o.mechanics = lv.mechanics;
  if (lv.gems) o.gems = lv.gems;
  if (lv.solution) o.solution = lv.solution;
  return o;
}

/** 给工具用：这一关一共几块 */
export function cubesOf(lv: VoxelLevel): number {
  const g = gridOf(lv);
  let n = 0;
  for (let i = 0; i < g.cells.length; i++) if (g.cells[i] >= 0) n++;
  return n;
}
