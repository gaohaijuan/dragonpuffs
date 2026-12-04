// 局内流程（外壳，换玩法照用）：开局说明、第一步、道具、暂停 / 离开、复活 / 失败、过关结算。
// 界面只调这里，这里调 core；存档在关键节点立即写。玩法相关的只有三处，都从玩法块取：道具效果（GameView.useSkill）、
// 失败原因的文案（GameplayModule.loseKey / reviveKey）、开局说明的配图（tipArt）。
import { Color, Node, Sprite, tween } from 'cc';
import type { OfferDef } from '../core/config';
import * as Album from '../core/meta/album';
import * as Cards from '../core/meta/cards';
import * as Daily from '../core/meta/daily';
import * as DailyChallenge from '../core/meta/dailyChallenge';
import * as LevelChest from '../core/meta/levelChest';
import * as Lives from '../core/meta/lives';
import * as Meta from '../core/meta/meta';
import * as Offers from '../core/meta/offers';
import * as PlayerData from '../core/meta/playerData';
import type { CardResult } from '../core/meta/save';
import * as Settle from '../core/meta/settle';
import * as Skills from '../core/meta/skills';
import * as Stars from '../core/meta/stars';
import * as Tasks from '../core/meta/tasks';
import { Rng } from '../core/rng/rng';
import * as TestMode from '../devtools/testMode';
import { App } from '../services/app';
import * as Store from '../services/store';
import { playMusic, sfx } from '../services/audio';
import { adNow, now, today } from '../services/clock';
import { clearRunLater, pendingRun } from '../services/run';
import { gameplay } from '../ui/gameHost';
import { tr } from '../ui/i18n';
import { COLOR, at, box, button, fit, hex, img, keyButton, plate, progressBar, rounded, text } from '../ui/kit';
import { levelKind, potsOf } from '../ui/levelKind';
import { fadeTo } from '../ui/motion';
import * as fx from '../ui/fx';
import { closeAllPopups, openPopup, popupCount } from '../ui/popup';
import { agePopup, confirmLeave, giftPopup, livesPopup, needCoins, offerAd, revealCards, rewardGranted, settingsPopup, skillKey, skillName, spend, watchAd } from '../ui/popups';
import { ui } from '../ui/shell';
import type { PlayPage } from './play';

const rng = new Rng(Date.now() >>> 0);

/** 局内送出的卡（连击）：当场提示，结算时翻 */
const pendingCards: CardResult[] = [];

/** 主线关（不是每日挑战）：扣命、记失败、动档位只算主线 */
function isMain(g: PlayPage): boolean {
  return !g.arg.daily;
}

/**
 * 统计（docs/05 第 7 节）：记一条这一局的事件。level_name 是 Analytics 推荐事件 level_start / level_end 的参数。
 * 机器人代打、测试模式不记，不混进正式的关卡漏斗
 */
function trackRun(g: PlayPage, event: string, extra: Record<string, string | number | boolean> = {}): void {
  if (App.flags.autoplay || TestMode.isOn()) return;
  const mode = g.arg.daily ? 'daily' : 'main';
  App.platform.track(event, { level_name: mode === 'main' ? String(g.arg.level) : mode, level: g.arg.level, mode, game: App.rules.id, ...extra });
}

// ---------------------------------------------------------------- 开始

/** 从主页 / 选关开始一关：生命不够弹生命弹窗（docs/01） */
export function startLevel(level: number): void {
  // 第一次要用到广告之前问年龄（第 1 关不问：先让玩家玩上；docs/06 第 4 节）
  if (level >= 2 && App.platform.needsAge()) {
    agePopup(() => startLevel(level));
    return;
  }
  // 关卡不循环：全部通关以后不再进关，提示新关卡敬请期待（docs/01 4.12）
  if (Meta.allCleared(level, App.config.levelCount)) {
    ui.toast(tr('UI_ALL_CLEAR_TIP'));
    return;
  }
  if (!Lives.canStart(App.save.data, App.config.eco, level, now())) {
    livesPopup();
    return;
  }
  pendingCards.length = 0;
  ui.go('game', { level });
}

/**
 * 主页：上次 App 被关掉时有一局主线没打完（services/run.ts 存着现场，docs/01 4.2）。弹窗问接着打（不扣命）还是放弃（按中途离开算）。
 * 弹了返回 true
 */
export function offerResume(): boolean {
  const run = pendingRun();
  if (!run || popupCount() > 0) return false;
  // 已经赢了、没来得及结算就被关掉（#4）：不问，直接进场结算（问了玩家点「放弃」反倒扣命）
  if (run.won) {
    pendingCards.length = 0;
    ui.go('game', { level: run.level, resume: true });
    return true;
  }
  const s = App.save.data;
  const eco = App.config.eco;
  // fresh（只用了道具、没走步）的现场不算开局，放弃不扣命
  const costs = !run.fresh && Lives.enabled(eco) && run.level > eco.lives.freeUntilLevel && !Lives.isUnlimited(s, now());
  resumePopup(run.level, costs, () => {
    pendingCards.length = 0;
    ui.go('game', { level: run.level, resume: true });
  }, () => {
    // 放弃：主档写成功了才清现场（#8）；写失败时现场留着，下次启动按存档核对
    Meta.settleAbandoned(s, eco, now());
    clearRunLater();
    App.save.write();
    ui.refresh();
  });
  return true;
}

