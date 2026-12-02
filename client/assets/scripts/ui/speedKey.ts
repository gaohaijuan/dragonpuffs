// 2 倍速键和它的「加时间」窗（docs/01 4.24，照竞品 Hungry Birds game/speedKey.ts）：局内设置键正下方一个小键，
// 到了开放关、而且玩法块支持（GameView.setSpeed）才有。时长怎么算在 core/meta/speed.ts；这里只管样子和付费入口。
import { Node } from 'cc';
import * as Speed from '../core/meta/speed';
import { App } from '../services/app';
import { sfx } from '../services/audio';
import * as fx from './fx';
import { tr } from './i18n';
import { at, box, button, hex, img, text, textWidth, type Btn } from './kit';
import { openPopup } from './popup';
import { offerAd, rewardGranted, spend, watchAd } from './popups';

export const SPEED_W = 96;
export const SPEED_H = 60;
/** 小字颜色：开着浅黄、关着白 */
const SPEED_ON_INK = hex('#FFE27A');
const SPEED_OFF_INK = hex('#FFFFFF');

/** 秒数写成 m:ss */
function mmss(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class SpeedKey {
  readonly node: Node;
  private readonly glow: Node;
  private readonly key: Btn;
  private readonly badge: ReturnType<typeof text>;
  /** 付费期没时长：小字换成一个广告图标 */
  private readonly adIcon: Node;
  private shown = '';

  constructor(parent: Node, x: number, y: number, tap: () => void) {
    this.node = box('speed', parent, SPEED_W, SPEED_H);
    at(this.node, x, y);
    this.glow = img(this.node, 'kit/fx_glow', SPEED_W * 1.7, SPEED_W * 1.7, 'glow');
    fx.breathe(this.glow, 0.12, 1.4);
    this.key = button(this.node, { color: 'blue', w: SPEED_W, h: SPEED_H, label: tr('UI_SPEED_KEY'), fontSize: 32, onTap: tap });
    // 键下面一行小字跟着开关变（docs/01 4.24）：开着「开启中」/ 剩余 m:ss（黄）；关着「免费」/ 剩余 m:ss（白）/ 没时长一个广告图标
    this.badge = text(this.node, '', 22);
    at(this.badge.node, 0, -SPEED_H / 2 - 16);
    this.adIcon = img(this.node, 'a/icon_video', 34, 26, 'ad');
    at(this.adIcon, 0, -SPEED_H / 2 - 16);
    this.adIcon.active = false;
  }

  /** 开没开、免不免费、还剩多久；level 是玩家的进度关 */
  refresh(level: number): void {
    const { data } = App.save;
    const eco = App.config.eco;
    const on = Speed.factor(data, eco, level) === 2;
    const free = Speed.isFree(eco, level);
    const left = Speed.left(data);
    // 用户 2026-12-03：原来开关前后小字都写「免费」，只有键变色，看不出开没开
    const words = on ? (free ? tr('UI_SPEED_ON') : mmss(left)) : free ? tr('UI_SKILL_FREE') : left > 0 ? mmss(left) : '';
    const state = `${on}|${words}`;
    if (state === this.shown) return;
    this.shown = state;
    this.key.setColor(on ? 'yellow' : 'blue');
    this.glow.active = on;
    this.badge.string = words;
    this.badge.color = on ? SPEED_ON_INK : SPEED_OFF_INK;
    this.adIcon.active = !on && !free && left <= 0;
  }
}

/** 2 倍的时长不够了：看广告加一段（主）、金币买一段（次），付完自动开上 */
export function speedPopup(done: () => void): void {
  const { eco } = App.config;
  const cfg = eco.speed;
  if (!cfg) return;
  const save = App.save.data;
  const hasAds = offerAd('rv_speed');
  const h = hasAds ? 560 : 450;
  const p = openPopup({ w: 600, h, title: tr('SPEED_TITLE') });
  const top = h / 2;
  // 「2x」大字 + 金色双箭头（效果图 ui_page_speed），一起呼吸
  const big = box('big', p.body);
  at(big, 0, top - 140);
  const bigL = text(big, tr('UI_SPEED_KEY'), 128, { outline: hex('#1f3fa8'), outlineWidth: 8 });
  const arrows = img(big, 'a/icon_speed_double', 140, 120, 'arrows');
  const bw = textWidth(bigL);
  const x0 = -(bw + 12 + 140) / 2;
  at(bigL.node, x0 + bw / 2, 0);
  at(arrows, x0 + bw + 12 + 70, -2);
  fx.breathe(big, 0.05, 1.2);
  const line = text(p.body, tr('SPEED_LINE'), 28, { width: 520, lineHeight: 36 });
  at(line.node, 0, top - 240);
  const grant = (): void => {
    App.save.write();
    sfx('coin');
    p.close();
    done();
  };
  let y = top - 330;
  if (hasAds) {
    const ad = button(p.body, {
      color: 'yellow',
      w: 420,
      h: 100,
      icon: 'kit/ic_video',
      label: `+${tr('UI_MINUTES', Math.round(cfg.adSeconds / 60))}`,
      fontSize: 40,
      onTap: async () => {
        if (!(await watchAd('rv_speed'))) return;
        Speed.addAd(save, eco);
        rewardGranted('rv_speed');
        grant();
      },
    });
    at(ad.node, 0, y);
    fx.breathe(ad.node, 0.03, 1.2);
    y -= 116;
  }
  const buy = button(p.body, {
    color: hasAds ? 'mint' : 'green',
    w: 420,
    h: 92,
    icon: 'icon/coin',
    label: `${cfg.coinPrice} · +${tr('UI_MINUTES', Math.round(cfg.coinSeconds / 60))}`,
    fontSize: 32,
    onTap: () => {
      if (!spend(cfg.coinPrice)) return;
      Speed.buy(save, eco);
      App.platform.track('spend_virtual_currency', { item_name: 'speed', virtual_currency_name: 'coins', value: cfg.coinPrice });
      grant();
    },
  });
  at(buy.node, 0, y);
}
