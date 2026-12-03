// 各页共用的弹窗：恭喜获得 / 十连、金币不足、离开确认、生命、设置 / 暂停、新收藏卡翻面、看广告。
// 版式见 docs/09。
import { Color, Font, Label, Node, Sprite, Vec3, tween, UITransform } from 'cc';
import type { CardResult, Prize } from '../core/meta/save';
import type { AdResult, AgeBand } from '../platform/platformBase';
import { AGE_BANDS } from '../platform/platformBase';
import * as Cards from '../core/meta/cards';
import * as Lives from '../core/meta/lives';
import * as Meta from '../core/meta/meta';
import * as Odds from '../core/meta/odds';
import * as Skills from '../core/meta/skills';
import * as Tasks from '../core/meta/tasks';
import { App } from '../services/app';
import * as Store from '../services/store';
import { buzz, applySettings, sfx } from '../services/audio';
import { adNow, now, today } from '../services/clock';
import * as fx from './fx';
import { LANGUAGE_NAMES, language, setLanguage, tr } from './i18n';
import type { Btn } from './kit';
import { at, box, button, COLOR, DARK_INK, fit, fmt, hex, img, INK, keyButton, onTap, opacity, plate, setImg, setInk, slice, text, textWidth, twoLines } from './kit';

/** 语言选择里没选中那一段的字色 */
const SEG_DIM = hex('#A07A55');
import { openPopup, Popup } from './popup';
import { fontFor, loadFrames, uiFont, useFont } from './res';
import { Screen } from './screen';
import { ui } from './shell';
import * as TestMode from '../devtools/testMode';

// ---------------------------------------------------------------- 看广告

/**
 * 这里该不该出看广告的入口（这一版有广告、现在也拉到了）。顺手记一笔 ad_offer（placement、available 1 / 0）：
 * 拉不到广告时入口不出现（docs/01），不记就看不出玩家有多少次本来可以看却没给（docs/05 第 7 节）
 */
export function offerAd(placement: string): boolean {
  if (!App.platform.hasCapability('ads')) return false;
  const on = App.platform.adsAvailable();
  // 要做 GA 维度的参数发字符串（08 第 5b 节）
  App.platform.track('ad_offer', { placement, available: on ? '1' : '0' });
  return on;
}

/**
 * 激励视频的奖励真的发到存档里了（统计 reward_granted，source=ad，docs/05 第 7 节）：调用方发完奖励、存了档再调。
 * 「看完」记在 watchAd 的 rewarded_ad_complete，两条分开：看完了但奖励没发（比如生命已经自然回满）就只有前一条
 */
export function rewardGranted(placement: string): void {
  App.platform.track('reward_granted', { placement, source: 'ad' });
}

/** 看激励视频。看完返回 true；没看完、不可用返回 false（不可用时提示，docs/01） */
export async function watchAd(placement: string): Promise<boolean> {
  if (!App.platform.adsAvailable()) {
    ui.toast(tr('UI_AD_UNAVAILABLE'));
    return false;
  }
  ui.busy(true);
  let r: AdResult = 'unavailable';
  try {
    r = await App.platform.showRewarded(placement);
  } catch (e) {
    // 广告接口抛错：按不可用，遮罩一定要撤（不然复活、翻倍等入口一直被挡着）
    console.warn('激励视频出错', e);
  } finally {
    ui.busy(false);
  }
  // 激励广告本身的结果（工作室统一事件名，08 第 5 节）：看完 rewarded_ad_complete、中途关掉 rewarded_ad_skipped；没拉到不记（ad_offer 的 available 看得出）
  if (r === 'done') App.platform.track('rewarded_ad_complete', { placement });
  else if (r === 'skipped') App.platform.track('rewarded_ad_skipped', { placement });
  if (r === 'done') {
    Meta.markRewarded(App.save.data, adNow());
    Tasks.add(App.save.data, App.config.eco, today(), 'ad');
    return true;
  }
  if (r === 'unavailable') ui.toast(tr('UI_AD_UNAVAILABLE'));
  return false;
}

// ---------------------------------------------------------------- 奖品

export interface PrizeItem {
  icon: string;
  amount: string;
  /** 单个开奖时写在数量前面（金币 ×100） */
  name?: string;
  /** 收藏卡：稀有度框 */
  rarity?: string;
}

/** 卡名走多语言（cards.json 里的 name 只是中文备注）：文案键 CARD_<id> */
export function cardName(id: string): string {
  return tr(`CARD_${id.toUpperCase()}`);
}

export function skillName(id: string): string {
  return tr(`H_SKILL_${id.toUpperCase()}`);
}

/** 道具的大果冻键图（界面 A：a/power_<id>，蓝紫绿底座已经叠好；补购、礼包、加栖位弹窗用） */
export function skillKey(id: string): string {
  return `a/power_${id}`;
}

export function skillIcon(id: string): string {
  return `icon/skill_${id}`;
}

export function prizeItems(prizes: Prize[]): PrizeItem[] {
  const out: PrizeItem[] = [];
  for (const p of prizes) {
    if (p.kind === 'coin') out.push({ icon: 'icon/coin', amount: String(p.amount), name: tr('PRIZE_COINS') });
    else if (p.kind === 'skill') {
      // 没写是哪个道具的（旧存档里的奖品）：按道具表的第一个画
      const id = p.skill ?? Skills.ids(App.config.eco)[0] ?? '';
      out.push({ icon: skillIcon(id), amount: `×${p.amount ?? 1}`, name: skillName(id) });
    }
    else if (p.kind === 'inf_life') out.push({ icon: 'icon/heart_inf', amount: tr('UI_MINUTES', p.amount ?? 0) });
    else if (p.kind === 'frame') out.push({ icon: 'kit/fx_ring', amount: tr('H_PRIZE_FRAME') });
    else if (p.kind === 'card' && p.card_id) out.push({ icon: `card/${p.card_id}`, amount: tr(`UI_RARITY_${(p.rarity ?? 'common').toUpperCase()}`), rarity: p.rarity, name: cardName(p.card_id) });
  }
  return out;
}

export function cardItem(c: CardResult): PrizeItem {
  return { icon: `card/${c.id}`, amount: tr(`UI_RARITY_${c.rarity.toUpperCase()}`), rarity: c.rarity, name: cardName(c.id) };
}

/**
 * 收藏卡的小卡框（Codex 画的，tools/art/cards_icons.py 切出来）：只有一个大窗口，没有名字白条
 * （奖品里的卡下面那条空白条不要）。aspect = 高 / 宽；win = 窗口的 左、上、右、下（占卡宽高的比例）。
 * 越稀有框越华丽、顶上的装饰越高，所以各张的高不一样
 */
const CARD_FRAME: Record<string, { aspect: number; win: [number, number, number, number] }> = {
  common: { aspect: 495 / 360, win: [0.069, 0.085, 0.928, 0.919] },
  uncommon: { aspect: 531 / 360, win: [0.075, 0.164, 0.922, 0.925] },
  rare: { aspect: 508 / 360, win: [0.083, 0.114, 0.919, 0.919] },
  epic: { aspect: 559 / 360, win: [0.083, 0.199, 0.917, 0.928] },
  legend: { aspect: 557 / 360, win: [0.078, 0.235, 0.919, 0.88] },
};