/** 断局续玩弹窗本身：costs = 放弃要扣一条命（显示扣命提示） */
function resumePopup(level: number, costs: boolean, onKeep: () => void, onQuit: () => void): void {
  const p = openPopup({ w: 600, h: costs ? 500 : 460, title: tr('RESUME_TITLE'), noClose: true });
  const line = text(p.body, tr('RESUME_LINE', level), 34, { width: 520 });
  at(line.node, 0, costs ? 120 : 100);
  const keep = button(p.body, {
    color: 'green',
    w: 440,
    h: 100,
    label: tr('H_KEEP_PLAYING'),
    fontSize: 40,
    onTap: () => {
      p.close();
      onKeep();
    },
  });
  at(keep.node, 0, costs ? -10 : -30);
  const quit = button(p.body, {
    color: 'blue',
    w: 440,
    h: 88,
    label: tr('H_GIVE_UP'),
    fontSize: 34,
    onTap: () => {
      p.close();
      onQuit();
    },
  });
  at(quit.node, 0, costs ? -122 : -142);
  if (costs) {
    // 扣命：浅紫小牌上一颗心 + 「−1」（复测 1.3.7：原来底部一行小粉字看不清）
    const pill = plate(p.body, 'a/tab_inactive', 200, 60, 'cost');
    at(pill, 0, -200);
    at(img(pill, 'icon/heart', 48, 48, 'heart'), -44, 2);
    at(text(pill, '-1', 36, { color: hex('#E8473A'), outline: COLOR.white, outlineWidth: 4 }).node, 30, 3);
  }
}

/**
 * 进每日挑战。pay 不给 = 当天的免费次（第一步有效操作时才记）；ad / coins = 重试，关卡读出来了才记账（payDaily）。
 * 挑战日在这里定好带进局里，过了零点也按这一天结算
 */
export function startDaily(pay?: 'ad' | 'coins'): void {
  pendingCards.length = 0;
  const s = App.save.data;
  const eco = App.config.eco;
  const day = today();
  if (pay && DailyChallenge.canStartFree(s, day)) pay = undefined;
  const level = DailyChallenge.levelFor(day, s.level, eco.dailyChallenge.levelStep, App.config.levelCount);
  ui.go('game', { level, daily: true, day, pay });
}

function dailyDay(g: PlayPage): number {
  return g.arg.day ?? today();
}

/** 关卡读出来以后记每日挑战重试的账。记不上（金币不够了、这天已经过了）回挑战页，返回 false */
export function payDaily(g: PlayPage): boolean {
  if (!g.arg.daily || !g.arg.pay) return true;
  const s = App.save.data;
  if (!DailyChallenge.enter(s, App.config.eco, dailyDay(g), g.arg.pay)) {
    ui.go('daily');
    return false;
  }
  App.save.write();
  return true;
}

export function onLevelStart(g: PlayPage): void {
  playMusic();
  const s = App.save.data;
  if (App.flags.autoplay && !g.arg.daily) {
    g.showIntro();
    return;
  }
  trackRun(g, 'level_start', { resumed: g.moved, coins: s.coins });
  if (g.arg.daily) return;
  const lvl = g.arg.level;
  const tips: string[] = [];
  // 新手保护期：这一关输过再进，送 1 个道具（docs/01 4.2b）；续局不送
  const gift = g.moved ? null : Skills.retryGift(s, App.config.eco, lvl);
  if (gift) App.save.write();
  g.tutor = '';
  // 这一关要弹的说明（shell_ui.json 的 tips：关卡号 → 文案键，逗号隔开）
  const extra = App.config.ui.tips[String(lvl)];
  if (extra) for (const key of extra.split(',')) tips.push(key.trim());
  // 关卡数据里写了新机制（LevelBase.mechanics）：第一次碰到也弹说明
  for (const m of g.lv.mechanics ?? []) tips.push(`TIP_${m.toUpperCase()}`);
  // 解锁关的新技能：不弹窗，等第一次能用上时压暗全屏强制教（checkTutorial）
  for (const id of Skills.ids(App.config.eco)) {
    if (Skills.unlockLevel(App.config.eco, id) === lvl && !PlayerData.tipSeen(s, `skill_${id}`)) g.tutor = id;
  }
  const show = (i: number): void => {
    const key = tips[i];
    if (key === undefined) return g.showIntro();
    if (PlayerData.tipSeen(s, key)) return show(i + 1);
    PlayerData.markTip(s, key);
    App.save.write();
    g.paused = true;
    tipPopup(key, () => {
      g.paused = false;
      show(i + 1);
    });
  };
  fx.delay(g.node, App.config.ui.tutorial.delay, () => {
    if (!gift) return show(0);
    g.paused = true;
    giftPopup([gift], 1, () => {
      g.paused = false;
      g.refreshSkills();
      show(0);
    }, 'RETRY_GIFT_TITLE', 'RETRY_GIFT_LINE');
  });
}

/** 一条说明：上面一张图（玩法块拼的配图，没有就用星星），下面一句话，「知道了」 */
function tipPopup(key: string, done: () => void): void {
  const p = openPopup({ w: 600, h: 580, title: tr('MECH_TITLE'), onClose: done });
  const art = gameplay().tipArt(p.body, key);
  if (art) {
    at(art, 0, 112);
    fx.popIn(art, 0.15, 0.4);
  } else {
    const icon = img(p.body, 'icon/star', 190, 190, 'icon');
    at(icon, 0, 110);
    fx.breathe(icon, 0.06, 1.2);
  }
  const l = text(p.body, tr(key), 36, { width: 540 });
  at(l.node, 0, -76);
  const ok = button(p.body, { color: 'green', w: 380, h: 104, label: tr('GOT_IT'), onTap: () => p.close() });
  at(ok.node, 0, -202);
}

/** 新技能的强制教学：这一关第一次能用上它时开始 */
export function checkTutorial(g: PlayPage): void {
  const id = g.tutor;
  if (!id || g.ended || g.paused || g.ending || popupCount() > 0 || App.flags.autoplay || !g.view || g.view.busy()) return;
  if ((g.used[id] ?? 0) > 0) {
    g.tutor = '';
    return;
  }
  if (g.view.tutorReady && !g.view.tutorReady(id)) return;
  const s = App.save.data;
  PlayerData.markTip(s, `skill_${id}`);
  App.save.write();
  g.startTutorial(id, () => useSkill(g, id, true));
}

/** 第一步有效操作：记下正在打哪关（中途直接关掉 App 下次启动补扣命，docs/01 4.2）；每日挑战的免费次这时才记 */
export function onFirstMove(g: PlayPage): void {
  const s = App.save.data;
  if (!g.arg.daily) {
    s.playing = g.arg.level;
    App.save.write();
    return;
  }
  const day = dailyDay(g);
  if (DailyChallenge.isFree(s, day)) {
    DailyChallenge.enter(s, App.config.eco, day, 'free');
    App.save.write();
  }
}

