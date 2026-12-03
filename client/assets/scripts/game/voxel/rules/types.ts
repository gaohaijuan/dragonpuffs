// 体素射击解谜玩法的数据结构（docs/01 第 1–3 节；玩法块，docs/gameplay-block.md）。纯类型 + 常量，不依赖引擎。
// 规则一句话：把每列最前面的炮台点进射击位，转动模型，炮台自动打掉看得见的同色方块；弹量打完就走，方块打光过关；射击位停满又谁都打不到就卡住。
import type { LevelBase } from '../../../core/gameplay';

/** 方块颜色最多几种（颜色编号 0–11，和主题表 pieces 的顺序一致；关卡里用一位字符写） */
export const MAX_COLORS = 12;
/** 模型每边最多几格（再大手机上方块太小，机器人量难度也慢） */
export const MAX_SIDE = 32;
/** 样板关的编号从这里起（gen.json 的 samples）：有关卡文件，不进主线和索引 */
export const SAMPLE_FROM = 900;
/** 备选区最多几列 */
export const MAX_COLS = 5;
/** 射击位：开局默认几个（一排）、加位道具和复活最多加到几个（多的开在下排两端的正上方，docs/01 1.2） */
export const DEFAULT_BAYS = 5;
export const MAX_BAYS = 7;
/** 备用排（复活用，docs/01 1.7）：上排中间几格、一次复活挪几条龙上去；事件里备用排第 i 格写成 SPARE_SLOT + i */
export const MAX_SPARE = 3;
export const REVIVE_MOVE = 3;
export const SPARE_SLOT = 100;
/** 一台炮台最多带多少发 */
export const MAX_AMMO = 240;

/** 视角按格数存（规则只认整数格，画面可以连续转）：绕竖轴一圈 48 格（一格 7.5°）；俯仰从 -45° 到 +75° 共 17 格 */
export const YAW_STEPS = 48;
export const PITCH_STEPS = 17;
export const STEP_DEG = 7.5;
export const PITCH_MIN_DEG = -45;
/** 开局默认视角：斜着看两个侧面 + 顶面 */
export const DEFAULT_VIEW: readonly [number, number] = [5, 10];

/** 体素格子：下标 (y * sz + z) * sx + x；-1 = 空，其余是颜色编号。y 朝上 */
export interface Grid {
  sx: number;
  sy: number;
  sz: number;
  cells: Int8Array;
}

/** 备选区里的一台炮台：颜色、弹量 */
export interface UnitDef {
  color: number;
  ammo: number;
}

export interface VoxelLevel extends LevelBase {
  /** 模型大小 [x, y, z] */
  size: [number, number, number];
  /**
   * 模型：从下往上一层一层（y = 0 在前），每层从后往前一行一行（z = 0 在前），每行一个字符串、一个字符一格：
   * 0–9 a–b = 颜色编号，. = 空
   */
  layers: string[][];
  /** 备选区几列 */
  cols: number;
  /** 备选区的炮台，一行一行排（第 i 个在第 i % cols 列）；每列最前面（下标最小）的那个能点 */
  queue: UnitDef[];
  /** 开局几个射击位 */
  bays: number;
  /** 这一关开不开「三台同色自动合并」 */
  merge: boolean;
  /** 开局视角 [转几格, 俯仰第几格] */
  view: [number, number];
  /** 这一关里画成「镶嵌宝石」的颜色（颜色字符连写，如 "0"）：只管显示，规则不看 */
  gems?: string;
}

/** 射击位上的一台炮台 */
export interface Unit {
  /** 编号：备选区里的下标；合并出来的从 1000 起 */
  id: number;
  color: number;
  /** 还剩几发 */
  ammo: number;
  /** 几台合成的（1 = 普通） */
  size: number;
  /** 第几个上栖位的（复活挪「最后放上的」几条用；合并的取最大；老存档没有当 0） */
  seq?: number;
}

export interface VoxelState {
  level: VoxelLevel;
  grid: Grid;
  /** 每种颜色还剩几块 */
  left: number[];
  /** 一共还剩几块 */
  total: number;
  /** 备选区每一列里还在的炮台（存 queue 的下标，最前面的在 0） */
  lanes: number[][];
  /** 射击位（null = 空着） */
  bays: (Unit | null)[];
  /** 备用排（复活时从栖位挪上来的龙，照样收方块、收完飞走；null = 空格。开局是空的） */
  spare: (Unit | null)[];
  /** 当前视角（格） */
  yaw: number;
  pitch: number;
  /** 打了几轮齐射、一共打掉几块、派了几台炮 */
  ticks: number;
  shots: number;
  deploys: number;
  /** 局面版本：方块、射击位、备选区一变就加一（看得见哪些方块的缓存按它失效） */
  version: number;
  /** 下一台合并炮台的编号 */
  nextId: number;
  revived: number;
  /** 随机数状态（mulberry32），存在局面里（原来给洗牌用；洗牌 2026-12-03 换成清色，留着不动老存档） */
  rng: number;
  status: 'playing' | 'won' | 'lost';
}

// ---- 一步怎么写成一个数（参考解、机器人、续局都用它）
/** 点第 c 列最前面的炮台：就是 c 本身（0–4） */
/** 一轮齐射：每台炮台各打一发 */
export const MOVE_TICK = 50;
/** 自动瞄准打到停（机器人和参考解用）：反复转到最打得到的角度、齐射到谁都打不到为止 */
export const MOVE_AUTO = 51;
/** 加一个射击位（道具） */
export const MOVE_BAY = 90;
/** 复活给的射击位 */
export const MOVE_REVIVE = 91;
/** 清色道具：MOVE_CLEAR + 颜色编号（60–71） */
export const MOVE_CLEAR = 60;
/** 转视角：MOVE_VIEW + 俯仰格 * 64 + 转格 */
export const MOVE_VIEW = 100;
/** 调炮道具：把第 c 列第 k 台（k ≥ 1，不是最前面的）直接叫出来 = MOVE_PICK + c * PICK_STRIDE + k（一列最多 999 台，不会串列） */
export const MOVE_PICK = 2000;
export const PICK_STRIDE = 1000;

export const isDeploy = (m: number): boolean => m >= 0 && m < MAX_COLS;
export const isView = (m: number): boolean => m >= MOVE_VIEW && m < MOVE_VIEW + PITCH_STEPS * 64;
export const isPick = (m: number): boolean => m >= MOVE_PICK;
export const isClear = (m: number): boolean => m >= MOVE_CLEAR && m < MOVE_CLEAR + MAX_COLORS;
export const viewMove = (yaw: number, pitch: number): number => MOVE_VIEW + pitch * 64 + yaw;
export const pickMove = (col: number, k: number): number => MOVE_PICK + col * PICK_STRIDE + k;

/** 颜色编号 ↔ 关卡里的字符 */
export const COLOR_CHARS = '0123456789ab';
export function colorOfChar(ch: string): number {
  if (ch === '.') return -1;
  const i = COLOR_CHARS.indexOf(ch.toLowerCase());
  return i >= 0 ? i : -2;
}

export function cellIndex(g: Grid, x: number, y: number, z: number): number {
  return (y * g.sz + z) * g.sx + x;
}
