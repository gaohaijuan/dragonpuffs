// 体素射击解谜的局面规则：确定性状态机（局面 + 操作 → 事件列表），界面只播事件（基线第 8 条）。纯逻辑。
// 时间按「一轮齐射」走（MOVE_TICK）：界面每隔 fire 秒喂一轮，机器人和参考解用 MOVE_AUTO（自动瞄准打到停）。
// 一轮齐射 = 每台炮台按射击位顺序各打掉一块当前视角看得见的同色方块；弹量归零的炮台离场、腾出射击位。
import type { GameEvent, RoundResult } from '../../../core/gameplay';
import { COARSE_PITCHES, COARSE_YAWS, sightAt, type Sight } from './sight';
import {
  MAX_BAYS,
  MAX_COLORS,
  MAX_COLS,
  MAX_SPARE,
  REVIVE_MOVE,
  SPARE_SLOT,
  MOVE_AUTO,
  MOVE_BAY,
  MOVE_PICK,
  MOVE_REVIVE,
  MOVE_CLEAR,
  MOVE_TICK,
  MOVE_VIEW,
  PICK_STRIDE,
  PITCH_STEPS,
  YAW_STEPS,
  colorOfChar,
  isClear,
  isDeploy,
  isPick,
  isView,
  type Grid,
  type Unit,
  type VoxelLevel,
  type VoxelState,
} from './types';

// ---------------------------------------------------------------- 随机数（状态存在局面里）

/** mulberry32 一步：返回 [新状态, 0..1 的数] */
export function rngStep(a: number): [number, number] {
  a = (a + 0x6d2b79f5) >>> 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0;
  t = (t ^ ((t + Math.imul(t ^ (t >>> 7), t | 61)) >>> 0)) >>> 0;
  return [a, ((t ^ (t >>> 14)) >>> 0) / 4294967296];
}

// ---------------------------------------------------------------- 开局

/** 关卡的 layers → 格子 */
export function gridOf(level: VoxelLevel): Grid {
  const [sx, sy, sz] = level.size;
  const cells = new Int8Array(sx * sy * sz).fill(-1);
  for (let y = 0; y < sy; y++) {
    const rows = level.layers[y] ?? [];
    for (let z = 0; z < sz; z++) {
      const row = rows[z] ?? '';
      for (let x = 0; x < sx; x++) {
        const c = colorOfChar(row[x] ?? '.');
        if (c >= 0) cells[(y * sz + z) * sx + x] = c;
      }
    }
  }
  return { sx, sy, sz, cells };
}

export function newState(level: VoxelLevel): VoxelState {
  const grid = gridOf(level);
  const left = new Array<number>(MAX_COLORS).fill(0);
  let total = 0;
  for (let i = 0; i < grid.cells.length; i++) {
    const c = grid.cells[i];
    if (c >= 0) {
      left[c]++;
      total++;
    }
  }
  const lanes: number[][] = [];
  for (let c = 0; c < level.cols; c++) lanes.push([]);
  level.queue.forEach((_, i) => lanes[i % level.cols].push(i));
  const bays: (Unit | null)[] = new Array<Unit | null>(level.bays).fill(null);
  return {
    level,
    grid,
    left,
    total,
    lanes,
    bays,
    spare: [],
    yaw: level.view[0],
    pitch: level.view[1],
    ticks: 0,
    shots: 0,
    deploys: 0,
    version: 0,
    nextId: 1000,
    revived: 0,
    rng: (level.seed >>> 0) ^ 0x9e3779b9,
    status: total === 0 ? 'won' : 'playing',
  };
}

export function clone(s: VoxelState): VoxelState {
  return {
    ...s,
    grid: { ...s.grid, cells: s.grid.cells.slice() },
    left: s.left.slice(),
    lanes: s.lanes.map((l) => l.slice()),
    bays: s.bays.map((u) => (u ? { ...u } : null)),
    spare: s.spare.map((u) => (u ? { ...u } : null)),
  };
}

/** 场上在收方块的龙：栖位 + 备用排，[事件里的位号, 龙]（备用排第 i 格 = SPARE_SLOT + i） */
export function fielded(s: VoxelState): [number, Unit][] {
  const out: [number, Unit][] = [];
  s.bays.forEach((u, b) => {
    if (u) out.push([b, u]);
  });
  s.spare.forEach((u, i) => {
    if (u) out.push([SPARE_SLOT + i, u]);
  });
  return out;
}

/** 场上有没有龙（栖位或备用排） */
export function anyFielded(s: VoxelState): boolean {
  return s.bays.some((u) => u !== null) || s.spare.some((u) => u !== null);
}

