// 玩法块 voxel（方块雕像 + 小龙喷方块，docs/01 第 1–3 节）的规则层：看得见 = 打得到、局面规则、关卡格式和自动配队、机器人。
// 规则层的叫法：炮台 = 小龙，弹量 = 还能喷几口，射击位 = 栖位，备选区 = 龙巢。关卡都是手摆的小模型，整份几秒跑完。
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeGameBlock, type BotSkill, type GameEvent } from '../assets/scripts/core/gameplay';
import { play, replay } from '../assets/scripts/game/voxel/rules/bot';
import { rules, saveCodec } from '../assets/scripts/game/voxel/rules/index';
import { buildQueue, colorCounts, fromParams, fromPixels, levelToJson, parseLayers, parseLevel, parseQueue, splitAmmo } from '../assets/scripts/game/voxel/rules/level';
import {
  addBay,
  apply,
  autoRun,
  bestView,
  canRevive,
  clone,
  deploy,
  exposure,
  freeBay,
  lastColor,
  legalMoves,
  newState,
  pick,
  progressOf,
  queued,
  result,
  revive,
  rngStep,
  setView,
  shuffle,
  tick,
} from '../assets/scripts/game/voxel/rules/rules';
import { PITCH_COS, PITCH_SIN, YAW_COS, YAW_SIN, pitchDeg, pitchStepOf, sightAt, towardCamera, yawDeg, yawStepOf } from '../assets/scripts/game/voxel/rules/sight';
import {
  DEFAULT_VIEW,
  MAX_AMMO,
  MAX_BAYS,
  MAX_SPARE,
  MOVE_AUTO,
  MOVE_BAY,
  MOVE_REVIVE,
  MOVE_SHUFFLE,
  MOVE_TICK,
  PITCH_STEPS,
  REVIVE_MOVE,
  SPARE_SLOT,
  YAW_STEPS,
  cellIndex,
  isDeploy,
  isPick,
  isView,
  pickMove,
  viewMove,
  type Grid,
  type UnitDef,
  type VoxelLevel,
  type VoxelState,
} from '../assets/scripts/game/voxel/rules/types';

// ---------------------------------------------------------------- 手摆的小模型

/** 正对前面（+z 那一面）平视；绕到背后平视 */
const FRONT: [number, number] = [0, 6];
const BACK: [number, number] = [24, 6];

/** 一前一后两块：后面（z = 0）颜色 0，前面（z = 1）颜色 1 */
const DUO: string[][] = [['0', '1']];
/** 3×3×1 的一面墙，全是颜色 0（正面、背面 9 块都看得见） */
const WALL: string[][] = [['000'], ['000'], ['000']];
/** 3×3×3：外壳颜色 0（26 块），正中间一块颜色 1（从哪个角度都看不见） */
const SHELL: string[][] = [0, 1, 2].map((y) => [0, 1, 2].map((z) => [0, 1, 2].map((x) => (x === 1 && y === 1 && z === 1 ? '1' : '0')).join('')));

/** 6×7×6 的小塔：下半外壳颜色 0（96 块）、上半外壳颜色 1（76 块）、里面一个芯颜色 2（80 块） */
function tower(): string[][] {
  const out: string[][] = [];
  for (let y = 0; y < 7; y++) {
    const rows: string[] = [];
    for (let z = 0; z < 6; z++) {
      let r = '';
      for (let x = 0; x < 6; x++) {
        const inner = x >= 1 && x <= 4 && z >= 1 && z <= 4 && y >= 1 && y <= 5;
        r += inner ? '2' : y < 4 ? '0' : '1';
      }
      rows.push(r);
    }
    out.push(rows);
  }
  return out;
}

/** 直接摆格子（量「看得见」用） */
function grid(sx: number, sy: number, sz: number, at: (x: number, y: number, z: number) => number): Grid {
  const cells = new Int8Array(sx * sy * sz).fill(-1);
  for (let y = 0; y < sy; y++) for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) cells[(y * sz + z) * sx + x] = at(x, y, z);
  return { sx, sy, sz, cells };
}

/** 手摆一关，不过 parseLevel：规则的用例要摆「口数和方块数对不上」的局面。默认 1 列、4 个栖位、不合并、正对前面 */
function mk(layers: string[][], queue: [number, number][], extra: Partial<VoxelLevel> = {}): VoxelLevel {
  return {
    id: 1,
    kind: 'normal',
    seed: 7,
    size: [layers[0][0].length, layers.length, layers[0].length],
    layers,
    cols: 1,
    queue: queue.map(([color, ammo]) => ({ color, ammo })),
    bays: 4,
    merge: false,
    view: [FRONT[0], FRONT[1]],
    ...extra,
  };
}

/** 小塔按数值表一行自动配队（默认 2 列、一条龙最多 40 口） */
function towerLevel(extra: Record<string, unknown> = {}, seed = 1): VoxelLevel {
  const r = fromParams({ id: 1, size: [6, 7, 6], layers: tower(), cols: 2, cap: 40, ...extra }, seed);
  assert.ok(r.level, JSON.stringify(r.issues));
  return r.level;
}

const types = (ev: GameEvent[]): string[] => ev.map((e) => e.type);
const sorted = (a: number[]): number[] => a.slice().sort((p, q) => p - q);
/** 每种颜色一共几口 */
function ammoBy(queue: UnitDef[]): number[] {
  const n = new Array<number>(12).fill(0);
  for (const u of queue) n[u.color] += u.ammo;
  return n;
}
/** 局面里会变的东西拍成一串（比前后有没有变） */
function shot(s: VoxelState): string {
  return JSON.stringify([Array.from(s.grid.cells), s.left, s.total, s.lanes, s.bays, s.yaw, s.pitch, s.status, s.shots, s.deploys, s.revived]);
}

// ---------------------------------------------------------------- 看得见 = 打得到

