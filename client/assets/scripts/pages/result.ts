// 过关结算页（外壳，docs/09 第 8 节「结算」、docs/polish.md 第 4 节）。整段 ≤ 2.5 秒，点任意处跳到最终状态：
//   压暗 → 面板回弹出现 → 标题牌从上面砸下来 → 三颗星一颗颗砸进星位（每颗一圈光、一把星屑、一下轻震、音一颗比一颗高）
//   → 彩纸从两角喷出、之后细雨 → 金币数字滚动 → 金币一枚枚沿弧线飞向左上的金币条、到了条子跳一下 → 按钮从下面升起，「下一关」呼吸
// 常驻：背后光芒慢慢转。时间点在 config/shell_ui.json 的 win。
import { Node, Sprite, Tween, Vec3, tween } from 'cc';
import * as Meta from '../core/meta/meta';
import * as Settle from '../core/meta/settle';
import * as Skills from '../core/meta/skills';
import { Rng } from '../core/rng/rng';
import { App } from '../services/app';
import { buzz, sfx } from '../services/audio';
import { feedback } from '../ui/feedback';
import { statKey } from '../ui/gameHost';
import { tr } from '../ui/i18n';
import { at, box, type Btn, button, capsule, COLOR, fit, fmtCoins, img, lazyImg, onTap, opacity, plate, text, textWidth, tint } from '../ui/kit';
import { kindTag, levelKind } from '../ui/levelKind';
import { after, breathe, bump, fadeTo, flyReward, popIn, rollNumber, screenShake, toLocal, worldOf } from '../ui/motion';
import { ParticleLayer } from '../ui/particles';
import { cardItem, offerAd, prizeCell, rewardGranted, skillName, watchAd } from '../ui/popups';
import { Screen } from '../ui/screen';
import { Page, ui } from '../ui/shell';
import { confettiInts, pal } from '../ui/theme';
import * as Flow from './flow';

/** 底部 Banner 广告的高度（设计单位） */
const BANNER_H = 120;

export class ResultPage extends Page {
  private d!: Flow.WinData;
  private bg!: Node;
  private content!: Node;
  private fx!: ParticleLayer;
  private skipTo: (() => void) | null = null;

  build(root: Node): void {
    this.bg = box('bg', root, Screen.W, Screen.H);
    this.content = box('content', root, Screen.W, Screen.H);
    this.fx = new ParticleLayer(root, 23, 320, 'fx');
    onTap(root, () => this.skipTo?.(), { press: 0, sound: null });
  }

  override back(): boolean {
    void Flow.afterResult(this.d, false);
    return false;
  }

  override hide(): void {
    App.platform.hideBanner();
    this.fx.clear();
  }

  /** 演出播完：连击送的卡、宝箱开出的卡依次翻面；机器人代打时翻完自己进下一关 */
  private reveal(): void {
    const d = this.d;
    Flow.revealPending(d.cards.splice(0), () => {
      Flow.askReview(d);
      Flow.autoNext(d);
    });
  }