function clearAt(s: VoxelState, slot: number): void {
  if (slot >= SPARE_SLOT) s.spare[slot - SPARE_SLOT] = null;
  else s.bays[slot] = null;
}

// ---------------------------------------------------------------- 看得见哪些（按局面版本和视角缓存）

const sightCache = new WeakMap<VoxelState, { key: number; sight: Sight }>();

/** 场上（栖位 + 备用排）有哪些颜色 */
function bayColors(s: VoxelState): boolean[] {
  const want = new Array<boolean>(MAX_COLORS).fill(false);
  for (const [, u] of fielded(s)) want[u.color] = true;
  return want;
}

/** 当前视角下射击位上的颜色各看得见哪些方块 */
export function sightOf(s: VoxelState): Sight {
  const key = (s.version * PITCH_STEPS + s.pitch) * YAW_STEPS + s.yaw;
  const hit = sightCache.get(s);
  if (hit && hit.key === key) return hit.sight;
  const sight = sightAt(s.grid, s.yaw, s.pitch, MAX_COLORS, bayColors(s));
  sightCache.set(s, { key, sight });
  return sight;
}

/** 一个视角值多少：射击位上的炮台在这个角度一共还能打掉几块（同色几台合起来算） */
function viewScore(s: VoxelState, yaw: number, pitch: number, want: boolean[], ammo: number[]): number {
  const sight = sightAt(s.grid, yaw, pitch, MAX_COLORS, want, false);
  let v = 0;
  for (let c = 0; c < MAX_COLORS; c++) if (want[c]) v += Math.min(ammo[c], sight.byColor[c].length);
  return v;
}

const bestCache = new WeakMap<VoxelState, { version: number; best: { yaw: number; pitch: number; score: number } | null }>();

/** 最打得到的视角（先看粗角度，都打不到再把全部角度过一遍）；谁都打不到返回 null。只和局面有关，按局面版本缓存 */
export function bestView(s: VoxelState): { yaw: number; pitch: number; score: number } | null {
  const hit = bestCache.get(s);
  if (hit && hit.version === s.version) return hit.best;
  const best = findBestView(s);
  bestCache.set(s, { version: s.version, best });
  return best;
}

function findBestView(s: VoxelState): { yaw: number; pitch: number; score: number } | null {
  const want = bayColors(s);
  const ammo = new Array<number>(MAX_COLORS).fill(0);
  let any = false;
  for (const [, u] of fielded(s)) {
    ammo[u.color] += u.ammo;
    any = true;
  }
  if (!any) return null;
  let best: { yaw: number; pitch: number; score: number } | null = null;
  for (const pitch of COARSE_PITCHES) {
    for (const yaw of COARSE_YAWS) {
      const v = viewScore(s, yaw, pitch, want, ammo);
      if (v > (best?.score ?? 0)) best = { yaw, pitch, score: v };
    }
  }
  if (best) return best;
  for (let pitch = 0; pitch < PITCH_STEPS; pitch++) {
    for (let yaw = 0; yaw < YAW_STEPS; yaw++) {
      const v = viewScore(s, yaw, pitch, want, ammo);
      if (v > 0) return { yaw, pitch, score: v };
    }
  }
  return null;
}

// ---------------------------------------------------------------- 查询

export function freeBay(s: VoxelState): number {
  return s.bays.indexOf(null);
}

export function queued(s: VoxelState): number {
  let n = 0;
  for (const l of s.lanes) n += l.length;
  return n;
}

/** 每种颜色有几块露在外面（挨着和外面连通的空格；不管视角。机器人、提示估「这个颜色现在打不打得到」用） */
export function exposure(s: VoxelState): number[] {
  const { sx, sy, sz, cells } = s.grid;
  const n = cells.length;
  const open = new Uint8Array(n);
  const stack: number[] = [];
  const push = (x: number, y: number, z: number): void => {
    const i = (y * sz + z) * sx + x;
    if (cells[i] < 0 && !open[i]) {
      open[i] = 1;
      stack.push(i);
    }
  };
  for (let y = 0; y < sy; y++)
    for (let z = 0; z < sz; z++)
      for (let x = 0; x < sx; x++) if (x === 0 || y === 0 || z === 0 || x === sx - 1 || y === sy - 1 || z === sz - 1) push(x, y, z);
  while (stack.length) {
    const i = stack.pop() as number;
    const x = i % sx;
    const z = Math.floor(i / sx) % sz;
    const y = Math.floor(i / (sx * sz));
    if (x > 0) push(x - 1, y, z);
    if (x < sx - 1) push(x + 1, y, z);
    if (y > 0) push(x, y - 1, z);
    if (y < sy - 1) push(x, y + 1, z);
    if (z > 0) push(x, y, z - 1);
    if (z < sz - 1) push(x, y, z + 1);
  }
  const out = new Array<number>(MAX_COLORS).fill(0);
  for (let y = 0; y < sy; y++)
    for (let z = 0; z < sz; z++)
      for (let x = 0; x < sx; x++) {
        const i = (y * sz + z) * sx + x;
        const c = cells[i];
        if (c < 0) continue;
        const edge = x === 0 || y === 0 || z === 0 || x === sx - 1 || y === sy - 1 || z === sz - 1;
        if (edge || open[i - 1] || open[i + 1] || open[i - sx] || open[i + sx] || open[i - sx * sz] || open[i + sx * sz]) out[c]++;
      }
  return out;
}

