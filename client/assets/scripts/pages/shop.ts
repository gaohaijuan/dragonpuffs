// 商城（docs/11 第 5 节）：一列竖滑。从上往下：新手礼包大卡 → 去广告 → 金币包（两列，第二便宜和最大包打角标）→
// 道具（金币买）→ 免费金币（看广告）和生命 → 恢复购买。价格按钮就在卡上。
// 内购商品来自 config/offers.json（services/store）：没有内购能力的版本（微信、没接支付的包）只剩道具、免费金币、生命。
// 买完：金币、道具弹奖励窗；去广告弹一句提示；整页按新的状态重排（买过的礼包、去广告卡消失）。
import { Color, Node, Sprite, UITransform } from 'cc';
import type { OfferDef } from '../core/config';
import * as Lives from '../core/meta/lives';
import * as Meta from '../core/meta/meta';
import * as Offers from '../core/meta/offers';
import * as Skills from '../core/meta/skills';
import { App } from '../services/app';
import { sfx } from '../services/audio';
import { now, today } from '../services/clock';
import * as Store from '../services/store';
import * as fx from '../ui/fx';
import { tr } from '../ui/i18n';
import { Btn, COLOR, Capsule, at, box, button, fit, fmt, fmtCoins, img, opacity, plate, rounded, slice, text } from '../ui/kit';
import { hasFrame } from '../ui/res';
import { coinsFly, prizeItems, rewardGranted, rewardPopup, skillName, spend, watchAd } from '../ui/popups';
import { Scroller } from '../ui/scroll';
import { Screen } from '../ui/screen';
import { PAGE_BOTTOM, Page, enterStagger, headBottom, pageHead, ui } from '../ui/shell';
import { gameplay } from '../ui/gameHost';

/** 页边距、卡片间距 */
const M = 20;
const G = 16;
/** 卡片上的小字：比正文淡一档 */
/** 界面 A 定稿 ui_page_shop_launch.png：紫色果冻卡上白字深紫描边、小字浅紫 */
const SOFT = new Color(214, 204, 255, 255);
const CARD_EDGE = new Color(40, 22, 110, 255);
const INK = new Color(52, 44, 96, 255);
const BADGE_RED = new Color(255, 78, 104, 255);

interface SkillCard {
  id: string;
  icon: Node;
  owned: ReturnType<typeof text>;
  buy: Btn;
  lock: Node;
}

export class ShopPage extends Page {
  private coins!: Capsule;
  private scroll!: Scroller;
  private cards: Node[] = [];
  private skills: SkillCard[] = [];
  private lifeBtn: Btn | null = null;
  private lifeCount: ReturnType<typeof text> | null = null;
  private heart: Node | null = null;
  private adBtn: Btn | null = null;
  private adPanel: Node | null = null;
  private adLeft: ReturnType<typeof text> | null = null;

  build(root: Node): void {
    const bgH = Math.max(Screen.H, Screen.W * 1.5);
    const stage = gameplay().backdrop;
    if (stage) stage(root, Screen.W, bgH, 'normal');
    this.coins = pageHead(root, tr('UI_TAB_SHOP'), { coins: true }) as Capsule;
    const top = headBottom(true) - 8;
    const bottom = Screen.bottom + PAGE_BOTTOM;
    this.scroll = new Scroller(root, Screen.W, top - bottom);
    this.viewH = top - bottom;
    at(this.scroll.node, 0, (top + bottom) / 2);
  }

  override show(): void {
    this.fill();
    this.scroll.scrollTo(0);
    enterStagger(this.cards.slice(0, 5), 0.05);
  }

  /** 页面可见区的高（内容不够高时按它撑满） */
  private viewH = 0;
  /** 第一遍排出来有几张卡（第二遍按它分间距） */
  private cardsLast = 0;
  /** 撑满：第一遍按原尺寸排完还剩多少空（第二遍把它分给道具卡、半卡和卡片间距） */
  private extra = 0;

