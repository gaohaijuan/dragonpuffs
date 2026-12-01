// 「看得见 = 打得到」：给定视角，哪些方块能被炮台打到。纯逻辑，局内、机器人、关卡校验算的是同一份。
// 正交投影：所有视线平行。一个方块朝相机的、没被邻格盖住的面上取 5 个点，各沿视线往相机走，
// 只要有一条不被别的方块挡住，这个方块就算看得见。
// 三角函数只在建表时用一次并取整到 1/1024（不同 JS 引擎的 sin/cos 末位可能不一样，取整后各端完全一致，单测守着）；
// 之后全是加减乘除，结果处处相同，参考解才能逐步重放。
import { PITCH_MIN_DEG, PITCH_STEPS, STEP_DEG, YAW_STEPS, type Grid } from './types';

const Q = 1024;
const q = (v: number): number => Math.round(v * Q) / Q;
const RAD = Math.PI / 180;

/** 转格、俯仰格 → sin / cos（已取整） */
export const YAW_SIN: number[] = [];
export const YAW_COS: number[] = [];
export const PITCH_SIN: number[] = [];
export const PITCH_COS: number[] = [];
for (let k = 0; k < YAW_STEPS; k++) {
  YAW_SIN.push(q(Math.sin(k * STEP_DEG * RAD)));
  YAW_COS.push(q(Math.cos(k * STEP_DEG * RAD)));
}
for (let j = 0; j < PITCH_STEPS; j++) {
  PITCH_SIN.push(q(Math.sin((PITCH_MIN_DEG + j * STEP_DEG) * RAD)));
  PITCH_COS.push(q(Math.cos((PITCH_MIN_DEG + j * STEP_DEG) * RAD)));
}

export const yawDeg = (step: number): number => step * STEP_DEG;
export const pitchDeg = (step: number): number => PITCH_MIN_DEG + step * STEP_DEG;
export const yawStepOf = (deg: number): number => (((Math.round(deg / STEP_DEG) % YAW_STEPS) + YAW_STEPS) % YAW_STEPS);
export const pitchStepOf = (deg: number): number => Math.max(0, Math.min(PITCH_STEPS - 1, Math.round((deg - PITCH_MIN_DEG) / STEP_DEG)));

/** 模型坐标里「朝相机」的方向（先绕竖轴转 yaw，再朝相机低头 pitch） */
export function towardCamera(yaw: number, pitch: number): [number, number, number] {
  return [-YAW_SIN[yaw] * PITCH_COS[pitch], PITCH_SIN[pitch], YAW_COS[yaw] * PITCH_COS[pitch]];
}

/** 六个面的法线，和每个面上的两根切线轴 */
const FACES: readonly (readonly number[])[] = [
  [1, 0, 0, 0, 1, 0, 0, 0, 1],
  [-1, 0, 0, 0, 1, 0, 0, 0, 1],
  [0, 1, 0, 1, 0, 0, 0, 0, 1],
  [0, -1, 0, 1, 0, 0, 0, 0, 1],
  [0, 0, 1, 1, 0, 0, 0, 1, 0],
  [0, 0, -1, 1, 0, 0, 0, 1, 0],
];
/** 面上取的 5 个点（中心 + 四个靠里的角） */
const SAMPLES: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.3, 0.3],
  [-0.3, 0.3],
  [0.3, -0.3],
  [-0.3, -0.3],
];
/** 面要正对相机到这个程度才算（太斜的面当它看不见） */
const MIN_FACING = 0.08;
const TIE = 1e-9;