/**
 * 一张小卡：卡框 + 窗口里的卡面图。返回卡的节点，原点在卡的**下沿中点**，
 * 这样不同稀有度的卡排成一排时底边对齐（上面的装饰高低不同）
 */
export function miniCard(parent: Node, id: string, rarity: string, w: number, name = 'card'): Node {
  const f = CARD_FRAME[rarity] ?? CARD_FRAME.common;
  const h = w * f.aspect;
  const n = box(name, parent, w, h);
  const frame = img(n, `skin/j_card_${rarity in CARD_FRAME ? rarity : 'common'}`, w, h, 'frame');
  at(frame, 0, h / 2);
  const [l, t, r, b] = f.win;
  const size = Math.min(w * (r - l), h * (b - t)) * 0.86;
  const art = img(n, `card/${id}`, size, size, 'art');
  at(art, w * ((l + r) / 2 - 0.5), h * (1 - (t + b) / 2));
  return n;
}

/** 普通卡的高 / 宽（排版按它留高度，更华丽的卡顶上的装饰可以略高出一点） */
export const CARD_ASPECT = 495 / 360;

/**
 * 一个奖品格：图标 + 数量。收藏卡是一张 Codex 画的小卡（稀有度框，窗口里是生物，没有名字白条），
 * 稀有度写在卡下面、不压在卡上
 */
export function prizeCell(parent: Node, it: PrizeItem, s = 110): Node {
  if (it.rarity) {
    const fw = s * 0.82;
    const fh = fw * CARD_ASPECT;
    const fs = Math.max(22, Math.round(s * 0.2));
    const n = box('prize', parent, s, fh + fs + 10);
    const bottom = -(fh + fs + 10) / 2 + fs + 10;
    const cid = it.icon.startsWith('card/') ? it.icon.slice(5) : '';
    const card = miniCard(n, cid, it.rarity, fw);
    at(card, 0, bottom);
    const l = text(n, it.amount, fs);
    at(l.node, 0, bottom - 6 - fs / 2);
    return n;
  }
  const n = box('prize', parent, s, s + 40);
  const icon = img(n, it.icon, s * 0.86, s * 0.86, 'icon');
  at(icon, 0, 16);
  const l = text(n, it.amount, Math.max(28, Math.round(s * 0.28)));
  at(l.node, 0, -s / 2 - 8);
  return n;
}

/** 恭喜获得（一个奖品大图）或一组奖品（十连、宝箱）。extra：签到等场景多一个看广告翻倍按钮 */
export function rewardPopup(
  items: PrizeItem[],
  o: { title?: string; onClose?: () => void; double?: { label: string; onTap: () => void } } = {},
): Popup {
  // 定稿 ui_page_reward：金币（第一样是金币时）单独一层、大图居中，其余奖品排在下一层；绿色「领取」在上、看广告翻倍是下面小一号的黄键
  const lead = items.length > 1 && items[0].icon === 'icon/coin' && !items[0].rarity ? items[0] : null;
  const rest = lead ? items.slice(1) : items;
  const many = rest.length > 1 || lead !== null;
  const cols = rest.length <= 4 ? Math.max(1, rest.length) : 5;
  const rows = Math.ceil(rest.length / cols);
  const leadH = lead ? 200 : 0;
  const dbl = o.double ? 104 : 0;
  const h = many ? 64 + leadH + rows * 196 + 32 + 110 + 32 + dbl : 480 + dbl;
  const p = openPopup({ w: 640, h, title: o.title ?? tr('H_CONGRATS'), noClose: true, onClose: o.onClose });
  if (!many && items[0]) {
    const iy = h / 2 - 32 - 110;
    const glow = fx.rays(p.body, 360);
    at(glow, 0, iy);
    const it = items[0];
    const icon = it.rarity ? prizeCell(p.body, it, 220) : img(p.body, it.icon, 220, 220, 'icon');
    at(icon, 0, iy);
    fx.popIn(icon, 0.15, 0.35);
    fx.sparkle(p.body, 0, iy, 10, 160, COLOR.yellow);
    if (!it.rarity) {
      const l = text(p.body, it.name ? `${it.name} ${it.amount.startsWith('×') ? it.amount : `×${it.amount}`}` : it.amount, 44);
      at(l.node, 0, iy - 146);
    }
  } else {
    let top = h / 2 - 32;
    if (lead) {
      const ly = top - 86;
      at(fx.rays(p.body, 300), 0, ly);
      const icon = img(p.body, lead.icon, 150, 150, 'lead');
      at(icon, 0, ly + 12);
      fx.popIn(icon, 0.1, 0.3);
      fx.sparkle(p.body, 0, ly, 8, 130, COLOR.yellow);
      at(text(p.body, lead.amount, 46).node, 0, ly - 82);
      top -= leadH;
    }
    const cw = cols >= 5 ? 116 : 150;
    rest.forEach((it, i) => {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const inRow = Math.min(cols, rest.length - r * cols);
      const cell = prizeCell(p.body, it, cols >= 5 ? 104 : 128);
      at(cell, (c - (inRow - 1) / 2) * cw, top - 88 - r * 196);
      fx.popIn(cell, 0.15 + i * 0.07, 0.25);
    });
  }
  let y = -h / 2 + 32 + 55 + dbl;
  const take = button(p.body, { color: 'green', w: 440, h: 110, label: tr('UI_CLAIM'), fontSize: 48, onTap: () => p.close() });
  at(take.node, 0, y);
  if (o.double) {
    const d = o.double;
    const db = button(p.body, { color: 'yellow', w: 340, h: 84, label: d.label, icon: 'kit/ic_video', fontSize: 34, onTap: () => (p.close(), d.onTap()) });
    at(db.node, 0, y - 104);
  }
  sfx('chest');
  return p;
}

// ---------------------------------------------------------------- 金币不足

/** 还差多少金币；主按钮「看广告领 N 金币」，次数用完或广告不可用时只给一行提示（docs/01） */
export function needCoins(short: number, after?: () => void): void {
  const eco = App.config.eco;
  // 金币包在卖：就地买最便宜的够用的那档（没有够用的就最大那档），不跳商城（局内复活时跳走会丢这一局）
  const packs = Store.visible('coins').sort((a, b) => (a.coins ?? 0) - (b.coins ?? 0));
  const pack = packs.find((o) => (o.coins ?? 0) >= short) ?? packs[packs.length - 1];
  const left = Meta.freeCoinLeft(App.save.data, eco, today());
  const adOn = left > 0 && offerAd('rv_free_coin');
  // 两个按钮都有：弹窗加高 120，内容整体上移 50
  const both = adOn && pack !== undefined;
  const dy = both ? 50 : 0;
  const p = openPopup({ w: 600, h: both ? 640 : 520, title: tr('H_NEED_COINS'), mascot: null });
  const coins = img(p.body, 'icon/coin', 210, 210, 'coins');
  at(coins, 0, 96 + dy);
  fx.rays(p.body, 380).setSiblingIndex(0);
  const l = text(p.body, tr('H_NEED_COINS_LINE', short), 40);
  at(l.node, 0, -40 + dy);
  if (pack) {
    const buy = button(p.body, {
      color: 'green',
      w: 480,
      h: 100,
      icon: 'icon/coin',
      label: `+${pack.coins ?? 0}  ${Store.priceOf(pack)}`,
      fontSize: 36,
      onTap: async () => {
        ui.busy(true);
        let r: Store.BuyOutcome;
        try {
          r = await Store.buy(pack, 'need_coins');
        } finally {
          ui.busy(false);
        }
        if (r.status === 'ok') {
          sfx('coins');
          ui.toast(tr('IAP_THANKS'));
          p.close();
          ui.refresh();
          after?.();
        } else if (r.status === 'cancel') ui.toast(tr('IAP_CANCELLED'));
        else if (r.status === 'pending') ui.toast(tr('IAP_PENDING'));
        else if (r.status === 'error') ui.toast(tr('IAP_FAILED'));
      },
    });
    at(buy.node, 0, both ? -230 : -160);
  }
  if (adOn) {
    const b = button(p.body, {
      color: 'yellow',
      w: 480,
      h: 100,
      icon: 'kit/ic_video',
      label: tr('H_WATCH_COINS', eco.freeCoin.amount),
      fontSize: 36,
      onTap: async () => {
        if (!(await watchAd('rv_free_coin'))) return;
        if (Meta.takeFreeCoin(App.save.data, eco, today())) rewardGranted('rv_free_coin');
        App.save.write();
        p.close();
        sfx('coins');
        ui.refresh();
        after?.();
      },
    });
    at(b.node, 0, -160 + dy);
  } else if (!pack) {
    const t = text(p.body, tr('UI_NO_COINS'), 32);
    at(t.node, 0, -160);
  }
}