// ---------------------------------------------------------------- 道具

/** 道具真的生效那一刻扣次数（免费次、库存）：扣成了记进本关用量、写存档、响音效；扣不成返回 false */
function payFor(g: PlayPage, id: string, tutorial: boolean): () => boolean {
  return () => {
    const s = App.save.data;
    const u = g.used[id] ?? 0;
    if (!Skills.tryUse(s, App.config.eco, id, u, today(), g.freeLevelId, g.usedAll).ok) return false;
    g.used[id] = u + 1;
    if (tutorial) g.freebies++;
    App.save.write();
    g.refreshSkills();
    sfx(id);
    trackRun(g, 'skill_use', { skill: id, tutorial: tutorial ? '1' : '0' });
    g.saveRun();
    return true;
  };
}

/**
 * 点道具键：没解锁响错误音；次数用完提示；没库存弹购买；能用就交给玩法块（GameView.useSkill）。
 * 要点目标的道具（锤子）：再点一次同一个键 = 收起。返回 true = 用上了或正在等点目标
 */
export function useSkill(g: PlayPage, id: string, tutorial = false): boolean {
  const v = g.view;
  if (!v || g.ended || g.ending || g.paused || v.status() !== 'playing') return false;
  if (g.targeting === id) {
    v.cancelSkill();
    return false;
  }
  if (g.targeting) v.cancelSkill();
  const s = App.save.data;
  const eco = App.config.eco;
  const lvl = g.arg.daily ? s.level : Math.max(s.level, g.arg.level);
  if (!Skills.isUnlocked(eco, id, App.unlockLevel(lvl))) {
    sfx('error');
    return false;
  }
  // 先查能不能用（不扣）；真的生效那一刻才扣（payFor）。先换天：过了零点两边看的每日免费次一致
  Daily.roll(s, today());
  const why = Skills.canUse(s, eco, id, g.used[id] ?? 0, g.freeLevelId, g.usedAll);
  if (why === 'limit') ui.toast(tr('UI_TOOL_LIMIT'));
  else if (why === 'empty') {
    if (Skills.paidOnly(eco, id)) slotPopup(g, id);
    else buySkill(g, id);
  }
  if (why) return false;
  const pay = payFor(g, id, tutorial);
  const r = v.useSkill(id, pay);
  // 正在算别的（分帧求解）：这次不理
  if (r === 'busy') return false;
  if (r === 'target') {
    g.targeting = id;
    g.refreshSkills();
    return true;
  }
  if (r) {
    ui.toast(tr(r));
    return false;
  }
  return true;
}

/**
 * 加栖位没库存（docs/01 1.6，喷喷小龙的主要广告收入）：主按钮看广告直接加一个（rv_slot，不限次数），
 * 次按钮金币，价格按这一关第几次加（economy.json 的 slotCoins：第 5 个栖位 300、第 6 个 600）。付完马上用上
 */
function slotPopup(g: PlayPage, id: string): void {
  const eco = App.config.eco;
  const hasAds = offerAd('rv_slot');
  const p = openPopup({ w: 600, h: hasAds ? 580 : 460, title: tr('SLOT_BUY_TITLE') });
  // 加栖位的绿色果冻键 + 光芒（效果图 ui_page_slot：看广告是黄色主键，金币是薄荷次键）
  fx.rays(p.body, 340).setSiblingIndex(1);
  const icon = img(p.body, skillKey(id), 230, 230, 'icon');
  at(icon, 0, hasAds ? 116 : 66);
  fx.breathe(icon, 0.05, 1.3);
  const prices = eco.slotCoins ?? [Skills.price(eco, id)];
  const price = prices[Math.min(prices.length - 1, g.used[id] ?? 0)];
  const take = (): void => {
    Skills.add(App.save.data, id, 1);
    App.save.write();
    p.close();
    g.refreshSkills();
    useSkill(g, id);
  };
  // 复测 1.3.9：两键整体再下移 30（定稿两键中心约在屏高 55%、64%）
  let y = -70;
  if (hasAds) {
    const ad = button(p.body, {
      color: 'yellow',
      w: 440,
      h: 104,
      icon: 'kit/ic_video',
      label: tr('SLOT_AD'),
      fontSize: 40,
      onTap: async () => {
        if (!(await watchAd('rv_slot'))) return;
        rewardGranted('rv_slot');
        take();
      },
    });
    at(ad.node, 0, y);
    fx.breathe(ad.node, 0.03, 1.2);
    y -= 122;
  }
  const buy = button(p.body, {
    color: hasAds ? 'mint' : 'green',
    w: 400,
    h: 90,
    icon: 'icon/coin',
    label: String(price),
    fontSize: 36,
    onTap: () => {
      if (!spend(price)) return;
      App.platform.track('spend_virtual_currency', { item_name: id, virtual_currency_name: 'coins', value: price });
      sfx('coin');
      take();
    },
  });
  at(buy.node, 0, y);
}

/** 数量为 0：金币买，金币不够则看广告得 1 个（docs/01）；这一版没有广告时只有金币买，弹窗矮一截 */
function buySkill(g: PlayPage, id: string): void {
  const eco = App.config.eco;
  const hasAds = offerAd('rv_tool');
  const dy = hasAds ? 0 : -55;
  const p = openPopup({ w: 600, h: hasAds ? 600 : 490, title: tr('SKILL_BUY_TITLE', skillName(id)) });
  // 道具果冻键 + 光芒（效果图 ui_page_booster_buy：金币绿键在上、看广告黄键在下；主图占面板上半）
  fx.rays(p.body, 420).setSiblingIndex(1);
  const icon = img(p.body, skillKey(id), 250, 250, 'icon');
  at(icon, 0, 122 + dy);
  fx.breathe(icon, 0.05, 1.3);
  const price = Skills.price(eco, id);
  const buy = button(p.body, {
    color: 'green',
    w: 420,
    h: 100,
    icon: 'icon/coin',
    label: String(price),
    onTap: () => {
      if (!spend(price)) return;
      Skills.buy(App.save.data, eco, id);
      App.save.write();
      sfx('coin');
      p.close();
      g.refreshSkills();
      // 买了就是要用：直接用上，不用再点一次道具键
      useSkill(g, id);
    },
  });
  at(buy.node, 0, -60 + dy);
  if (!hasAds) return;
  const ad = button(p.body, {
    color: 'yellow',
    w: 420,
    h: 92,
    icon: 'kit/ic_video',
    label: tr('SKILL_AD', Skills.adGrant(eco, id)),
    onTap: async () => {
      if (!(await watchAd('rv_tool'))) return;
      Skills.add(App.save.data, id, Skills.adGrant(eco, id));
      App.save.write();
      rewardGranted('rv_tool');
      p.close();
      g.refreshSkills();
      useSkill(g, id);
    },
  });
  at(ad.node, 0, -170);
}

