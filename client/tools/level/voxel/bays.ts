// 量「多一个栖位」以后的过关率（docs/01 4.2b：第 3 关不用道具约七成、用上加一格基本都过；连输易化每档多一个栖位）。
// 用法：（client 下）npx tsx tools/level/voxel/bays.ts 1 10 [+1]  —— 随手玩的机器人，原样 / 多 n 个栖位各打 60 局
import type { VoxelLevel } from '../../../assets/scripts/game/voxel/rules/types';
import { MAX_BAYS } from '../../../assets/scripts/game/voxel/rules/types';
import { measure, readLevel } from '../common';

const nums = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number);
const plus = Number(process.argv.find((a) => /^\+\d$/.test(a))?.slice(1) ?? 1);
const [from, to] = [nums[0] ?? 1, nums[1] ?? nums[0] ?? 10];
for (let id = from; id <= to; id++) {
  const lv = readLevel(id) as VoxelLevel;
  const base = measure(lv, 'casual', 60).rate;
  const eased: VoxelLevel = { ...lv, bays: Math.min(MAX_BAYS, lv.bays + plus) };
  const more = measure(eased, 'casual', 60).rate;
  console.log(`第 ${id} 关 栖位 ${lv.bays}：随手 ${(base * 100).toFixed(0)}% → 多 ${plus} 个 ${(more * 100).toFixed(0)}%`);
}