/** 花金币前先问够不够：够返回 true（不扣，扣钱由调用方或 core 的 buy 做一次）；不够弹「金币不足」 */
export function spend(cost: number): boolean {
  const s = App.save.data;
  if (s.coins >= cost) return true;
  needCoins(cost - s.coins);
  return false;
}

// ---------------------------------------------------------------- 离开确认

export function confirmLeave(onLeave: () => void): void {
  // 版位照定稿 ui_page_leave（复测 1.3.7：绿键、蓝键中心约 59%、69%）
  const p = openPopup({ w: 600, h: 620, title: tr('H_LEAVE_TITLE') });
  // 大红心 −1 压在浅紫牌上（效果图 ui_page_leave）
  const card = plate(p.body, 'a/tab_inactive', 460, 150, 'cost');
  at(card, 0, 160);
  const heart = img(card, 'icon/heart', 130, 130, 'heart');
  at(heart, -70, 4);
  const minus = text(card, '-1', 84, { color: hex('#E8473A'), outline: COLOR.white, outlineWidth: 5 });
  at(minus.node, 80, 4);
  fx.breathe(heart, 0.05, 1.1);
  const line = text(p.body, tr('H_LEAVE_LINE'), 32);
  at(line.node, 0, 30);
  const keep = button(p.body, { color: 'green', w: 480, h: 112, label: tr('H_KEEP_PLAYING'), fontSize: 44, onTap: () => p.close() });
  at(keep.node, 0, -106);
  const leave = button(p.body, { color: 'blue', w: 400, h: 92, label: tr('H_LEAVE'), fontSize: 38, onTap: () => (p.close(), onLeave()) });
  at(leave.node, 0, -238);
}

// ---------------------------------------------------------------- 年龄题

/**
 * 年龄题（docs/06 第 4 节；工作室规则 2026-11-29）：第一次可能出广告之前问一次——第一关通关、结算页出现之前（Flow.win），老存档进主页时兜底。
 * 只分三档（12 岁及以下 / 13–17 / 18 及以上），三个按钮一样大、一样颜色，没有默认项，不能跳过、不能关；只问一次，设置里不放修改入口。
 * 中性问法：不暗示选大一点有奖励。答案交给平台层（存本机，原生按年龄决定广告待遇和统计）
 */
export function agePopup(onDone: () => void): void {
  const n = AGE_BANDS.length;
  const h = 700 - (5 - n) * 104;
  const p = openPopup({ w: 600, h, title: tr('AGE_TITLE'), noClose: true });
  // 说明最多两行、在框里换行（英文一行放不下；字号不缩，docs/10 第 8 节）
  const line = text(p.body, tr('AGE_LINE'), 28, { width: 520 });
  at(line.node, 0, h / 2 - 88);
  const labels: Record<AgeBand, string> = { u12: 'AGE_U12', '13_17': 'AGE_13_17', '18': 'AGE_18' };
  AGE_BANDS.forEach((band, i) => {
    const b = button(p.body, {
      color: 'green',
      w: 440,
      h: 88,
      label: tr(labels[band]),
      fontSize: 34,
      onTap: () => {
        App.platform.setAge(band);
        p.close();
        onDone();
      },
    });
    at(b.node, 0, h / 2 - 180 - i * 104);
  });
}

// ---------------------------------------------------------------- 生命

const mmss = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

/**
 * 生命弹窗：五颗心、一行恢复倒计时，下面四个一样大的按钮排成两行——看广告 +1、分享 +1、金币买 1 条、金币补满。
 * 按钮上只写结果（+1、补满）和代价（剩几次、多少金币），不写长句
 */