/** 能走的步（机器人、工具用）：能派的列；射击位上有炮时还可以「自动打到停」 */
export function legalMoves(s: VoxelState): number[] {
  if (s.status !== 'playing') return [];
  const out: number[] = [];
  if (freeBay(s) >= 0) for (let c = 0; c < s.lanes.length; c++) if (s.lanes[c].length > 0) out.push(c);
  if (anyFielded(s) && bestView(s)) out.push(MOVE_AUTO);
  return out;
}

// ---------------------------------------------------------------- 操作

/** 胜负：打光了赢；派不了炮（没空位或备选区空了）、射击位上的炮从哪个角度都打不到 = 卡住 */
function checkEnd(s: VoxelState, ev: GameEvent[]): void {
  if (s.status !== 'playing') return;
  if (s.total === 0) {
    s.status = 'won';
    ev.push({ type: 'won' });
    return;
  }
  if (freeBay(s) >= 0 && queued(s) > 0) return;
  if (bestView(s)) return;
  s.status = 'lost';
  ev.push({ type: 'lost', reason: 'jam' });
}

/** 三台同色合成一台：弹量相加，留在最靠前的那个位上，腾出两个位 */
function mergeIfThree(s: VoxelState, color: number, ev: GameEvent[]): void {
  if (!s.level.merge) return;
  const at: number[] = [];
  s.bays.forEach((u, b) => {
    if (u && u.color === color) at.push(b);
  });
  if (at.length < 3) return;
  const three = at.slice(0, 3);
  let ammo = 0;
  let size = 0;
  const ids: number[] = [];
  let seq = 0;
  for (const b of three) {
    const u = s.bays[b] as Unit;
    ammo += u.ammo;
    size += u.size;
    seq = Math.max(seq, u.seq ?? 0);
    ids.push(u.id);
    s.bays[b] = null;
  }
  const unit: Unit = { id: s.nextId++, color, ammo, size, seq };
  s.bays[three[0]] = unit;
  ev.push({ type: 'merge', from: three, ids, bay: three[0], id: unit.id, color, ammo, size });
}

/** 把备选区第 col 列第 k 台派上射击位（k = 0 是最前面那台；k ≥ 1 是调炮道具） */
function send(s: VoxelState, col: number, k: number): GameEvent[] {
  if (s.status !== 'playing') return [];
  const lane = s.lanes[col];
  const bay = freeBay(s);
  if (!lane || k < 0 || k >= lane.length || bay < 0) return [];
  const qi = lane[k];
  lane.splice(k, 1);
  const def = s.level.queue[qi];
  s.deploys++;
  const unit: Unit = { id: qi, color: def.color, ammo: def.ammo, size: 1, seq: s.deploys };
  s.bays[bay] = unit;
  s.version++;
  const ev: GameEvent[] = [{ type: 'deploy', col, k, bay, id: unit.id, color: unit.color, ammo: unit.ammo }];
  mergeIfThree(s, unit.color, ev);
  checkEnd(s, ev);
  return ev;
}

export function deploy(s: VoxelState, col: number): GameEvent[] {
  return send(s, col, 0);
}

export function pick(s: VoxelState, col: number, k: number): GameEvent[] {
  return send(s, col, k);
}

/** 转视角（格）。只改看得见哪些，不结算 */
export function setView(s: VoxelState, yaw: number, pitch: number): GameEvent[] {
  const y = ((Math.round(yaw) % YAW_STEPS) + YAW_STEPS) % YAW_STEPS;
  const p = Math.max(0, Math.min(PITCH_STEPS - 1, Math.round(pitch)));
  if (y === s.yaw && p === s.pitch) return [];
  s.yaw = y;
  s.pitch = p;
  return [{ type: 'view', yaw: y, pitch: p }];
}