  /**
   * 按现在的状态把整列重排一遍（买完东西、换了关也调）。
   * 撑满（用户 2026-12-03「界面不够饱满」）：首发没有内购、内容只有半屏；第一遍按原尺寸排，剩下的空一半给道具卡加高（图标跟着放大），
   * 四分之一给免费金币 / 生命卡，其余平分到卡片之间，排满可见区
   */
  private fill(pass = 0): void {
    if (pass === 0) this.extra = 0;
    const growSkill = Math.min(this.extra * 0.5, 170);
    const growHalf = Math.min(this.extra * 0.25, 90);
    const keep = this.scroll.offsetNow;
    const c = this.scroll.content;
    c.destroyAllChildren();
    this.cards = [];
    this.skills = [];
    this.lifeBtn = null;
    this.lifeCount = null;
    this.heart = null;
    this.adBtn = null;
    this.adPanel = null;
    this.adLeft = null;
    const W = Screen.W - M * 2;
    const gaps = Math.max(1, this.cardsLast);
    const g = G + Math.min(48, Math.max(0, this.extra - growSkill - growHalf) / gaps);
    let y = -g;
    const put = (n: Node, h: number): void => {
      at(n, 0, y - h / 2);
      y -= h + g;
      this.cards.push(n);
    };

    // 定稿：顶上一块品牌 Logo 区（和首页同一张 logo），下面才是道具区；内容排满到屏高约 2/3
    const logoW = Math.min(W * 0.62, 420);
    const logoH = logoW * (520 / 900);
    const logo = img(c, App.config.theme.images.logo ?? 'bg/title', logoW, logoH, 'logo');
    put(logo, logoH - 10);

    const offers = Store.visible();
    const bundle = offers.find((o) => o.kind === 'bundle');
    if (bundle) put(this.bundleCard(c, bundle, W, 360), 360);
    const noAds = offers.find((o) => o.kind === 'noads');
    if (noAds) put(this.noAdsCard(c, noAds, W, 170), 170);

    const packs = offers.filter((o) => o.kind === 'coins');
    if (packs.length) {
      put(this.sectionTitle(c, tr('SHOP_COINS'), W), 50);
      const cw = (W - G) / 2;
      const ch = 262;
      for (let i = 0; i < packs.length; i += 2) {
        const row = box('row', c, W, ch);
        for (let k = 0; k < 2 && i + k < packs.length; k++) {
          const card = this.coinCard(row, packs[i + k], cw, ch, i + k);
          at(card, (k === 0 ? -1 : 1) * (cw + G) / 2, 0);
        }
        put(row, ch);
      }
    }

    const ids = Skills.ids(App.config.eco);
    if (ids.length) {
      put(this.sectionTitle(c, tr('SHOP_TOOLS'), W), 50);
      const per = Math.min(3, ids.length);
      const sw = (W - G * (per - 1)) / per;
      const sh = 370 + growSkill;
      for (let i = 0; i < ids.length; i += per) {
        const row = box('row', c, W, sh);
        for (let k = 0; k < per && i + k < ids.length; k++) {
          const card = this.skillCard(row, ids[i + k], sw, sh);
          at(card, -W / 2 + sw / 2 + k * (sw + G), 0);
        }
        put(row, sh);
      }
    }

    // 免费金币（有广告）和生命（有生命系统）：各半行；只有一样时占满一行
    const halves: ((p: Node, w: number) => Node)[] = [];
    // 170 高：标题、一行小字、按钮上下排开（150 时按钮压住小字）
    const HALF_H = 240 + growHalf;
    if (App.platform.hasCapability('ads')) halves.push((p, w) => this.adCard(p, w, HALF_H));
    if (Lives.enabled(App.config.eco)) halves.push((p, w) => this.lifeCard(p, w, HALF_H));
    if (halves.length) {
      const row = box('row', c, W, HALF_H);
      const hw = halves.length > 1 ? (W - G) / 2 : W;
      halves.forEach((f, i) => at(f(row, hw), halves.length > 1 ? (i === 0 ? -1 : 1) * (hw + G) / 2 : 0, 0));
      put(row, HALF_H);
    }

    // 恢复购买：有内购就放（iOS 审核必查）
    if (Store.canBuy()) {
      // 400 宽：德、俄、土耳其文的「恢复购买」都长，不缩字。按钮自己会缩字（字按 2 倍渲染、节点缩 0.5），
      // 这里别再 fit(label, …, 28)：那会把 2 倍的字号设回 28，实际只剩 14 号
      const r = button(c, { color: 'gray', w: 400, h: 70, label: tr('SHOP_RESTORE'), fontSize: 28, onTap: () => void this.restore() });
      put(r.node, 70);
    }

    const used = -y + 10;
    if (pass === 0 && used < this.viewH - 40) {
      this.cardsLast = this.cards.length;
      this.extra = this.viewH - used - 20;
      this.fill(1);
      return;
    }
    this.scroll.setContentHeight(used);
    this.scroll.scrollTo(keep);
    this.refresh();
  }