describe('体素玩法：看得见 = 打得到（sight.ts）', () => {
  it('三角函数表取整到 1/1024，整张表写死在这里（哪台机器、哪个引擎算出来都得是这些数）', () => {
    assert.equal(YAW_SIN[0], 0);
    assert.equal(YAW_COS[0], 1);
    assert.equal(YAW_SIN[4], 512 / 1024);
    assert.equal(YAW_COS[4], 887 / 1024);
    assert.equal(YAW_SIN[5], 623 / 1024);
    assert.equal(YAW_COS[5], 812 / 1024);
    assert.equal(YAW_SIN[12], 1);
    assert.equal(YAW_COS[24], -1);
    assert.equal(PITCH_SIN[0], -724 / 1024);
    assert.equal(PITCH_SIN[6], 0);
    assert.equal(PITCH_COS[6], 1);
    assert.equal(PITCH_SIN[10], 512 / 1024);
    assert.equal(PITCH_COS[16], 265 / 1024);
    // + 0：把 -0 归成 0（cos 270° 取整后是 -0）
    const n = (a: number[]): number[] => a.map((v) => v * 1024 + 0);
    const quarter = [0, 134, 265, 392, 512, 623, 724, 812, 887, 946, 989, 1015, 1024];
    const sin: number[] = [];
    const cos: number[] = [];
    for (let k = 0; k < YAW_STEPS; k++) {
      // 一圈 48 格、四分之一圈 12 格：其余三个象限照第一象限翻
      const r = k % 24 <= 12 ? k % 24 : 24 - (k % 24);
      sin.push((k < 24 ? 1 : -1) * quarter[r] + 0);
      cos.push((k % 24 <= 12 ? 1 : -1) * (k < 24 ? 1 : -1) * quarter[12 - r] + 0);
    }
    assert.deepEqual(n(YAW_SIN), sin);
    assert.deepEqual(n(YAW_COS), cos);
    assert.deepEqual(n(PITCH_SIN), [-724, -623, -512, -392, -265, -134, 0, 134, 265, 392, 512, 623, 724, 812, 887, 946, 989]);
    assert.deepEqual(n(PITCH_COS), [724, 812, 887, 946, 989, 1015, 1024, 1015, 989, 946, 887, 812, 724, 623, 512, 392, 265]);
  });

  it('角度和格互换：一格 7.5°，转一圈回到 0，俯仰夹在 -45° 到 +75°', () => {
    assert.equal(yawDeg(5), 37.5);
    assert.equal(pitchDeg(10), 30);
    assert.equal(pitchDeg(0), -45);
    assert.equal(pitchDeg(PITCH_STEPS - 1), 75);
    assert.equal(yawStepOf(-7.5), 47);
    assert.equal(yawStepOf(360), 0);
    assert.equal(yawStepOf(37.4), 5);
    assert.equal(pitchStepOf(-90), 0);
    assert.equal(pitchStepOf(90), PITCH_STEPS - 1);
    for (let k = 0; k < YAW_STEPS; k++) assert.equal(yawStepOf(yawDeg(k)), k);
    for (let j = 0; j < PITCH_STEPS; j++) assert.equal(pitchStepOf(pitchDeg(j)), j);
  });

  it('朝相机的方向：默认视角从左前上方看（左、上、前三个面）；平视时正对一个面', () => {
    assert.deepEqual([DEFAULT_VIEW[0], DEFAULT_VIEW[1]], [5, 10]);
    const d = towardCamera(DEFAULT_VIEW[0], DEFAULT_VIEW[1]);
    assert.deepEqual(d.map((v) => v * 1024 * 1024), [-623 * 887, 512 * 1024, 812 * 887]);
    const plain = (v: number[]): number[] => v.map((k) => k + 0);
    assert.deepEqual(plain(towardCamera(0, 6)), [0, 0, 1]);
    assert.deepEqual(plain(towardCamera(12, 6)), [-1, 0, 0]);
    assert.deepEqual(plain(towardCamera(24, 6)), [0, 0, -1]);
    assert.deepEqual(plain(towardCamera(36, 6)), [1, 0, 0]);
  });

  it('挡在后面的方块这一侧看不见，绕到对面就看得见；从上往下看两块的顶面都露着', () => {
    const g = grid(1, 1, 2, (_x, _y, z) => z);
    assert.deepEqual(sightAt(g, FRONT[0], FRONT[1], 2).byColor, [[], [1]]);
    assert.deepEqual(sightAt(g, BACK[0], BACK[1], 2).byColor, [[0], []]);
    const above = sightAt(g, 0, 10, 2);
    assert.deepEqual(above.byColor, [[0], [1]]);
    assert.equal(above.count, 2);
    // 一排三块从侧面看：只看得见最靠相机的那块
    const row = grid(3, 1, 1, () => 0);
    assert.deepEqual(sightAt(row, 12, 6, 1).byColor[0], [0]);
    assert.deepEqual(sightAt(row, 36, 6, 1).byColor[0], [2]);
  });

  it('隔着一个空格也挡得住；挡的那块没了，后面的就露出来', () => {
    const g = grid(1, 1, 3, (_x, _y, z) => (z === 0 ? 0 : z === 2 ? 1 : -1));
    assert.deepEqual(sightAt(g, FRONT[0], FRONT[1], 2).byColor, [[], [2]]);
    g.cells[cellIndex(g, 0, 0, 2)] = -1;
    assert.deepEqual(sightAt(g, FRONT[0], FRONT[1], 2).byColor, [[0], []]);
  });

  it('包在正中间的芯从哪个角度都看不见；外壳正面开一个口，正对着看得见、绕到背后看不见', () => {
    const g = grid(3, 3, 3, (x, y, z) => (x === 1 && y === 1 && z === 1 ? 1 : 0));
    for (let p = 0; p < PITCH_STEPS; p++)
      for (let y = 0; y < YAW_STEPS; y++) {
        const s = sightAt(g, y, p, 2, null, false);
        assert.equal(s.byColor[1].length, 0, `视角 ${y},${p}`);
        assert.ok(s.byColor[0].length >= 9 && s.byColor[0].length <= 19, `视角 ${y},${p} 外壳看得见 ${s.byColor[0].length} 块`);
      }
    g.cells[cellIndex(g, 1, 1, 2)] = -1;
    const core = cellIndex(g, 1, 1, 1);
    assert.deepEqual(sightAt(g, FRONT[0], FRONT[1], 2).byColor[1], [core]);
    assert.deepEqual(sightAt(g, DEFAULT_VIEW[0], DEFAULT_VIEW[1], 2).byColor[1], [core]);
    assert.deepEqual(sightAt(g, BACK[0], BACK[1], 2).byColor[1], []);
  });

  it('先打离相机近的；一样近先打高的', () => {
    const line = grid(1, 1, 3, () => 0);
    assert.deepEqual(sightAt(line, 0, 10, 1).byColor[0], [2, 1, 0]);
    assert.deepEqual(sightAt(line, 24, 10, 1).byColor[0], [0, 1, 2]);
    const pole = grid(1, 3, 1, () => 0);
    assert.deepEqual(sightAt(pole, FRONT[0], FRONT[1], 1).byColor[0], [2, 1, 0], '平视：三块一样近，从上往下');
    assert.deepEqual(sightAt(pole, 0, 0, 1).byColor[0], [0, 1, 2], '从下往上看：最下面那块最近');
    // 默认视角下的实心 3×3×3：看得见 19 块，最先打左、上、前那个角；背后底下那 2×2×2 看不见
    const cube = grid(3, 3, 3, () => 0);
    const seen = sightAt(cube, DEFAULT_VIEW[0], DEFAULT_VIEW[1], 1).byColor[0];
    assert.equal(seen.length, 19);
    assert.equal(seen[0], cellIndex(cube, 0, 2, 2));
    for (const y of [0, 1]) for (const z of [0, 1]) for (const x of [1, 2]) assert.ok(!seen.includes(cellIndex(cube, x, y, z)));
  });

  it('只问某几种颜色、不排先后：看得见的还是那些块', () => {
    const g = grid(3, 3, 3, (x, y, z) => (x === 1 && y === 1 && z === 1 ? 1 : y === 2 ? 2 : 0));
    const all = sightAt(g, 5, 10, 3);
    const only = sightAt(g, 5, 10, 3, [false, false, true], false);
    assert.deepEqual(only.byColor[0], []);
    assert.deepEqual(sorted(only.byColor[2]), sorted(all.byColor[2]));
    assert.equal(only.count, all.byColor[2].length);
    assert.equal(all.count, all.byColor[0].length + all.byColor[2].length);
  });
});

// ---------------------------------------------------------------- 局面规则