export function livesPopup(onChange?: () => void): void {
  const eco = App.config.eco;
  const s = App.save.data;
  const day = today();
  const adLeft = Lives.adLeft(s, eco, day);
  const adOn = adLeft > 0 && offerAd('rv_life');
  // 按钮两个一行：有看广告那个是三个、两行；没有（第一版不接广告）只有一行，弹窗跟着矮一截（底下空太多）
  const rows = adOn ? 2 : 1;
  const ROW_H = 112;
  const ROW_G = 16;
  const popH = 470 + (rows - 1) * (ROW_H + ROW_G);
  const top = popH / 2;
  const p = openPopup({ w: 620, h: popH, title: tr('H_LIVES_TITLE') });
  // 一颗大红心写着现有几条（效果图 ui_page_lives），无限生命换成带无限号的心
  const heart = img(p.body, 'icon/heart', 200, 200, 'heart');
  at(heart, 0, top - 122);
  fx.breathe(heart, 0.04, 1.4);
  const countL = text(heart, '', 78, { outline: hex('#8a0d1e'), outlineWidth: 6 });
  at(countL.node, 0, 8);
  const pill = box('timer', p.body, 480, 56);
  at(pill, 0, top - 254);
  const tIcon = img(pill, 'kit/ic_timer', 44, 44, 'icon');
  const tLabel = text(pill, '', 34);
  // 补满的价钱随缺几条变（Lives.refillPrice）：回了一条命、买了一条，键上的数跟着改
  let refillBtn: Btn | null = null;
  let refillShown = -1;
  const refillPrice = () => Lives.refillPrice(s, eco, now());
  const refresh = () => {
    const t = now();
    const price = refillPrice();
    if (refillBtn && price > 0 && price !== refillShown) {
      refillShown = price;
      const row = refillBtn.node.getChildByName('row');
      row?.getChildByName('l1')?.destroy();
      row?.getChildByName('l2')?.destroy();
      twoLines(refillBtn, tr('H_REFILL'), fmt(price), 'icon/coin');
    }
    const n = Lives.count(s, eco, t);
    const inf = Lives.isUnlimited(s, t);
    setImg(heart, inf ? 'icon/heart_inf' : 'icon/heart', 200, 200);
    countL.node.active = !inf;
    countL.string = String(n);
    const full = !inf && n >= eco.lives.max;
    tLabel.string = inf ? tr('H_INF_LEFT', mmss(Lives.unlimitedLeft(s, t))) : full ? tr('H_LIVES_FULL') : tr('H_NEXT_LIFE', mmss(Lives.secondsToNext(s, eco, t)));
    fit(tLabel, 480 - 70, 34, 22);
    // 图标 + 字一起居中；满了就只有字
    tIcon.active = !full;
    const w = textWidth(tLabel);
    at(tIcon, -w / 2 - 6, 0);
    at(tLabel.node, full ? 0 : 22, 0);
  };
  refresh();
  tween(p.body)
    .repeatForever(tween(p.body).delay(1).call(refresh))
    .start();
  const changed = () => {
    App.save.write();
    sfx('coin');
    refresh();
    ui.refresh();
    onChange?.();
  };
  const isFull = () => Lives.count(s, eco, now()) >= eco.lives.max;
  // [颜色, 主文字, 主文字前的图标, 小字, 小字前的图标, 能不能点, 点了做什么]
  type Opt = { color: 'yellow' | 'mint'; main: string; mainIcon: string | null; sub: string; subIcon: string | null; on: boolean; tap: () => void; refill?: boolean };
  const opts: Opt[] = [];
  if (adOn) {
    opts.push({
      color: 'yellow',
      main: '+1',
      mainIcon: 'kit/ic_video',
      sub: tr('ADS_LEFT', adLeft),
      subIcon: null,
      on: true,
      tap: async () => {
        if (isFull()) return ui.toast(tr('H_LIVES_FULL'));
        if (!(await watchAd('rv_life'))) return;
        // 看广告的这会儿自然回满了：不加也不扣次数，如实说已满
        if (!Lives.claimAd(s, eco, today(), now())) {
          refresh();
          return ui.toast(tr('H_LIVES_FULL'));
        }
        rewardGranted('rv_life');
        changed();
      },
    });
  }
  // 金币买：薄荷键（效果图 ui_page_lives 的「补满」；看广告是黄色主键）
  opts.push({
    color: 'mint',
    main: '+1',
    mainIcon: 'icon/heart',
    sub: fmt(eco.lives.buyOneCoins),
    subIcon: 'icon/coin',
    on: true,
    tap: () => {
      if (isFull()) return ui.toast(tr('H_LIVES_FULL'));
      if (!spend(eco.lives.buyOneCoins)) return;
      Lives.buyOne(s, eco, now());
      changed();
    },
  });
  opts.push({
    color: 'mint',
    main: tr('H_REFILL'),
    mainIcon: null,
    sub: fmt(refillPrice() || eco.lives.refillCoins),
    subIcon: 'icon/coin',
    on: true,
    refill: true,
    tap: () => {
      if (isFull()) return ui.toast(tr('H_LIVES_FULL'));
      if (!spend(refillPrice())) return;
      Lives.buyRefill(s, eco, now());
      changed();
    },
  });
  // 两个一行；只有三个时第一个占一整行
  const W = 270;
  const H = ROW_H;
  const G = ROW_G;
  let y = top - 360;
  let i = 0;
  while (i < opts.length) {
    const wide = (opts.length - i) % 2 === 1;
    const row = wide ? [opts[i]] : [opts[i], opts[i + 1]];
    row.forEach((o, k) => {
      const b = button(p.body, { color: o.color, w: wide ? W * 2 + G : W, h: H, onTap: () => void o.tap() });
      at(b.node, wide ? 0 : (k - 0.5) * (W + G), y);
      twoLines(b, o.main, o.sub, o.subIcon, o.mainIcon);
      b.setEnabled(o.on);
      if (o.refill) {
        refillBtn = b;
        refillShown = refillPrice();
      }
    });
    i += row.length;
    y -= H + G;
  }
}

// ---------------------------------------------------------------- 道具礼包（docs/01）

/** 第一次过了礼包关：每种道具各送几个，并告诉玩家从下一关起道具要用库存或金币了。关掉后接着 onDone */
export function giftPopup(ids: string[], count: number, onDone: () => void, titleKey = 'GIFT_TITLE', lineKey = 'GIFT_LINE'): void {
  const p = openPopup({ w: 620, h: 470, title: tr(titleKey), onClose: onDone });
  // 三枚道具果冻键 + 下面浅紫数量牌（效果图 ui_page_booster_pack）
  ids.forEach((id, i) => {
    const x = (i - (ids.length - 1) / 2) * 180;
    const icon = img(p.body, skillKey(id), 164, 164, 'icon');
    at(icon, x, 124);
    fx.popIn(icon, 0.1 + i * 0.08, 0.3);
    const pill = plate(p.body, 'a/tab_inactive', 112, 54, 'count');
    at(pill, x, 22);
    at(text(pill, `×${count}`, 30).node, 0, 3);
  });
  const line = text(p.body, tr(lineKey), 30, { width: 540 });
  at(line.node, 0, -50);
  const ok = button(p.body, { color: 'green', w: 400, h: 108, label: tr('GOT_IT'), fontSize: 46, onTap: () => p.close() });
  at(ok.node, 0, -150);
  sfx('coin');
}

// ---------------------------------------------------------------- 设置 / 暂停

/** 主页打开 = 设置：三个开关 + 语言；局内打开 = 暂停：三个开关 +「回主页」「重试」（docs/09） */
/** 两段切换键上的短名字（「简体中文」放不下） */
const SEG_NAME: Record<string, string> = { zh_CN: '中文', en: 'English' };

/** 换语言的选择序号：字体要等读（首次读韩文字体要几秒），读的时候又选了别的语言，先选的那次晚到的回执不能覆盖后选的 */
let switchSeq = 0;

/** 换语言：先读好这种语言的字体，再换文案（换文案会重画整个界面、关掉弹窗），记进存档。只有最后一次选择会生效 */
export async function switchLanguage(lang: string): Promise<void> {
  const seq = ++switchSeq;
  if (lang === language()) return;
  let f: Font | null = null;
  try {
    f = await fontFor(lang);
  } catch (e) {
    console.warn('字体读不出来', e);
  }
  // 读字体的时候又选了别的语言（包括选回当前这个）：这次作废，字体、语言、存档、界面都不动
  if (seq !== switchSeq) return;
  if (f) useFont(f);
  App.save.data.settings.lang = lang;
  App.save.write();
  // 加载页在读存档之前就要用（Boot 的 bootLanguage）
  App.platform.saveData('lang', lang);
  setLanguage(lang);
}

/** 语言列表：两列，每种语言用它自己的文字写，当前的那个是绿色 */
export function languagePopup(): void {
  const langs = App.platform.languages;
  const rows = Math.ceil(langs.length / 2);
  const bw = 262;
  const bh = 84;
  const gap = 16;
  // 上留 76（标题牌压着弹窗上沿那一截）、下留 48
  const h = rows * (bh + gap) - gap + 76 + 48;
  const p = openPopup({ w: 620, h, title: tr('H_LANGUAGE') });
  langs.forEach((c, i) => {
    const col = i % 2;
    const r = Math.floor(i / 2);
    const b = button(p.body, {
      color: c === language() ? 'green' : 'blue',
      w: bw,
      h: bh,
      label: LANGUAGE_NAMES[c] ?? c,
      fontSize: 32,
      onTap: () => {
        p.close();
        void switchLanguage(c);
      },
    });
    // 自称用那种语言自己的字体写：游戏字体没有韩文，韩文字体没有简体字和西里尔字母，各用各的
    void fontFor(c)
      .then((f) => {
        const lb = b.label;
        if (f !== uiFont() && lb?.node.isValid) lb.font = f;
      })
      .catch(() => undefined);
    at(b.node, (col - 0.5) * (bw + gap), h / 2 - 76 - r * (bh + gap) - bh / 2);
  });
}

