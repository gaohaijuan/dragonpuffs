// 本作出题（./run.sh level-gen [起] [止]）：雕像（models.ts）+ 每关的参数（config/game/voxel/gen.json）→ 自动配小龙队列 →
// 量三种机器人的过关率 → 写 levels/level_XXXX.json 和关卡索引。结果要提交。
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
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
  /** 发牌种子的偏移（自动挑出来的，写回 gen.json；不叫 seed：fromParams 把 seed 当成整个种子） */
  deal?: number;
  /** 目标过关率改了要重挑：删掉 bury 或加 --retune */
}


const { pos, opt } = parseArgs(process.argv.slice(2));
const TRIALS = opt.fast ? 12 : 30;
const file = join(GAME_CONFIG, 'gen.json');
if (!existsSync(file)) throw new Error(`没有出题参数表：${file}`);
const table = JSON.parse(readFileSync(file, 'utf8')) as { pace: { normal: number; hard: number; boss: number }; hardEvery: number; bossEvery: number; levels: GenRow[] };
const from = pos[0] ? Number(pos[0]) : 1;
const to = pos[1] ? Number(pos[1]) : Infinity;

/**
 * 按目标过关率（随手玩的机器人）挑 cap（一条龙最多几口）和 bury（0 / 0.3 / 0.6 / 0.9）和发牌种子：
 * cap 越小龙越多、越容易堵住栖位；bury 越大越把后用的龙往前埋。从易到难试，过关率掉到目标以下就停，取离目标最近的；
 * 随手玩至少能过（出题时还要找到参考解，找不到报错）。龙最多约 60 条（太多一关点不完）
 */
function tune(row: GenRow, model: { size: [number, number, number]; layers: string[][] }): { bury: number; seed: number; cap: number } {
  const want = row.pass ?? 0.8;
  let cubes = 0;
  for (const l of model.layers) for (const r of l) for (const ch of r) if (ch !== '.') cubes++;
  const capMin = Math.max(10, Math.ceil(cubes / 60));
  const caps = [60, 48, 40, 32, 26, 22, 18, 15, 12, 10].filter((c) => c >= capMin);
  if (caps.length === 0) caps.push(capMin);
  let best = { bury: 0, seed: 0, cap: caps[0], err: Infinity, rate: 0 };
  let below = 0;
  for (const cap of caps) {
    for (const bury of [0, 0.3, 0.6, 0.9]) {
      for (let seed = 0; seed < 2; seed++) {
        const { level } = rules.fromParams({ ...row, cap, bury, size: model.size, layers: model.layers }, (row.id * 7919 + 13 + seed * 104729) >>> 0);
        if (!level) continue;
        const casual = measure(level, 'casual', TRIALS);
        if (Math.abs(casual.rate - want) >= best.err) {
          if (casual.rate < want) below++;
          continue;
        }
        // 能不能过不靠高手机器人判（单位多时它反而不如随手玩的稳）：随手玩过得了就有解，出题时还要找到参考解
        if (casual.rate <= 0) continue;
        best = { bury, seed, cap, err: Math.abs(casual.rate - want), rate: casual.rate };
        if (casual.rate < want) below++;
      }
    }
    if (best.err < 0.04 || below >= 4) break;
  }
  console.log(`  第 ${row.id} 关挑了 cap ${best.cap} · bury ${best.bury} · 种子 ${best.seed}（随手 ${(best.rate * 100).toFixed(0)}%，目标 ${(want * 100).toFixed(0)}%）`);
  return { bury: best.bury, seed: best.seed, cap: best.cap };
}

const out: VoxelLevel[] = [];
let tuned = false;
for (const row of table.levels) {
  if (row.id < from || row.id > to) continue;
  const make = MODELS[row.id];
  if (!make) throw new Error(`第 ${row.id} 关没有雕像（tools/level/voxel/models.ts 的 MODELS）`);
  const model = make();
  // 没写 bury 的关：按目标过关率（随手玩的机器人）自动挑 cap、bury 和发牌种子，写回 gen.json（--fast 少打几局；--retune 全部重挑）
  let pick = { bury: row.bury, seed: row.deal ?? 0, cap: row.cap };
  if ((row.bury === undefined || opt.retune) && row.pass !== undefined) {
    pick = tune(row, model);
    row.bury = pick.bury;
    row.deal = pick.seed;
    row.cap = pick.cap;
    tuned = true;
  }
  const { level, issues } = rules.fromParams({ ...row, cap: pick.cap, bury: pick.bury, size: model.size, layers: model.layers }, (row.id * 7919 + 13 + pick.seed * 104729) >>> 0);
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
// 挑出来的 bury、种子写回参数表（下次直接用，结果可重现）
if (tuned) writeFileSync(file, `${JSON.stringify(table, null, 2)}\n`);
for (const lv of out) writeLevel(lv);
const ix = readIndex();
ix.game = 'voxel';
ix.pace = table.pace;
ix.hardEvery = table.hardEvery;
ix.bossEvery = table.bossEvery;
const merged = mergeIndex(ix, out.map((lv) => ({ id: lv.id, kind: lv.kind, pass: lv.pass, mechanics: lv.mechanics })));
writeIndex(merged);
console.log(`写了 ${out.length} 关，索引共 ${merged.total} 关`);