describe('体素玩法：局面规则（rules.ts）', () => {
  it('开局：数方块、按列分龙、栖位空着、用关卡写的视角；空模型开局就算过关', () => {
    const s = newState(mk([['01'], ['0.']], [[0, 1], [1, 1], [0, 1]], { cols: 2, bays: 3, view: [7, 9] }));
    assert.deepEqual(s.left.slice(0, 3), [2, 1, 0]);
    assert.equal(s.total, 3);
    assert.deepEqual(s.lanes, [[0, 2], [1]]);
    assert.deepEqual(s.bays, [null, null, null]);
    assert.deepEqual([s.yaw, s.pitch], [7, 9]);
    assert.deepEqual([s.ticks, s.shots, s.deploys, s.revived, s.nextId], [0, 0, 0, 0, 1000]);
    assert.equal(s.status, 'playing');
    assert.equal(queued(s), 3);
    assert.equal(freeBay(s), 0);
    assert.equal(progressOf(s), 0);
    assert.equal(newState(mk([['..']], [])).status, 'won');
  });

  it('派龙：点一列，最前面那条上第一个空栖位；栖位满了、这一列空了、没有这一列都点不动', () => {
    const s = newState(mk(WALL, [[0, 2], [0, 2], [0, 2], [0, 2], [0, 1]], { cols: 2, bays: 2 }));
    assert.deepEqual(s.lanes, [[0, 2, 4], [1, 3]]);
    assert.deepEqual(deploy(s, 1), [{ type: 'deploy', col: 1, k: 0, bay: 0, id: 1, color: 0, ammo: 2 }]);
    assert.deepEqual(s.bays[0], { id: 1, color: 0, ammo: 2, size: 1, seq: 1 });
    assert.deepEqual(s.lanes, [[0, 2, 4], [3]]);
    assert.equal(deploy(s, 0)[0].bay, 1);
    assert.equal(s.deploys, 2);
    const full = shot(s);
    assert.deepEqual(deploy(s, 0), [], '栖位满了');
    assert.equal(shot(s), full);
    // 第一个栖位空出来：下一条落在它上面
    s.bays[0] = null;
    assert.deepEqual(deploy(s, 1), [{ type: 'deploy', col: 1, k: 0, bay: 0, id: 3, color: 0, ammo: 2 }]);
    s.bays[1] = null;
    assert.deepEqual(deploy(s, 1), [], '这一列空了');
    assert.deepEqual(deploy(s, 2), [], '没有这一列');
    assert.equal(s.status, 'playing');
  });

  it('一轮：每条龙各喷掉一块看得见的同色方块、数字减一；喷到 0 飞走腾位；方块喷光过关', () => {
    // 雕像上留一块颜色 1（不派它的龙）：还剩两种颜色，按「看得见 = 收得到」一口一口喷
    const s = newState(mk([['0', '0', '0', '1']], [[0, 2], [0, 1], [1, 1]], { view: [0, 10] }));
    deploy(s, 0);
    deploy(s, 0);
    assert.deepEqual(tick(s), [
      { type: 'shots', list: [{ bay: 0, id: 0, cell: 2, color: 0, ammo: 1 }, { bay: 1, id: 1, cell: 1, color: 0, ammo: 0 }] },
      { type: 'leave', bay: 1, id: 1 },
    ]);
    assert.deepEqual(s.bays, [{ id: 0, color: 0, ammo: 1, size: 1, seq: 1 }, null, null, null]);
    assert.deepEqual([s.total, s.left[0], s.shots, s.ticks], [2, 1, 2, 1]);
    assert.equal(progressOf(s), 2 / 4);
    assert.deepEqual(tick(s), [{ type: 'shots', list: [{ bay: 0, id: 0, cell: 0, color: 0, ammo: 0 }] }, { type: 'leave', bay: 0, id: 0 }]);
    deploy(s, 0);
    assert.deepEqual(types(tick(s)), ['shots', 'leave', 'won']);
    assert.equal(s.status, 'won');
    assert.equal(s.total, 0);
    assert.equal(progressOf(s), 1);
    assert.deepEqual(result(s), { won: true, reason: undefined, stats: { shots: 4, deploys: 3 } });
    assert.deepEqual(tick(s), [], '过关以后不再喷');
    assert.deepEqual(deploy(s, 0), []);
  });

  it('收尾一口气收完：雕像上只剩一种颜色时不看视角，栖位上这个颜色的龙按各自数量一轮收光；数量不够就收到用完为止（docs/01 1.4）', () => {
    // 外壳颜色 0、芯颜色 1：芯从哪个角度都看不见，平时打不到；外壳收光以后只剩颜色 1，一轮收完
    const s = newState(mk(SHELL, [[0, 26], [1, 1]], { bays: 2 }));
    deploy(s, 0);
    for (let n = 0; n < 200 && s.left[0] > 0; n++) autoRun(s);
    assert.equal(s.left[0], 0);
    assert.equal(lastColor(s), 1);
    deploy(s, 0);
    const ev = tick(s);
    assert.deepEqual(ev[0], { type: 'shots', list: [{ bay: 0, id: 1, cell: 13, color: 1, ammo: 0 }], sweep: true });
    assert.deepEqual(types(ev), ['shots', 'leave', 'won']);

    // 一种颜色 9 块、两条龙一共 7 口：一轮收 7 块，剩 2 块等下一条龙
    const w = newState(mk(WALL, [[0, 4], [0, 3], [0, 2]], { bays: 2 }));
    assert.equal(lastColor(w), 0);
    deploy(w, 0);
    deploy(w, 0);
    const e2 = tick(w);
    assert.equal(e2[0].sweep, true);
    assert.equal((e2[0].list as unknown[]).length, 7);
    assert.deepEqual([w.total, w.left[0], w.status], [2, 2, 'playing']);
    assert.deepEqual(types(e2), ['shots', 'leave', 'leave']);
    deploy(w, 0);
    assert.deepEqual(types(tick(w)), ['shots', 'leave', 'won']);
  });

  it('只喷自己的颜色、只喷看得见的：被别的颜色挡着就干等；这一轮刚露出来的下一轮才喷得到', () => {
    const s = newState(mk(DUO, [[0, 1], [1, 1]], { cols: 2, bays: 2 }));
    deploy(s, 0);
    assert.deepEqual(tick(s), [], '颜色 0 那块在后面');
    assert.equal(s.total, 2);
    deploy(s, 1);
    assert.deepEqual(tick(s), [{ type: 'shots', list: [{ bay: 1, id: 1, cell: 1, color: 1, ammo: 0 }] }, { type: 'leave', bay: 1, id: 1 }]);
    assert.deepEqual(types(tick(s)), ['shots', 'leave', 'won']);
    assert.equal(s.ticks, 3, '空喷的那一轮也算一轮');
  });

  it('转视角：只改看得见哪些、不结算；转到对面就喷得到。角度绕圈、俯仰夹住，没变不出事件', () => {
    const s = newState(mk(DUO, [[0, 1], [1, 1]], { bays: 1 }));
    deploy(s, 0);
    assert.deepEqual(tick(s), []);
    assert.deepEqual(setView(s, BACK[0], BACK[1]), [{ type: 'view', yaw: 24, pitch: 6 }]);
    assert.equal(s.total, 2);
    assert.deepEqual(tick(s), [{ type: 'shots', list: [{ bay: 0, id: 0, cell: 0, color: 0, ammo: 0 }] }, { type: 'leave', bay: 0, id: 0 }]);
    assert.deepEqual(setView(s, -1, 99), [{ type: 'view', yaw: 47, pitch: 16 }]);
    assert.deepEqual(setView(s, 47, 16), []);
    assert.deepEqual(setView(s, 47 + YAW_STEPS, 16), []);
  });

  it('自动瞄准喷到停：这个角度喷不到就自己转到喷得到的角度接着喷', () => {
    const s = newState(mk(DUO, [[0, 1], [1, 1]], { bays: 1 }));
    deploy(s, 0);
    const ev = autoRun(s);
    assert.deepEqual(types(ev), ['view', 'shots', 'leave']);
    assert.equal(s.total, 1);
    assert.deepEqual(autoRun(s), [], '栖位上没有龙：没什么可喷的');
    deploy(s, 0);
    assert.deepEqual(types(apply(s, MOVE_AUTO)).slice(-2), ['leave', 'won']);
  });

  it('三条同色合成一条：口数相加、留在最靠前的栖位、腾出两个；关卡没开合并就各喷各的', () => {
    const q: [number, number][] = [[0, 2], [0, 3], [0, 4]];
    // 墙上留一块颜色 1：还剩两种颜色，不走「收尾一口气收完」
    const WALL2 = [['000'], ['001'], ['000']];
    const s = newState(mk(WALL2, q, { merge: true }));
    deploy(s, 0);
    assert.equal(deploy(s, 0).length, 1, '两条不合');
    assert.deepEqual(deploy(s, 0), [
      { type: 'deploy', col: 0, k: 0, bay: 2, id: 2, color: 0, ammo: 4 },
      { type: 'merge', from: [0, 1, 2], ids: [0, 1, 2], bay: 0, id: 1000, color: 0, ammo: 9, size: 3 },
    ]);
    assert.deepEqual(s.bays, [{ id: 1000, color: 0, ammo: 9, size: 3, seq: 3 }, null, null, null]);
    assert.equal(s.nextId, 1001);
    // 合出来的大龙一轮还是喷一口
    const ev = tick(s);
    assert.equal((ev[0].list as unknown[]).length, 1);
    assert.equal(s.bays[0]?.ammo, 8);

    const off = newState(mk(WALL2, q, { merge: false }));
    deploy(off, 0);
    deploy(off, 0);
    assert.deepEqual(types(deploy(off, 0)), ['deploy']);
    assert.equal(off.bays.filter((u) => u !== null).length, 3);
    assert.equal((tick(off)[0].list as unknown[]).length, 3);

    // 中间隔着别的颜色照样合：留在三条里最靠前的那个栖位
    const gap = newState(mk([['000'], ['010'], ['000']], [[0, 2], [1, 1], [0, 3], [0, 3]], { merge: true }));
    deploy(gap, 0);
    deploy(gap, 0);
    deploy(gap, 0);
    const m = deploy(gap, 0)[1];
    assert.deepEqual([m.type, m.from, m.bay, m.ammo], ['merge', [0, 2, 3], 0, 8]);
    assert.deepEqual(gap.bays, [{ id: 1000, color: 0, ammo: 8, size: 3, seq: 4 }, { id: 1, color: 1, ammo: 1, size: 1, seq: 2 }, null, null]);
  });

  it('卡住（jam）：派不了龙，栖位上的龙又从哪个角度都喷不到，才算输', () => {
    // 栖位满了，上面那条的方块包在芯里：卡住
    const a = newState(mk(SHELL, [[1, 1], [0, 26]], { bays: 1 }));
    assert.deepEqual(deploy(a, 0), [{ type: 'deploy', col: 0, k: 0, bay: 0, id: 0, color: 1, ammo: 1 }, { type: 'lost', reason: 'jam' }]);
    assert.equal(a.status, 'lost');
    assert.equal(bestView(a), null);
    assert.deepEqual(result(a), { won: false, reason: 'jam', stats: { shots: 0, deploys: 1 } });
    assert.deepEqual(legalMoves(a), []);
    // 龙巢空了，栖位还有空也一样
    const b = newState(mk(SHELL, [[1, 1]]));
    assert.deepEqual(types(deploy(b, 0)), ['deploy', 'lost']);
  });

  it('不算卡住：还有空栖位和没派的龙；或者栖位满了、但转个角度还喷得到', () => {
    const a = newState(mk(SHELL, [[1, 1], [0, 26]], { bays: 2 }));
    assert.deepEqual(types(deploy(a, 0)), ['deploy']);
    assert.deepEqual(tick(a), []);
    assert.equal(a.status, 'playing');
    assert.deepEqual(types(deploy(a, 0)), ['deploy'], '栖位满了，可外壳喷得到');
    assert.equal(a.status, 'playing');
    // 外壳喷光，芯露出来，先上去的那条也喷得到了
    assert.deepEqual(types(autoRun(a)).slice(-2), ['leave', 'won']);
    assert.equal(a.shots, 27);

    const b = newState(mk(DUO, [[0, 1], [1, 1]], { bays: 1 }));
    deploy(b, 0);
    assert.deepEqual(tick(b), [], '当前角度喷不到');
    assert.equal(b.status, 'playing');
    const v = bestView(b);
    assert.ok(v && v.score === 1);
    setView(b, v.yaw, v.pitch);
    assert.deepEqual(types(tick(b)), ['shots', 'leave']);
  });

  it('复活：栖位上的龙挪到备用排、接着打；没输的时候不能复活', () => {
    const s = newState(mk(SHELL, [[1, 1], [0, 26]], { bays: 1 }));
    assert.deepEqual(revive(s), [], '还没输');
    deploy(s, 0);
    assert.equal(s.status, 'lost');
    assert.equal(canRevive(s), true);
    assert.deepEqual(revive(s), [{ type: 'revive', bays: 1, moved: [{ from: 0, to: SPARE_SLOT, id: 0 }] }]);
    assert.deepEqual([s.status, s.bays.length, s.revived, s.bays[0], s.spare.length], ['playing', 1, 1, null, 1]);
    assert.deepEqual(types(deploy(s, 0)), ['deploy']);
    autoRun(s);
    assert.equal(s.status, 'won');
    // 走一步的写法也认
    const t = newState(mk(SHELL, [[1, 1], [0, 26]], { bays: 1 }));
    apply(t, 0);
    assert.deepEqual(apply(t, MOVE_REVIVE), [{ type: 'revive', bays: 1, moved: [{ from: 0, to: SPARE_SLOT, id: 0 }] }]);
    assert.equal(t.status, 'playing');
  });

  it('加栖位：一次加一个，最多 6 个；备选区空了不值得复活', () => {
    const s = newState(mk(WALL, [[0, 9]]));
    assert.deepEqual(addBay(s, false), [{ type: 'bay', bays: 5 }]);
    assert.deepEqual(apply(s, MOVE_BAY), [{ type: 'bay', bays: 6 }]);
    assert.equal(MAX_BAYS, 6);
    assert.deepEqual(addBay(s, false), []);
    assert.deepEqual(apply(s, MOVE_BAY), []);
    assert.equal(s.bays.length, 6);
    assert.deepEqual(s.bays, [null, null, null, null, null, null]);

    const full = newState(mk(SHELL, [[1, 1]], { bays: 6 }));
    deploy(full, 0);
    assert.equal(full.status, 'lost');
    assert.equal(canRevive(full), false, '备选区空了：挪了也收不到');
  });

  it('复活挪最后放上的 3 条（合并龙按最晚的算）；备用排的龙照样收、收完飞走', () => {
    // 3 个栖位停满看不见的颜色 1 → 卡住；复活把 3 条全挪上备用排，派颜色 0 打开外壳后，备用排的龙收走中间那块
    const s = newState(mk(SHELL, [[1, 1], [1, 1], [1, 1], [0, 26]], { bays: 3, cols: 4 }));
    for (let c = 0; c < 3; c++) deploy(s, c);
    assert.equal(s.status, 'lost');
    const ev = revive(s);
    assert.equal(ev.length, 1);
    const moved = ev[0].moved as { from: number; to: number; id: number }[];
    assert.deepEqual(moved.map((m) => m.id), [2, 1, 0], '最后放上的先挪');
    assert.deepEqual(moved.map((m) => m.to), [SPARE_SLOT, SPARE_SLOT + 1, SPARE_SLOT + 2]);
    assert.deepEqual(s.bays, [null, null, null]);
    deploy(s, 3);
    const all = autoRun(s);
    assert.equal(s.status, 'won');
    const left = all.filter((e) => e.type === 'leave').map((e) => e.bay as number);
    assert.deepEqual(left.filter((b) => b >= SPARE_SLOT), [SPARE_SLOT], '备用排第一格那条收走中间那块、飞走');
    assert.equal(s.spare[0], null);
  });

  it('备用排放不下：有几格挪几条；一格没有就多给一个栖位', () => {
    const s = newState(mk(SHELL, [[1, 1], [1, 1], [0, 26]], { bays: 1 }));
    deploy(s, 0);
    s.spare = new Array(MAX_SPARE).fill(null).map((_, i) => ({ id: 900 + i, color: 1, ammo: 1, size: 1 }));
    assert.equal(s.status, 'lost');
    assert.deepEqual(revive(s), [{ type: 'revive', bays: 2, moved: [] }], '备用排满了退回加栖位');
    assert.equal(s.bays.length, 2);
    assert.equal(REVIVE_MOVE, 3);
  });

  it('洗牌：每列还是原来那么多条、龙一条不少；同一个种子洗出来一样', () => {
    const q: [number, number][] = [[0, 1], [0, 1], [0, 1], [0, 1], [0, 1], [0, 1], [0, 3]];
    const lv = mk(WALL, q, { cols: 3 });
    const a = newState(lv);
    const b = newState(lv);
    assert.deepEqual(a.lanes, [[0, 3, 6], [1, 4], [2, 5]]);
    const ev = shuffle(a);
    assert.deepEqual(types(ev), ['shuffle']);
    assert.deepEqual(ev[0].lanes, a.lanes);
    assert.deepEqual(a.lanes.map((l) => l.length), [3, 2, 2]);
    assert.deepEqual(sorted(a.lanes[0].concat(a.lanes[1], a.lanes[2])), [0, 1, 2, 3, 4, 5, 6]);
    shuffle(b);
    assert.deepEqual(b.lanes, a.lanes);
    // 种子 7 洗出来就是这个顺序（随机数全是整数运算，各端一样；改了洗牌算法这里跟着改，rules.version 加一）
    assert.deepEqual(a.lanes, [[3, 2, 4], [0, 1], [6, 5]]);
    assert.deepEqual(rngStep(1), [1831565814, 0.6270739405881613]);
    // 接着洗是另一个顺序（随机数状态存在局面里）；换个种子也不一样
    shuffle(a);
    assert.notDeepEqual(a.lanes, b.lanes);
    const c = newState({ ...lv, seed: 8 });
    shuffle(c);
    assert.notDeepEqual(c.lanes, b.lanes);
    // 已经上了栖位的不参加；剩不到两条洗不了
    const few = newState(mk(WALL, [[0, 4], [0, 5]]));
    deploy(few, 0);
    assert.deepEqual(shuffle(few), []);
  });

  it('点名：把一列里不在最前面的那条直接叫上栖位，后面的往前补', () => {
    const s = newState(mk(WALL, [[0, 1], [0, 2], [0, 6]]));
    assert.deepEqual(pick(s, 0, 2), [{ type: 'deploy', col: 0, k: 2, bay: 0, id: 2, color: 0, ammo: 6 }]);
    assert.deepEqual(s.lanes, [[0, 1]]);
    assert.deepEqual(pick(s, 0, 2), [], '这一列没有第 3 条了');
    assert.deepEqual(apply(s, pickMove(0, 1)), [{ type: 'deploy', col: 0, k: 1, bay: 1, id: 1, color: 0, ammo: 2 }]);
    assert.deepEqual(s.lanes, [[0]]);
  });

  it('一步写成一个数：转视角 48 × 17 种全认，和派龙、点名、道具的写法互不相撞', () => {
    const s = newState(mk(WALL, [[0, 9]]));
    const seen = new Set<number>();
    for (let p = 0; p < PITCH_STEPS; p++)
      for (let y = 0; y < YAW_STEPS; y++) {
        const m = viewMove(y, p);
        assert.ok(isView(m) && !isDeploy(m) && !isPick(m), `viewMove(${y}, ${p})`);
        seen.add(m);
        apply(s, m);
        assert.deepEqual([s.yaw, s.pitch], [y, p]);
      }
    assert.equal(seen.size, YAW_STEPS * PITCH_STEPS);
    for (const m of [MOVE_TICK, MOVE_AUTO, MOVE_BAY, MOVE_REVIVE, MOVE_SHUFFLE]) {
      assert.ok(!isDeploy(m) && !isView(m) && !isPick(m), `道具 / 齐射 ${m}`);
      assert.ok(!seen.has(m));
    }
    for (let c = 0; c < 5; c++) {
      assert.ok(isDeploy(c) && !isView(c) && !isPick(c));
      for (let k = 1; k < 64; k++) assert.ok(isPick(pickMove(c, k)) && !isView(pickMove(c, k)) && !isDeploy(pickMove(c, k)));
    }
  });

  it('一步写成一个数：派龙、点名、加栖位、洗牌、转视角、一轮、自动喷到停，apply 走出来和直接调一样', () => {
    // 3×5×1 的墙 15 块，15 条龙各 1 口，5 列
    const q: [number, number][] = [];
    for (let i = 0; i < 15; i++) q.push([0, 1]);
    const s = newState(mk([['000'], ['000'], ['000'], ['000'], ['000']], q, { cols: 5 }));
    assert.deepEqual(apply(s, 2), [{ type: 'deploy', col: 2, k: 0, bay: 0, id: 2, color: 0, ammo: 1 }]);
    assert.deepEqual(apply(s, pickMove(3, 2)), [{ type: 'deploy', col: 3, k: 2, bay: 1, id: 13, color: 0, ammo: 1 }]);
    assert.deepEqual(apply(s, MOVE_BAY), [{ type: 'bay', bays: 5 }]);
    const sh = apply(s, MOVE_SHUFFLE);
    assert.deepEqual(types(sh), ['shuffle']);
    assert.deepEqual(sh[0].lanes, s.lanes);
    assert.deepEqual(s.lanes.map((l) => l.length), [3, 3, 2, 2, 3]);
    assert.deepEqual(apply(s, viewMove(BACK[0], BACK[1])), [{ type: 'view', yaw: 24, pitch: 6 }]);
    assert.deepEqual(types(apply(s, MOVE_TICK)), ['shots', 'leave', 'leave']);
    assert.equal(s.total, 13);
    apply(s, 0);
    assert.deepEqual(types(apply(s, MOVE_AUTO)), ['shots', 'leave']);
    assert.equal(s.total, 12);
    // 不认识的数、够不着的列：走不了，局面不动
    const before = shot(s);
    for (const m of [5, 49, 60, 99, 1999, -1, 3.5]) assert.deepEqual(apply(s, m), [], `apply(${m})`);
    assert.equal(shot(s), before);
    const two = newState(mk(WALL, [[0, 4], [0, 5]], { cols: 2 }));
    assert.deepEqual(apply(two, 4), [], '只有 2 列');
  });

  it('能走的步：有空栖位时是还有龙的那几列；栖位上有龙时多一个「自动喷到停」；打完了没有', () => {
    const s = newState(mk(WALL, [[0, 4], [0, 5]], { cols: 2, bays: 1 }));
    assert.deepEqual(legalMoves(s), [0, 1]);
    deploy(s, 1);
    assert.deepEqual(legalMoves(s), [MOVE_AUTO], '栖位满了');
    autoRun(s);
    assert.deepEqual(legalMoves(s), [0]);
    deploy(s, 0);
    autoRun(s);
    assert.equal(s.status, 'won');
    assert.deepEqual(legalMoves(s), []);
  });

  it('露在外面的方块（机器人、配队估「这个颜色现在喷不喷得到」）：芯包着算 0，开了口才算', () => {
    const s = newState(mk(SHELL, [[1, 1], [0, 26]]));
    assert.deepEqual(exposure(s).slice(0, 2), [26, 0]);
    s.grid.cells[cellIndex(s.grid, 1, 1, 2)] = -1;
    assert.deepEqual(exposure(s).slice(0, 2), [25, 1]);
  });

  it('局面克隆后各走各的（方块、每色剩余、龙巢、栖位都是新的一份）', () => {
    const s = newState(mk(WALL, [[0, 2], [0, 3], [0, 4]], { cols: 2 }));
    deploy(s, 0);
    const before = shot(s);
    const c = clone(s);
    assert.equal(shot(c), before);
    assert.equal(c.level, s.level, '关卡只读，共用一份');
    apply(c, MOVE_TICK);
    apply(c, 1);
    apply(c, MOVE_SHUFFLE);
    apply(c, MOVE_BAY);
    apply(c, viewMove(9, 3));
    assert.notEqual(shot(c), before);
    assert.equal(shot(s), before);
    // 栖位上的龙也是各一份
    const d = clone(s);
    (d.bays[0] as { ammo: number }).ammo = 99;
    assert.equal(s.bays[0]?.ammo, 2);
  });

  it('确定性：同一关同样的步，事件一条不差、最后的方块一样', () => {
    const lv = towerLevel({ cols: 3, cap: 20 });
    const moves = play(lv, 'casual', 3).moves;
    assert.ok(moves.length > 0);
    const once = (): { ev: string; cells: number[]; status: string } => {
      const s = newState(lv);
      const ev: GameEvent[][] = [];
      // 中间插一轮手动的、转一次视角、洗一次牌：不只是机器人那两种步
      ev.push(apply(s, moves[0]), apply(s, MOVE_TICK), apply(s, viewMove(30, 2)), apply(s, MOVE_TICK), apply(s, MOVE_SHUFFLE));
      for (let i = 1; i < moves.length && s.status === 'playing'; i++) ev.push(apply(s, isDeploy(moves[i]) ? legalMoves(s)[0] : moves[i]));
      return { ev: JSON.stringify(ev), cells: Array.from(s.grid.cells), status: s.status };
    };
    const a = once();
    assert.deepEqual(once(), a);
    assert.ok(a.ev.includes('"shots"') && a.ev.includes('"shuffle"'));
  });

  // ---- 下面几条是测试时发现、已修好的规则层问题（守着别再犯）

  // 现状：addBay(s, false) 在局已结束（lost / won）时返回 []，但栖位已经加上去了、version 也加了一——说「走不了」却改了局面。
  // 例：SHELL、queue [1:1]、bays 4 → deploy(0) 后 lost → apply(MOVE_BAY) 返回 []，bays.length 却从 4 变成 5。
  // 该是：不在进行中就原样返回 []（先判 status 再 push）。
  it('【规则层已修】局已经结束时加栖位：走不了就别动局面', () => {
    const s = newState(mk(SHELL, [[1, 1]]));
    deploy(s, 0);
    assert.equal(s.status, 'lost');
    const before = shot(s);
    assert.deepEqual(apply(s, MOVE_BAY), []);
    assert.equal(s.bays.length, 4);
    assert.equal(shot(s), before);
  });

  // 现状：apply(s, MOVE_REVIVE) 直接调 addBay(s, true)，不看 status，和 revive(s) 不是一回事：
  //   ① 已过关的局面 → status 被改回 'playing'、多一个栖位、返回 revive 事件（下一轮 tick 才又判回 won）；
  //   ② 进行中的局面（栖位不到 6 个）→ 白送一个栖位、revived 加一；
  //   ③ 输了、栖位已经 6 个 → 返回 []、还是 lost，而 revive(s) 这时会接着打。
  // 该是：apply 里 MOVE_REVIVE 走 revive(s)（只有 lost 才生效，加满了也能续）。
  it('【规则层已修】MOVE_REVIVE 和 revive() 一致：只有输了才生效，栖位加满也能续', () => {
    const won = newState(mk([['0']], [[0, 1]]));
    deploy(won, 0);
    tick(won);
    assert.equal(won.status, 'won');
    assert.deepEqual(apply(won, MOVE_REVIVE), []);
    assert.deepEqual([won.status, won.bays.length], ['won', 4]);

    const playing = newState(mk(WALL, [[0, 9]]));
    assert.deepEqual(apply(playing, MOVE_REVIVE), []);
    assert.deepEqual([playing.bays.length, playing.revived], [4, 0]);

    const full = newState(mk(SHELL, [[1, 1]], { bays: 6 }));
    deploy(full, 0);
    assert.equal(full.status, 'lost');
    assert.deepEqual(apply(full, MOVE_REVIVE), [{ type: 'revive', bays: 6, moved: [{ from: 0, to: SPARE_SLOT, id: 0 }] }]);
    assert.equal(full.status, 'playing');
  });

  // 现状：pickMove(col, k) = 2000 + col × 64 + k，k 到 64 就串到下一列：pickMove(0, 70) 解出来是第 1 列第 6 条。
  // 一列排到 65 条以上的关才会碰到（比如 3000 块、一条 20 口、2 列 = 每列 75 条）。
  // 该是：要么关卡校验里限每列最多 64 条，要么把 64 换成更大的数。
  it('【规则层已修】点名的写法：一列超过 64 条时不能串到下一列', () => {
    const q: [number, number][] = [];
    for (let i = 0; i < 80; i++) q.push([0, 1]);
    const s = newState(mk(WALL, q, { cols: 2 }));
    const ev = apply(s, pickMove(0, 39));
    assert.deepEqual([ev[0].col, ev[0].k], [0, 39]);
    // 两列各 40 条时还没事；一列 80 条时第 70 条要点得到、而且点的是第 0 列
    const one = newState(mk(WALL, q, { cols: 1 }));
    const far = apply(one, pickMove(0, 70));
    assert.deepEqual([far[0]?.col, far[0]?.k], [0, 70]);
  });

  // 现状：栖位上的龙从哪个角度都喷不到、但还有空位和没派的龙（没卡住）时，legalMoves 里有 MOVE_AUTO，apply(MOVE_AUTO) 却返回 []。
  // 例：SHELL、queue [1:1, 0:26]、bays 2 → deploy(0) 后 legalMoves = [0, 51]，apply(51) = []。
  // 影响小（现在没有工具用 legalMoves 走步），该是：bestView(s) 为空时不列 MOVE_AUTO。
  it('【规则层已修】能走的步里每一步都走得通', () => {
    const s = newState(mk(SHELL, [[1, 1], [0, 26]], { bays: 2 }));
    deploy(s, 0);
    for (const m of legalMoves(s)) assert.ok(apply(clone(s), m).length > 0, `legalMoves 里的 ${m} 走不通`);
  });
});

