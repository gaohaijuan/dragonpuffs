// 七日签到弹窗（docs/01）：7 天格子，今天高亮，领过的打勾；
// 「领取」或「看广告双倍领取」（宝箱则多开一个）；先领后看广告也能翻倍，每天一次。
import { Node } from 'cc';
import type { SignInDay } from '../core/config';
import * as SignIn from '../core/meta/signIn';
import { Rng } from '../core/rng/rng';
import { App } from '../services/app';
import { now, today } from '../services/clock';
import * as fx from '../ui/fx';
import { tr } from '../ui/i18n';
import { at, button, fit, fmt, img, plate, slice, text } from '../ui/kit';
import { openPopup } from '../ui/popup';
import { PrizeItem, cardItem, offerAd, rewardGranted, rewardPopup, watchAd } from '../ui/popups';

const rng = new Rng(Date.now() >>> 0);

function dayIcon(d: SignInDay): [string, string] {
  if (d.bigChest) return ['icon/chest_daily_open', tr('SIGNIN_BIG_CHEST')];
  if (d.chest) return ['icon/chest', tr('SIGNIN_CHEST')];
  if (d.coins) return ['icon/coin', fmt(d.coins)];
  if (d.wheel) return ['icon/entry_wheel', `+${d.wheel}`];
  // 随机发一个道具：格子上画本作第一个道具（底座原来写死排序玩法的「提示」图标）
  if (d.skill) return [`icon/skill_${App.config.eco.skills.order[0] ?? 'pick'}`, `×${d.skill}`];
  return ['icon/gift', ''];
}

function items(r: SignIn.SignInResult): PrizeItem[] {
  const out: PrizeItem[] = [];
  if (r.coins) out.push({ icon: 'icon/coin', amount: fmt(r.coins) });
  if (r.wheel) out.push({ icon: 'icon/entry_wheel', amount: `+${r.wheel}` });
  for (const s of r.skills) if (s) out.push({ icon: `icon/skill_${s}`, amount: '×1' });
  for (const c of r.cards) out.push(cardItem(c));
  if (r.unlimited) out.push({ icon: 'icon/heart_inf', amount: tr('UI_MINUTES', Math.round(r.unlimited / 60)) });
  return out;
}

