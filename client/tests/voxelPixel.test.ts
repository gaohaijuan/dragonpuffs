// 主题关卡：正面像素图鼓成 3D（tools/level/voxel/pixel.ts，docs/01 第 2.5 节）
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { bodyColors, puff, trim } from '../tools/level/voxel/pixel';

// 一颗 9×11 的青色蛋，两只炭黑眼睛（被青色整个围住的小块 = 五官），底下一道奶白（碰到轮廓 = 身体的一部分）
const EGG = [
  '...777...',
  '..77777..',
  '.7777777.',
  '.7977797.',
  '777777777',
  '777777777',
  '777777777',
  '888888888',
  '.8888888.',
  '..88888..',
  '...888...',
];

function column(m: ReturnType<typeof puff>, x: number, y: number): string {
  let s = '';
  for (let z = 0; z < m.sz; z++) s += m.get(x, y, z);
  return s;
}

describe('像素图转 3D（puff）', () => {
  it('trim 去掉四周全空的行列', () => {
    assert.deepEqual(trim(['....', '.12.', '....']), ['12']);
  });

  it('五官换成围着它的身体色，碰到轮廓的色块不算五官', () => {
    const b = bodyColors(EGG);
    assert.equal(b[3][2], '7');
    assert.equal(b[3][6], '7');
    assert.equal(b[8][4], '8');
  });

  it('中间厚、边上薄，前后对称；正面是原图', () => {
    const m = puff(EGG, { depth: 3 });
    assert.deepEqual([m.sx, m.sy, m.sz], [9, 11, 7]);
    // 中心那一列（第 5 排、第 4 列）最厚：前后各长 3 格，贯穿整个深度
    const mid = column(m, 4, 11 - 1 - 5);
    assert.equal(mid, '7777777');
    // 边上那一格（第 4 排最左）薄
    const edge = column(m, 0, 11 - 1 - 4);
    assert.ok(edge.replace(/\./g, '').length < mid.length);
    assert.equal(edge, [...edge].reverse().join(''));
  });

  it('眼睛只在正面一层，背面是干净的身体色', () => {
    const m = puff(EGG, { depth: 3 });
    const eye = column(m, 2, 11 - 1 - 3).replace(/\./g, '');
    assert.equal(eye[eye.length - 1], '9');
    assert.equal(eye.slice(0, -1), '7'.repeat(eye.length - 1));
  });
});
