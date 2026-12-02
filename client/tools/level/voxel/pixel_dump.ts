// 像素图鼓成 3D 后导出给预览用（docs/01 第 2.5 节）：npx tsx tools/level/voxel/pixel_dump.ts <输出.json> <名字_格数>... [--hidden 0.35]
// 每个造型写 {size, layers}；--hidden 给了就按这个藏色比例 deepen（看难关里面长什么样）。
// 预览图：python3 client/tools/art/voxel_preview.py <输出.json> <图.png>
import { writeFileSync } from 'node:fs';
import { readPixels, puff } from './pixel';
import { deepen, hiddenShare } from './shapes';

const args = process.argv.slice(2);
const hi = args.indexOf('--hidden');
const hidden = hi >= 0 ? Number(args[hi + 1]) : 0;
const rest = hi >= 0 ? args.filter((_a, i) => i !== hi && i !== hi + 1) : args;
const [out, ...items] = rest;
const res: Record<string, { size: number[]; layers: string[][]; hidden: number }> = {};
for (const it of items) {
  const k = it.lastIndexOf('_');
  const m = puff(readPixels(it.slice(0, k), Number(it.slice(k + 1))));
  if (hidden > 0) deepen(m, hidden);
  res[it] = { size: [m.sx, m.sy, m.sz], layers: m.layers(), hidden: hiddenShare(m).share };
}
writeFileSync(out, JSON.stringify(res));
console.log(`✓ ${items.length} 个 → ${out}`);
