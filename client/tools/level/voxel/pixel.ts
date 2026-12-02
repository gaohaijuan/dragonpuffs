// 主题关卡：美术出的正面像素图 → 3D 雕像（docs/01 第 2.5 节；tools 专用，不进包）。
// 像素图由 client/tools/art/pixel_import.py 从 Codex 的 4×4 造型图切出来，存 pixels/<名字>_<格数>.txt：
// 一行一排（从上往下），字符同关卡格式（0–9 a b 是 12 种方块色，. 是空）。
// 参考 Hungry Birds 的「按到轮廓的距离鼓起来」，改掉它正反面一模一样的毛病：五官和小图案只占正面一层，背面是干净的背影。
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Canvas3 } from './shapes';

export const PIXEL_DIR = join(dirname(fileURLToPath(import.meta.url)), 'pixels');

/** 读一张像素图：pixels/<name>_<n>.txt（n = 宽的格数）。空行、首尾全空的列不算 */
export function readPixels(name: string, n: number): string[] {
  const file = join(PIXEL_DIR, `${name}_${n}.txt`);
  if (!existsSync(file)) throw new Error(`没有像素图：${file}（先跑 client/tools/art/pixel_import.py）`);
  return trim(
    readFileSync(file, 'utf8')
      .split('\n')
      .map((r) => r.trimEnd())
      .filter((r) => r.length > 0),
  );
}

/** 去掉四周全空的行和列，各行补齐成一样宽 */
export function trim(rows: string[]): string[] {
  const w = Math.max(0, ...rows.map((r) => r.length));
  const grid = rows.map((r) => r.padEnd(w, '.'));
  const filled = (s: string) => /[^.]/.test(s);
  let top = 0;
  let bot = grid.length - 1;
  while (top <= bot && !filled(grid[top])) top++;
  while (bot >= top && !filled(grid[bot])) bot--;
  const body = grid.slice(top, bot + 1);
  const col = (x: number) => body.some((r) => r[x] !== '.');
  let l = 0;
  let r = w - 1;
  while (l <= r && !col(l)) l++;
  while (r >= l && !col(r)) r--;
  return body.map((row) => row.slice(l, r + 1));
}

/** 每个实心格到最近空格（图外也算空）的距离（欧氏，格子中心算） */
export function distances(rows: string[]): number[][] {
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const empties: [number, number][] = [];
  for (let y = -1; y <= h; y++)
    for (let x = -1; x <= w; x++) if (y < 0 || x < 0 || y >= h || x >= w || rows[y][x] === '.') empties.push([x, y]);
  return rows.map((row, y) =>
    [...row].map((ch, x) => {
      if (ch === '.') return 0;
      let best = Infinity;
      for (const [ex, ey] of empties) {
        const d = (ex - x) * (ex - x) + (ey - y) * (ey - y);
        if (d < best) best = d;
      }
      return Math.sqrt(best);
    }),
  );
}

const N4: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * 每格的「身体色」：五官和小图案（被别的颜色整个围住、不碰轮廓、不到整张一成二的连通块）换成围着它的颜色；
 * 其余格子身体色就是自己。puff 用它填正面以外的格子（里面、侧面、背面）
 */
export function bodyColors(rows: string[]): string[][] {
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  let area = 0;
  for (const r of rows) for (const ch of r) if (ch !== '.') area++;
  const comp: number[][] = rows.map((r) => [...r].map(() => -1));
  const detail: boolean[] = [];
  let id = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const ch = rows[y][x];
      if (ch === '.' || comp[y][x] >= 0) continue;
      const cells: [number, number][] = [[x, y]];
      comp[y][x] = id;
      let edge = false;
      for (let i = 0; i < cells.length; i++) {
        const [cx, cy] = cells[i];
        for (const [dx, dy] of N4) {
          const nx = cx + dx;
          const ny = cy + dy;
          const n = nx < 0 || ny < 0 || nx >= w || ny >= h ? '.' : rows[ny][nx];
          if (n === '.') edge = true;
          else if (n === ch && comp[ny][nx] < 0) {
            comp[ny][nx] = id;
            cells.push([nx, ny]);
          }
        }
      }
      detail[id] = !edge && cells.length <= Math.max(4, area * 0.12);
      id++;
    }
  // 五官格从外往里按最近的身体格填色（多源广度优先，一圈圈往里长）
  const out: string[][] = rows.map((r, y) => [...r].map((ch, x) => (ch !== '.' && !detail[comp[y][x]] ? ch : '')));
  let front: [number, number][] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (out[y][x] !== '') front.push([x, y]);
  while (front.length) {
    const next: [number, number][] = [];
    const want = new Map<string, Map<string, number>>();
    for (const [x, y] of front)
      for (const [dx, dy] of N4) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || rows[ny][nx] === '.' || out[ny][nx] !== '') continue;
        const k = `${nx},${ny}`;
        const votes = want.get(k) ?? new Map<string, number>();
        votes.set(out[y][x], (votes.get(out[y][x]) ?? 0) + 1);
        want.set(k, votes);
      }
    for (const [k, votes] of want) {
      const [nx, ny] = k.split(',').map(Number);
      // 票多的颜色；一样多取字符小的（结果固定）
      const c = [...votes.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
      out[ny][nx] = c;
      next.push([nx, ny]);
    }
    front = next;
  }
  return out;
}

export interface PuffOpts {
  /** 最厚处的半厚（格）：不给按短边的 0.28 倍，2–6 */
  depth?: number;
}

/**
 * 正面像素图鼓成 3D：每格往前后各长 round(D·√(1−(1−t)²)) 格（t 随到轮廓的距离从 0 涨到 1，四分之一圆的截面：中间厚、边上薄），
 * 正面（z 最大那一面，yaw = 0 时朝着相机）是原图；正面以外的格子都用身体色（bodyColors），转到背面看不到镜像的五官
 */
export function puff(rowsIn: string[], o: PuffOpts = {}): Canvas3 {
  const rows = trim(rowsIn);
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const D = o.depth ?? Math.max(2, Math.min(6, Math.round(Math.min(w, h) * 0.28)));
  const dist = distances(rows);
  const body = bodyColors(rows);
  const zc = D;
  const m = new Canvas3(w, h, 2 * D + 1);
  for (let r = 0; r < h; r++)
    for (let x = 0; x < w; x++) {
      const ch = rows[r][x];
      if (ch === '.') continue;
      const t = Math.min(1, Math.max(0, (dist[r][x] - 0.6) / (1.1 * D)));
      const half = Math.round(D * Math.sqrt(1 - (1 - t) * (1 - t)));
      const y = h - 1 - r;
      for (let z = zc - half; z <= zc + half; z++) m.set(x, y, z, z === zc + half ? ch : body[r][x]);
    }
  return m;
}
