// 量难度的机器人（基准 02 第 4b 节）：只看屏幕上的信息（每列最前面的炮台、射击位上等着的炮台、哪些颜色露在外面），给每一列打分挑最高的，不往后搜。
//   casual（随手玩，定难度的尺子）：打分加噪声，15% 的步随手点；expert（高手）：每个候选真派一次、打到停，看结果；random（乱点）：防「无脑过关」。
// 转模型这件事机器人都做对（MOVE_AUTO：自动转到最打得到的角度打到停）：难度在「先派谁」，不在手速。不用道具。纯逻辑。
import type { BotRun, BotSkill } from '../../../core/gameplay';
import { autoRun, clone, deploy, exposure, freeBay, newState, progressOf, rngStep, apply } from './rules';
import { MOVE_AUTO, type VoxelLevel, type VoxelState } from './types';

class BotRng {
  constructor(private a: number) {}
  next(): number {
    const [a, r] = rngStep(this.a);
    this.a = a;
    return r;
  }
}

/** 能派的列（有空位、这一列还有炮） */
export function deployable(s: VoxelState): number[] {
  const out: number[] = [];
  if (s.status !== 'playing' || freeBay(s) < 0) return out;
  for (let c = 0; c < s.lanes.length; c++) if (s.lanes[c].length > 0) out.push(c);
  return out;
}

/** 派这一列最前面那台值多少（只看屏幕上的信息；提示、随手玩和高手的初筛共用） */
export function deployScore(s: VoxelState, col: number, open: number[]): number {
  const def = s.level.queue[s.lanes[col][0]];
  let waiting = 0;
  let same = 0;
  let free = 0;
  for (const u of [...s.bays, ...s.spare]) {
    if (!u) {
      if (s.bays.includes(u)) free++;
    } else if (u.color === def.color) {
      waiting += u.ammo;
      same++;
    }
  }
  const can = Math.max(0, open[def.color] - waiting);
  // 一台能打完：最好（弹量多的优先，清得快）
  if (can >= def.ammo) return 10 + Math.min(2, def.ammo / 60);
  // 能打一部分：占着位等剩下的露出来
  if (can > 0) return 4 + 4 * (can / def.ammo) - (free <= 1 ? 3 : 0);
  // 现在打不到：只有凑三台合并才值得
  if (s.level.merge && same >= 2) return 7;
  return free <= 1 ? -30 : -6 - (4 - Math.min(4, free)) * 2;
}

/** 这一步派哪一列；没得派返回 -1 */
export function chooseDeploy(s: VoxelState, skill: BotSkill, r: () => number): number {
  const cols = deployable(s);
  if (cols.length === 0) return -1;
  if (skill === 'random') return cols[Math.floor(r() * cols.length) % cols.length];
  if (skill === 'casual' && r() < 0.15) return cols[Math.floor(r() * cols.length) % cols.length];
  const open = exposure(s);
  let best = cols[0];
  let bestV = -Infinity;
  for (const c of cols) {
    let v = deployScore(s, c, open);
    if (skill === 'casual') v += r() * 4;
    else {
      // 高手：真派一次、打到停，看清了多少、还剩几个空位、有没有把自己卡死；加一点点噪声打破平局
      const t = clone(s);
      const before = progressOf(t);
      deploy(t, c);
      autoRun(t);
      if (t.status === 'won') v += 1000;
      else if (t.status === 'lost') v -= 1000;
      else v += (progressOf(t) - before) * 40 + t.bays.filter((u) => u === null).length * 2;
      v += r() * 0.5;
    }
    if (v > bestV) {
      bestV = v;
      best = c;
    }
  }
  return best;
}

/** 机器人打一局。返回的 moves 能当参考解：派炮的列号和「自动打到停」交替 */
export function play(level: VoxelLevel, skill: BotSkill, seed: number, maxSteps = 600): BotRun<number> {
  const s = newState(level);
  const rng = new BotRng((seed >>> 0) ^ 0x2545f491);
  const r = (): number => rng.next();
  const moves: number[] = [];
  let peak = 0;
  for (let i = 0; i < maxSteps && s.status === 'playing'; i++) {
    const m = chooseDeploy(s, skill, r);
    if (m < 0) break;
    if (deploy(s, m).length === 0) break;
    moves.push(m);
    if (s.status !== 'playing') break;
    if (autoRun(s).length > 0) moves.push(MOVE_AUTO);
    peak = Math.max(peak, progressOf(s));
  }
  return { won: s.status === 'won', moves, progress: s.status === 'won' ? 1 : peak };
}

/** 按参考解重放：每步都要走得通，最后赢 */
export function replay(level: VoxelLevel, solution: readonly number[]): { ok: boolean; why: string } {
  const s = newState(level);
  for (let i = 0; i < solution.length; i++) {
    if (s.status !== 'playing') return { ok: false, why: `第 ${i + 1} 步之前局已结束（${s.status}）` };
    if (apply(s, solution[i]).length === 0) return { ok: false, why: `第 ${i + 1} 步（${solution[i]}）走不通` };
  }
  return s.status === 'won' ? { ok: true, why: '' } : { ok: false, why: `走完 ${solution.length} 步没过关（还剩 ${s.total} 块）` };
}
