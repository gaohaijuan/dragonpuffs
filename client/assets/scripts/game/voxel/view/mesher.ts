// 体素模型 → 网格数据（纯数学，不依赖引擎；Node 里也能跑、能测）。
// 只出「朝外的面」（邻格是空的），按面的朝向分成 6 组（+x、-x、+y、+z、-z、-y）：
// 每组一个网格、一个材质，转动时只改材质的亮度（光源跟着相机走，docs/polish.md 第 1 节「一个光源」），不用重传顶点。
// 顶点色 = 方块颜色 × 角落遮蔽（AO）：凹进去的角暗一点，立体感主要靠它。
import type { Grid } from '../rules/types';

/** 面的朝向：下标就是网格分组的编号 */
export const DIRS: readonly (readonly [number, number, number])[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
  [0, 0, -1],
  [0, -1, 0],
];

/** 每个朝向的两根切线轴（u、v）：四个角 = 中心 ± u/2 ± v/2，绕法线逆时针 */
const TANGENTS: readonly (readonly [readonly [number, number, number], readonly [number, number, number]])[] = [
  [[0, 0, -1], [0, 1, 0]],
  [[0, 0, 1], [0, 1, 0]],
  [[1, 0, 0], [0, 0, -1]],
  [[1, 0, 0], [0, 1, 0]],
  [[-1, 0, 0], [0, 1, 0]],
  [[1, 0, 0], [0, 0, 1]],
];

/** 四个角在 (u, v) 上的符号，逆时针：左下、右下、右上、左上 */
const CORNERS: readonly (readonly [number, number])[] = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];

export interface FaceMesh {
  /** 用了几个顶点 / 索引（数组可能比这长，留着下次用） */
  vertexCount: number;
  indexCount: number;
  positions: Float32Array;
  colors: Float32Array;
  uvs: Float32Array;
  indices: Uint16Array;
}

export function emptyFaceMesh(maxQuads: number): FaceMesh {
  return {
    vertexCount: 0,
    indexCount: 0,
    positions: new Float32Array(maxQuads * 12),
    colors: new Float32Array(maxQuads * 16),
    uvs: new Float32Array(maxQuads * 8),
    indices: new Uint16Array(maxQuads * 6),
  };
}

/**
 * 宝石块图集（art/briefs/blocks_gem.md）：cols × rows 格，一格四周留 pad（占一格的比例，防缩小时串色）。
 * 每 2 行一组、一组里按颜色编号排：普通块、普通块顶面、镶嵌宝石、镶嵌宝石顶面
 */
export interface TileAtlas {
  cols: number;
  rows: number;
  pad: number;
}

/** 用图集画面时的选项：gems 按颜色编号（1 = 这种颜色画成镶嵌宝石）；spans 是 gemSpans 算好的「大宝石」分格 */
export interface TileOpts {
  atlas: TileAtlas;
  gems?: Uint8Array | null;
  spans?: Map<number, Float32Array> | null;
}

/**
 * 大宝石：同一个面上连成一片的宝石色方块合起来画一颗宝石（每块画宝石贴图的一部分），打掉几块，剩下的还是原来那一部分。
 * 按开局的格子算一次：键 = 格子下标 × 6 + 朝向，值 = 这一格占贴图的 [u0, v0, u1, v1]（0–1）。
 * 一片不是正方形时按长边算、短边取中间那一段（不拉伸）。单独一格的不进表（整张贴图）
 */
