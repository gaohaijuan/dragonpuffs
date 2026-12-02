// 个人资料弹窗（docs/01 4.19）：头像（领过终极大奖加金框）、昵称，下面八格战绩：当前关、三星关数、连胜、最高连胜、最佳连击、最高 IQ、无尽最好、收藏进度。
// 点头像可以换成收藏里已有的卡（或换回平台头像）。
import { Color, Sprite } from 'cc';
import * as Album from '../core/meta/album';
import * as PlayerData from '../core/meta/playerData';
import { App } from '../services/app';
import { sfx } from '../services/audio';
import { tr } from '../ui/i18n';
import { COLOR, at, button, fit, img, onTap, slice, text } from '../ui/kit';
import { openPopup } from '../ui/popup';
import { cardName } from '../ui/popups';
import { Scroller } from '../ui/scroll';
import { ui } from '../ui/shell';

const STAT_SOFT = new Color(214, 204, 255, 255);
const STAT_EDGE = new Color(40, 22, 110, 255);

/** 头像图：换过生物就是生物图，否则是默认头像 */
export function avatarPath(): string {
  const id = PlayerData.avatarOf(App.save.data);
  return id ? `card/${id}` : 'icon/avatar';
}

export function profilePopup(): void {
  const s = App.save.data;
  const eco = App.config.eco;
  const h = 780;
  const p = openPopup({ w: 620, h, title: tr('PROFILE_TITLE'), mascot: null, tapOutside: true });
  const frame = img(p.body, 'skin/f_avatar', 190, 190, 'avatar');
  at(frame, -150, h / 2 - 130);
  img(frame, avatarPath(), 160, 160, 'img');
  // 换头像：名字下面一个蓝色小按钮（原来头像下面一行黄色小字，白底上看不清）；点头像本身也能换
  const pick = () => {
    p.close();
    avatarPicker();
  };
  onTap(frame, pick);
  const edit = button(p.body, { color: 'blue', w: 200, h: 68, label: tr('PROFILE_CHANGE_AVATAR'), fontSize: 30, onTap: pick });
  at(edit.node, -30 + 100, h / 2 - 130 - 48);
  if (Album.hasFrame(s)) {
    const ring = img(frame, 'kit/fx_ring', 210, 210, 'frame');
    (ring.getComponent(Sprite) as Sprite).color = COLOR.yellow;
  }
  const name = text(p.body, tr('PROFILE_DEFAULT_NAME'), 46, { align: 'left' });
  at(name.node, -30, h / 2 - 130 + 36);
  fit(name, 330, 46, 28);
  void App.platform.getProfile().then((pr) => {
    if (pr?.nickname && name.isValid) name.string = pr.nickname;
  });
  const books = Album.books(eco);
  const total = books.reduce((a, b) => a + b.cards.length, 0);
  const got = books.reduce((a, _b, i) => a + Album.have(s, eco, i), 0);
  const three = Object.values(s.stars).filter((n) => n >= 3).length;
  // 两列小格：上面一行小字是名字，下面大字是数（docs/01 4.19）；没玩过的写「—」
  const dash = (n: number) => (n > 0 ? String(n) : '—');
  const tiles: [string, string][] = [
    [tr('PROFILE_LEVEL'), tr('UI_LEVEL', s.level)],
    [tr('PROFILE_STARS'), String(three)],
    [tr('PROFILE_STREAK'), String(s.streak.now)],
    [tr('PROFILE_BEST_STREAK'), String(s.streak.best)],
    [tr('PROFILE_BEST_COMBO'), String(s.bestCombo)],
    [tr('PROFILE_STAR_TOTAL'), dash(Object.values(s.stars).reduce((a, n) => a + n, 0))],
    [tr('PROFILE_THREE_STAR_RATE'), s.level > 1 ? `${Math.round((three * 100) / Math.max(1, s.level - 1))}%` : '—'],
    [tr('PROFILE_CARDS'), `${got}/${total}`],
  ];
  const TW = 262;
  const TH = 112;
  // 定稿：紫色果冻厚卡，上面浅紫小字是名字，下面白色大数字
  tiles.forEach(([k, v], i) => {
    const tile = slice(p.body, 'a/shop_card', TW, TH, 'stat');
    at(tile, (i % 2 === 0 ? -1 : 1) * (TW / 2 + 8), h / 2 - 300 - Math.floor(i / 2) * (TH + 14));
    const name = text(tile, k, 24, { color: STAT_SOFT, outline: STAT_EDGE, outlineWidth: 2, shadow: false });
    at(name.node, 0, 30);
    fit(name, TW - 28, 24, 16);
    const val = text(tile, v, 48, { color: COLOR.white, outline: STAT_EDGE, outlineWidth: 4, shadow: false });
    at(val.node, 0, -14);
    fit(val, TW - 28, 48, 28);
  });
}

/** 选头像：已拥有的收藏生物网格 + 第一格「默认」 */
export function avatarPicker(): void {
  const s = App.save.data;
  const owned = App.config.cards.filter((sp) => (s.cards[sp.id] ?? 0) > 0);
  const h = 900;
  const p = openPopup({ w: 660, h, title: tr('PROFILE_PICK_AVATAR'), mascot: null, tapOutside: true, onClose: () => ui.refresh() });
  const sc = new Scroller(p.body, 580, h - 120);
  at(sc.node, 0, -30);
  const ids = ['', ...owned.map((sp) => sp.id)];
  const cur = PlayerData.avatarOf(s);
  // 定稿：三列圆角大格，选中的是金色果冻框
  const cell = 190;
  const rowH = 220;
  ids.forEach((id, i) => {
    const c = slice(sc.content, id === cur ? 'kit/btn_yellow' : 'a/shop_card', 176, 206, `a${i}`);
    at(c, -cell + (i % 3) * cell, -rowH / 2 - 6 - Math.floor(i / 3) * rowH);
    img(c, id ? `card/${id}` : 'icon/avatar', 136, 136, 'img').setPosition(0, 22, 0);
    const l = text(c, id ? cardName(id) : tr('PROFILE_DEFAULT_AVATAR'), 24, { color: COLOR.white, outline: STAT_EDGE, outlineWidth: 3, shadow: false });
    at(l.node, 0, -70);
    fit(l, 160, 24, 16);
    onTap(c, () => {
      if (!PlayerData.setAvatar(App.save.data, id)) return;
      App.save.write();
      sfx('tap');
      p.close();
    });
  });
  sc.setContentHeight(Math.ceil(ids.length / 3) * rowH + 20);

}

