// 未开放功能的锁页：功能名、大图、「第 N 关解锁」、解锁奖励预览（真实大奖内容，带数量）。
// 所有锁页共用这个版式（docs/09）：主页上没开放的入口点进来都是它。
import { Node } from 'cc';
import type { Reward } from '../core/config';
import * as Features from '../core/meta/features';
import { App } from '../services/app';
import * as fx from '../ui/fx';
import { tr } from '../ui/i18n';
import { at, box, fmt, img, plate, slice, text } from '../ui/kit';
import { PrizeItem } from '../ui/popups';
import { Screen } from '../ui/screen';
import { Page, pageHead } from '../ui/shell';
import { tierPreview } from './tasks';
import { pageBackdrop } from '../ui/stage';

const NAME: Record<string, string> = {
  album: 'UI_TAB_COLLECTION',
  tasks: 'TASK_TITLE',
  daily: 'H_FEAT_DAILY',
  wheel: 'H_FEAT_WHEEL',
  signin: 'H_FEAT_SIGNIN',
  levelSelect: 'H_FEAT_LEVELS',
  challenge: 'H_FEAT_CHALLENGE',
  endless: 'H_FEAT_ENDLESS',
  decor: 'H_FEAT_DECOR',
};
const ART: Record<string, string> = {
  album: 'icon/tab_collect',
  tasks: 'icon/tab_tasks',
  daily: 'icon/chest_daily',
  wheel: 'icon/entry_wheel',
  signin: 'a/icon_calendar_check',
  levelSelect: 'icon/entry_levels',
  challenge: 'icon/entry_challenge',
  endless: 'icon/entry_endless',
  decor: 'icon/entry_decor',
};

/** 功能的大图（锁页、主页解锁弹窗共用）；没有专门大图的用入口图标 */
export function featureArt(feature: string, fallback = 'icon/gift'): string {
  return ART[feature] ?? fallback;
}

/** 一份奖励换成预览格：金币、技能（每种 n 个 → ×技能数 × n）、无限生命 */
function rewardItems(r: Reward, mult = 1): PrizeItem[] {
  const out: PrizeItem[] = [];
  if (r.coins) out.push({ icon: 'icon/coin', amount: fmt(r.coins * mult) });
  const skills = (r.tools ?? 0) * App.config.eco.skills.order.length * mult + (r.skills ?? 0) * mult;
  // 道具格画本作第一个道具（底座原来写死排序玩法的「提示」图标）
  if (skills) out.push({ icon: `icon/skill_${App.config.eco.skills.order[0] ?? 'pick'}`, amount: `×${skills}` });
  if (r.unlimited) out.push({ icon: 'icon/heart_inf', amount: tr('PRIZE_HOURS', Math.round((r.unlimited * mult) / 3600)) });
  return out;
}

export function lockPrizes(feature: string): PrizeItem[] {
  const eco = App.config.eco;
  switch (feature) {
    case 'album':
      return [...rewardItems(eco.album.final), { icon: 'kit/fx_ring', amount: tr('H_PRIZE_FRAME') }];
    case 'tasks': {
      // 本周最后一档宝箱
      const week = eco.tasks?.weekTiers ?? [];
      return week.length ? tierPreview(week[week.length - 1]) : [];
    }
    case 'daily':
      return [...rewardItems(eco.dailyChallenge.reward), { icon: 'icon/card_back', amount: '×1' }];
    case 'wheel':
      return eco.wheel.prizes
        .filter((p) => p.id === 'coin2000' || p.id === 'card_legend' || p.kind === 'unlimited')
        .map((p) =>
          p.kind === 'coins'
            ? { icon: 'icon/coin', amount: String(p.amount) }
            : p.kind === 'unlimited'
              ? { icon: 'icon/heart_inf', amount: tr('UI_MINUTES', Math.round((p.amount ?? 0) / 60)) }
              : { icon: 'icon/card_back', amount: tr('UI_RARITY_LEGEND') },
        );
    case 'signin': {
      const coins = eco.signInDays.reduce((a, d) => a + (d.coins ?? 0) + (d.bigChest?.coins ?? 0), 0);
      return [{ icon: 'icon/coin', amount: fmt(coins) }, { icon: 'icon/chest_daily', amount: '×2' }];
    }
    default:
      return [];
  }
}

/** 画一张锁页 */
function lockView(parent: Node, feature: string): void {
  const eco = App.config.eco;
  pageBackdrop(parent, 'bg/home');
  const top = Screen.headTop;
  pageHead(parent, tr(NAME[feature] ?? feature));
  // 定稿：标题下面先是品牌 Logo，再是功能大图、等级牌、奖励板
  const logoW = 360;
  const logoH = logoW * (520 / 900);
  const logoY = top - 110 - logoH / 2;
  at(img(parent, App.config.theme.images.logo ?? 'bg/title', logoW, logoH, 'logo'), 0, logoY);
  const artY = logoY - logoH / 2 - 190;
  const rays = fx.rays(parent, 500);
  at(rays, 0, artY);
  const art = img(parent, featureArt(feature), 340, 340, 'art');
  at(art, 0, artY);
  fx.bob(art, 10, 2.4);
  const pill = slice(parent, 'kit/btn_blue', 400, 110, 'unlockAt');
  at(pill, 0, artY - 235);
  const lock = img(pill, 'icon/lock', 90, 90, 'lock');
  at(lock, -130, 6);
  text(pill, tr('H_UNLOCKS_AT', Features.unlockLevel(eco, feature)), 48).node.setPosition(40, 4, 0);
  const items = lockPrizes(feature);
  if (items.length) {
    const panelY = artY - 470;
    // 深紫果冻面板 + 紫色标题牌，每样奖励一张小卡、数量写在浅紫牌上（效果图 ui_page_feature_lock）
    const cw = 230;
    const pw = Math.max(420, items.length * (cw + 20) + 40);
    const panel = slice(parent, 'a/shop_card', pw, 280, 'prizes');
    at(panel, 0, panelY);
    const head = slice(parent, 'kit/title_plate', 340, 76, 'head');
    at(head, 0, panelY + 140);
    text(head, tr('LOCK_PREVIEW'), 34).node.setPosition(0, 4, 0);
    items.forEach((it, i) => {
      const card = slice(panel, 'a/shop_card', cw, 200, `prize${i}`);
      at(card, (i - (items.length - 1) / 2) * (cw + 20), -14);
      const ic = img(card, it.icon, 120, 120, 'icon');
      at(ic, 0, 26);
      const pill = plate(card, 'a/tab_inactive', cw - 30, 52, 'amount');
      at(pill, 0, -62);
      text(pill, it.amount, 32).node.setPosition(0, 3, 0);
      fx.popIn(card, 0.15 + i * 0.08, 0.25);
    });
  }
}

/** 主页入口没开放时进的锁页：左上返回 */
export class LockPage extends Page {
  private root!: Node;
  build(root: Node): void {
    this.root = root;
  }
  override show(arg?: unknown): void {
    this.root.destroyAllChildren();
    const feature = (arg as { feature: string }).feature;
    const holder = box('holder', this.root);
    lockView(holder, feature);
  }
}