// ---------------------------------------------------------------- 暂停、离开

export function pause(g: PlayPage): void {
  // 已经赢了、庆祝和结算还没出（收块动画 + 0.6 秒）：不弹暂停，免得点「回主页」被当成中途离开扣命（#4）
  if (g.ended || g.ending || g.view?.status() === 'won') return;
  g.paused = true;
  settingsPopup('pause', {
    onClose: () => {
      g.paused = false;
    },
    onHome: () => {
      // 机器人连打中回主页 = 停下
      App.flags.autoplay = false;
      leave(g, () => ui.go(g.arg.daily ? 'daily' : 'home'));
    },
    onRetry: () => leave(g, () => restart(g)),
  });
}

/** 走过步时离开 / 重试要扣命，先确认（docs/01） */
function leave(g: PlayPage, then: () => void): void {
  const s = App.save.data;
  const eco = App.config.eco;
  const costs = Lives.enabled(eco) && isMain(g) && g.moved && g.arg.level > eco.lives.freeUntilLevel && !Lives.isUnlimited(s, now());
  const go = (): void => {
    g.ended = true;
    endRun(g);
    if (isMain(g) && g.moved) {
      Lives.lose(s, eco, g.arg.level, true, now());
      Meta.failLevel(s, eco, g.arg.level);
    }
    App.save.write();
    then();
  };
  if (costs) confirmLeave(go);
  else go();
}

function restart(g: PlayPage): void {
  if (g.arg.daily) {
    ui.go('daily');
    return;
  }
  if (!Lives.canStart(App.save.data, App.config.eco, g.arg.level, now())) {
    ui.go('home');
    livesPopup();
    return;
  }
  // 上一局局内拿到的卡（已经发过、当场提示过）不再带进这一局的结算
  pendingCards.length = 0;
  ui.go('game', { level: g.arg.level });
}

/** 按频控弹一次插屏；真播出来了才记（没拉到广告不算一次）。出错按没播处理 */
async function tryInterstitial(placement: string, level: number, replay: boolean): Promise<void> {
  const s = App.save.data;
  // 买了去广告：不出插屏（激励广告是玩家自己点的，照样有）
  if (Store.adsRemoved()) return;
  if (!Meta.shouldShowInterstitial(s, App.config.ads, level, adNow(s.ads), today(), replay)) return;
  let shown = false;
  ui.busy(true);
  try {
    shown = await App.platform.showInterstitial(placement);
  } catch (e) {
    console.warn('插屏出错', e);
  } finally {
    ui.busy(false);
  }
  if (!TestMode.isOn()) App.platform.track('ad_interstitial', { level_name: String(level), shown: shown ? '1' : '0' });
  if (shown) {
    Meta.markInterstitial(s, level, adNow());
    App.save.write();
  }
}

/** 一局结束（过关、失败、离开）都要做的：最高连击记进存档、清续局现场、记每日任务；won = 过关 */
function endRun(g: PlayPage, won = false): void {
  const s = App.save.data;
  s.playing = 0;
  // 续局现场要等存档写成功了才清（主档写失败后马上重启，现场还在就能接着打）
  clearRunLater();
  s.bestCombo = Math.max(s.bestCombo, g.combo.best);
  if (g.moved && !g.tallied) Meta.countGame(s, today());
  if (g.tallied) return;
  g.tallied = true;
  // 统计：一局一条（result：win 过关、fail 输了、quit 中途离开；seconds 是局内时钟）
  const result = won ? 'win' : g.view?.status() === 'lost' ? 'fail' : 'quit';
  trackRun(g, 'level_end', { success: won ? 1 : 0, result, moves: g.steps, seconds: Math.round(g.clock), coins: s.coins });
  const eco = App.config.eco;
  // 每日任务的计数（任务 id 在 economy.json 的 tasks.pool）
  Tasks.add(s, eco, today(), 'clear', g.cleared);
  Tasks.add(s, eco, today(), 'combo', g.combo.best);
  Tasks.add(s, eco, today(), 'play');
}

// ---------------------------------------------------------------- 连击送卡

export function comboCard(g: PlayPage): void {
  const s = App.save.data;
  const eco = App.config.eco;
  const rarity = Cards.rollRarity(eco, eco.chest.cardRates, rng);
  const card = Cards.give(s, eco, Cards.pick(s, Album.pool(eco, App.config.cards, s.level), rarity, rng));
  pendingCards.push(card);
  App.save.write();
  fx.delay(g.fxLayer(), 0.45, () => {
    const tip = text(g.fxLayer(), tr('UI_COMBO_CARD'), 44, { color: COLOR.yellow });
    at(tip.node, 0, -120);
    fx.popIn(tip.node, 0, 0.3);
    fx.bob(tip.node, 6, 1.2);
    fadeTo(tip.node, 0, 0.3, 1.2, () => tip.node.destroy());
    sfx('card');
  });
}

// ---------------------------------------------------------------- 失败、复活

/**
 * 输了（场地落定、停了 lose.pause 秒之后调）：震屏 → 复活页（每局最多 reviveMax 次：第一次看广告，之后用金币，
 * 没广告时直接用金币）→ 放弃 → 失败页。机器人代打直接重打
 */
