// 出题工具的雕像加工（tools/level/voxel/shapes.ts）：加厚、藏色、洋葱层
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Canvas3, box, deepen, depthMap, hiddenShare, onionize, thicken } from '../tools/level/voxel/shapes';

/** 一块 w×h×d 的实心砖，表面一种颜色 */
function brick(w: number, h: number, d: number, col = '8'): Canvas3 {
  const m = new Canvas3(w, h, d);
  m.fill(() => col);
  return m;
}

function maxDepth(m: Canvas3): number {
  let max = 0;
  for (const v of depthMap(m)) max = Math.max(max, v);
  return max;
}

describe('雕像加工：加厚一圈（thicken）', () => {
  it('四周各长一格、顶上长一格、底面不长；原来的格子原样平移', () => {
    const m = brick(3, 2, 3);
    m.set(1, 1, 1, '4');
    const t = thicken(m);
    assert.deepEqual([t.sx, t.sy, t.sz], [5, 3, 5]);
    assert.equal(t.get(2, 1, 2), '4');
    // 底层四周长出来了，顶上也长了一层
    assert.equal(t.get(0, 0, 2), '8');
    assert.equal(t.get(2, 2, 2), '4');
    // 角上（只挨着空格）不长：只和实心格共面的才长
    assert.equal(t.get(0, 0, 0), '.');
  });

  it('浅雕像加厚后最深多一层，deepen 才藏得进颜色', () => {
    const m = brick(5, 5, 3);
    assert.equal(maxDepth(m), 2);
    const before = new Canvas3(m.sx, m.sy, m.sz);
    m.fill((x, y, z, c) => (before.set(x, y, z, c), null));
    deepen(before, 0.3);
    const t = thicken(m);
    assert.ok(maxDepth(t) > maxDepth(m));
    deepen(t, 0.3);
    assert.ok(hiddenShare(t).share > hiddenShare(before).share);
  });
});

describe('雕像加工：藏色（deepen、onionize）', () => {
  it('deepen 只换第 2 层起的格子，表面颜色不动、换上的颜色表面没有', () => {
    const m = brick(7, 7, 7);
    deepen(m, 0.3);
    const hs = hiddenShare(m);
    assert.ok(hs.share >= 0.3);
    assert.deepEqual([...hs.surface], ['8']);
  });

  it('onionize 把藏色分成两种一层层交替', () => {
    const m = brick(11, 11, 11);
    deepen(m, 0.3);
    onionize(m, 2);
    const inside = new Set<string>();
    m.fill((_x, _y, _z, c) => {
      if (c !== '8') inside.add(c);
      return null;
    });
    assert.equal(inside.size, 2);
  });

  it('box 画出来的块数对得上', () => {
    const m = new Canvas3(4, 4, 4);
    box(m, 0, 0, 0, 1, 1, 1, '1');
    let n = 0;
    m.fill((_x, _y, _z, c) => (c !== '.' && n++, null));
    assert.equal(n, 8);
  });
});
