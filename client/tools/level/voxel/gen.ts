// 本作出题（./run.sh level-gen [起] [止]）：雕像（models.ts）+ 每关的参数（config/game/voxel/gen.json）→ 自动配小龙队列 →
// 量三种机器人的过关率 → 写 levels/level_XXXX.json 和关卡索引。结果要提交。
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cubesOf } from '../../../assets/scripts/game/voxel/rules/level';
import type { VoxelLevel } from '../../../assets/scripts/game/voxel/rules/types';
import { mergeIndex } from '../../../assets/scripts/core/levels/table';
import { GAME_CONFIG, findSolution, measure, parseArgs, readIndex, rules, selectGame, writeIndex, writeLevel } from '../common';
import { MODELS } from './models';

selectGame('voxel');

interface GenRow {
  id: number;
  kind?: string;
  cols?: number;
  bays?: number;
  merge?: boolean;
  cap?: number;
  minAmmo?: number;
  bury?: number;
  view?: [number, number];
  pass?: number;
  coins?: number;
}

const { pos } = parseArgs(process.argv.slice(2));
const file = join(GAME_CONFIG, 'gen.json');
if (!existsSync(file)) throw new Error(`没有出题参数表：${file}`);
const table = JSON.parse(readFileSync(file, 'utf8')) as { pace: { normal: number; hard: number; boss: number }; hardEvery: number; bossEvery: number; levels: GenRow[] };
const from = pos[0] ? Number(pos[0]) : 1;
const to = pos[1] ? Number(pos[1]) : Infinity;

const out: VoxelLevel[] = [];
for (const row of table.levels) {
  if (row.id < from || row.id > to) continue;
  const make = MODELS[row.id];
  if (!make) throw new Error(`第 ${row.id} 关没有雕像（tools/level/voxel/models.ts 的 MODELS）`);
  const model = make();
  const { level, issues } = rules.fromParams({ ...row, size: model.size, layers: model.layers }, (row.id * 7919 + 13) >>> 0);
  for (const i of issues) console.log(`  ${i.level === 'error' ? '✗' : '!'} ${i.where}：${i.msg}`);
  if (!level) throw new Error(`第 ${row.id} 关没出出来`);
  const lv = level as VoxelLevel;
  const sol = findSolution(lv);
  if (!sol) throw new Error(`第 ${row.id} 关找不到参考解`);
  lv.solution = sol as number[];
  const casual = measure(lv, 'casual', 60);
  const expert = measure(lv, 'expert', 20);
  const random = measure(lv, 'random', 60);
  const colors = new Set(lv.queue.map((u) => u.color)).size;
  console.log(
    `第 ${lv.id} 关「${model.name}」 ${lv.size.join('×')} · ${cubesOf(lv)} 块 · ${colors} 色 · ${lv.queue.length} 条龙 / ${lv.cols} 列 · 队列 ${lv.queue.map((u) => `${u.color.toString(12)}:${u.ammo}`).join(' ')}\n` +
      `    过关率 随手 ${(casual.rate * 100).toFixed(0)}% · 高手 ${(expert.rate * 100).toFixed(0)}% · 乱点 ${(random.rate * 100).toFixed(0)}%（输在 ${(random.lostAt * 100).toFixed(0)}%）· 估时 ${rules.paceSeconds(lv, { won: true, moves: sol, progress: 1 }).toFixed(0)} 秒`,
  );
  out.push(lv);
}
if (out.length === 0) throw new Error('这个范围里没有关');
for (const lv of out) writeLevel(lv);
const ix = readIndex();
ix.game = 'voxel';
ix.pace = table.pace;
ix.hardEvery = table.hardEvery;
ix.bossEvery = table.bossEvery;
const merged = mergeIndex(ix, out.map((lv) => ({ id: lv.id, kind: lv.kind, pass: lv.pass, mechanics: lv.mechanics })));
writeIndex(merged);
console.log(`写了 ${out.length} 关，索引共 ${merged.total} 关`);