export function lose(g: PlayPage): void {
  g.loseImpact();
  if (App.flags.autoplay && !g.arg.daily) {
    autoRetry(g);
    return;
  }
  const cfg = App.config.ui.lose;
  const v = g.view;
  fx.delay(g.node, 0.35, () => {
    // 卡住（没步可走）：不判输，用道具救或重来（docs/01 1.5，果园 Flow.lose）；时间到、步数用完才走复活 / 失败
    if (v?.rescueSkills && v.result().reason === 'stuck') stuckPopup(g, 'UI_LOSE_STUCK');
    else if (g.revives < cfg.reviveMax && v?.canRevive?.() !== false) revivePopup(g);
    else failPopup(g);
  });
}

/**
 * 还有步能走、但已经过不了（死局，玩法块分帧查出来的）：和没步可走一样弹「卡住了」（docs/01 1.5）。代打直接重来
 */
export function deadEnd(g: PlayPage): void {
  if (g.ended || g.ending || g.paused || popupCount() > 0 || g.view?.status() !== 'playing') return;
  if (App.flags.autoplay) {
    if (!g.arg.daily) autoRetry(g);
    return;
  }
  stuckPopup(g, 'UI_DEAD_END');
}

/**
 * 卡住了（果园 stuckPopup）：不扣命、不算输。玩法块给的救场道具（撤销、加位置……）走道具的正常流程（免费次、库存、金币、看广告），
 * 用成了关掉弹窗接着玩；没用成（弹了购买）弹窗还在，买完再点。重新开始、回主页算这一关没过（走过步扣命，先确认）
 */
function stuckPopup(g: PlayPage, why: string): void {
  const v = g.view;
  if (!v) return;
  g.paused = true;
  const s = App.save.data;
  const eco = App.config.eco;
  const lvl = g.arg.daily ? s.level : Math.max(s.level, g.arg.level);
  const p = openPopup({ w: 640, h: 760, title: tr('STUCK_TITLE'), noClose: true });
  const line = text(p.body, tr(why), 38, { width: 560 });
  at(line.node, 0, 250);
  const tryUse = (id: string): void => {
    g.paused = false;
    g.ending = false;
    // 没步可走的局面先回到进行中；死局（还能走）本来就在进行中
    const wasLost = v.resume?.() ?? false;
    if (useSkill(g, id)) {
      p.close();
      return;
    }
    if (wasLost) {
      v.restuck?.();
      g.ending = true;
    }
    g.paused = true;
  };
  const giveUp = (then: () => void): void => {
    p.close();
    g.paused = false;
    leave(g, then);
  };
  let y = 120;
  for (const id of v.rescueSkills?.() ?? []) {
    if (!Skills.isUnlocked(eco, id, App.unlockLevel(lvl))) continue;
    const b = button(p.body, { color: 'yellow', w: 480, h: 104, icon: `icon/skill_${id}`, label: skillName(id), onTap: () => tryUse(id) });
    at(b.node, 0, y);
    y -= 124;
  }
  const retry = button(p.body, { color: 'green', w: 480, h: 104, label: tr('H_RETRY'), onTap: () => giveUp(() => restart(g)) });
  at(retry.node, 0, y);
  y -= 118;
  const home = button(p.body, { color: 'blue', w: 420, h: 88, fontSize: 34, label: tr('H_TO_HOME'), onTap: () => giveUp(() => ui.go(g.arg.daily ? 'daily' : 'home')) });
  at(home.node, 0, y);
}

/**
 * 复活（docs/11 第 4 节）：标题是失败原因 →「就差一点了」+ 已完成几成（进度条）→ 一句效果 →
 * 主按钮金币继续（价格逐次上涨，shell_ui.lose.reviveCoinsBy）→ 次按钮看广告继续（每局 lose.reviveAds 次、拉得到才有）→「放弃」。
 * 礼包位（失败礼包，docs/11 第 4 节）：有内购能力、到了 from 关时出现；金币不够时顶到主按钮上面
 */
