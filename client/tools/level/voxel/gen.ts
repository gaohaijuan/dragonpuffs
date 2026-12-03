// 本作出题（./run.sh level-gen [起] [止]）：雕像（models.ts）+ 每关的参数（config/game/voxel/gen.json）→ 自动配小龙队列 →
// 量三种机器人的过关率 → 写 levels/level_XXXX.json 和关卡索引。结果要提交。
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cubesOf } from '../../../assets/scripts/game/voxel/rules/level';
import type { VoxelLevel } from '../../../assets/scripts/game/voxel/rules/types';
import { mergeIndex } from '../../../assets/scripts/core/levels/table';
import { GAME_CONFIG, findSolution, measure, parseArgs, readIndex, rules, selectGame, writeIndex, writeLevel } from '../common';
import { MODELS, SAMPLE_FROM } from './models';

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
  /** 至少几条龙（cap 只在 方块数 / dragons 以下挑；参考游戏第 3–10 关 12–27 条） */
  dragons?: number;
  coins?: number;
  /** 发牌种子的偏移（自动挑出来的，写回 gen.json；不叫 seed：fromParams 把 seed 当成整个种子） */
  deal?: number;
  /** 目标过关率改了要重挑：删掉 bury 或加 --retune */
}


const { pos, opt } = parseArgs(process.argv.slice(2));
const TRIALS = opt.fast ? 12 : 30;
const file = join(GAME_CONFIG, 'gen.json');
if (!existsSync(file)) throw new Error(`没有出题参数表：${file}`);
const table = JSON.parse(readFileSync(file, 'utf8')) as { pace: { normal: number; hard: number; boss: number }; hardEvery: number; bossEvery: number; levels: GenRow[]; samples?: GenRow[] };
const from = pos[0] ? Number(pos[0]) : 1;
const to = pos[1] ? Number(pos[1]) : Infinity;

/**
 * 按目标过关率（随手玩的机器人）挑 cap（一条龙最多几口）和 bury（0 / 0.3 / 0.6 / 0.9）和发牌种子：
 * cap 越小龙越多、越容易堵住栖位；bury 越大越把后用的龙往前埋。从易到难试，过关率掉到目标以下就停，取离目标最近的；
 * 随手玩至少能过（出题时还要找到参考解，找不到报错）。龙最多约 60 条（太多一关点不完）
 */
function tune(row: GenRow, model: { size: [number, number, number]; layers: string[][] }): { bury: number; seed: number; cap: number; rate: number } {
  const want = row.pass ?? 0.8;
  let cubes = 0;
  for (const l of model.layers) for (const r of l) for (const ch of r) if (ch !== '.') cubes++;
  const capMin = Math.max(10, Math.ceil(cubes / 60));
  const capMax = row.dragons ? Math.max(capMin, Math.floor(cubes / row.dragons)) : 60;
  const caps = [60, 48, 40, 32, 26, 22, 18, 15, 12, 10, 8, 6].filter((c) => c >= capMin && c <= capMax);
  if (caps.length === 0 || caps[0] < capMax) caps.unshift(Math.min(60, capMax));
  if (caps.length === 0) caps.push(capMin);
  const BURY = [0, 0.3, 0.6, 0.9];
  let best = { bury: 0, seed: 0, cap: caps[0], err: Infinity, rate: 0 };
  let below = 0;
  const rate = new Map<string, number>();
  const trial = (cap: number, bury: number, seed: number): void => {
    const key = `${cap}|${bury}|${seed}`;
    if (rate.has(key)) return;
    const { level } = rules.fromParams({ ...row, cap, bury, size: model.size, layers: model.layers }, (row.id * 7919 + 13 + seed * 104729) >>> 0);
    if (!level) {
      if (process.env.TUNE_LOG) console.log(`    试 cap ${cap} bury ${bury} 种子 ${seed}：出不了题`);
      return;
    }
    const r = measure(level, 'casual', TRIALS).rate;
    rate.set(key, r);
    if (process.env.TUNE_LOG) console.log(`    试 cap ${cap} bury ${bury} 种子 ${seed}：随手 ${(r * 100).toFixed(0)}%`);
    if (r < want) below++;
    // 能不能过不靠高手机器人判（单位多时它反而不如随手玩的稳）：随手玩过得了就有解，出题时还要找到参考解
    if (r <= 0 || Math.abs(r - want) >= best.err) return;
    best = { bury, seed, cap, err: Math.abs(r - want), rate: r };
  };
  for (const cap of caps) {
    for (const bury of BURY) for (let seed = 0; seed < 2; seed++) trial(cap, bury, seed);
    if (best.err < 0.04 || below >= 4) break;
  }
  // 过关率常常在两档 cap 之间断崖（cap 22 还 95%、cap 12 就 20%）：在跨过目标的两档之间逐个试整数 cap，多试几个发牌种子
  if (best.err >= 0.06) {
    const at = (cap: number, bury: number): number[] =>
      [0, 1].map((s) => rate.get(`${cap}|${bury}|${s}`)).filter((r): r is number => r !== undefined);
    for (const bury of BURY) {
      for (let i = 0; i + 1 < caps.length; i++) {
        const hi = at(caps[i], bury);
        const lo = at(caps[i + 1], bury);
        if (!hi.length || !lo.length || Math.max(...hi) < want || Math.min(...lo) >= want) continue;
        const span = caps[i] - caps[i + 1];
        const step = Math.max(1, Math.floor(span / 4));
        for (let cap = caps[i] - step; cap > caps[i + 1]; cap -= step) for (let seed = 0; seed < 4; seed++) trial(cap, bury, seed);
      }
    }
    for (let seed = 2; seed < 6 && best.err >= 0.06; seed++) trial(best.cap, best.bury, seed);
  }
  // bury 也会断崖（第 44 关：0.3 还 100%，0.6 就 3–10%，2026-12-03）：在跨过目标的两档 bury 之间按 0.075 细找，每档 4 个种子
  if (best.err >= 0.06) {
    const at = (cap: number, bury: number): number[] =>
      [0, 1, 2, 3].map((s) => rate.get(`${cap}|${bury}|${s}`)).filter((r): r is number => r !== undefined);
    for (const cap of caps) {
      for (let i = 0; i + 1 < BURY.length && best.err >= 0.06; i++) {
        const lo = at(cap, BURY[i]);
        const hi = at(cap, BURY[i + 1]);
        if (!lo.length || !hi.length || Math.max(...lo) < want || Math.min(...hi) >= want) continue;
        for (let b = BURY[i] + 0.075; b < BURY[i + 1] - 0.01; b += 0.075) for (let seed = 0; seed < 4; seed++) trial(cap, Math.round(b * 1000) / 1000, seed);
      }
    }
  }
  console.log(`  第 ${row.id} 关挑了 cap ${best.cap} · bury ${best.bury} · 种子 ${best.seed}（随手 ${(best.rate * 100).toFixed(0)}%，目标 ${(want * 100).toFixed(0)}%）`);
  return { bury: best.bury, seed: best.seed, cap: best.cap, rate: best.rate };
}