  // ---------------------------------------------------------------- 卡片

  /** 浅色卡底（主题的面板色）：软影子 + 下沿 + 面 + 顶部亮线 */
  private panel(parent: Node, w: number, h: number, name: string, face = new Color(247, 245, 255, 255), edge = new Color(91, 84, 201, 255)): Node {
    // 界面 A 定稿：紫色果冻卡（a/shop_card 九宫格）；face / edge 参数留给礼包卡等暖色卡以后用
    void face;
    void edge;
    return slice(parent, 'a/shop_card', w, h, name);
  }

  /** 角标：红色小牌子压在卡的左上角 */
  private badge(parent: Node, label: string, w: number, h: number): void {
    // rounded() 的节点整体缩放过，字不能挂在它下面：牌子和字放进同一个容器
    const tw = Math.max(120, Math.min(220, label.length * 26 + 40));
    const b = box('badge', parent, tw, 44);
    at(b, -w / 2 + tw / 2 + 6, h / 2 - 2);
    b.angle = 4;
    rounded(b, tw, 44, 22, BADGE_RED, 255, 'bg');
    const t = text(b, label, 24, { outline: new Color(150, 20, 50, 255), outlineWidth: 3 });
    fit(t, tw - 20, 24, 16);
  }

  private priceBtn(parent: Node, o: OfferDef, w: number, h: number, color: 'green' | 'yellow' = 'green'): Btn {
    return button(parent, { color, w, h, label: Store.priceOf(o), fontSize: Math.round(h * 0.44), onTap: () => void this.buy(o) });
  }

  private bundleCard(parent: Node, o: OfferDef, w: number, h: number): Node {
    const n = this.panel(parent, w, h, 'bundle', new Color(255, 246, 226, 255), new Color(232, 122, 40, 255));
    // 顶上一条暖色标题带
    const band = rounded(n, w - 8, 76, 22, new Color(255, 160, 60, 255), 255, 'band');
    at(band, 0, h / 2 - 46);
    const title = text(n, tr(o.name), 44, { outline: new Color(170, 70, 20, 255), outlineWidth: 5 });
    at(title.node, 0, h / 2 - 44);
    fit(title, w - 260, 44, 28);
    if (o.badge) this.badge(n, tr(o.badge === 'best' ? 'SHOP_BEST' : 'SHOP_POPULAR'), w, h);
    // 内容一排：金币堆 + 道具，各带数量
    const items = Offers.contents(o);
    const cell = Math.min(118, (w - 60) / Math.max(1, items.length) - 12);
    const rowY = 22;
    items.forEach((p, i) => {
      const x = (i - (items.length - 1) / 2) * (cell + 18);
      const glow = img(n, 'kit/fx_glow', cell * 1.5, cell * 1.5, 'glow');
      at(glow, x, rowY + 8);
      opacity(glow).opacity = 120;
      const icon = img(n, p.kind === 'coin' ? 'icon/coin' : `icon/skill_${p.skill}`, cell * 0.86, cell * 0.86, 'icon');
      at(icon, x, rowY + 10);
      const q = text(n, p.kind === 'coin' ? fmt(p.amount ?? 0) : `×${p.amount}`, 34, { outline: INK, outlineWidth: 4 });
      at(q.node, x, rowY - cell * 0.5 - 6);
    });
    const b = this.priceBtn(n, o, 300, 90);
    at(b.node, 0, -h / 2 + 56);
    return n;
  }