function revivePopup(g: PlayPage): void {
  g.paused = true;
  const reason = g.view?.result().reason;
  const mod = gameplay();
  const cfg = App.config.ui.lose;
  const list = cfg.reviveCoinsBy && cfg.reviveCoinsBy.length > 0 ? cfg.reviveCoinsBy : [cfg.reviveCoins];
  const price = list[Math.min(g.revives, list.length - 1)];
  const free = !g.arg.daily && Skills.freeRevive(App.config.eco, g.arg.level, g.revives);
  const byAd = !free && g.adRevived < (cfg.reviveAds ?? 1) && offerAd('rv_revive');
  // 失败礼包（docs/11 第 4 节第 3 条）：有内购、到了 from 关才有；金币不够时它顶到主按钮的位置；免费复活时不卖
  const offer = g.arg.daily || free ? undefined : Store.visible('fail', g.arg.level)[0];
  const short = App.save.data.coins < price;
  const extra = offer ? 176 : 0;
  const top = extra / 2;
  // 整个窗往上提一点：定稿 ui_page_revive 窗体在 25%–73%，广告、金币键中心约 54%、64%（复测 1.3.7 低了 3–4 个百分点）
  const p = openPopup({ w: 640, h: 780 + extra, title: tr(mod.loseKey(reason)), noClose: true, dy: 46 });
  const ratio = g.view?.doneRatio?.();
  // 打过一半才说「就差一点了」：刚开局就卡住时说「就差一点」不实
  const close = text(p.body, tr(ratio === undefined || ratio >= 0.5 ? 'REVIVE_SO_CLOSE' : 'REVIVE_KEEP_GOING'), 46, { color: COLOR.yellow });
  at(close.node, 0, 262 + top);
  // 为什么能继续（定稿 ui_page_revive.png）：一排挤满的栖位，最后一格是新腾出来的空位、绿光呼吸
  reviveStrip(p.body, 172 + top);
  if (ratio !== undefined) {
    const bar = progressBar(p.body, 420, 34, 'green');
    at(bar.node, 0, 92 + top);
    bar.set(0);
    const pct = Math.floor(Math.max(0, Math.min(0.99, ratio)) * 100);
    const label = text(bar.node, tr('UI_DONE_PCT', 0), 26);
    at(label.node, 0, 1);
    // 进度条从 0 涨上去：「差一点」要让人看见
    const t = { v: 0 };
    tween(t)
      .delay(0.2)
      .to(0.6, { v: pct }, { easing: 'quadOut', onUpdate: () => {
        bar.set(t.v / 100);
        if (label.isValid) label.string = tr('UI_DONE_PCT', Math.round(t.v));
      } })
      .start();
  }
  const line = text(p.body, tr(mod.reviveKey(reason)), 28, { width: 540 });
  at(line.node, 0, 30 + top);
  const done = (by: string): void => {
    p.close();
    g.paused = false;
    g.ending = false;
    g.revives++;
    if (by === 'ad') g.adRevived++;
    trackRun(g, 'level_revive', { by });
    g.view?.revive();
    sfx('revive');
    g.refreshSkills();
  };
  let y = -52 + top;
  if (free) {
    // 新手保护期（docs/01 4.2b）：这一局第一次输，免费继续，不出广告和金币
    const fb = button(p.body, { color: 'green', w: 500, h: 116, fontSize: 40, label: tr('H_REVIVE_FREE'), onTap: () => done('free') });
    at(fb.node, 0, y - 58);
    y -= 116 + 20;
    fx.breathe(fb.node, 0.035, 1.2);
  } else {
    const coins = button(p.body, {
      color: 'green',
      w: byAd ? 360 : 500,
      h: byAd ? 92 : 116,
      icon: 'icon/coin',
      label: String(price),
      onTap: () => {
        if (App.save.data.coins < price) {
          needCoins(price);
          return;
        }
        if (!spend(price)) return;
        // spend 只查够不够、不扣钱（道具、生命的扣款在 core 里），复活没有 core 函数，在这里扣
        App.save.data.coins -= price;
        App.save.write();
        done('coins');
      },
    });
    const placeCoins = (): void => {
      const ch = byAd ? 92 : 116;
      at(coins.node, 0, y - ch / 2);
      y -= ch + 20;
    };
    const placeOffer = (): void => {
      if (!offer) return;
      const card = failOfferCard(p.body, offer, () => {
        void (async () => {
          ui.busy(true);
          let r: Store.BuyOutcome;
          try {
            r = await Store.buy(offer, 'fail');
          } finally {
            ui.busy(false);
          }
          if (r.status === 'ok') {
            ui.toast(tr('IAP_THANKS'));
            ui.refresh();
            done('iap');
          } else if (r.status === 'cancel') ui.toast(tr('IAP_CANCELLED'));
          else if (r.status === 'pending') ui.toast(tr('IAP_PENDING'));
          else if (r.status === 'error') ui.toast(tr('IAP_FAILED'));
        })();
      });
      at(card, 0, y - 78);
      y -= 156 + 20;
    };
    // 定稿：看广告继续是主按钮（首版只靠广告收入），金币在它下面
    if (byAd) {
      const ad = button(p.body, {
        color: 'yellow',
        w: 500,
        h: 116,
        fontSize: 40,
        icon: 'kit/ic_video',
        label: tr('H_REVIVE_AD'),
        onTap: async () => {
          if (!(await watchAd('rv_revive'))) return;
          rewardGranted('rv_revive');
          done('ad');
        },
      });
      at(ad.node, 0, y - 58);
      y -= 116 + 20;
      fx.breathe(ad.node, 0.035, 1.2);
    }
    if (offer && short) {
      placeOffer();
      placeCoins();
    } else {
      placeCoins();
      placeOffer();
    }
    if (!byAd) fx.breathe(coins.node, 0.035, 1.2);
  }
  const give = button(p.body, {
    color: 'gray',
    w: 300,
    h: 72,
    fontSize: 30,
    label: tr('H_GIVE_UP'),
    onTap: () => {
      // 二次确认（docs/11 第 4 节第 5 条）：有生命系统时提醒会扣一条命；点「继续玩」回到这张弹窗
      const leave = (): void => {
        p.close();
        failPopup(g);
      };
      // 前几关、无限生命期间输了不扣命（Lives.lose），就不提醒「−1」
      const eco = App.config.eco;
      if (Lives.enabled(eco) && !g.arg.daily && g.arg.level > eco.lives.freeUntilLevel && !Lives.isUnlimited(App.save.data, now())) confirmLeave(leave);
      else leave();
    },
  });
  at(give.node, 0, y - 46);
}

/** 复活页的示意：四格栖位坐满小龙（正面图），第五格是新腾出来的空位：浅绿巢 + 绿色「+」、绿光呼吸 */
function reviveStrip(parent: Node, y: number): void {
  const n = box('strip', parent, 520, 100);
  at(n, 0, y);
  const colors = [7, 0, 7, 0];
  const S = 92;
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * (S + 8);
    const pad = img(n, 'a/nest_open', S * 1.1, S * 1.1 * (282 / 369), `pad${i}`);
    at(pad, x, 0);
    if (i < 4) {
      const d = img(n, `game/vx_unit_${colors[i]}`, S * 0.9, S * 0.9, `d${i}`);
      at(d, x, 6);
    } else {
      const glow = img(n, 'kit/fx_glow', S * 1.8, S * 1.8, 'glow');
      (glow.getComponent(Sprite) as Sprite).color = new Color(120, 255, 170, 255);
      at(glow, x, 0);
      glow.setSiblingIndex(0);
      fx.breathe(glow, 0.12, 1);
      fx.breathe(pad, 0.06, 1);
      // 复测 1.3.9：末格巢沿和前四格同色，缩小了看不出是新加的位置 → 巢染浅绿 + 中间一颗绿色「+」键
      (pad.getComponent(Sprite) as Sprite).color = new Color(170, 255, 190, 255);
      const plus = keyButton(n, 'green', 'kit/ic_plus', 54, null, 0.56);
      at(plus, x, 8);
    }
  }
}

