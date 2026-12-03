// 体素射击解谜玩法的入口（玩法块，docs/gameplay-block.md）：实现 ui/gameHost.ts 的 GameplayModule。
// Boot 里一行 useGameplay(gameplay) 登记；外壳（局内页、结算、导入工具、体检、录屏）只认这个接口。
import { Node } from 'cc';
import type { GameplayModule } from '../../ui/gameHost';
import { at, box, img } from '../../ui/kit';
import { jiggle } from '../../ui/motion';
import * as fx from '../../ui/fx';
import { rules, saveCodec } from './rules/index';
import { MAX_BAYS, type VoxelLevel } from './rules/types';
import { VoxelField, unitImg } from './view/field';
import { backdrop } from './view/stage';
import { sceneHero, statueHero } from './view/hero';
import { hasFrame } from '../../ui/res';
import { App } from '../../services/app';

/** 首页主视觉（docs/11 第 5 节）：下一关的雕像在中间慢慢转；没给关卡号时退回几个单位排两排 */
function homeHero(parent: Node, w: number, h: number, level?: number): Node {
  // 首页主视觉用一张画好的场景图（tuning.json 的 homeArt，首页定稿 A 的浮岛 + 宝箱 + 两只小龙）；没写或图没进包就摆下一关的雕像
  const art = typeof App.config.tuning.homeArt === 'string' ? App.config.tuning.homeArt : '';
  if (art && hasFrame(art)) return sceneHero(parent, w, h, art);
  if (level !== undefined) return statueHero(parent, w, h, level, 1, 'duo');
  const root = box('hero', parent, w, h);
  const s = Math.min(w / 3.6, h / 2.6);
  const rows = [
    [0, 2, 1],
    [3, 5],
  ];
  const all: Node[] = [];
  rows.forEach((row, r) => {
    row.forEach((c, i) => {
      const n = unitImg(root, c, 12 + ((c * 7 + r * 5) % 30), s);
      at(n, (i - (row.length - 1) / 2) * s * 1.08, (r === 0 ? 0.42 : -0.5) * s);
      all.push(n);
      fx.popIn(n, 0.1 + r * 0.08 + i * 0.05, 0.4);
      fx.delay(n, 0.7, () => fx.bob(n, 4 + (i % 2) * 2, 2.6 + r * 0.3, i * 0.7 + r));
    });
  });
  let k = 0;
  const poke = (): void => {
    if (!root.isValid) return;
    jiggle(all[(k * 3 + 1) % all.length], 7);
    k++;
    fx.delay(root, 1.5 + (k % 3) * 0.5, poke);
  };
  fx.delay(root, 1.6, poke);
  return root;
}

/** 玩法说明的配图：Codex 画的四张说明插画（ui/game/tip_vox_*，1038×375 透明）；键不认识返回 null */
const TIP_ART: Record<string, string> = {
  TIP_VOX_DEPLOY: 'game/tip_vox_deploy',
  TIP_VOX_ROTATE: 'game/tip_vox_rotate',
  TIP_VOX_AMMO: 'game/tip_vox_ammo',
  TIP_VOX_MERGE: 'game/tip_vox_merge',
};
function tipArt(parent: Node, key: string): Node | null {
  const art = TIP_ART[key];
  if (!art) return null;
  const w = 540;
  return img(parent, art, w, Math.round((w * 375) / 1038), 'tip');
}

export const gameplay: GameplayModule = {
  rules: rules as unknown as GameplayModule['rules'],
  saveCodec,
  // 没有步数也没有倒计时：进度（打掉几成）画在场地里
  counter: 'none',
  // 道具（顺序 = 道具栏顺序，和 economy.json 的 skills.order 一致）：点名（后排的也能叫）、清色（一种颜色全清）、加一个栖位
  skills: [
    { id: 'pick', icon: 'icon/skill_pick' },
    { id: 'clear', icon: 'icon/skill_clear' },
    { id: 'bay', icon: 'icon/skill_bay' },
  ],
  createView: (host, level) => new VoxelField(host, level as VoxelLevel),
  // 连输易化（docs/01 2.4）：每档开局多一个栖位（开在两端上方的广告格，到 7 个为止）
  ease: (level, n) => {
    const lv = level as VoxelLevel;
    return { ...lv, bays: Math.min(MAX_BAYS, lv.bays + n) } as VoxelLevel;
  },
  goalsOf: () => [],
  backdrop: (parent, w, h, kind, art) => backdrop(parent, w, h, kind, undefined, art),
  homeHero,
  resultHero: (parent, w, h, level) => statueHero(parent, w, h, level, 0.96, true),
  tipArt,
  loseKey: () => 'UI_LOSE_JAM',
  reviveKey: () => 'REVIVE_JAM',
};