  private noAdsCard(parent: Node, o: OfferDef, w: number, h: number): Node {
    const n = this.panel(parent, w, h, 'noads');
    // 图标：视频图标 + 一道红色斜杠
    const ic = box('ic', n, 110, 110);
    at(ic, -w / 2 + 30 + 55, 0);
    rounded(ic, 104, 104, 30, new Color(91, 84, 201, 255), 255, 'bg');
    img(ic, 'kit/ic_video', 64, 64, 'video');
    const slash = rounded(ic, 116, 14, 7, BADGE_RED, 255, 'slash');
    slash.angle = -45;
    const tx = -w / 2 + 30 + 110 + 22;
    const btnW = 210;
    const room = w - (tx + w / 2) - btnW - 40;
    const title = text(n, tr(o.name), 38, { color: COLOR.white, outline: CARD_EDGE, outlineWidth: 3, align: 'left', shadow: false });
    at(title.node, tx, 24);
    fit(title, room, 38, 24);
    const desc = text(n, tr('OFFER_NO_ADS_DESC'), 24, { color: SOFT, outline: CARD_EDGE, outlineWidth: 2, align: 'left', shadow: false });
    at(desc.node, tx, -24);
    fit(desc, room, 24, 16);
    const b = this.priceBtn(n, o, btnW, 88);
    at(b.node, w / 2 - 24 - btnW / 2, 0);
    return n;
  }

  private coinCard(parent: Node, o: OfferDef, w: number, h: number, tier: number): Node {
    const n = this.panel(parent, w, h, `coins_${o.id}`);
    if (o.badge) this.badge(n, tr(o.badge === 'best' ? 'SHOP_BEST' : 'SHOP_POPULAR'), w, h);
    const pct = Offers.bonusPct(App.config.offers, o);
    if (pct > 0) {
      // 136 宽：日文「60%おトク」、中文「多送 60%」都不缩字
      const pill = box('bonus', n, 136, 40);
      at(pill, w / 2 - 78, h / 2 - 30);
      rounded(pill, 136, 40, 20, new Color(52, 209, 124, 255), 255, 'bg');
      const t = text(pill, tr('OFFER_BONUS', pct), 22, { outline: new Color(20, 110, 60, 255), outlineWidth: 3 });
      fit(t, 124, 22, 14);
    }
    // 金币堆：档位越高越大、越多
    const pile = coinPile(n, Math.min(5, 1 + tier));
    at(pile, 0, 58);
    pile.setScale(0.8 + Math.min(tier, 5) * 0.06, 0.8 + Math.min(tier, 5) * 0.06, 1);
    const amt = text(n, fmt(o.coins ?? 0), 40, { outline: INK, outlineWidth: 5 });
    at(amt.node, 0, -16);
    const b = this.priceBtn(n, o, w - 44, 76);
    at(b.node, 0, -h / 2 + 50);
    return n;
  }

  private skillCard(parent: Node, id: string, w: number, h: number): Node {
    const eco = App.config.eco;
    const n = this.panel(parent, w, h, `skill_${id}`);
    // 定稿：上面彩色果冻键，中间道具名 + 拥有几个，底下价格键
    const name = text(n, skillName(id), 38, { color: COLOR.white, outline: CARD_EDGE, outlineWidth: 4, shadow: false });
    at(name.node, 0, -h / 2 + 146);
    fit(name, w - 24, 38, 20);
    // 卡被撑高时图标跟着放大，放在名字上方那块的正中
    const is = Math.min(w - 36, 150 + (h - 370) * 0.6);
    const iy = (h / 2 + (-h / 2 + 146 + 30)) / 2;
    const glow = img(n, 'kit/fx_glow', is * 1.3, is * 1.3, 'glow');
    at(glow, 0, iy);
    opacity(glow).opacity = 90;
    // 定稿：道具卡上是和局内一样的彩色果冻键（点名蓝、洗牌紫、加栖位绿）
    const icon = img(n, hasFrame(`a/power_${id}`) ? `a/power_${id}` : `icon/skill_${id}`, is, is, 'icon');
    at(icon, 0, iy);
    const owned = text(n, '', 24, { color: SOFT, outline: CARD_EDGE, outlineWidth: 2, shadow: false });
    at(owned.node, 0, -h / 2 + 104);
    const bw = w - 28;
    const buy = button(n, { color: 'green', w: bw, h: 72, icon: 'icon/coin', iconSize: 42, label: fmt(Skills.price(eco, id)), fontSize: 32, onTap: () => this.buySkill(id) });
    at(buy.node, 0, -h / 2 + 46);
    const lock = box('lock', n, bw, 72);
    at(lock, 0, -h / 2 + 46);
    rounded(lock, bw, 64, 32, new Color(185, 181, 204, 255), 255, 'bg');
    const li = img(lock, 'kit/ic_lock', 32, 32, 'ic');
    at(li, -bw / 2 + 30, 0);
    const ll = text(lock, tr('SKILL_LOCKED', Skills.unlockLevel(eco, id)), 24, { shadow: false });
    at(ll.node, 14, 0);
    fit(ll, bw - 70, 24, 16);
    this.skills.push({ id, icon, owned, buy, lock });
    return n;
  }

