// 本作每一关的雕像（原创）：用代码把形状搭出来（一层一层的字符串，格式见 docs/levels-format.md）。
// 颜色编号：0 红 1 蓝 2 黄 3 绿 4 紫 5 橙 6 粉 7 青 8 白 9 炭黑 a 棕 b 青柠（和主题表 pieces 同序）。
// 约定：雕像里常藏一个「芯」（外面看不见的颜色），打开才露出来。新雕像在 MODELS 里加一项，./run.sh level-gen 出题。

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

export interface ModelSpec {
  /** 雕像的名字（收藏、内部沟通用；玩家可见的名字走文案表） */
  name: string;
  size: [number, number, number];
  layers: string[][];
}

/** 第 1 关「蘑菇屋」：红伞盖带白点、白伞柄，伞盖里藏着一团金黄的芯 */
function toadstool(): ModelSpec {
  const m = new Canvas3(9, 8, 9);
  const r2 = (x: number, z: number): number => (x - 4) * (x - 4) + (z - 4) * (z - 4);
  // 伞柄：3×3、高 3
  m.fill((x, y, z) => (y <= 2 && Math.abs(x - 4) <= 1 && Math.abs(z - 4) <= 1 ? '8' : null));
  // 伞盖：一层层收小的圆盘
  const radius = [4.6, 4.6, 4.0, 3.1, 1.9];
  m.fill((x, y, z) => (y >= 3 && r2(x, z) <= radius[y - 3] * radius[y - 3] ? '0' : null));
  // 伞盖底下那一圈菌褶：白的
  m.fill((x, y, z, cur) => (y === 3 && cur === '0' && r2(x, z) <= 3.1 * 3.1 ? '8' : null));
  // 芯：伞盖里被包住的格子
  m.core('2', (_x, y) => y >= 4);
  // 白点：五处 2×2，落在伞盖表面
  const spots: [number, number][] = [
    [3, 3],
    [1, 5],
    [6, 6],
    [6, 1],
    [1, 1],
  ];
  for (const [sx, sz] of spots)
    for (let dx = 0; dx < 2; dx++)
      for (let dz = 0; dz < 2; dz++) {
        const y = m.top(sx + dx, sz + dz);
        if (y >= 4 && m.get(sx + dx, y, sz + dz) === '0') m.set(sx + dx, y, sz + dz, '8');
      }
  return { name: '蘑菇屋 Toadstool', size: [9, 8, 9], layers: m.layers() };
}

/** 关卡编号 → 雕像 */
export const MODELS: Record<number, () => ModelSpec> = {
  1: toadstool,
};
