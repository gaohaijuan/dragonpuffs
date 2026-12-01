// 体素射击解谜的规则层入口：实现 core/gameplay.ts 的 GameRules。工具（导入、校验、挑候选、体检、录屏）和局内都从这里取。
import type { GameRules, GameSaveCodec } from '../../../core/gameplay';
import { play } from './bot';
import { fromParams, fromPixels, levelToJson, parseLevel } from './level';
import { apply, legalMoves, newState, result, revive } from './rules';
import type { VoxelLevel, VoxelState } from './types';

export const RULES_ID = 'voxel';

/** 估一局多久用的节奏：一发多少秒（平均两台炮同时在打）、派一台炮连看带点多少秒 */
const PACE_PER_CUBE = 0.07;
const PACE_PER_DEPLOY = 1.6;

export const rules: GameRules<VoxelLevel, VoxelState, number> = {
  id: RULES_ID,
  version: 1,
  fromParams,
  parseLevel,
  fromPixels,
  serialize: levelToJson,
  newState,
  status: (s) => s.status,
  legalMoves,
  apply,
  bot: play,
  // 一局多长只看关卡本身（方块数和炮台数），不看这一局走了几步：体检给的是假步数
  paceSeconds: (lv) => lv.queue.reduce((a, u) => a + u.ammo, 0) * PACE_PER_CUBE + lv.queue.length * PACE_PER_DEPLOY,
  revive,
  result,
};

/** 玩法自己的存档块：每关最少派了几台炮（展示用）。新字段加版本迁移 */
export const saveCodec: GameSaveCodec = {
  id: RULES_ID,
  version: 1,
  fresh: () => ({ bestSteps: {} as Record<string, number> }),
  migrate: () => null,
};