// ---------------------------------------------------------------- 关卡格式、自动配队

describe('体素玩法：关卡格式和自动配队（level.ts）', () => {
  const GOOD = { id: 3, size: [2, 2, 1], layers: [['01'], ['0.']], cols: 2, queue: [[0, 2], [1, 1]] };

  it('好的关卡读得进来，没写的字段补默认值（4 个栖位、开合并、默认视角、种子按关号）', () => {
    const r = parseLevel(GOOD);
    assert.deepEqual(r.issues, []);
    assert.deepEqual(r.level, {
      id: 3,
      kind: 'normal',
      seed: 3 * 7919 + 13,
      size: [2, 2, 1],
      layers: [['01'], ['0.']],
      cols: 2,
      queue: [{ color: 0, ammo: 2 }, { color: 1, ammo: 1 }],
      bays: 4,
      merge: true,
      view: [5, 10],
      mechanics: ['vox_merge'],
    });
    // queue 写成 {color, ammo} 也认；merge 关掉就没有这个机制
    const o = parseLevel({ ...GOOD, queue: [{ color: 0, ammo: 2 }, { color: 1, ammo: 1 }], merge: false, bays: 5, view: [0, 6], kind: 'hard' });
    assert.ok(o.level);
    assert.deepEqual(o.level.queue, r.level?.queue);
    assert.deepEqual([o.level.merge, o.level.bays, o.level.view, o.level.kind, o.level.mechanics], [false, 5, [0, 6], 'hard', []]);
    // 开局照着摆
    const s = newState(o.level);
    assert.deepEqual([s.total, s.left[0], s.left[1], s.bays.length], [3, 2, 1, 5]);
  });

  it('错的关卡报出来：层数 / 行宽和 size 对不上、不认识的字符、某种颜色的口数和方块数不相等', () => {
    const errs = (raw: unknown): string[] => {
      const r = parseLevel(raw);
      assert.equal(r.level, null);
      return r.issues.filter((i) => i.level === 'error').map((i) => i.msg);
    };
    assert.ok(errs({ ...GOOD, size: [2, 3, 1] }).some((m) => m.includes('layers 有 2 层')));
    assert.ok(errs({ ...GOOD, layers: [['01'], ['0']] }).some((m) => m.includes('第 2 层第 1 行有 1 格')));
    assert.ok(errs({ ...GOOD, layers: [['01', '..'], ['0.', '..']] }).some((m) => m.includes('有 2 行')));
    assert.ok(errs({ ...GOOD, layers: [['01'], ['0x']] }).some((m) => m.includes('「x」')));
    assert.deepEqual(errs({ ...GOOD, queue: [[0, 3], [1, 1]] }), ['颜色 0：方块 2 块，弹量一共 3 发，对不上（必须正好相等）']);
    assert.ok(errs({ ...GOOD, queue: [[0, 2]] }).some((m) => m.startsWith('颜色 1')), '少配一种颜色');
    assert.ok(errs({ ...GOOD, queue: [[0, 2], [1, 1], [2, 4]] }).some((m) => m.startsWith('颜色 2')), '多配一种模型里没有的颜色');
    assert.ok(errs({ ...GOOD, queue: [[0, 2], [1, 0]] }).some((m) => m.includes('queue[1]')), '口数至少 1');
    assert.ok(errs({ ...GOOD, queue: [[0, 2], [12, 1]] }).some((m) => m.includes('queue[1]')), '颜色 0–11');
    assert.ok(errs({ ...GOOD, layers: [['..'], ['..']], queue: [[0, 1]] }).some((m) => m.includes('一块方块都没有')));
    assert.ok(errs({ ...GOOD, bays: 7 }).some((m) => m.includes('bays')));
    assert.ok(errs({ ...GOOD, cols: 6 }).some((m) => m.includes('cols')));
    assert.ok(errs({ ...GOOD, view: [48, 0] }).some((m) => m.includes('view[0]')));
    assert.ok(errs({ ...GOOD, pass: 1.5 }).some((m) => m.includes('pass')));
    assert.ok(errs([GOOD]).length === 1, '一关要是一个对象');
  });

  it('错的关卡逐条报（不是第一个错就停）；只是提醒的不拦', () => {
    const r = parseLevel({ id: 0, kind: 'zzz', size: [2, 2, 1], layers: [['01']], queue: [] });
    assert.equal(r.level, null);
    assert.ok(r.issues.filter((i) => i.level === 'error').length >= 4);
    const w = parseLevel({ ...GOOD, cols: 3 });
    assert.ok(w.level, '龙比列少只提醒');
    assert.deepEqual(w.issues.map((i) => i.level), ['warn']);
  });

  it('关卡 JSON 来回转一遍不变（带参考解、目标过关率、发奖、机制）', () => {
    const lv = parseLevel({ ...GOOD, kind: 'boss', seed: 42, bays: 3, merge: false, view: [9, 2], pass: 0.6, reward: { coins: 30 }, solution: [0, 51, 1, 51], mechanics: ['x'] }).level;
    assert.ok(lv);
    const json = levelToJson(lv);
    assert.deepEqual(Object.keys(json), ['id', 'kind', 'seed', 'size', 'cols', 'bays', 'merge', 'view', 'queue', 'layers', 'reward', 'pass', 'mechanics', 'solution']);
    assert.deepEqual(json.queue, [[0, 2], [1, 1]]);
    const back = parseLevel(JSON.parse(JSON.stringify(json)));
    assert.deepEqual(back.issues, []);
    assert.deepEqual(back.level, lv);
    assert.deepEqual(levelToJson(back.level as VoxelLevel), json);
    // 规则入口的 serialize / parseLevel 就是这一对
    assert.deepEqual(rules.parseLevel(rules.serialize(lv)).level, lv);
  });

  it('数值表里的简写：龙「0:45 1:45 b:5」、模型「层用 | 行用 /」', () => {
    const r = parseQueue('0:45 1:45;B:5,zz 3:x');
    assert.deepEqual(r.queue, [{ color: 0, ammo: 45 }, { color: 1, ammo: 45 }, { color: 11, ammo: 5 }]);
    assert.deepEqual(r.bad, ['zz', '3:x']);
    assert.deepEqual(parseQueue('').queue, []);
    assert.deepEqual(parseLayers('01/23|4./..'), [['01', '23'], ['4.', '..']]);
    assert.deepEqual(colorCounts([['01', '0b'], ['..', 'B0']]).filter((n) => n > 0), [3, 1, 2]);
  });

  it('一种颜色的方块分成几条龙：口数加起来正好；整条都是 cap 口，零头太小就并进最后一条', () => {
    assert.deepEqual(splitAmmo(85, 40, 6), [40, 45]);
    assert.deepEqual(splitAmmo(86, 40, 6), [40, 40, 6]);
    assert.deepEqual(splitAmmo(80, 40, 6), [40, 40]);
    assert.deepEqual(splitAmmo(3, 40, 6), [3]);
    assert.deepEqual(splitAmmo(0, 40, 6), []);
    assert.deepEqual(splitAmmo(245, 240, 6), [240, 5], '并进去会超过一条龙的上限：零头单独一条');
    for (const cap of [5, 20, 40, MAX_AMMO])
      for (const min of [1, 6])
        for (let n = 1; n <= 520; n++) {
          const parts = splitAmmo(n, cap, min);
          const where = `splitAmmo(${n}, ${cap}, ${min})`;
          assert.equal(parts.reduce((a, b) => a + b, 0), n, where);
          const last = parts[parts.length - 1];
          assert.ok(parts.slice(0, -1).every((p) => p === cap), where);
          assert.ok(last >= 1 && last < cap + min && last <= MAX_AMMO, where);
          // 分了不止一条时零头不小于 min，除非并进去会超上限
          if (parts.length > 1 && last < min) assert.ok(cap + last > MAX_AMMO, where);
        }
  });

  it('自动配队（数值表不写 queue）：每种颜色的口数正好等于方块数，高手机器人打得通；同一行同一种子每次一样', () => {
    const lv = towerLevel();
    assert.deepEqual(colorCounts(lv.layers).slice(0, 3), [96, 76, 80]);
    assert.deepEqual(ammoBy(lv.queue), colorCounts(lv.layers));
    assert.ok(lv.queue.every((u) => u.ammo >= 6 && u.ammo <= 45));
    assert.deepEqual(towerLevel().queue, lv.queue);
    for (let seed = 0; seed < 4; seed++) assert.ok(play(lv, 'expert', seed).won, `高手机器人种子 ${seed}`);
    // 换列数、换每条龙的口数、把后用的往前埋：都配得平、打得通
    for (const extra of [{ cols: 3, cap: 20 }, { cols: 5, cap: 12, minAmmo: 3 }, { bury: 0.6 }, { bury: 1, bays: 2, cols: 3 }]) {
      const v = towerLevel(extra);
      assert.deepEqual(ammoBy(v.queue), colorCounts(v.layers), JSON.stringify(extra));
      assert.ok(play(v, 'expert', 0).won, JSON.stringify(extra));
    }
  });

  it('正着搭：照「现在露在外面的颜色」一条条派出来的顺序发进龙巢；bury 越大越把后用的往前埋', () => {
    const base = parseLevel({ id: 1, size: [6, 7, 6], layers: tower(), cols: 2, queue: [[0, 96], [1, 76], [2, 80]] }).level;
    assert.ok(base);
    const plain = buildQueue(base, { cap: 40, minAmmo: 6, bury: 0, seed: 1 });
    const buried = buildQueue(base, { cap: 40, minAmmo: 6, bury: 1, seed: 1 });
    assert.ok(plain && buried);
    assert.deepEqual(plain.queue, plain.order, 'bury = 0：龙巢里就是能打通的顺序');
    assert.deepEqual(buried.order, plain.order, '搭的顺序和 bury 无关');
    assert.deepEqual(ammoBy(buried.queue), ammoBy(plain.queue));
    // 芯（颜色 2）最后才露出来：不埋时排在最后，埋到底时排到最前面
    assert.equal(plain.order[plain.order.length - 1].color, 2);
    assert.notEqual(plain.queue[0].color, 2);
    assert.equal(buried.queue[0].color, 2);
  });

  it('mix：随机打乱发牌顺序（同一个种子结果一样，只换顺序不改炮台）；mix = 0 和不写一样', () => {
    const base = parseLevel({ id: 1, size: [6, 7, 6], layers: tower(), cols: 2, queue: [[0, 96], [1, 76], [2, 80]] }).level;
    assert.ok(base);
    const plain = buildQueue(base, { cap: 20, minAmmo: 6, bury: 0, seed: 3 });
    const zero = buildQueue(base, { cap: 20, minAmmo: 6, bury: 0, seed: 3, mix: 0 });
    const a = buildQueue(base, { cap: 20, minAmmo: 6, bury: 0, seed: 3, mix: 0.8 });
    const b = buildQueue(base, { cap: 20, minAmmo: 6, bury: 0, seed: 3, mix: 0.8 });
    assert.ok(plain && zero && a && b);
    assert.deepEqual(zero.queue, plain.queue);
    assert.deepEqual(a.queue, b.queue);
    assert.deepEqual(ammoBy(a.queue), ammoBy(plain.queue));
    assert.notDeepEqual(a.queue, plain.queue);
    assert.ok(fromParams({ id: 3, size: '2x2x1', layers: '01|0.', cols: 2, mix: 2 }, 9).issues.some((i) => i.msg.includes('mix')));
  });

  it('数值表一行的写法：size「2x2x1」、layers 简写、view「5,10」、queue 简写；写错的报出来', () => {
    const r = fromParams({ id: 3, size: '2x2x1', layers: '01|0.', view: '0,6', queue: '0:2 1:1', cols: 2 }, 9);
    assert.deepEqual(r.issues, []);
    assert.deepEqual(r.level, { ...parseLevel(GOOD).level, seed: 9, view: [0, 6] });
    const msgs = (row: Record<string, unknown>): string => fromParams({ id: 3, size: '2x2x1', layers: '01|0.', ...row }, 9).issues.map((i) => i.msg).join('；');
    assert.ok(msgs({ queue: '0:2 zz' }).includes('queue 写法不对'));
    assert.ok(msgs({ cap: 0 }).includes('cap'));
    assert.ok(msgs({ bury: 2 }).includes('bury'));
    assert.ok(msgs({ queue: '0:1 1:1' }).includes('对不上'));
    assert.equal(fromParams({ id: 3, size: '2x2x1', layers: '01|0.', cap: 0 }, 9).level, null);
  });

  it('配不出来要报错：只有 1 个栖位、两种颜色一层套一层，哪条龙都喷不完', () => {
    // 5×5×5：最外一层和正中间是颜色 0，中间夹一层颜色 1；一种颜色只配一条龙
    const nested: string[][] = [];
    for (let y = 0; y < 5; y++) {
      const rows: string[] = [];
      for (let z = 0; z < 5; z++) {
        let r = '';
        for (let x = 0; x < 5; x++) r += Math.max(Math.abs(x - 2), Math.abs(y - 2), Math.abs(z - 2)) === 1 ? '1' : '0';
        rows.push(r);
      }
      nested.push(rows);
    }
    const bad = fromParams({ id: 2, size: [5, 5, 5], layers: nested, cols: 1, bays: 1, cap: 240 }, 3);
    assert.equal(bad.level, null);
    assert.ok(bad.issues[0].msg.includes('没配出来'));
    const ok = fromParams({ id: 2, size: [5, 5, 5], layers: nested, cols: 1, bays: 2, cap: 240 }, 3);
    assert.deepEqual(ok.level?.queue, [{ color: 0, ammo: 99 }, { color: 1, ammo: 26 }]);
    assert.ok(ok.level && play(ok.level, 'expert', 0).won);
  });

  it('像素图转关卡：图立起来加厚成浮雕，图的上边是模型的顶；透明 = 空，颜色按最近的归类；core 把夹在中间的换色', () => {
    // 2×2 的图：上一行 红 蓝，下一行 透明 红（颜色故意不是正好那几个色）
    const px = { w: 2, h: 2, cells: [0, 1, -1, 0], palette: [{ hex: '#E02030', count: 2 }, { hex: '#3080F0', count: 1 }] };
    const r = fromPixels(px, { id: 5, depth: 2 });
    assert.deepEqual(r.issues, []);
    assert.ok(r.level);
    assert.deepEqual(r.level.size, [2, 2, 2]);
    assert.deepEqual(r.level.layers, [['.0', '.0'], ['01', '01']]);
    assert.equal(r.level.id, 5);
    assert.deepEqual(ammoBy(r.level.queue), colorCounts(r.level.layers));
    assert.ok(play(r.level, 'expert', 0).won);
    const c = fromPixels(px, { id: 5, depth: 3, core: '2', cols: 1 });
    assert.deepEqual(c.level?.layers, [['.0', '.2', '.0'], ['01', '22', '01']]);
    assert.deepEqual(ammoBy(c.level?.queue ?? []).slice(0, 3), [4, 2, 3]);
    assert.equal(fromPixels(px, { id: 6 }).level?.size[2], 3, '不写 depth 厚 3 层');
    // 太大、厚度不对、core 不是颜色字符：报错，不硬算
    assert.ok(fromPixels({ w: 25, h: 2, cells: [], palette: [] }, { id: 5 }).issues[0].msg.includes('超出范围'));
    assert.ok(fromPixels(px, { id: 5, depth: 0 }).issues[0].msg.includes('depth'));
    assert.ok(fromPixels(px, { id: 5, core: 'x' }).issues[0].msg.includes('core'));
  });
});