export function settingsPopup(mode: 'home' | 'pause', o: { onHome?: () => void; onRetry?: () => void; onClose?: () => void } = {}): void {
  const s = App.save.data;
  // 测试用的按钮（广告测试、难度调试）只在测试模式里出（devtools/testMode.ts：设置标题 10 秒内连点 10 下）
  const test = mode === 'home' && TestMode.isOn();
  const adTest = test && App.platform.hasCapability('ad_test');
  const legal = hasLegal();
  const extra = 112 + (adTest ? 112 : 0) + (legal ? 112 : 0) + (App.version ? 44 : 0);
  const h = mode === 'pause' ? 528 : 512 + extra;
  const p = openPopup({ w: 620, h, title: tr(mode === 'pause' ? 'PAUSE_TITLE' : 'UI_SETTINGS'), onClose: o.onClose });
  // 测试构建支持在设置标题上连点 10 下开关测试模式。
  const titleBar = mode === 'home' && TestMode.isAvailable() ? p.body.getChildByName('title') : null;
  if (titleBar) {
    onTap(
      titleBar,
      () => {
        if (!TestMode.tap(Date.now())) return;
        // 开着再连点 10 下就关上；不出任何字，别人看不出有这回事
        TestMode.set(!TestMode.isOn());
        p.close();
        settingsPopup(mode, o);
      },
      { press: 0, sound: null },
    );
  }
  const rows: [string, string, keyof typeof s.settings][] = [
    ['kit/ic_music', 'H_MUSIC', 'music'],
    ['kit/ic_sound', 'H_SOUND', 'sound'],
    ['kit/ic_vibrate', 'H_VIBRATION', 'vibrate'],
  ];
  let y = h / 2 - 32 - 48;
  for (const [icon, key, field] of rows) {
    // 紫色果冻行 + 彩色图标 + 果冻开关（效果图 ui_page_settings / pause）
    const row = plate(p.body, 'a/tab_active', 556, 96, 'row');
    at(row, 0, y);
    const ic = img(row, icon, 60, 60, 'icon');
    at(ic, -556 / 2 + 58, 2);
    const l = text(row, tr(key), 34, { align: 'left' });
    at(l.node, -556 / 2 + 104, 4);
    const tg = img(row, s.settings[field] ? 'skin/f_toggle_on' : 'skin/f_toggle_off', 120, 69, 'toggle');
    at(tg, 196, 2);
    onTap(
      row,
      () => {
        (s.settings as unknown as Record<string, boolean>)[field] = !s.settings[field];
        const on = s.settings[field];
        setImg(tg, on ? 'skin/f_toggle_on' : 'skin/f_toggle_off', 120, 69);
        // 开 = 两个音往上，关 = 两个音往下；开关把手顿一下；打开震动时震一下让人知道是什么手感
        sfx(on ? 'toggleOn' : 'toggleOff');
        fx.squash(tg, 0.88);
        if (field === 'vibrate' && on) buzz('medium');
        App.save.write();
        applySettings();
      },
      { sound: null },
    );
    y -= 96 + 16;
  }
  if (mode === 'home') {
    // 语言：薄荷果冻行（效果图 ui_page_settings）
    const row = plate(p.body, 'a/btn_mint', 556, 96, 'lang');
    at(row, 0, y);
    const ic = img(row, 'kit/ic_globe', 58, 58, 'icon');
    at(ic, -556 / 2 + 58, 4);
    const l = text(row, tr('H_LANGUAGE'), 34, { align: 'left' });
    at(l.node, -556 / 2 + 104, 6);
    const langs = App.platform.languages;
    if (langs.length === 2) {
      // 只有两种语言（微信：简体、英文）：一个两段的切换键
      const seg = slice(row, 'kit/seg_bg', 256, 64, 'seg');
      at(seg, 556 / 2 - 16 - 128, 0);
      const on = slice(seg, 'kit/seg_on', 128, 64, 'on');
      const names = langs.map((c, i) => {
        const t = text(seg, SEG_NAME[c] ?? LANGUAGE_NAMES[c] ?? c, 26);
        at(t.node, i === 0 ? -64 : 64, 2);
        return t;
      });
      const place = () => {
        const first = language() === langs[0];
        at(on, first ? -64 : 64, 0);
        // 深色凹槽里，选中的一段是蓝色果冻；没选中的字淡一点
        names[0].color = first ? COLOR.white : SEG_DIM;
        names[1].color = first ? SEG_DIM : COLOR.white;
      };
      place();
      onTap(seg, () => void switchLanguage(language() === langs[0] ? langs[1] : langs[0]));
    } else {
      // 语言多（App）：右边写当前语言，点了弹语言列表
      const cur = text(row, `${LANGUAGE_NAMES[language()] ?? language()}  ›`, 30, { align: 'right' });
      at(cur.node, 556 / 2 - 36, 6);
      onTap(row, () => languagePopup());
    }
    y -= 96 + 16;
    // 玩法说明 + 给个好评（有商店页的端才有，没有时玩法说明占整行）
    const rate = App.platform.hasCapability('rate');
    // 次一级的入口用蓝键（一屏只有一个绿色主键，docs/09；效果图的隐私、条款也是蓝键）
    const help = button(p.body, { color: 'blue', w: rate ? 270 : 556, h: 88, label: tr('UI_HELP'), fontSize: 32, onTap: () => helpPopup() });
    at(help.node, rate ? -143 : 0, y - 8);
    if (rate) {
      const r = button(p.body, { color: 'blue', w: 270, h: 88, label: tr('UI_RATE'), fontSize: 32, onTap: () => App.platform.openRating() });
      at(r.node, 143, y - 8);
    }
    y -= 112;
    // 隐私与条款：隐私政策、用户协议、广告的隐私选项、数据统计开关、联系方式收在一个弹窗里（privacyPopup；工作室基线第 25、27、33 条）
    if (legal) {
      const b = button(p.body, { color: 'blue', w: 556, h: 88, label: tr('UI_PRIVACY_LEGAL'), icon: 'kit/ic_privacy', iconSize: 52, fontSize: 32, onTap: () => privacyPopup() });
      at(b.node, 0, y - 8);
      y -= 112;
    }
    if (adTest) {
      const b = button(p.body, { color: 'blue', w: 556, h: 88, label: tr('UI_AD_TEST'), fontSize: 32, onTap: () => (p.close(), ui.go('adtest')) });
      at(b.node, 0, y - 8);
      y -= 112;
    }
    // 难度调试页（测试模式才有，devtools/；挑题、看路线、机器人代打、作弊键；调试用，字直接写）
    // 版本号（效果图 ui_page_settings 底下一行小字；反馈问题时报给客服）
    if (App.version) at(text(p.body, `${tr('UI_VERSION')} ${App.version}`, 24).node, 0, -h / 2 + 34);
  } else {
    const home = button(p.body, { color: 'blue', w: 270, h: 112, label: tr('H_TO_HOME'), fontSize: 40, onTap: () => (p.close(), o.onHome?.()) });
    at(home.node, -143, y - 24);
    const retry = button(p.body, { color: 'green', w: 270, h: 112, label: tr('H_RETRY'), fontSize: 40, onTap: () => (p.close(), o.onRetry?.()) });
    at(retry.node, 143, y - 24);
  }
}

