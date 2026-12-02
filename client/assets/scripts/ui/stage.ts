// 子页面的背景（docs/11：首页、局内、结算、商城、选关同一个深色舞台）：玩法块有自己的舞台就用它，没有就用主题表的图。
import type { Node } from 'cc';
import type { LevelKind } from '../core/gameplay';
import { gameplay } from './gameHost';
import { lazyImg } from './kit';
import { Screen } from './screen';

/** 铺满全屏的背景，放在 parent 最底下；返回背景节点 */
export function pageBackdrop(parent: Node, path: string, kind: LevelKind = 'normal'): Node {
  const bgH = Math.max(Screen.H, Screen.W * 1.5);
  const m = gameplay();
  const n = m.backdrop ? m.backdrop(parent, Math.max(Screen.W, bgH / 1.5), bgH, kind, path) : lazyImg(parent, path, (bgH * 1024) / 1536, bgH);
  n.setSiblingIndex(0);
  return n;
}