// ---------------------------------------------------------------- 机器人、规则入口

describe('体素玩法：机器人和规则入口（bot.ts、index.ts）', () => {
  it('高手机器人打得通简单关；同一个种子同样的打法；它的步数能当参考解重放', () => {
    const lv = towerLevel();
    const a = play(lv, 'expert', 5);
    assert.ok(a.won);
    assert.equal(a.progress, 1);
    assert.deepEqual(play(lv, 'expert', 5).moves, a.moves);
    assert.deepEqual(play(lv, 'casual', 5).moves, play(lv, 'casual', 5).moves);
    // 派龙的列号和「自动喷到停」交替
    assert.ok(a.moves.every((m, i) => (i % 2 === 0 ? isDeploy(m) : m === MOVE_AUTO)));
    assert.deepEqual(replay(lv, a.moves), { ok: true, why: '' });
  });

  it('重放挑得出坏的参考解：少走几步没过关、过关以后还有步、有一步走不通', () => {
    const lv = towerLevel();
    const moves = play(lv, 'expert', 0).moves;
    assert.ok(replay(lv, moves.slice(0, -2)).why.includes('没过关'));
    assert.ok(replay(lv, moves.concat([0])).why.includes('局已结束'));
    assert.ok(replay(lv, [4]).why.includes('走不通'));
    assert.equal(replay(lv, []).ok, false);
  });

  it('规则入口：玩法 id 是 voxel；一局多长只看关卡、是个正数；存档块按玩法 id 开新的', () => {
    const lv = towerLevel();
    assert.equal(rules.id, 'voxel');
    assert.ok(Number.isInteger(rules.version) && rules.version >= 1);
    const run = rules.bot(lv, 'expert', 0);
    const sec = rules.paceSeconds(lv, run);
    assert.ok(Number.isFinite(sec) && sec > 0);
    assert.equal(rules.paceSeconds(lv, { won: true, moves: [], progress: 1 }), sec);
    // 方块多、龙多的关更久
    const small = parseLevel({ id: 3, size: [2, 2, 1], layers: [['01'], ['0.']], cols: 2, queue: [[0, 2], [1, 1]] }).level as VoxelLevel;
    assert.ok(rules.paceSeconds(small, run) < sec);
    assert.deepEqual(normalizeGameBlock(null, saveCodec), { id: 'voxel', v: saveCodec.version, data: { bestSteps: {} } });
    assert.deepEqual(normalizeGameBlock({ id: 'sort', v: 1, data: { x: 1 } }, saveCodec).data, { bestSteps: {} }, '别的玩法的存档块作废');
  });

  it('level-verify 的约定：参考解每一步都在「进行中」走、事件非空，走完是过关（三种打法赢了的都算）', () => {
    for (const lv of [towerLevel(), towerLevel({ cols: 3, cap: 20, bury: 0.6, bays: 3 })]) {
      let checked = 0;
      for (const skill of ['expert', 'casual', 'random'] as BotSkill[]) {
        const run = rules.bot(lv, skill, 1);
        if (!run.won) continue;
        const s = rules.newState(lv);
        run.moves.forEach((m, i) => {
          assert.equal(rules.status(s), 'playing', `${skill} 第 ${i + 1} 步之前`);
          assert.ok(rules.apply(s, m).length > 0, `${skill} 第 ${i + 1} 步（${m}）`);
        });
        assert.equal(rules.status(s), 'won', skill);
        assert.deepEqual(rules.result(s).won, true);
        checked++;
      }
      assert.ok(checked >= 1, '至少高手那一局赢了');
    }
  });

  it('不是乱点也能过：栖位只有 1 个、芯的龙埋在最前面时，高手全过，乱点的会卡住', () => {
    const lv = towerLevel({ cols: 3, cap: 20, bury: 1, bays: 1 });
    for (let seed = 0; seed < 6; seed++) assert.ok(play(lv, 'expert', seed).won, `高手种子 ${seed}`);
    let lost = 0;
    for (let seed = 0; seed < 24; seed++) {
      const run = play(lv, 'random', seed);
      if (run.won) continue;
      lost++;
      assert.ok(run.progress >= 0 && run.progress < 1);
      // 输的那一局照着走，最后停在「卡住」
      const s = newState(lv);
      for (const m of run.moves) apply(s, m);
      assert.equal(s.status, 'lost');
      assert.equal(result(s).reason, 'jam');
    }
    assert.ok(lost >= 6, `乱点 24 局只输了 ${lost} 局`);
  });
});
