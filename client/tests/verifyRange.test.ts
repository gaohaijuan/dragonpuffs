// level-verify 的关号范围（issue #6：写错范围原来也报「全部可解」）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyRange } from '../tools/level/verify';

test('level-verify 范围：不给 = 全部，给了要是 1 ≤ 起 ≤ 止 ≤ 总数的整数', () => {
  assert.deepEqual(verifyRange([], 129), { from: 1, to: 129 });
  assert.deepEqual(verifyRange(['1', '1'], 129), { from: 1, to: 1 });
  assert.deepEqual(verifyRange(['5'], 129), { from: 5, to: 5 });
  assert.deepEqual(verifyRange(['41', '80'], 129), { from: 41, to: 80 });
  for (const bad of [['20', '10'], ['nope', '20'], ['0', '3'], ['1', '130'], ['1.5', '3'], ['-1', '3']]) {
    assert.equal(typeof verifyRange(bad, 129), 'string', bad.join(' '));
  }
});