  override show(arg?: unknown): void {
    const d = (this.d = arg as Flow.WinData);
    const quiet = Meta.adsQuiet(App.config.ads, d.level);
    if (quiet) App.platform.hideBanner();
    else App.platform.showBanner('bn_result');
    const eco = App.config.eco;
    const s = App.save.data;
    const r = d.result;
    const T = (k: string): number => Number(App.config.ui.win[k] ?? 0);
    const kind = levelKind(d.level);

    // ---- 背景：主题背景 + 压暗
    this.bg.destroyAllChildren();
    const bgH = Math.max(Screen.H, Screen.W * 1.5);
    lazyImg(this.bg, App.config.theme.images.homeBg ?? 'bg/home', (bgH * 1024) / 1536, bgH);
    const dim = tint(this.bg, Screen.W, Screen.H, pal('dim'), 'dim');
    opacity(dim).opacity = 0;
    tween(opacity(dim)).to(T('dim'), { opacity: 150 }).start();

    const c = this.content;
    c.destroyAllChildren();
    this.fx.clear();

    // 结算广告：配了 finishAd 只在难关有，看广告前先抽好奖励写在按钮上；没配就是每关「领双倍」
    const draw = eco.finishAd && r.rewarded && !quiet ? Settle.drawFinishAd(eco, kind, Skills.unlockedIds(eco, s.level), new Rng(Date.now() >>> 0)) : null;
    const prize = draw && offerAd('rv_finish') ? draw : null;
    const hasAd = eco.finishAd ? prize !== null : r.rewarded && !quiet && r.coins > 0 && offerAd('rv_double_coin');

    // ---- 版式（从下往上量）：按钮一排 → 下一关 → 奖励条；从上往下：金币条 → 标题牌 → 星星 → 成绩
    const bottom = Screen.bottom + (quiet || !App.platform.hasCapability('banner') ? 0 : BANNER_H);
    const rowY = bottom + 74;
    const nextY = rowY + 132;
    const panelW = Math.min(660, Screen.W - 40);
    const coinsCapY = Screen.cap ? Screen.headY : Screen.top - 52;
    const titleY = coinsCapY - 150;
    const panelTop = titleY - 10;
    const panelBot = nextY + 92;
    const panelH = Math.max(560, panelTop - panelBot);
    const panelY = (panelTop + panelBot) / 2 - 10;

    // 金币条（左上）：金币飞过来，到了跳一下、数字加
    const shownBefore = s.coins - (r.rewarded ? r.coins : 0) - (d.stars.first3?.coins ?? 0) - (d.chest?.kind === 'coins' ? (d.chest.coins ?? 0) : 0);
    const coinsCap = capsule(c, 196, 66, 'icon/coin', fmtCoins(Math.max(0, shownBefore)), 36, 'skin/f_hud', '99999');
    at(coinsCap.node, -Screen.W / 2 + 24 + 110, coinsCapY);
    let capShown = Math.max(0, shownBefore);

    // 光芒（面板后面，慢慢转）
    const rays = img(c, 'kit/fx_rays', panelW * 1.7, panelW * 1.7, 'rays');
    at(rays, 0, titleY - 170);
    opacity(rays).opacity = 0;

    // 面板
    const panel = plate(c, 'skin/f_popup', panelW, panelH, 'panel');
    at(panel, 0, panelY);
    const inner = box('inner', panel, panelW, panelH);
    const top = panelH / 2;

    // 标题牌（骑在面板上沿）
    const ribbonW = Math.min(560, panelW - 40);
    const ribbon = plate(c, 'skin/f_ribbon', ribbonW, 116, 'ribbon');
    at(ribbon, 0, titleY);
    const title = text(ribbon, tr('WIN_TITLE'), 54, { sharp: 2 });
    at(title.node, 0, 6);
    const lvl = text(inner, tr('UI_LEVEL', d.level), 30);
    at(lvl.node, 0, top - 92);
    if (kind !== 'normal') {
      const tw = textWidth(lvl);
      const tag = kindTag(inner, kind, 38);
      at(lvl.node, -50, top - 92);
      at(tag, -50 + tw / 2 + 70, top - 92);
    }

    // 三颗星：灰色星位先在，金星依次砸进来
    const got = Math.max(1, Math.min(3, d.stars.stars));
    const starY = top - 200;
    const starPos: [number, number][] = [0, 1, 2].map((i) => [(i - 1) * 150, starY + (i === 1 ? 24 : 0)]);
    const starSize = (i: number): number => (i === 1 ? 150 : 122);
    const stars = starPos.map(([x, y], i) => {
      const slot = img(inner, 'icon/star', starSize(i), starSize(i), 'slot');
      at(slot, x, y);
      (slot.getComponent(Sprite) as Sprite).grayscale = true;
      opacity(slot).opacity = 90;
      const st = img(inner, 'icon/star', starSize(i), starSize(i), 'star');
      at(st, x, y);
      opacity(st).opacity = 0;
      return st;
    });

    // 成绩（玩法给的：剩余步数等）+ 一句评语
    const statsLine = Object.entries(d.stats)
      .filter(([k]) => k !== 'steps')
      .map(([k, v]) => `${tr(statKey(k))} ${v}`)
      .join('   ');
    const note = text(inner, tr(got >= 3 ? 'RESULT_PERFECT' : 'RESULT_TRY_3STAR') + (statsLine ? `  ·  ${statsLine}` : ''), 30);
    at(note.node, 0, starY - 120);
    fit(note, panelW - 60, 30, 20);
    opacity(note.node).opacity = 0;

    // 奖励条：金币、宝箱、首次三星、卡
    const pillY = starY - 250;
    const pill = plate(inner, 'skin/f_inset', panelW - 60, 150, 'rewards');
    at(pill, 0, pillY);
    const coinCell = box('coins', pill, 260, 130);
    const coinLabel = text(coinCell, `+${r.coins}`, 52, { align: 'left' });
    const coinW = 88 + 14 + Math.max(70, textWidth(coinLabel)) + 12;
    coinLabel.string = '+0';
    const coinIcon = img(coinCell, 'icon/coin', 88, 88, 'icon');
    at(coinIcon, -coinW / 2 + 44, 0);
    at(coinLabel.node, -coinW / 2 + 88 + 14, 0);
    if (r.doubled) {
      const x2 = plate(coinCell, 'skin/f_tag_hard', 70, 40, 'x2');
      at(text(x2, '×2', 26, { outline: null }).node, 0, 2);
      at(x2, coinW / 2 - 16, 50);
    }
    const extras: Node[] = [];
    const chest = d.chest;
    if (chest && chest.kind === 'skill' && chest.skill) extras.push(prizeCell(pill, { icon: `icon/skill_${chest.skill}`, amount: '×1' }, 88));
    if (chest && chest.kind === 'coins') extras.push(prizeCell(pill, { icon: 'icon/gift', amount: `+${chest.coins}` }, 88));
    const f3 = d.stars.first3;
    if (f3) {
      const cell = prizeCell(pill, { icon: 'icon/first3', amount: `+${f3.coins}` }, 88);
      const cap = text(cell, tr('RESULT_FIRST_3STAR'), 18, { color: COLOR.yellow });
      at(cap.node, 0, 64);
      fit(cap, 120, 18, 13);
      extras.push(cell);
      for (const id of f3.skills) extras.push(prizeCell(pill, { icon: `icon/skill_${id}`, amount: '×1' }, 88));
    }
    for (const card of d.cards) extras.push(prizeCell(pill, cardItem(card), 88));
    let first: Node = coinCell;
    let firstW = coinW + 16;
    if (!r.rewarded) {
      coinCell.active = false;
      const noReward = box('note', pill, 10, 130);
      const maxW = extras.length > 0 ? panelW - 120 - extras.length * 116 : panelW - 120;
      const l = text(noReward, tr('UI_REPLAY_NO_REWARD'), 30);
      fit(l, maxW, 30, 20);
      firstW = Math.min(maxW, textWidth(l)) + 20;
      first = noReward;
    }
    const cells = [first, ...extras];
    const widths = cells.map((_n, i) => (i === 0 ? firstW : 116));
    const total = widths.reduce((a, b) => a + b, 0);
    const rowK = Math.min(1, (panelW - 90) / total);
    let x = -total / 2;
    cells.forEach((cell, i) => {
      at(cell, (x + widths[i] / 2) * rowK, 0);
      cell.setScale(rowK, rowK, 1);
      x += widths[i];
    });

    // ---- 按钮：下一关（绿，大）；下面一排主页（蓝）+ 看广告领奖（黄）
    let adBtn: Btn | null = null;
    const bw = hasAd ? 330 : 360;
    const coinsFlyTo = (n: number, from: { x: number; y: number }, amount: number): void => {
      // 一枚枚金币沿弧线飞向金币条（最多 8 枚），最后一枚到时数字正好对上
      const target = toLocal(c, worldOf(coinsCap.icon ?? coinsCap.node));
      const k = Math.max(1, Math.min(8, n));
      for (let i = 0; i < k; i++) {
        const coin = img(c, 'icon/coin', 58, 58, 'flyCoin');
        at(coin, from.x, from.y);
        const part = i === k - 1 ? amount - Math.floor(amount / k) * (k - 1) : Math.floor(amount / k);
        flyReward(coin, target, 0.6, i * 0.05, i % 2 ? 1 : -1, () => {
          coin.destroy();
          capShown += part;
          coinsCap.set(fmtCoins(capShown));
          bump(coinsCap.node, 1.15, 0.16);
          sfx('coin', 0, 0.5);
        }, 90, i + 1);
      }
    };
    if (hasAd) {
      adBtn = button(c, {
        color: 'yellow',
        w: bw,
        h: 92,
        icon: 'kit/ic_video',
        fontSize: 32,
        label: prize ? (prize.kind === 'coins' ? tr('FINISH_AD_COINS', prize.amount) : tr('FINISH_AD_SKILL', skillName(prize.id ?? ''), prize.amount)) : tr('WIN_DOUBLE'),
        onTap: async () => {
          if (!adBtn || !adBtn.enabled) return;
          const from = toLocal(c, worldOf(coinIcon));
          if (prize) {
            if (!(await watchAd('rv_finish'))) return;
            Settle.grantFinishAd(s, prize);
            App.save.write();
            rewardGranted('rv_finish');
            adBtn.setEnabled(false);
            if (prize.kind === 'coins') {
              rollNumber(coinLabel, r.coins, r.coins + prize.amount, 0.5, (v) => `+${v}`);
              coinsFlyTo(6, from, prize.amount);
            } else ui.toast(tr('FINISH_AD_GOT', skillName(prize.id ?? ''), prize.amount));
            sfx('coins');
            return;
          }
          if (!(await watchAd('rv_double_coin'))) return;
          const extra = Settle.doubleCoins(s, eco, r);
          App.save.write();
          rewardGranted('rv_double_coin');
          adBtn.setEnabled(false);
          rollNumber(coinLabel, r.coins, r.coins + extra, 0.5, (v) => `+${v}`);
          coinsFlyTo(6, from, extra);
          sfx('coins');
        },
      });
    }
    const next = button(c, { color: 'green', w: 520, h: 124, label: tr('UI_NEXT_LEVEL'), fontSize: 58, onTap: () => void Flow.afterResult(d, true) });
    at(next.node, 0, nextY);
    const home = button(c, { color: 'blue', w: bw, h: 92, label: tr('RETURN_HOME'), onTap: () => void Flow.afterResult(d, false) });
    const row = [home, adBtn].filter((b): b is Btn => b !== null);
    row.forEach((b, i) => at(b.node, (i - (row.length - 1) / 2) * (bw + 18), rowY));
    const buttons = [next.node, ...row.map((b) => b.node)];
    const btnHome = buttons.map((b) => b.position.clone());

    // ---- 时间表
    const coinsAt = Math.max(T('coinsAt'), T('starAt') + (got - 1) * T('starGap') + 0.35);
    const flyAt = Math.max(T('flyAt'), coinsAt + T('coinsRoll') + 0.05);
    const buttonsAt = Math.max(T('buttonsAt'), coinsAt + 0.3);
    const worldC = (n: Node): { x: number; y: number } => toLocal(c, worldOf(n));
    let flown = false;

    const settleIdle = (): void => {
      tween(rays).repeatForever(tween(rays).by(9, { angle: 360 })).start();
      breathe(next.node, 0.04, 1.2);
      stars.forEach((st, i) => i < got && breathe(st, 0.03, 1.6, i * 0.25));
    };

    const finalState = (): void => {
      this.skipTo = null;
      for (const nd of [panel, ribbon, rays, note.node, pill, coinLabel.node, ...stars, ...buttons, ...extras]) {
        Tween.stopAllByTarget(nd);
        Tween.stopAllByTarget(opacity(nd));
      }
      panel.setScale(1, 1, 1);
      opacity(panel).opacity = 255;
      ribbon.setScale(1, 1, 1);
      ribbon.angle = 0;
      at(ribbon, 0, titleY);
      opacity(ribbon).opacity = 255;
      opacity(rays).opacity = 170;
      stars.forEach((st, i) => {
        st.setScale(1, 1, 1);
        st.angle = 0;
        opacity(st).opacity = i < got ? 255 : 0;
      });
      opacity(note.node).opacity = 255;
      opacity(pill).opacity = 255;
      coinLabel.string = r.rewarded ? `+${r.coins}` : '';
      for (const e of extras) {
        e.active = true;
        e.setScale(rowK, rowK, 1);
        opacity(e).opacity = 255;
      }
      buttons.forEach((b, i) => {
        b.active = true;
        b.setScale(1, 1, 1);
        b.setPosition(btnHome[i]);
        opacity(b).opacity = 255;
      });
      if (!flown) {
        flown = true;
        capShown = s.coins;
        coinsCap.set(fmtCoins(capShown));
      }
      settleIdle();
      this.reveal();
    };
    this.skipTo = finalState;
    const live = (): boolean => this.skipTo !== null;

    // 0. 起始状态
    opacity(panel).opacity = 0;
    opacity(ribbon).opacity = 0;
    opacity(pill).opacity = 0;
    for (const e of extras) e.active = false;
    for (const b of buttons) b.active = false;

    // 1. 面板回弹出现、光芒亮起
    sfx('win');
    popIn(panel, T('dim'), T('panel'), 0.7, 2.0);
    tween(opacity(rays)).delay(T('dim')).to(0.4, { opacity: 170 }).start();

    // 2. 标题牌从上面砸下来、晃两下
    after(c, T('title'), () => {
      if (!live()) return;
      opacity(ribbon).opacity = 255;
      at(ribbon, 0, titleY + 300);
      ribbon.setScale(1.15, 1.15, 1);
      tween(ribbon)
        .to(0.26, { position: new Vec3(0, titleY, 0), scale: new Vec3(1, 1, 1) }, { easing: 'quadIn' })
        .call(() => {
          if (!live()) return;
          screenShake(c, 0.22);
          buzz('light');
          const p = worldC(ribbon);
          this.fx.sim.dust(p.x - ribbonW * 0.35, p.y - 50, 4, 30);
          this.fx.sim.dust(p.x + ribbonW * 0.35, p.y - 50, 4, 30);
        })
        .to(0.1, { scale: new Vec3(1.06, 0.92, 1) }, { easing: 'quadOut' })
        .to(0.18, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
        .start();
    });

    // 3. 星星一颗颗砸进星位（没拿到的灰色星位留着、不响）
    stars.forEach((st, i) => {
      if (i >= got) return;
      after(c, T('starAt') + i * T('starGap'), () => {
        if (!live()) return;
        st.setScale(2.4, 2.4, 1);
        st.angle = -120;
        tween(opacity(st)).to(0.08, { opacity: 255 }).start();
        tween(st)
          .to(0.2, { scale: new Vec3(0.88, 0.88, 1), angle: 0 }, { easing: 'quadIn' })
          .call(() => {
            if (!live()) return;
            const p = worldC(st);
            this.fx.sim.ring(p.x, p.y, 150 + i * 30, 0xfff3b0, 0.38);
            this.fx.sim.stars(p.x, p.y, 8 + i * 3, 26, 360);
            this.fx.sim.glow(p.x, p.y, 120, 0xfff6d0, 0.3);
            feedback(i === 2 ? 'big' : 'success', 0.4 + i * 0.25, c);
            sfx('star');
            sfx('hit', [0, 3, 6][i] ?? 6, 0.8);
          })
          .to(0.14, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
          .start();
      });
    });
    after(c, T('starAt'), () => live() && fadeTo(note.node, 255, 0.25));

    // 4. 彩纸：两角喷一次，之后细雨
    after(c, T('confetti'), () => {
      if (!live() && !flown) return;
      const cols = confettiInts();
      this.fx.sim.confettiBurst(-Screen.W / 2 - 10, Screen.bottom + 200, 70, cols, 64, 18, 1800);
      this.fx.sim.confettiBurst(Screen.W / 2 + 10, Screen.bottom + 200, 70, cols, 116, 18, 1800);
      sfx('firework');
      let k = 0;
      const rain = (): void => {
        if (!c.isValid || !c.activeInHierarchy || k++ > 10) return;
        this.fx.sim.confettiRain(0, Screen.H / 2 + 30, Screen.W, 8, cols);
        after(c, 0.35, rain);
      };
      after(c, 0.6, rain);
    });

    // 5. 奖励条亮起、金币滚动，宝箱开出的东西依次弹进来
    after(c, coinsAt, () => {
      if (!live()) return;
      fadeTo(pill, 255, 0.2);
      if (r.rewarded) {
        rollNumber(coinLabel, 0, r.coins, T('coinsRoll'), (v) => `+${v}`);
        sfx('coins');
      }
      extras.forEach((e, i) => {
        e.active = true;
        popIn(e, 0.1 + i * 0.08, 0.28, 0.4, 2.4, rowK);
      });
    });

    // 6. 金币飞向金币条
    after(c, flyAt, () => {
      if (!live() || flown) return;
      flown = true;
      const gain = s.coins - capShown;
      if (gain > 0) coinsFlyTo(Math.ceil(gain / 10), worldC(coinIcon), gain);
    });

    // 7. 按钮从下往上升起，「下一关」呼吸；之后进入常驻状态、翻开送的卡
    after(c, buttonsAt, () => {
      if (!live()) return;
      buttons.forEach((b, i) => {
        b.active = true;
        b.setPosition(btnHome[i].x, btnHome[i].y - 100, 0);
        opacity(b).opacity = 0;
        tween(b).delay(i * 0.07).to(0.3, { position: btnHome[i] }, { easing: 'backOut' }).start();
        tween(opacity(b)).delay(i * 0.07).to(0.18, { opacity: 255 }).start();
      });
    });
    after(c, Math.max(buttonsAt + 0.45, flyAt + 0.8), () => {
      if (!live()) return;
      this.skipTo = null;
      settleIdle();
      this.reveal();
    });
  }
}