export function gemSpans(g: Grid, gems: Uint8Array): Map<number, Float32Array> {
  const out = new Map<number, Float32Array>();
  const { sx, sy, sz, cells } = g;
  const colorAt = (x: number, y: number, z: number): number => (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz ? -1 : cells[(y * sz + z) * sx + x]);
  for (let y = 0; y < sy; y++)
    for (let z = 0; z < sz; z++)
      for (let x = 0; x < sx; x++) {
        const i = (y * sz + z) * sx + x;
        const c = cells[i];
        if (c < 0 || !gems[c]) continue;
        for (let d = 0; d < DIRS.length; d++) {
          const [tu, tv] = TANGENTS[d];
          const run = (t: readonly [number, number, number], sign: number): number => {
            let n = 0;
            while (colorAt(x + t[0] * sign * (n + 1), y + t[1] * sign * (n + 1), z + t[2] * sign * (n + 1)) === c) n++;
            return n;
          };
          const left = run(tu, -1);
          const nu = left + 1 + run(tu, 1);
          const above = run(tv, 1);
          const nv = above + 1 + run(tv, -1);
          if (nu === 1 && nv === 1) continue;
          const n = Math.max(nu, nv);
          const ou = (n - nu) / 2;
          const ov = (n - nv) / 2;
          out.set(i * 6 + d, new Float32Array([(ou + left) / n, (ov + above) / n, (ou + left + 1) / n, (ov + above + 1) / n]));
        }
      }
  return out;
}

export function solidAt(g: Grid, x: number, y: number, z: number): boolean {
  if (x < 0 || y < 0 || z < 0 || x >= g.sx || y >= g.sy || z >= g.sz) return false;
  return g.cells[(y * g.sz + z) * g.sx + x] >= 0;
}

/** 这个朝向最多会有几个面（开局时所有方块都算上；之后只会少或者换位置，不会超过格子总数） */
export function maxQuadsOf(g: Grid): number {
  let n = 0;
  for (let i = 0; i < g.cells.length; i++) if (g.cells[i] >= 0) n++;
  return Math.max(1, n);
}

/**
 * 把一个朝向的面填进 out。
 * @param rgb 调色板：每种颜色 3 个 0–1 的数（sRGB）
 * @param ao 遮蔽四档的亮度（最暗 → 不遮），如 [0.62, 0.78, 0.9, 1]
 * @param skip 不画的格子，可以不给
 * @param warm 遮蔽的暗处偏暖多少（0 = 纯灰）
 * @param opts 给了就用图集：颜色由贴图出（顶点色只留遮蔽），UV 指到这种颜色的那一格；朝上的面用顶面那一组
 */