  private adCard(parent: Node, w: number, h: number): Node {
    const eco = App.config.eco;
    const n = this.panel(parent, w, h, 'freeCoins');
    const pile = coinPile(n, 3);
    at(pile, -w / 2 + 64, -4);
    const title = text(n, tr('SHOP_FREE_COINS'), 34, { color: COLOR.white, outline: CARD_EDGE, outlineWidth: 4, align: 'left', shadow: false });
    at(title.node, -w / 2 + 140, 70);
    fit(title, w - 160, 34, 20);
    this.adLeft = text(n, '', 24, { color: SOFT, outline: CARD_EDGE, outlineWidth: 2, align: 'left', shadow: false });
    at(this.adLeft.node, -w / 2 + 140, 30);
    at(pile, -w / 2 + 74, 40);
    pile.setScale(0.85, 0.85, 1);
    const bw = w - 32;
    this.adBtn = button(n, { color: 'yellow', w: bw, h: 76, icon: 'kit/ic_video', iconSize: 38, label: `+${eco.freeCoin.amount}`, fontSize: 30, onTap: () => void this.freeCoins() });
    at(this.adBtn.node, 0, -h / 2 + 56);
    this.adPanel = n;
    return n;
  }

  private lifeCard(parent: Node, w: number, h: number): Node {
    const n = this.panel(parent, w, h, 'lives');
    // 定稿：左上大红心，右上标题 + 几条命，底下价格键
    this.heart = img(n, 'icon/heart', 120, 120, 'heart');
    at(this.heart, -w / 2 + 74, 40);
    const title = text(n, tr('H_LIVES_TITLE'), 34, { color: COLOR.white, outline: CARD_EDGE, outlineWidth: 4, align: 'left', shadow: false });
    at(title.node, -w / 2 + 140, 70);
    fit(title, w - 160, 34, 20);
    this.lifeCount = text(n, '', 24, { color: SOFT, outline: CARD_EDGE, outlineWidth: 2, align: 'left', shadow: false });
    at(this.lifeCount.node, -w / 2 + 140, 30);
    const bw = w - 32;
    this.lifeBtn = button(n, { color: 'green', w: bw, h: 76, icon: 'icon/coin', iconSize: 40, label: fmt(App.config.eco.lives.buyOneCoins), fontSize: 32, onTap: () => this.buyLife() });
    at(this.lifeBtn.node, 0, -h / 2 + 56);
    return n;
  }

  private sectionTitle(parent: Node, s: string, w: number): Node {
    // 定稿：分区标题是一条居中的紫色果冻牌
    const n = box('section', parent, w, 50);
    const bar = plate(n, 'a/level_violet', Math.min(w * 0.66, 460), 62, 'bar');
    const t = text(bar, s, 34, { outline: CARD_EDGE, outlineWidth: 4 });
    at(t.node, 0, 2);
    fit(t, Math.min(w * 0.66, 460) - 80, 34, 22);
    return n;
  }

  // ---------------------------------------------------------------- 状态

  override refresh(): void {
    const s = App.save.data;
    const eco = App.config.eco;
    this.coins.set(fmtCoins(s.coins));
    for (const c of this.skills) {
      const open = Skills.isUnlocked(eco, c.id, App.unlockLevel());
      (c.icon.getComponent(Sprite) as Sprite).grayscale = !open;
      c.buy.node.active = open;
      c.lock.active = !open;
      c.owned.string = open ? tr('UI_OWNED', Skills.count(s, c.id)) : '';
    }
    if (this.lifeBtn && this.lifeCount) {
      const t = now();
      Lives.refresh(s, eco, t);
      const unlimited = Lives.isUnlimited(s, t);
      const full = unlimited || Lives.count(s, eco, t) >= eco.lives.max;
      this.lifeCount.string = unlimited ? '∞' : `${Lives.count(s, eco, t)}/${eco.lives.max}`;
      this.lifeBtn.setEnabled(!full);
      if (this.lifeBtn.icon) this.lifeBtn.icon.active = !full;
      this.lifeBtn.setLabel(full ? tr('UI_FULL') : fmt(eco.lives.buyOneCoins));
    }
    if (this.adBtn && this.adLeft) {
      const left = Meta.freeCoinLeft(s, eco, today());
      this.adLeft.string = tr('SHOP_AD_LEFT', left, eco.freeCoin.daily);
      this.adBtn.setEnabled(left > 0);
      // 拉不到广告时整块不出现；今天次数用完时还在，按钮变灰
      if (this.adPanel) this.adPanel.active = App.platform.adsAvailable();
    }
  }

