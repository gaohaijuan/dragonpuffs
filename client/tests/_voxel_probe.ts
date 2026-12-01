import { rules } from '../assets/scripts/game/voxel/rules/index';
import { fromParams } from '../assets/scripts/game/voxel/rules/level';
import { replay } from '../assets/scripts/game/voxel/rules/bot';

// 6x7x6 的小塔：外面两种颜色、里面一个芯
function tower(): string[][] {
  const L: string[][] = [];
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
    L.push(rows);
  }
  return L;
}
const t0 = Date.now();
const { level, issues } = fromParams({ id: 1, size: [6, 7, 6], layers: tower(), cols: 2, cap: 40 }, 1);
console.log('issues', issues, 'queue', level?.queue.map((u) => `${u.color}:${u.ammo}`).join(' '), Date.now() - t0, 'ms');
if (level) {
  for (const skill of ['expert', 'casual', 'random'] as const) {
    let won = 0;
    const t = Date.now();
    let len = 0;
    for (let i = 0; i < 20; i++) {
      const r = rules.bot(level, skill, i);
      if (r.won) won++;
      len += r.moves.length;
      if (i === 0) console.log(skill, 'moves', r.moves.join(','), 'replay', replay(level, r.moves));
    }
    console.log(skill, 'won', won, '/20', 'avg moves', len / 20, (Date.now() - t) / 20, 'ms/game');
  }
  console.log('pace', rules.paceSeconds(level, { won: true, moves: [], progress: 1 }));
}
