// 首页和结算页中间的雕像（docs/11 第 3、5 节）：下一关 / 刚过的那一关的雕像，背后一团柔光，慢慢转。
// 关卡文件异步读，读到之前先空着；节点销毁时把网格和贴图一起释放。
import { Color, Node, Tween, Vec3, tween } from 'cc';
import * as Meta from '../../../core/meta/meta';
import { App } from '../../../services/app';
import * as fx from '../../../ui/fx';
import { at, box, img, opacity, rounded } from '../../../ui/kit';
import { gridOf } from '../rules/rules';
import { COLOR_CHARS, type VoxelLevel } from '../rules/types';
import { pieceRgb } from './field';
import { VoxelModel } from './model3d';

/** 转一圈多少秒、往下看多少度 */
const TURN_SECONDS = 14;
const PITCH = 22;

/**
 * @param levelId 第几关（按关卡总数夹住）
 * @param fill 雕像外接球直径占 min(w, h) 的比例
 */
export function statueHero(parent: Node, w: number, h: number, levelId: number, fill = 0.92): Node {
  const root = box('statue', parent, w, h);
  const side = Math.min(w, h);
  const halo = img(root, 'kit/fx_glow', side * 1.5, side * 1.5, 'halo');
  opacity(halo).opacity = 80;
  const shadow = rounded(root, side * 0.62, side * 0.1, side * 0.05, new Color(0, 0, 0, 255), 70, 'shadow');
  at(shadow, 0, -side * 0.46);
  const spinner = { yaw: 0 };
  let model: VoxelModel | null = null;
  root.on(Node.EventType.NODE_DESTROYED, () => {
    Tween.stopAllByTarget(spinner);
    model?.destroy();
    model = null;
  });
  const cfg = App.config;
  void cfg.loadLevel(Meta.levelFile(levelId, cfg.levelCount)).then((lv) => {
    if (!root.isValid) return;
    const level = lv as VoxelLevel;
    const grid = gridOf(level);
    const colors: number[] = [];
    for (let i = 0; i < COLOR_CHARS.length; i++) colors.push(pieceRgb(i));
    const R = Math.hypot(grid.sx, grid.sy, grid.sz) / 2;
    const cell = (side * fill) / (2 * R);
    model = new VoxelModel(root, grid, colors, cell);
    const m = model;
    m.setView(-30, PITCH);
    m.node.setScale(0.6, 0.6, 1);
    tween(m.node).to(0.45, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
    spinner.yaw = -30;
    tween(spinner)
      .by(TURN_SECONDS, { yaw: 360 }, { onUpdate: () => m.setView(spinner.yaw % 360, PITCH) })
      .repeatForever()
      .start();
    fx.bob(m.node, 6, 3.2, 0);
  });
  return root;
}