/** 从 (px,py,pz) 沿 (vx,vy,vz) 走：一路没撞到方块、走出格子范围 = true。起点所在的格子是 (cx,cy,cz)（空的） */
function escapes(g: Grid, px: number, py: number, pz: number, cx: number, cy: number, cz: number, vx: number, vy: number, vz: number): boolean {
  const { sx, sy, sz, cells } = g;
  const stepX = vx > 0 ? 1 : vx < 0 ? -1 : 0;
  const stepY = vy > 0 ? 1 : vy < 0 ? -1 : 0;
  const stepZ = vz > 0 ? 1 : vz < 0 ? -1 : 0;
  let tx = vx > 0 ? (cx + 1 - px) / vx : vx < 0 ? (cx - px) / vx : Infinity;
  let ty = vy > 0 ? (cy + 1 - py) / vy : vy < 0 ? (cy - py) / vy : Infinity;
  let tz = vz > 0 ? (cz + 1 - pz) / vz : vz < 0 ? (cz - pz) / vz : Infinity;
  const dx = vx !== 0 ? 1 / Math.abs(vx) : Infinity;
  const dy = vy !== 0 ? 1 / Math.abs(vy) : Infinity;
  const dz = vz !== 0 ? 1 / Math.abs(vz) : Infinity;
  for (;;) {
    if (cx < 0 || cy < 0 || cz < 0 || cx >= sx || cy >= sy || cz >= sz) return true;
    const m = tx < ty ? (tx < tz ? tx : tz) : ty < tz ? ty : tz;
    // 正好擦着棱、角过去：几个方向一起迈（擦边不算挡）
    if (tx - m < TIE) {
      cx += stepX;
      tx += dx;
    }
    if (ty - m < TIE) {
      cy += stepY;
      ty += dy;
    }
    if (tz - m < TIE) {
      cz += stepZ;
      tz += dz;
    }
    if (cx < 0 || cy < 0 || cz < 0 || cx >= sx || cy >= sy || cz >= sz) return true;
    if (cells[(cy * sz + cz) * sx + cx] >= 0) return false;
  }
}

/** 一个视角下的结果：每种颜色看得见的方块（格子下标），最该先打的排在前面 */
export interface Sight {
  byColor: number[][];
  /** 一共看得见几块（只算问到的颜色） */
  count: number;
}

/**
 * 这个视角下看得见哪些方块。
 * @param want 只算这些颜色（下标 = 颜色编号）；不给 = 全算
 * @param sorted 要不要排先后（只数个数时不用排）
 */
export function sightAt(g: Grid, yaw: number, pitch: number, colors: number, want?: readonly boolean[] | null, sorted = true): Sight {
  const [vx, vy, vz] = towardCamera(yaw, pitch);
  const { sx, sy, sz, cells } = g;
  const byColor: number[][] = [];
  for (let c = 0; c < colors; c++) byColor.push([]);
  let count = 0;
  // 朝相机的面（最多 3 个）
  const facing: number[] = [];
  for (let f = 0; f < 6; f++) if (FACES[f][0] * vx + FACES[f][1] * vy + FACES[f][2] * vz > MIN_FACING) facing.push(f);
  for (let y = 0; y < sy; y++) {
    for (let z = 0; z < sz; z++) {
      for (let x = 0; x < sx; x++) {
        const i = (y * sz + z) * sx + x;
        const c = cells[i];
        if (c < 0 || (want && !want[c])) continue;
        let seen = false;
        for (let k = 0; k < facing.length && !seen; k++) {
          const F = FACES[facing[k]];
          const nx = x + F[0];
          const ny = y + F[1];
          const nz = z + F[2];
          const inside = nx >= 0 && ny >= 0 && nz >= 0 && nx < sx && ny < sy && nz < sz;
          if (inside && cells[(ny * sz + nz) * sx + nx] >= 0) continue;
          if (!inside) {
            seen = true;
            break;
          }
          const bx = x + 0.5 + F[0] * 0.5;
          const by = y + 0.5 + F[1] * 0.5;
          const bz = z + 0.5 + F[2] * 0.5;
          for (let s = 0; s < SAMPLES.length; s++) {
            const [a, b] = SAMPLES[s];
            if (escapes(g, bx + F[3] * a + F[6] * b, by + F[4] * a + F[7] * b, bz + F[5] * a + F[8] * b, nx, ny, nz, vx, vy, vz)) {
              seen = true;
              break;
            }
          }
        }
        if (seen) {
          byColor[c].push(i);
          count++;
        }
      }
    }
  }
  if (sorted) {
    // 先打离相机近的；一样近先打高的；再按下标（结果处处一样）
    const depth = (i: number): number => {
      const x = i % sx;
      const z = Math.floor(i / sx) % sz;
      const y = Math.floor(i / (sx * sz));
      return (x + 0.5) * vx + (y + 0.5) * vy + (z + 0.5) * vz;
    };
    for (const list of byColor) {
      if (list.length < 2) continue;
      const d = new Map<number, number>();
      for (const i of list) d.set(i, depth(i));
      list.sort((p, r) => (d.get(r) as number) - (d.get(p) as number) || r - p);
    }
  }
  return { byColor, count };
}

/** 机器人、卡死判定先看的一圈粗角度：每 30° 一个、5 档俯仰（60 个）；都看不见再把全部角度过一遍 */
export const COARSE_YAWS: number[] = [];
for (let k = 0; k < YAW_STEPS; k += 4) COARSE_YAWS.push(k);
export const COARSE_PITCHES = [10, 6, 14, 2, 16];