// --only 11,15,18：范围里只出这几关（别的关原样不动，几个进程可以同时跑不同的关）
const only = typeof opt.only === 'string' ? new Set(opt.only.split(',').map(Number)) : null;
/** 挑完还比目标松这么多：先少一列、再关合并，重挑（2026-12-03 栖位 4 → 5 后开合并的关几乎全是 100%） */
const LOOSE = 0.12;
const out: VoxelLevel[] = [];
const done = new Set<number>();
let tuned = false;
// samples：样板关（编号 900 起，不进主线和索引；拿来把模型质感做对，docs/11「宝石块材质」）。参数写死，不自动挑
for (const row of [...table.levels, ...(table.samples ?? [])]) {
  if (row.id < from || row.id > to || (only && !only.has(row.id))) continue;
  done.add(row.id);
  const make = MODELS[row.id];
  if (!make) throw new Error(`第 ${row.id} 关没有雕像（tools/level/voxel/models.ts 的 MODELS）`);
  const model = make();
  // 没写 bury 的关：按目标过关率（随手玩的机器人）自动挑 cap、bury 和发牌种子，写回 gen.json（--fast 少打几局；--retune 全部重挑）
  let pick = { bury: row.bury, seed: row.deal ?? 0, cap: row.cap };
  if ((row.bury === undefined || opt.retune) && row.pass !== undefined && row.id < SAMPLE_FROM) {
    let t = tune(row, model);
    const want = row.pass;
    while (t.rate > want + LOOSE) {
      if ((row.cols ?? 2) > 3) row.cols = (row.cols ?? 2) - 1;
      else if (row.merge) row.merge = false;
      else break;
      console.log(`  第 ${row.id} 关太松（随手 ${(t.rate * 100).toFixed(0)}%）：改成 ${row.cols} 列、合并${row.merge ? '开' : '关'}，重挑`);
      t = tune(row, model);
    }
    pick = t;
    row.bury = pick.bury;
    row.deal = pick.seed;
    row.cap = pick.cap;
    tuned = true;
  }
  const { level, issues } = rules.fromParams({ ...row, cap: pick.cap, bury: pick.bury, size: model.size, layers: model.layers, gems: model.gems }, (row.id * 7919 + 13 + pick.seed * 104729) >>> 0);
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
// 挑出来的 bury、种子写回参数表（下次直接用，结果可重现）。写之前重新读一遍、只换这次范围里的行：
// 几个范围可以同时跑（252 上最多 4 个），互不覆盖
if (tuned) {
  const now = JSON.parse(readFileSync(file, 'utf8')) as typeof table;
  const mine = new Map(table.levels.filter((r) => done.has(r.id)).map((r) => [r.id, r]));
  const ids = new Set(now.levels.map((r) => r.id));
  now.levels = now.levels.map((r) => mine.get(r.id) ?? r).concat([...mine.values()].filter((r) => !ids.has(r.id)));
  now.levels.sort((a, b) => a.id - b.id);
  writeFileSync(file, `${JSON.stringify(now, null, 2)}\n`);
}
for (const lv of out) writeLevel(lv);
const ix = readIndex();
ix.game = 'voxel';
ix.pace = table.pace;
ix.hardEvery = table.hardEvery;
ix.bossEvery = table.bossEvery;
const merged = mergeIndex(ix, out.filter((lv) => lv.id < SAMPLE_FROM).map((lv) => ({ id: lv.id, kind: lv.kind, pass: lv.pass, mechanics: lv.mechanics })));
writeIndex(merged);
console.log(`写了 ${out.length} 关，索引共 ${merged.total} 关`);