// ---------------------------------------------------------------- 隐私与条款

/** 设置里要不要「隐私与条款」按钮：有隐私政策、用户协议、隐私选项、统计开关里的任何一样就要 */
function hasLegal(): boolean {
  const pf = App.platform;
  return pf.hasCapability('privacy_policy') || pf.hasCapability('terms') || pf.hasCapability('privacy_options') || pf.analyticsState().eligible;
}

/**
 * 设置 → 隐私与条款（docs/ux/privacy.md）：
 * - 「数据统计」开关：有资格统计的玩家才有（年龄、地区、同意，用户层技能 game-studio-pipeline 08 第 2 节），默认开，关掉立即停（撤回）；
 * - 隐私政策、用户协议（中文界面打开中文版）；广告的隐私选项（欧洲等地 UMP 说需要才有）；
 * - 联系邮箱；统计开着时显示统计 ID，玩家要删除统计数据就连同 ID 发邮件（11 第 4.7 节）
 */
export function privacyPopup(): void {
  const pf = App.platform;
  const st = pf.analyticsState();
  const email = pf.contactEmail();
  const btns: [string, () => void | Promise<void>][] = [];
  if (pf.hasCapability('privacy_policy')) btns.push(['UI_PRIVACY_POLICY', () => pf.openPrivacyPolicy(language())]);
  if (pf.hasCapability('terms')) btns.push(['UI_TERMS', () => pf.openTerms(language())]);
  // 广告的隐私选项：表单打不开（没网）提示一句，不然点了没反应
  if (pf.hasCapability('privacy_options'))
    btns.push([
      'UI_PRIVACY_OPTIONS',
      async () => {
        if (!(await pf.openPrivacyOptions())) ui.toast(tr('BOOT_FAIL'));
      },
    ]);
  // 一行（开关行 96、按钮 88）占 112；下面联系方式：邮箱一行 40，统计 ID 和删除说明各按两行留 60
  const ROW = 112;
  const rowsH = ((st.eligible ? 1 : 0) + btns.length) * ROW - 16;
  // 统计 ID 和删除说明那 120 先算进去；统计关着就藏起来、框的下沿跟着收上去（上沿、标题不动）
  const ID_H = 150;
  const contactH = 16 + (email ? 40 : 0) + (st.id ? ID_H : 0);
  const h = 32 + rowsH + contactH + 32;
  const p = openPopup({ w: 620, h, title: tr('UI_PRIVACY_TITLE') }); // 标题用短一点的 UI_PRIVACY_TITLE（德法西葡俄日的「隐私与条款」在标题牌上放不下）
  let y = h / 2 - 32 - 48;
  // 统计 ID 和删除说明：关掉统计时马上藏起来（重新打开后原生报来新状态，下次打开弹窗再显示）
  const idNodes: Node[] = [];
  let idShown = true;
  const showId = (v: boolean): void => {
    if (!idNodes.length || v === idShown) return;
    idShown = v;
    for (const n of idNodes) n.active = v;
    const frame = p.body.getChildByName('frame');
    const ft = frame?.getComponent(UITransform);
    if (!frame || !ft) return;
    const d = v ? ID_H : -ID_H;
    ft.setContentSize(ft.width, ft.height + d);
    frame.setPosition(frame.position.x, frame.position.y - d / 2, 0);
  };
  if (st.eligible) {
    let on = st.on;
    const row = plate(p.body, 'a/tab_active', 556, 96, 'row');
    at(row, 0, y);
    const ic = img(row, 'kit/ic_privacy', 60, 60, 'icon');
    at(ic, -556 / 2 + 58, 2);
    const l = text(row, tr('H_ANALYTICS'), 34, { align: 'left' });
    at(l.node, -556 / 2 + 104, 4);
    const tg = img(row, on ? 'skin/f_toggle_on' : 'skin/f_toggle_off', 120, 69, 'toggle');
    at(tg, 196, 2);
    onTap(
      row,
      () => {
        on = !on;
        pf.setAnalyticsOptIn(on);
        showId(on);
        setImg(tg, on ? 'skin/f_toggle_on' : 'skin/f_toggle_off', 120, 69);
        sfx(on ? 'toggleOn' : 'toggleOff');
        fx.squash(tg, 0.88);
      },
      { sound: null },
    );
    y -= ROW;
  }
  for (const [key, go] of btns) {
    const b = button(p.body, { color: 'green', w: 556, h: 88, label: tr(key), fontSize: 32, onTap: () => void go() });
    at(b.node, 0, y - 8);
    y -= ROW;
  }
  // 联系方式从最后一行下沿再往下 16 开始
  let cy = h / 2 - 32 - rowsH - 16;
  if (email) {
    const c = text(p.body, tr('UI_CONTACT', email), 26, { width: 540 });
    at(c.node, 0, cy - 20);
    cy -= 40;
  }
  if (st.id) {
    const id = text(p.body, tr('UI_ANALYTICS_ID', st.id), 26, { width: 560 });
    at(id.node, 0, cy - 30);
    const hint = text(p.body, tr('UI_DELETE_HINT'), 25, { width: 560 });
    at(hint.node, 0, cy - 104);
    idNodes.push(id.node, hint.node);
    showId(st.on);
  }
}

// ---------------------------------------------------------------- 概率说明

/**
 * 随机奖励的概率公示（工作室基线第 30 条，docs/ux/odds.md）：宝箱抽奖页、收藏页的「概率」按钮打开，左右翻三页——
 * 宝箱抽奖 · 过关宝箱和卡的稀有度 · 连击送卡和特殊挑战奖励。数字全由 core/meta/odds.ts 从配置算，和真正的抽法是同一份数据
 */