export function signInPopup(changed: () => void): void {
  const s = App.save.data;
  const eco = App.config.eco;
  const days = eco.signInDays;
  let gone = false;
  // 有看广告翻倍时弹窗高一截：绿色「领取」是大主键，翻倍是下面小一号的黄键（复测 1.3.7 / 定稿 ui_page_signin）
  const tall = SignIn.canClaim(App.save.data, today()) && offerAd('rv_signin_double');
  const H = tall ? 740 : 650;
  const dy = tall ? 45 : 0;
  const p = openPopup({ w: 680, h: H, title: tr('UI_SIGNIN'), onClose: () => (gone = true) });
  const day0 = today();
  // 开着弹窗跨过零点：按新的一天重开一遍（昨天领过的，今天的格子亮起来）
  const watch = (): void => {
    if (gone || !p.root.isValid) return;
    if (today() === day0) {
      fx.delay(p.root, 5, watch);
      return;
    }
    p.close();
    changed();
    signInPopup(changed);
  };
  fx.delay(p.root, 5, watch);
  const can = SignIn.canClaim(s, day0);
  const next = SignIn.nextIndex(s, eco);
  const claimedThisRound = can ? next : next === 0 ? days.length : next;
  const cells: Node[] = [];
  days.forEach((d, i) => {
    const big = i === days.length - 1;
    const col = i % 4;
    const row = Math.floor(i / 4);
    const w = big ? 300 : 140;
    // 紫色果冻卡 + 顶上浅紫「第 N 天」牌 + 底下浅紫数量牌（效果图 ui_page_signin）；今天能领的是金色卡
    const today_ = i === next && can;
    const cell = slice(p.body, today_ ? 'kit/cell_gold' : 'a/shop_card', w, 180, `day${i}`);
    // 上排 4 格；下排 3 格，第 7 天占两格宽。两排上下留的空一样
    at(cell, big ? 152 : row === 0 ? (col - 1.5) * 152 : -228 + col * 152, (row === 0 ? 185 : -11) + dy);
    // 今天能领的那格：顶牌换成红色「今天」（复测 1.3.9：只靠金色底认不出今天是哪格）
    const dayPill = plate(cell, today_ ? 'a/btn_red' : 'a/tab_inactive', Math.min(w - 20, 130), 42, 'dayPill');
    at(dayPill, 0, 62);
    const lbl = text(dayPill, today_ ? tr('UI_SIGNIN_TODAY') : tr('UI_SIGNIN_DAY', i + 1), 24);
    at(lbl.node, 0, 3);
    fit(lbl, Math.min(w - 20, 130) - 20, 24, 18);
    const [icon, amount] = dayIcon(d);
    // 第 7 天的大宝箱往下放一点、小一号：原来 120 顶到了上面的「第 7 天」
    const ic = img(cell, icon, big ? 104 : 84, big ? 104 : 84, 'icon');
    at(ic, 0, big ? -4 : 4);
    if (amount) {
      const pill = plate(cell, 'a/tab_inactive', Math.min(w - 20, 130), 40, 'amountPill');
      at(pill, 0, -62);
      const al = text(pill, amount, 24);
      at(al.node, 0, 3);
      fit(al, Math.min(w - 20, 130) - 20, 24, 16);
    }
    if (i < claimedThisRound) {
      const ok = img(cell, 'a/check', 70, 70, 'check');
      at(ok, 0, 0);
      fx.popIn(ok, 0.1 + i * 0.04, 0.2);
    }
    cells.push(cell);
  });
  // 这一版没有广告时没有「看广告领双倍」
  // 拉不到广告时只有「领取」，不出看广告翻倍
  const hasAds = offerAd('rv_signin_double');
  const claim = (doubled: boolean) => {
    const day = today();
    const r = SignIn.claim(s, eco, App.config.cards, rng, day, now(), doubled);
    if (!r) return;
    App.save.write();
    p.close();
    changed();
    const its = items(r);
    rewardPopup(its, {
      onClose: changed,
      double: doubled || !hasAds
        ? undefined
        : {
            label: tr('UI_CLAIM_DOUBLE'),
            onTap: async () => {
              if (!(await watchAd('rv_signin_double'))) return;
              // 日期用领取那一刻的：广告跨零点播完，翻倍还是记在这条签到上（重新读日期会被当成「次日可领」拒掉，看了广告没奖励；fishsort #216）
              const d = SignIn.doubleToday(s, eco, App.config.cards, rng, day, now(), r);
              App.save.write();
              if (d) rewardGranted('rv_signin_double');
              changed();
              if (d) rewardPopup(items(d), { onClose: changed });
            },
          },
    });
  };
  if (can && !hasAds) {
    const b = button(p.body, { color: 'green', w: 400, h: 100, label: tr('UI_CLAIM'), onTap: () => claim(false) });
    at(b.node, 0, -215);
    fx.breathe(b.node, 0.04, 1.2);
  } else if (can) {
    const b = button(p.body, { color: 'green', w: 420, h: 108, label: tr('UI_CLAIM'), fontSize: 48, onTap: () => claim(false) });
    at(b.node, 0, -H / 2 + 196);
    fx.breathe(b.node, 0.04, 1.2);
    const d = button(p.body, {
      color: 'yellow',
      w: 320,
      h: 80,
      icon: 'kit/ic_video',
      label: tr('UI_CLAIM_DOUBLE'),
      fontSize: 32,
      onTap: async () => {
        if (!(await watchAd('rv_signin_double'))) return;
        claim(true);
        rewardGranted('rv_signin_double');
      },
    });
    at(d.node, 0, -H / 2 + 86);
  } else {
    // 今天领过了：同一个位置放一个灰色、点不了的按钮（原来只有一行字，看着像空着）
    const done = button(p.body, { color: 'gray', w: 400, h: 100, label: tr('UI_CLAIMED') });
    done.setEnabled(false);
    at(done.node, 0, -215);
  }
}