/** 失败礼包卡：暖色底，左边内容图标（金币 + 道具），中间名字和一句说明，右边价格键 */
function failOfferCard(parent: Node, o: OfferDef, onBuy: () => void): Node {
  const w = 540;
  const h = 156;
  const n = box('failOffer', parent, w, h);
  rounded(n, w, h, 28, new Color(0, 0, 0, 255), 60, 'shadow').setPosition(0, -5, 0);
  rounded(n, w, h, 28, new Color(232, 122, 40, 255), 255, 'edge');
  rounded(n, w - 8, h - 12, 24, new Color(255, 244, 222, 255), 255, 'face').setPosition(0, 2, 0);
  const items = Offers.contents(o);
  items.slice(0, 4).forEach((it, i) => {
    const ic = img(n, it.kind === 'coin' ? 'icon/coin' : `icon/skill_${it.skill}`, 54, 54, 'ic');
    at(ic, -w / 2 + 44 + (i % 2) * 58, 30 - Math.floor(i / 2) * 60);
  });
  const ink = new Color(120, 52, 16, 255);
  // 文字区在图标（右边到 -141）和价格键（左边到 78）之间，给 200 宽，居中排
  const tx = -w / 2 + 158 + 86;
  const title = text(n, tr(o.name), 32, { color: ink, shadow: false });
  at(title.node, tx, 32);
  fit(title, 200, 32, 20);
  const desc = text(n, tr('OFFER_FAIL_DESC'), 19, { color: new Color(150, 90, 50, 255), shadow: false, width: 200 });
  at(desc.node, tx, -22);
  const b = button(n, { color: 'purple', w: 170, h: 84, label: Store.priceOf(o), fontSize: 34, onTap: onBuy });
  at(b.node, w / 2 - 22 - 85, 0);
  return n;
}

/** 失败：难过的图 + 原因 +「生命 −1」（扣了才写）+ 绿色「重试」+ 蓝色「回主页」；每日挑战回挑战页走再试流程 */
function failPopup(g: PlayPage): void {
  g.ended = true;
  g.paused = true;
  endRun(g);
  const s = App.save.data;
  const eco = App.config.eco;
  let lost = false;
  if (isMain(g)) {
    lost = Lives.lose(s, eco, g.arg.level, g.moved, now());
    Meta.failLevel(s, eco, g.arg.level);
  }
  App.save.write();
  const reason = g.view?.result().reason;
  // 版位照定稿 ui_page_fail（复测 1.3.7：重试、主页键中心约 65%、77%，原因、扣命、重试之间留开）
  const p = openPopup({ w: 640, h: 800, title: tr('UI_LOSE'), noClose: true });
  // 失落的小龙和缺了一块的宝箱（定稿 ui_page_fail.png；art/raw/game_ready_extra 的 fail_hero，保持原比例原色）
  const sad = img(p.body, 'a/x_fail_hero', 470, 470 * (640 / 1080), 'sad');
  at(sad, 0, 236);
  fx.bob(sad, 4, 2.4);
  const why = text(p.body, tr(gameplay().loseKey(reason)), 40, { width: 560 });
  at(why.node, 0, 70);
  if (lost) {
    // 扣命：浅紫小牌上一颗心 + 「−1」
    const pill = plate(p.body, 'a/tab_inactive', 220, 64, 'cost');
    at(pill, 0, -30);
    at(img(pill, 'icon/heart', 52, 52, 'heart'), -50, 2);
    at(text(pill, '-1', 38, { color: hex('#E8473A'), outline: COLOR.white, outlineWidth: 4 }).node, 34, 3);
  }
  const retry = button(p.body, {
    color: 'green',
    w: 480,
    h: 112,
    fontSize: 44,
    label: tr(g.arg.daily ? 'DAILY_RETRY' : 'H_RETRY'),
    onTap: () => {
      p.close();
      restart(g);
    },
  });
  at(retry.node, 0, -196);
  fx.breathe(retry.node, 0.035, 1.2);
  const home = button(p.body, {
    color: 'blue',
    w: 440,
    h: 92,
    fontSize: 36,
    label: tr('H_TO_HOME'),
    onTap: () => {
      p.close();
      ui.go(g.arg.daily ? 'daily' : 'home');
    },
  });
  at(home.node, 0, -346);
}

// ---------------------------------------------------------------- 过关

export interface WinData {
  level: number;
  result: Settle.WinResult;
  chest: LevelChest.ChestResult | null;
  cards: CardResult[];
  combo: number;
  best: number;
  challenge: boolean;
  /** 这次拿了几颗星、是不是第一次三星（奖励已经入账，docs/01） */
  stars: Stars.StarResult;
  /** 玩法给的成绩（RoundResult.stats：剩余步数等），结算页按 RESULT_<KEY> 列出来 */
  stats: Record<string, number>;
  /** 这一局复活过（复活过的不请求应用内评价，docs/01 4.20） */
  revived: boolean;
  /** 结算页飞上花环的东西（图的键，玩法块的 resultItems；空 = 用金币） */
  items: string[];
}

/**
 * 过关（场地落定时调）：当场入账（结算、星级、宝箱、每日挑战奖励）、清续局现场、写存档；局内播庆祝，播完出结算页。
 * 先入账再播：庆祝中途被强退，奖励也不丢
 */
export function won(g: PlayPage): void {
  g.ended = true;
  const show = settleWin(g);
  const wait = g.celebrate();
  fx.delay(g.node, wait, () => (App.platform.needsAge() ? agePopup(show) : show()));
}

function settleWin(g: PlayPage): () => void {
  endRun(g, true);
  const s = App.save.data;
  const eco = App.config.eco;
  if (g.arg.daily) {
    const r = DailyChallenge.win(s, eco, App.config.cards, dailyDay(g), now(), rng, g.combo.coins, today());
    App.save.write();
    return () => {
      sfx('win');
      ui.go('daily', { won: r });
    };
  }
  return mainWin(g);
}