  // ---------------------------------------------------------------- 买

  private async buy(o: OfferDef): Promise<void> {
    ui.busy(true);
    let r: Store.BuyOutcome;
    try {
      r = await Store.buy(o, 'shop');
    } finally {
      ui.busy(false);
    }
    if (!this.node?.isValid) return;
    if (r.status === 'ok') {
      sfx('coins');
      if (r.prizes.length) rewardPopup(prizeItems(r.prizes), { title: tr('IAP_THANKS') });
      else ui.toast(tr('IAP_THANKS'));
      this.fill();
      ui.refresh();
    } else if (r.status === 'cancel') ui.toast(tr('IAP_CANCELLED'));
    else if (r.status === 'pending') ui.toast(tr('IAP_PENDING'));
    else if (r.status === 'error') ui.toast(tr('IAP_FAILED'));
  }

  private async restore(): Promise<void> {
    ui.busy(true);
    let done: string[] | null;
    try {
      done = await Store.restore();
    } finally {
      ui.busy(false);
    }
    if (!this.node?.isValid) return;
    if (done === null) ui.toast(tr('IAP_RESTORE_FAIL'));
    else if (!done.length) ui.toast(tr('IAP_NOTHING'));
    else {
      ui.toast(tr('IAP_RESTORED', done.length));
      this.fill();
      ui.refresh();
    }
  }

  private buySkill(id: string): void {
    const s = App.save.data;
    const eco = App.config.eco;
    if (!spend(Skills.price(eco, id))) return;
    if (!Skills.buy(s, eco, id)) return;
    App.save.write();
    sfx('coin');
    const c = this.skills.find((k) => k.id === id);
    if (c) {
      fx.squash(c.icon);
      const plus = text(null, '+1', 44, { color: COLOR.yellow });
      fx.floatUp(c.icon.parent as Node, plus.node, 0, 40);
    }
    ui.refresh();
  }

  private buyLife(): void {
    const s = App.save.data;
    const eco = App.config.eco;
    if (!spend(eco.lives.buyOneCoins)) return;
    if (!Lives.buyOne(s, eco, now())) {
      ui.toast(tr('H_LIVES_FULL'));
      return;
    }
    App.save.write();
    sfx('coin');
    if (this.heart) fx.squash(this.heart);
    ui.refresh();
  }

  private async freeCoins(): Promise<void> {
    const s = App.save.data;
    const eco = App.config.eco;
    if (Meta.freeCoinLeft(s, eco, today()) <= 0) {
      ui.toast(tr('SHOP_AD_DONE'));
      return;
    }
    if (!this.adBtn || !(await watchAd('rv_free_coin'))) return;
    if (!Meta.takeFreeCoin(s, eco, today())) return;
    App.save.write();
    rewardGranted('rv_free_coin');
    const tf = ui.fx.getComponent(UITransform) as UITransform;
    const from = tf.convertToNodeSpaceAR(this.adBtn.node.worldPosition.clone());
    const to = tf.convertToNodeSpaceAR((this.coins.icon as Node).worldPosition.clone());
    coinsFly([from.x, from.y], this.coins.label, [to.x, to.y]);
    sfx('coins');
    ui.refresh();
  }
}

/** 一堆金币（n 枚错开叠放，1–5） */
function coinPile(parent: Node, n: number): Node {
  const root = box('pile', parent, 160, 120);
  const spots: [number, number, number][] = [
    [0, 0, 92],
    [-40, -18, 76],
    [40, -20, 76],
    [-20, 26, 70],
    [24, 30, 66],
  ];
  spots.slice(0, Math.max(1, Math.min(5, n))).reverse().forEach(([x, y, s]) => at(img(root, 'icon/coin', s, s, 'coin'), x, y));
  return root;
}