export function oddsPopup(start = 0): void {
  const eco = App.config.eco;
  const rarity = (r: string) => tr(`UI_RARITY_${r.toUpperCase()}`);
  // 一页 = 一串行：标题、两列行（名字 · 概率）、三列行（名字 · 普通关 · 难关）、说明（可折行）；字号：标题 30、行 28（行距 46）、说明 24（0.3.3 起，原来 24 / 22 太小太密）
  type Line = { t: 'head'; s: string } | { t: 'row'; cells: string[] } | { t: 'note'; s: string };
  const pages: Line[][] = [];
  const wheelPage: Line[] = [{ t: 'head', s: tr('H_FEAT_WHEEL') }];
  for (const o of Odds.wheel(eco)) {
    const name =
      o.kind === 'coins' ? `${tr('PRIZE_COINS')} ×${o.amount}` : o.kind === 'skill' ? tr('ODDS_SKILL') : o.kind === 'card' ? tr('ODDS_CARD', rarity(o.rarity)) : tr('UI_MINUTES', Math.round(o.amount / 60));
    wheelPage.push({ t: 'row', cells: [name, Odds.pct(o.percent)] });
  }
  wheelPage.push({ t: 'note', s: tr('ODDS_TEN', rarity(eco.wheel.tenMinRarity)) });
  wheelPage.push({ t: 'note', s: tr('ODDS_WHEEL_PITY', eco.wheel.pityAfter, rarity(eco.wheel.pityMinRarity)) });
  pages.push(wheelPage);
  const n = Odds.levelChest(eco, false);
  const h = Odds.levelChest(eco, true);
  const chestPage: Line[] = [{ t: 'head', s: tr('ODDS_CHEST') }, { t: 'row', cells: ['', tr('ODDS_NORMAL'), tr('ODDS_HARD')] }];
  chestPage.push({ t: 'row', cells: [`${tr('PRIZE_COINS')} ${eco.chest.normal.coinMin}–${eco.chest.normal.coinMax}`, Odds.pct(n.coins), Odds.pct(h.coins)] });
  chestPage.push({ t: 'row', cells: [tr('ODDS_SKILL'), Odds.pct(n.skill), Odds.pct(h.skill)] });
  chestPage.push({ t: 'row', cells: [tr('ODDS_CARD_ANY'), Odds.pct(n.card), Odds.pct(h.card)] });
  chestPage.push({ t: 'head', s: tr('ODDS_RARITY') });
  n.rarities.forEach((r, i) => chestPage.push({ t: 'row', cells: [rarity(r.rarity), Odds.pct(r.percent), Odds.pct(h.rarities[i].percent)] }));
  chestPage.push({ t: 'note', s: tr('ODDS_CHEST_PITY', eco.chest.pityAfter) });
  chestPage.push({ t: 'note', s: tr('ODDS_SHARED') });
  pages.push(chestPage);
  const morePage: Line[] = [{ t: 'head', s: tr('ODDS_COMBO') }];
  for (const c of Odds.comboCard(eco)) morePage.push({ t: 'row', cells: [tr('ODDS_COMBO_ROW', c.at), Odds.pct(c.percent)] });
  pages.push(morePage);

  const W = 620;
  const H = 860;
  const p = openPopup({ w: W, h: H, title: tr('UI_ODDS_TITLE') });
  const holder = box('page', p.body, W, H - 120);
  at(holder, 0, 50);
  const pageNo = text(p.body, '', 36);
  at(pageNo.node, 0, -H / 2 + 60);
  const prev = keyButton(p.body, 'blue', 'kit/ic_back', 80, () => show(i - 1));
  at(prev, -200, -H / 2 + 60);
  const next = keyButton(p.body, 'blue', 'kit/ic_back', 80, () => show(i + 1));
  at(next, 200, -H / 2 + 60);
  (next.getChildByName('glyph') as Node).setScale(-1, 1, 1);
  let i = start;
  const show = (k: number): void => {
    if (k < 0 || k >= pages.length) return;
    i = k;
    holder.destroyAllChildren();
    let y = (H - 120) / 2 - 24;
    for (const line of pages[k]) {
      if (line.t === 'head') {
        y -= 12;
        const l = text(holder, line.s, 30);
        at(l.node, 0, y - 18);
        y -= 48;
      } else if (line.t === 'row') {
        // 两列：名字靠左、概率靠右；三列：名字靠左，普通关、难关两列靠右排
        const name = text(holder, line.cells[0], 28, { align: 'left' });
        at(name.node, -W / 2 + 44, y - 20);
        if (line.cells.length === 2) {
          const v = text(holder, line.cells[1], 28, { align: 'right' });
          at(v.node, W / 2 - 44, y - 20);
        } else {
          for (let c = 1; c < line.cells.length; c++) {
            const v = text(holder, line.cells[c], 28, { align: 'right' });
            at(v.node, W / 2 - 44 - (line.cells.length - 1 - c) * 130, y - 20);
          }
        }
        y -= 46;
      } else {
        y -= 6;
        const l = text(holder, line.s, 24, { width: W - 88 });
        l.updateRenderData(true);
        const lh = (l.node.getComponent(UITransform) as UITransform).height;
        at(l.node, 0, y - Math.max(32, lh) / 2);
        y -= Math.max(32, lh) + 4;
      }
    }
    pageNo.string = `${k + 1} / ${pages.length}`;
    opacity(prev).opacity = k === 0 ? 90 : 255;
    opacity(next).opacity = k === pages.length - 1 ? 90 : 255;
  };
  show(start);
}

// ---------------------------------------------------------------- 玩法说明

/** 道具的一句话说明（玩法说明里，解锁了的道具才有）：文案键 TIP_SKILL_<道具 id>，和 H_SKILL_<id>、icon/skill_<id> 一个规矩 */
function skillTipKey(id: string): string {
  return `TIP_SKILL_${id.toUpperCase()}`;
}

/** 玩法说明的配图：玩法块用场上的贴图拼（GameplayModule.tipArt，Boot 里注册）；拼不出的（或没注册）用星星 */
let tipArt: ((parent: Node, key: string) => Node | null) | null = null;
export function setTipArt(f: (parent: Node, key: string) => Node | null): void {
  tipArt = f;
}

/**
 * 设置里的「玩法说明」：一页一条，左右翻。全按表来，不认具体玩法：
 * 已经打到的关的说明（shell_ui.json 的 tips，按关号排；写在 "0" 下的只在这里列、开局不弹）→
 * 碰到过的机制说明（关卡 mechanics 第一次出现时弹过的 TIP_*，存档 seenTips 记着）→ 解锁了的道具（TIP_SKILL_<id>）。
 * 还没碰到的不剧透
 */
export function helpPopup(): void {
  const s = App.save.data;
  const eco = App.config.eco;
  const pages: [string, string][] = [];
  const add = (icon: string, key: string): void => {
    if (key !== '' && !pages.some((q) => q[1] === key)) pages.push([icon, key]);
  };
  const tips = App.config.ui.tips;
  // 只认关号（表里还有 _comment）
  const tipLevels = Object.keys(tips)
    .filter((k) => /^\d+$/.test(k))
    .map(Number)
    .sort((a, b) => a - b);
  for (const lv of tipLevels) {
    if (lv > App.unlockLevel()) continue;
    for (const key of tips[String(lv)].split(',')) add('icon/star', key.trim());
  }
  for (const key of Object.keys(s.seenTips ?? {})) if (key.startsWith('TIP_')) add('icon/star', key);
  for (const id of Skills.ids(eco)) {
    if (Skills.isUnlocked(eco, id, App.unlockLevel())) add(skillIcon(id), skillTipKey(id));
  }
  const p = openPopup({ w: 620, h: 620, title: tr('UI_HELP') });
  const holder = box('page', p.body, 620, 460);
  at(holder, 0, 40);
  const pageNo = text(p.body, '', 36);
  at(pageNo.node, 0, -232);
  const prev = keyButton(p.body, 'blue', 'kit/ic_back', 96, () => show(i - 1));
  at(prev, -200, -232);
  const next = keyButton(p.body, 'blue', 'kit/ic_back', 96, () => show(i + 1));
  at(next, 200, -232);
  (next.getChildByName('glyph') as Node).setScale(-1, 1, 1);
  let i = 0;
  const show = (k: number): void => {
    if (k < 0 || k >= pages.length) return;
    const dir = Math.sign(k - i);
    i = k;
    holder.destroyAllChildren();
    const [icon, key] = pages[k];
    const art = icon === 'icon/star' && tipArt ? tipArt(holder, key) : null;
    if (art) at(art, 0, 112);
    else at(img(holder, icon, 170, 170, 'icon'), 0, 110);
    const l = text(holder, tr(key), 36, { width: 560 });
    at(l.node, 0, -76);
    pageNo.string = `${k + 1} / ${pages.length}`;
    opacity(prev).opacity = k === 0 ? 90 : 255;
    opacity(next).opacity = k === pages.length - 1 ? 90 : 255;
    if (dir !== 0) {
      holder.setPosition(dir * 80, 40, 0);
      tween(holder).to(0.16, { position: new Vec3(0, 40, 0) }, { easing: 'quadOut' }).start();
    }
  };
  show(0);
}