/** 主线过关入账，返回出结算页 */
function mainWin(g: PlayPage): () => void {
  const s = App.save.data;
  const eco = App.config.eco;
  const kind = levelKind(g.arg.level);
  const res = g.view?.result();
  const result = Settle.win(s, eco, {
    level: g.arg.level,
    clean: g.items === 0,
    challenge: kind !== 'normal',
    boss: kind === 'boss',
    day: today(),
    now: now(),
    combo_coins: g.combo.coins,
    best_combo: g.combo.best,
    coins: g.lv.reward?.coins,
    pots: potsOf(g.lv),
  });
  // 星级：玩法给了就用玩法的（示例玩法按剩余步数），没给按用了几样道具记（docs/01）；第一次三星多送一份
  const stars = Stars.record(s, eco, g.arg.level, kind, g.items, Album.pool(eco, App.config.cards, s.level), rng, App.featureOpen('album'), res?.stars);
  if (stars.first3?.card) pendingCards.push(stars.first3.card);
  const chest = result.chest_ok ? LevelChest.open(s, eco, App.config.cards, g.arg.level, kind !== 'normal', rng) : null;
  // 玩法自己的存档块：示例玩法记每关最少几步（玩法块的事，外壳只负责存）
  const block = s.game.data as { bestSteps?: Record<string, number> };
  if (block && typeof block === 'object' && block.bestSteps) {
    const k = String(g.arg.level);
    block.bestSteps[k] = Math.min(block.bestSteps[k] ?? Infinity, g.steps);
  }
  App.save.write();
  const cards = pendingCards.slice();
  pendingCards.length = 0;
  if (chest?.card) cards.push(chest.card);
  const data: WinData = {
    level: g.arg.level,
    result,
    chest,
    cards,
    combo: g.combo.coins,
    best: g.combo.best,
    challenge: kind !== 'normal',
    stars,
    stats: res?.stats ?? {},
    revived: g.revives > 0,
    items: g.view ? (gameplay().resultItems?.(g.view) ?? []) : [],
  };
  return () => {
    closeAllPopups();
    ui.go('result', data);
  };
}

/** 过关新开放、还没在主页播过解锁动画的功能（点「下一关」直接进下一关，解锁动画留到下次回主页时播） */
const pendingUnlocks: string[] = [];

/** 主页取走待播的解锁动画（取完清空） */
export function takeUnlocks(): string[] {
  return pendingUnlocks.splice(0);
}

/** 正在离开的那一页结算（等插屏的时候）：再点「下一关」「回主页」、按返回键都不再走第二遍 */
let leaving: WinData | null = null;

/** 结算页关掉时：道具礼包先弹；点「下一关」按插屏频控弹插屏再进下一关（重玩旧关时接着刚打的那关往后走） */
export async function afterResult(d: WinData, next: boolean): Promise<void> {
  if (leaving === d) return;
  const s = App.save.data;
  const gift = d.result.gift;
  if (gift && gift.length > 0) {
    d.result.gift = undefined;
    giftPopup(gift, App.config.eco.skills.gift?.count ?? 1, () => void afterResult(d, next));
    return;
  }
  leaving = d;
  try {
    const to = Math.min(d.level + 1, Math.max(s.level, App.flags.boost ? App.config.levelCount : 0));
    const goNext = next && !Meta.allCleared(to, App.config.levelCount);
    if (goNext) await tryInterstitial('int_level_end', d.level, d.result.replay);
    for (const f of d.result.new_features) if (!pendingUnlocks.includes(f)) pendingUnlocks.push(f);
    if (goNext) startLevel(to);
    else {
      ui.go('home');
      if (next) ui.toast(tr('UI_ALL_CLEAR_TIP'));
    }
  } finally {
    if (ui.currentName === 'result') leaving = null;
  }
}

export function revealPending(cards: CardResult[], done: () => void): void {
  revealCards(cards, done);
}

/**
 * 应用内评价（docs/01 4.20）：结算页的卡翻完后调。主线第 review.minLevel 关起、没复活的过关，距上次请求满 cooldownDays 天才请求一次
 */
export function askReview(d: WinData): void {
  if (App.flags.autoplay || !App.platform.hasCapability('review')) return;
  const s = App.save.data;
  const t = now();
  if (!Meta.shouldAskReview(s, App.config.ui.review, d.level, d.revived, t)) return;
  Meta.markReview(s, t);
  App.save.write();
  App.platform.track('review_request', { level: d.level });
  App.platform.requestReview();
}

// ---------------------------------------------------------------- 机器人代打（./run.sh auto、./run.sh record）

function autoLast(): number {
  const to = App.flags.autoTo;
  return to > 0 ? Math.min(to, App.config.levelCount) : App.config.levelCount;
}

function autoStart(level: number): void {
  pendingCards.length = 0;
  closeAllPopups();
  ui.go('game', { level });
}

/** 从这关开始连打（调试） */
export function startAuto(level: number): void {
  App.flags.autoplay = true;
  App.flags.autoTo = 0;
  autoStart(level);
}

/** 代打：结算页演出播完后停一会儿，自己点「下一关」；打完最后一关回主页 */
export function autoNext(d: WinData): void {
  if (!App.flags.autoplay) return;
  fx.delay(ui.fx, 1.6, () => {
    if (ui.currentName !== 'result') return;
    if (d.level >= autoLast()) {
      App.flags.autoplay = false;
      ui.go('home');
      return;
    }
    autoStart(d.level + 1);
  });
}

/** 代打输了：不弹复活和失败窗，记一次失败后重打这一关 */
function autoRetry(g: PlayPage): void {
  g.ended = true;
  g.paused = true;
  endRun(g);
  Meta.failLevel(App.save.data, App.config.eco, g.arg.level);
  App.save.write();
  const level = g.arg.level;
  fx.delay(g.node, 1.4, () => autoStart(level));
}

/** QA（devtools/qa.ts）：不走触发条件，直接看这几个弹窗 */
export const qaPopups = {
  tip: (key: string): void => tipPopup(key, () => undefined),
  resume: (costs: boolean): void => resumePopup(App.save.data.level, costs, () => undefined, () => undefined),
  slot: (g: PlayPage): void => slotPopup(g, 'bay'),
  buySkill: (g: PlayPage, id: string): void => buySkill(g, id),
};