export function buildFaces(g: Grid, dir: number, rgb: readonly number[], ao: readonly number[], out: FaceMesh, skip?: Uint8Array | null, warm = 0, opts?: TileOpts | null): FaceMesh {
  const tiles = opts ? opts.atlas : null;
  const gems = opts ? opts.gems : null;
  const spans = opts ? opts.spans : null;
  const [nx, ny, nz] = DIRS[dir];
  const [tu, tv] = TANGENTS[dir];
  const { sx, sy, sz, cells } = g;
  // 模型中心放在原点（绕中心转）
  const ox = -sx / 2;
  const oy = -sy / 2;
  const oz = -sz / 2;
  const P = out.positions;
  const C = out.colors;
  const U = out.uvs;
  const I = out.indices;
  const maxQuads = Math.floor(I.length / 6);
  let q = 0;
  const lum = [0, 0, 0, 0];
  for (let y = 0; y < sy; y++) {
    for (let z = 0; z < sz; z++) {
      for (let x = 0; x < sx; x++) {
        const i = (y * sz + z) * sx + x;
        const c = cells[i];
        if (c < 0 || (skip && skip[i])) continue;
        if (solidAt(g, x + nx, y + ny, z + nz) && !(skip && skip[((y + ny) * sz + z + nz) * sx + x + nx])) continue;
        if (q >= maxQuads) break;
        // 面外面那一层的格子坐标（看角落遮蔽）
        const ax = x + nx;
        const ay = y + ny;
        const az = z + nz;
        let u0 = 0;
        let v0 = 0;
        let du = 1;
        let dv = 1;
        if (tiles) {
          const group = (gems && gems[c] ? 2 : 0) + (dir === 2 ? 1 : 0);
          u0 = ((c % tiles.cols) + tiles.pad) / tiles.cols;
          v0 = (group * 2 + Math.floor(c / tiles.cols) + tiles.pad) / tiles.rows;
          du = (1 - 2 * tiles.pad) / tiles.cols;
          dv = (1 - 2 * tiles.pad) / tiles.rows;
          const span = spans ? spans.get(i * 6 + dir) : undefined;
          if (span) {
            u0 += span[0] * du;
            v0 += span[1] * dv;
            du *= span[2] - span[0];
            dv *= span[3] - span[1];
          }
        }
        const cr0 = tiles ? 1 : rgb[c * 3];
        const cg0 = tiles ? 1 : rgb[c * 3 + 1];
        const cb0 = tiles ? 1 : rgb[c * 3 + 2];
        for (let k = 0; k < 4; k++) {
          const [su, sv] = CORNERS[k];
          const s1 = solidAt(g, ax + tu[0] * su, ay + tu[1] * su, az + tu[2] * su) ? 1 : 0;
          const s2 = solidAt(g, ax + tv[0] * sv, ay + tv[1] * sv, az + tv[2] * sv) ? 1 : 0;
          const cr = solidAt(g, ax + tu[0] * su + tv[0] * sv, ay + tu[1] * su + tv[1] * sv, az + tu[2] * su + tv[2] * sv) ? 1 : 0;
          const level = s1 && s2 ? 0 : 3 - (s1 + s2 + cr);
          lum[k] = ao[level];
          const v = q * 4 + k;
          P[v * 3] = ox + x + 0.5 + nx * 0.5 + (tu[0] * su + tv[0] * sv) * 0.5;
          P[v * 3 + 1] = oy + y + 0.5 + ny * 0.5 + (tu[1] * su + tv[1] * sv) * 0.5;
          P[v * 3 + 2] = oz + z + 0.5 + nz * 0.5 + (tu[2] * su + tv[2] * sv) * 0.5;
          // 遮蔽的暗也偏暖一点（和面的明暗同一个道理）
          C[v * 4] = cr0 * (warm > 0 ? Math.pow(lum[k], 1 - warm) : lum[k]);
          C[v * 4 + 1] = cg0 * lum[k];
          C[v * 4 + 2] = cb0 * (warm > 0 ? Math.pow(lum[k], 1 + warm) : lum[k]);
          C[v * 4 + 3] = 1;
          U[v * 2] = u0 + (su > 0 ? du : 0);
          U[v * 2 + 1] = v0 + (sv > 0 ? 0 : dv);
        }
        // 对角线朝亮的那一对切（不然遮蔽的渐变一边顺一边拧）
        const b = q * 4;
        if (lum[0] + lum[2] >= lum[1] + lum[3]) {
          I[q * 6] = b;
          I[q * 6 + 1] = b + 1;
          I[q * 6 + 2] = b + 2;
          I[q * 6 + 3] = b;
          I[q * 6 + 4] = b + 2;
          I[q * 6 + 5] = b + 3;
        } else {
          I[q * 6] = b + 1;
          I[q * 6 + 1] = b + 2;
          I[q * 6 + 2] = b + 3;
          I[q * 6 + 3] = b + 1;
          I[q * 6 + 4] = b + 3;
          I[q * 6 + 5] = b;
        }
        q++;
      }
    }
  }
  out.vertexCount = q * 4;
  out.indexCount = q * 6;
  return out;
}

/** 视角：绕竖轴转 yaw、再朝相机低头 pitch（弧度）。模型坐标 → 屏幕（x 右、y 上、z 朝相机），单位还是格 */
export function projectPoint(x: number, y: number, z: number, yaw: number, pitch: number): { x: number; y: number; z: number } {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  return { x: x1, y: y * cp - z1 * sp, z: y * sp + z1 * cp };
}

/** 一个朝向的面在当前视角下的亮度（0–1，sRGB 感觉上的亮度）：环境光 + 漫反射，光从左上前方来（跟着相机，不跟着模型转）；背对相机返回 -1（整组不画） */
export function faceLight(dir: number, yaw: number, pitch: number, light: readonly [number, number, number], ambient: number, diffuse: number, cap = 1): number {
  const [nx, ny, nz] = DIRS[dir];
  const n = projectPoint(nx, ny, nz, yaw, pitch);
  if (n.z <= 0.02) return -1;
  const len = Math.hypot(light[0], light[1], light[2]) || 1;
  const d = (n.x * light[0] + n.y * light[1] + n.z * light[2]) / len;
  return Math.min(cap, ambient + diffuse * Math.max(0, d));
}
