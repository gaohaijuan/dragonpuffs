// 体素收集玩法的数据结构（docs/01 第 1–3 节；玩法块，docs/gameplay-block.md）。纯类型 + 常量，不依赖引擎。
// 规则一句话：把排在最前面的小车点进停靠位，它会自己收走模型上露在外面的同色方块；收满就走，全部收完过关；停靠位停满又没人收得动就卡住。
import type { LevelBase } from '../../../core/gameplay';

/** 方块颜色最多几种（颜色编号 0–11，和主题表 pieces 的顺序一致；关卡里用 36 进制一位字符写） */
export const MAX_COLORS = 12;
/** 模型每边最多几格（再大手机上方块太小，机器人量难度也慢） */
export const MAX_SIDE = 24;
/** 排队区最多几列 */
export const MAX_COLS = 5;
/** 停靠位：开局最多几个、加位道具和复活最多加到几个 */
export const MAX_BAYS = 6;
/** 一个小车最多收几块（再多一辆车收太久，糖画小蚂蚁的教训） */
export const MAX_LOAD = 240;

/** 体素格子：下标 (y * sz + z) * sx + x；-1 = 空，其余是颜色编号。y 朝上，y = 0 贴着转盘 */
export interface Grid {
  sx: number;
  sy: number;
  sz: number;
  cells: Int8Array;
}

/** 排队区里的一辆小车：颜色、要收几块 */
export interface UnitDef {
  color: number;
  load: number;
}

export interface VoxelLevel extends LevelBase {
  /** 模型大小 [x, y, z] */
  size: [number, number, number];
  /**
   * 模型：从下往上一层一层（y = 0 在前），每层从后往前一行一行（z = 0 在前），每行一个字符串、一个字符一格：
   * 0–9 a–b = 颜色编号，. = 空
   */
  layers: string[][];
  /** 排队区几列 */
  cols: number;
  /** 排队区的小车，一行一行排（第 i 个在第 i % cols 列）；每列最前面（下标最小）的那个能点 */
  queue: UnitDef[];
  /** 开局几个停靠位 */
  bays: number;
}

/** 场上的一辆小车（进了停靠位的） */
export interface Unit {
  /** 编号：排队区里的下标；合并出来的大车从 1000 起 */
  id: number;
  color: number;
  /** 还要收几块 */
  left: number;
  /** 几辆合成的（1 = 普通） */
  size: number;
}

export interface VoxelState {
  level: VoxelLevel;
  grid: Grid;
  /** 每格：1 = 和外面连通的空格（方块挨着它就算露在外面） */
  open: Uint8Array;
  /** 每格：1 = 已经露在外面、进了待收堆（只进一次） */
  seen: Uint8Array;
  /** 每种颜色露在外面还没收的方块：按「先收哪块」排好的小顶堆（存的是先后名次） */
  heaps: number[][];
  /** 名次 → 格子下标（名次小的先收：上面的先收，同一层外圈的先收） */
  order: Int32Array;
  /** 格子下标 → 名次 */
  rank: Int32Array;
  /** 每种颜色还剩几块 */
  left: number[];
  /** 一共还剩几块 */
  total: number;
  /** 排队区每一列下一个能点的是第几个（这一列的第几辆） */
  heads: number[];
  /** 排队区每一列里还在的小车（借车道具会从中间拿走一辆）：存 queue 的下标 */
  lanes: number[][];
  /** 停靠位（null = 空着） */
  bays: (Unit | null)[];
  /** 走过的每一步（撤销、续局都靠重放它） */
  moves: number[];
  /** 这一局一共收了几块 */
  taken: number;
  /** 下一辆合并车的编号 */
  nextId: number;
  revived: number;
  status: 'playing' | 'won' | 'lost';
}

// ---- 一步怎么写成一个数（参考解、续局、撤销都存它）
/** 点第 c 列最前面的小车：就是 c 本身（0–4） */
export const MOVE_BAY = 90;
/** 复活给的停靠位 */
export const MOVE_REVIVE = 91;
/** 借车道具：把第 c 列第 k 辆（k ≥ 1，不是最前面的）直接叫出来 = MOVE_PICK + c * 64 + k */
export const MOVE_PICK = 1000;

export const isDeploy = (m: number): boolean => m >= 0 && m < MAX_COLS;
export const isPick = (m: number): boolean => m >= MOVE_PICK;
export const pickMove = (col: number, k: number): number => MOVE_PICK + col * 64 + k;
export const pickCol = (m: number): number => Math.floor((m - MOVE_PICK) / 64);
export const pickIndex = (m: number): number => (m - MOVE_PICK) % 64;

/** 颜色编号 ↔ 关卡里的字符 */
export const COLOR_CHARS = '0123456789ab';
export function colorOfChar(ch: string): number {
  if (ch === '.') return -1;
  const i = COLOR_CHARS.indexOf(ch.toLowerCase());
  return i >= 0 ? i : -2;
}