/** 一轮齐射 */
export function tick(s: VoxelState): GameEvent[] {
  if (s.status !== 'playing') return [];
  s.ticks++;
  const ev: GameEvent[] = [];
  const on = fielded(s);
  if (on.length === 0) {
    checkEnd(s, ev);
    return ev;
  }
  const list: { bay: number; id: number; cell: number; color: number; ammo: number }[] = [];
  const last = lastColor(s);
  if (last >= 0 && on.some(([, u]) => u.color === last && u.ammo > 0)) {
    sweep(s, last, list);
    finishShots(s, ev, list, true);
    return ev;
  }
  const sight = sightOf(s);
  const next = new Array<number>(MAX_COLORS).fill(0);
  for (const [b, u] of on) {
    if (u.ammo <= 0) continue;
    const seen = sight.byColor[u.color];
    if (next[u.color] >= seen.length) continue;
    const cell = seen[next[u.color]++];
    s.grid.cells[cell] = -1;
    s.left[u.color]--;
    s.total--;
    s.shots++;
    u.ammo--;
    list.push({ bay: b, id: u.id, cell, color: u.color, ammo: u.ammo });
  }
  finishShots(s, ev, list, false);
  return ev;
}

/** 雕像上只剩一种颜色时返回它，否则 -1 */
export function lastColor(s: VoxelState): number {
  let c = -1;
  for (let k = 0; k < MAX_COLORS; k++) {
    if (s.left[k] <= 0) continue;
    if (c >= 0) return -1;
    c = k;
  }
  return c;
}

/** 收尾一口气收完（docs/01 1.4）：不看视角，栖位上这个颜色的单位按各自数量把剩下的方块一次收走 */
function sweep(s: VoxelState, color: number, list: { bay: number; id: number; cell: number; color: number; ammo: number }[]): void {
  const cells = s.grid.cells;
  let i = 0;
  for (const [b, u] of fielded(s)) {
    if (u.color !== color) continue;
    while (u.ammo > 0) {
      while (i < cells.length && cells[i] !== color) i++;
      if (i >= cells.length) return;
      cells[i] = -1;
      s.left[color]--;
      s.total--;
      s.shots++;
      u.ammo--;
      list.push({ bay: b, id: u.id, cell: i, color, ammo: u.ammo });
      i++;
    }
  }
}

/** 一轮收完：发 shots、数量用完的离开、判结束 */
function finishShots(s: VoxelState, ev: GameEvent[], list: { bay: number; id: number; cell: number; color: number; ammo: number }[], swept: boolean): void {
  if (list.length > 0) {
    s.version++;
    ev.push(swept ? { type: 'shots', list, sweep: true } : { type: 'shots', list });
    for (const [b, u] of fielded(s)) {
      if (u.ammo > 0) continue;
      clearAt(s, b);
      ev.push({ type: 'leave', bay: b, id: u.id });
    }
    if (s.total === 0) checkEnd(s, ev);
  } else {
    checkEnd(s, ev);
  }
}

/** 自动瞄准打到停：在当前角度打到打不动，再转到最打得到的角度接着打，直到哪个角度都打不到（机器人、参考解、收尾用） */
export function autoRun(s: VoxelState, maxTicks = 20000): GameEvent[] {
  const out: GameEvent[] = [];
  for (let n = 0; n < maxTicks && s.status === 'playing'; n++) {
    const ev = tick(s);
    for (const e of ev) out.push(e);
    if (ev.some((e) => e.type === 'shots')) continue;
    if (s.status !== 'playing') break;
    const v = bestView(s);
    if (!v) break;
    for (const e of setView(s, v.yaw, v.pitch)) out.push(e);
  }
  return out;
}

/** 加一个射击位（道具；复活时备用排放不下才用它）；已经到上限返回 [] */
export function addBay(s: VoxelState, revive: boolean): GameEvent[] {
  if (s.bays.length >= MAX_BAYS) return [];
  // 道具加位只在进行中生效（走不了就别动局面）
  if (!revive && s.status !== 'playing') return [];
  s.bays.push(null);
  s.version++;
  if (revive) {
    s.revived++;
    s.status = 'playing';
    return [{ type: 'revive', bays: s.bays.length, moved: [] }];
  }
  return [{ type: 'bay', bays: s.bays.length }];
}

/**
 * 清色道具（docs/01 1.6）：这种颜色的方块全部收走（不看视角），栖位、备用排、备选区里这种颜色的龙一起离场。
 * 每种颜色「龙的数量合计 = 剩下的方块数」，两边一起归零，别的颜色不受影响。没有这种颜色的方块返回 []
 */