// ---------------------------------------------------------------- 新收藏卡

export const RARITY_GLOW: Record<string, Color> = {
  common: new Color(220, 230, 245),
  uncommon: new Color(140, 240, 110),
  rare: new Color(110, 190, 255),
  epic: new Color(210, 140, 255),
  legend: new Color(255, 214, 64),
};

/**
 * 新收藏卡亮相：卡背朝上弹出 → 翻面 → 正面 + 稀有度光圈；史诗、传说加金光、火花、彩纸和全屏闪；
 * 卡翻完才能点击继续。重复卡写「已拥有，换 N 金币」。多张依次翻
 */
export function revealCards(cards: CardResult[], done?: () => void): void {
  if (cards.length === 0) {
    done?.();
    return;
  }
  // 卡面不预读（几十张大图，docs/04 第 7 节）：开第一张时把这几张都读上，翻面前大多已经读好（读过、正在读的不重复读）
  void loadFrames(cards.map((x) => `card/${x.id}`)).catch(() => undefined);
  const [c, ...rest] = cards;
  const p = openPopup({ w: Screen.W, h: Screen.H, noClose: true, mascot: null, onClose: () => revealCards(rest, done) });
  const panel = p.body.getChildByName('frame');
  if (panel) panel.active = false;
  // 没有卡片底板：字直接压在压暗的背景上，用白字深描边
  setInk(p.body, DARK_INK);
  // 亮卡是全屏时刻：背景压得更暗，下面的按钮、文字不抢眼
  const dim = p.root.getChildByName('dim')?.getComponent(Sprite);
  if (dim) dim.color = new Color(30, 16, 4, 225);
  const epic = Cards.rank(App.config.eco, c.rarity) >= 3;
  const glow = fx.rays(p.body, 620);
  (glow.getComponent(Sprite) as Sprite).color = RARITY_GLOW[c.rarity] ?? COLOR.white;
  opacity(glow).opacity = 0;
  const card = box('card', p.body, 380, 508);
  at(card, 0, 60);
  const back = img(card, 'icon/card_back', 370, 508, 'back');
  const front = box('front', card, 380, 508);
  img(front, `skin/f_card_${c.rarity}`, 380, 508, 'frame');
  const art = img(front, `card/${c.id}`, 270, 270, 'art');
  at(art, 0, 64);
  fx.bob(art, 6, 2.2);
  const sp = App.config.cardById.get(c.id);
  // 名字在卡框下面那条浅色名字条上：深蓝字、不描边
  const name = text(front, sp ? cardName(sp.id) : c.id, 40, { color: INK.ink, outline: null, shadow: false });
  at(name.node, 0, -160);
  // 名字条宽 293：生物名都放得下，不缩字
  fit(name, 270, 40, 24);
  // 稀有度写在卡片上面（放下面挤着「已自动换成」那一行），翻完才出来
  const rar = text(p.body, tr(`UI_RARITY_${c.rarity.toUpperCase()}`), 44, { color: RARITY_GLOW[c.rarity] });
  at(rar.node, 0, 60 + 254 + 50);
  rar.node.active = false;
  front.active = false;
  // 新卡写「新收藏！」；重复卡是自动换成金币的（docs/01），写清楚「已自动换成」+ 金币图标和数量，不让人以为要自己去换
  const lineY = 60 - 254 - 56;
  const line = text(p.body, c.is_new ? tr('CARD_RARITY_NEW') : tr('UI_CARD_OWNED'), c.is_new ? 40 : 34);
  at(line.node, 0, lineY);
  if (!c.is_new) {
    line.updateRenderData(true);
    const tw = (line.node.getComponent(UITransform) as UITransform).width;
    const amount = text(line.node, `+${c.coins}`, 44, { color: COLOR.yellow, align: 'left' });
    amount.updateRenderData(true);
    const aw = (amount.node.getComponent(UITransform) as UITransform).width;
    // 一行：文字 · 金币图标 · +N，整体居中
    const total = tw + 14 + 48 + 8 + aw;
    at(line.node, -total / 2 + tw / 2, lineY);
    at(img(line.node, 'icon/coin', 48, 48, 'coin'), tw / 2 + 14 + 24, 0);
    at(amount.node, tw / 2 + 14 + 48 + 8, 0);
  }
  line.node.active = false;
  // 「继续」是个按钮（原来是一行「点击继续」的字）；翻完才出来
  const cont = button(p.body, { color: 'green', w: 300, h: 92, label: tr('TAP_CONTINUE'), onTap: () => ready && p.close() });
  at(cont.node, 0, lineY - 110);
  cont.node.active = false;
  let ready = false;
  fx.popIn(card, 0.05, 0.35);
  sfx('card');
  tween(card)
    .delay(0.6)
    .to(0.18, { scale: new Vec3(0.02, 1.05, 1) }, { easing: 'quadIn' })
    .call(() => {
      back.active = false;
      front.active = true;
      tween(opacity(glow)).to(0.25, { opacity: 255 }).start();
      if (epic) {
        fx.flash(p.root, Screen.W, Screen.H, 200, RARITY_GLOW[c.rarity]);
        fx.confetti(p.root, 0, 200, 60, 420);
        buzz('medium');
      }
      fx.sparkle(p.body, 0, 60, epic ? 20 : 10, 280, RARITY_GLOW[c.rarity], epic ? 48 : 34);
      sfx(epic ? 'firework' : 'star');
    })
    .to(0.22, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
    .call(() => {
      line.node.active = true;
      rar.node.active = true;
      cont.node.active = true;
      fx.popIn(cont.node, 0, 0.25);
      ready = true;
      // 机器人代打：没人点，看一眼就自己翻下一张
      if (App.flags.autoplay) fx.delay(p.body, 1.2, () => p.close());
    })
    .start();
  // 全屏的 body 会拦下所有触摸（blockInput），点击要挂在它上面，挂在 root 上收不到
  onTap(p.body, () => ready && p.close(), { press: 0, sound: null });
}

/** 金币从 from 飞向 to（默认顶栏金币，ui.fx 坐标） */
export function coinsFly(from: [number, number], label?: Label, to: [number, number] = [-60, Screen.headY + 12]): void {
  for (let i = 0; i < 8; i++) {
    const c = img(ui.fx, 'icon/coin', 48, 48, 'coin');
    at(c, from[0] + (Math.random() - 0.5) * 60, from[1] + (Math.random() - 0.5) * 60);
    fx.flyArc(c, to[0], to[1], 0.5 + i * 0.04, 80, 'quadIn', () => {
      c.destroy();
      if (i === 0) sfx('coin');
    });
  }
  if (label) fx.popIn(label.node, 0.6, 0.2);
}