export function clearColor(s: VoxelState, color: number): GameEvent[] {
  if (s.status !== 'playing' || color < 0 || color >= MAX_COLORS || s.left[color] <= 0) return [];
  const cells: number[] = [];
  const g = s.grid.cells;
  for (let i = 0; i < g.length; i++) {
    if (g[i] !== color) continue;
    g[i] = -1;
    cells.push(i);
  }
  s.total -= s.left[color];
  s.shots += s.left[color];
  s.left[color] = 0;
  const units: { slot: number; id: number }[] = [];
  for (const [slot, u] of fielded(s)) {
    if (u.color !== color) continue;
    clearAt(s, slot);
    units.push({ slot, id: u.id });
  }
  const queuedIds: number[] = [];
  s.lanes = s.lanes.map((l) =>
    l.filter((qi) => {
      if (s.level.queue[qi].color !== color) return true;
      queuedIds.push(qi);
      return false;
    }),
  );
  s.version++;
  const ev: GameEvent[] = [{ type: 'clear', color, cells, units, queued: queuedIds }];
  checkEnd(s, ev);
  return ev;
}

/** 走一步（一步 = 一个数，写法见 types.ts）；走不了返回 [] */
export function apply(s: VoxelState, m: number): GameEvent[] {
  if (isDeploy(m)) return m < MAX_COLS ? deploy(s, m) : [];
  if (m === MOVE_TICK) return tick(s);
  if (m === MOVE_AUTO) return autoRun(s);
  if (m === MOVE_BAY) return addBay(s, false);
  if (m === MOVE_REVIVE) return revive(s);
  if (isClear(m)) return clearColor(s, m - MOVE_CLEAR);
  if (isPick(m)) return pick(s, Math.floor((m - MOVE_PICK) / PICK_STRIDE), (m - MOVE_PICK) % PICK_STRIDE);
  if (isView(m)) return setView(s, (m - MOVE_VIEW) % 64, Math.floor((m - MOVE_VIEW) / 64));
  return [];
}

/** 备用排还能放几条（空格 + 没用到的格） */
function spareRoom(s: VoxelState): number {
  return s.spare.filter((u) => u === null).length + MAX_SPARE - s.spare.length;
}

/**
 * 复活值不值得给（docs/01 1.7）：备选区还有龙、而且挪得出栖位（备用排有空）或还能加栖位。
 * 备选区空了还卡住 = 场上的龙从哪个角度都收不到，复活也没用，直接失败
 */
export function canRevive(s: VoxelState): boolean {
  if (queued(s) === 0) return false;
  const placed = s.bays.some((u) => u !== null);
  return (placed && spareRoom(s) > 0) || s.bays.length < MAX_BAYS;
}

/**
 * 复活（docs/01 1.7，参考竞品 Hungry Birds 的备用位）：把最后放上栖位的 REVIVE_MOVE 条龙挪到备用排，腾出栖位接着打；
 * 备用排上的龙照样收方块。备用排放不下时有几格挪几条；一格都没有就退回「多给一个栖位」
 */
export function revive(s: VoxelState): GameEvent[] {
  if (s.status !== 'lost') return [];
  const room = spareRoom(s);
  const order = s.bays
    .map((u, b) => ({ u, b }))
    .filter((x): x is { u: Unit; b: number } => x.u !== null)
    .sort((p, q) => (q.u.seq ?? 0) - (p.u.seq ?? 0) || q.b - p.b);
  const n = Math.min(REVIVE_MOVE, order.length, room);
  if (n === 0) {
    const ev = addBay(s, true);
    if (ev.length > 0) return ev;
    // 都加满了（外壳本该先问 canRevive）：照样接着打
    s.revived++;
    s.status = 'playing';
    return [{ type: 'revive', bays: s.bays.length, moved: [] }];
  }
  const moved: { from: number; to: number; id: number }[] = [];
  for (const { u, b } of order.slice(0, n)) {
    let j = s.spare.indexOf(null);
    if (j < 0) {
      j = s.spare.length;
      s.spare.push(null);
    }
    s.spare[j] = u;
    s.bays[b] = null;
    moved.push({ from: b, to: SPARE_SLOT + j, id: u.id });
  }
  s.revived++;
  s.version++;
  s.status = 'playing';
  return [{ type: 'revive', bays: s.bays.length, moved }];
}

export function result(s: VoxelState): RoundResult {
  const won = s.status === 'won';
  return { won, reason: won ? undefined : 'jam', stats: { shots: s.shots, deploys: s.deploys } };
}

/** 打到几成（0–1） */
export function progressOf(s: VoxelState): number {
  const all = s.shots + s.total;
  return all > 0 ? s.shots / all : 1;
}
