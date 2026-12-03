// 2 倍速的时长（core/meta/speed.ts，docs/01 4.24）。
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as Speed from '../assets/scripts/core/meta/speed';
import { eco as loadEco, fresh } from './helpers';

const ECO = loadEco();
const CFG = ECO.speed!;

describe('2 倍速（docs/01 4.24）', () => {
  it('配置：第 4 关出键、第 10 关以前免费；看广告 8 分钟、金币 150 买 15 分钟', () => {
    assert.deepEqual(CFG, { unlock: 4, freeUntil: 10, adSeconds: 480, coinPrice: 150, coinSeconds: 900 });
  });

  it('开放前没有；免费那几关开着就是 2 倍、不扣时间；关掉就是 1 倍', () => {
    const s = fresh(ECO);
    assert.equal(Speed.isOpen(ECO, 3), false);
    assert.equal(Speed.usable(s, ECO, 3), false);
    s.speedOn = true;
    assert.equal(Speed.factor(s, ECO, 3), 1, '没开放');
    assert.equal(Speed.factor(s, ECO, 10), 2);
    assert.equal(Speed.run(s, ECO, 10, 60), false);
    assert.equal(s.speedSeconds, 0, '免费关不扣');
    s.speedOn = false;
    assert.equal(Speed.factor(s, ECO, 10), 1);
  });

  it('过了免费期：没时长开不了；看广告加 8 分钟并开上，按开着的秒数扣，扣完自动关', () => {
    const s = fresh(ECO);
    s.speedOn = true;
    assert.equal(Speed.usable(s, ECO, 11), false);
    assert.equal(Speed.factor(s, ECO, 11), 1);
    s.speedOn = false;
    Speed.addAd(s, ECO);
    assert.deepEqual([s.speedSeconds, s.speedOn], [480, true]);
    assert.equal(Speed.factor(s, ECO, 11), 2);
    assert.equal(Speed.run(s, ECO, 11, 100), false);
    assert.equal(s.speedSeconds, 380);
    s.speedOn = false;
    assert.equal(Speed.run(s, ECO, 11, 100), false, '关着不扣');
    assert.equal(s.speedSeconds, 380);
    s.speedOn = true;
    assert.equal(Speed.run(s, ECO, 11, 500), true, '扣完了');
    assert.deepEqual([s.speedSeconds, s.speedOn], [0, false]);
  });

  it('金币买 15 分钟：够钱扣钱加时间、可以和广告的叠加；不够不扣', () => {
    const s = fresh(ECO);
    s.coins = 200;
    Speed.addAd(s, ECO);
    assert.equal(Speed.buy(s, ECO), true);
    assert.deepEqual([s.coins, s.speedSeconds, s.speedOn], [50, 480 + 900, true]);
    assert.equal(Speed.buy(s, ECO), false);
    assert.deepEqual([s.coins, s.speedSeconds], [50, 1380]);
  });

  it('新存档带 2 倍的两个字段；没配 speed 的游戏没有 2 倍', () => {
    const s = fresh(ECO);
    assert.deepEqual([s.speedSeconds, s.speedOn], [0, false]);
    const none = { ...ECO, speed: undefined };
    assert.equal(Speed.isOpen(none, 99), false);
    s.speedOn = true;
    assert.equal(Speed.factor(s, none, 99), 1);
  });
});

import * as Skills from '../assets/scripts/core/meta/skills';

describe('加栖位不吃免费（docs/01 1.6，skills.paidOnly）', () => {
  it('第 3 关解锁送 1 个；前几关全免费、每关第一次免费、每日免费都不算它，没库存就是 empty；别的道具照旧免费', () => {
    const s = fresh(ECO, 3);
    assert.equal(Skills.paidOnly(ECO, 'bay'), true);
    assert.deepEqual(Skills.syncUnlocks(s, ECO), ['bay']);
    assert.equal(s.tools.bay, 1, '解锁送 1 个当教学');
    assert.equal(Skills.canUse(s, ECO, 'bay', 0, 3, 0), '');
    const r = Skills.tryUse(s, ECO, 'bay', 0, 1, 3, 0);
    assert.deepEqual([r.ok, r.free, s.tools.bay], [true, false, 0], '扣的是库存，不是免费');
    assert.equal(Skills.canUse(s, ECO, 'bay', 1, 3, 1), 'empty', '第 3 关在全免费期里，加栖位照样要库存');
    assert.equal(Skills.freeAvailable(s, 'bay', ECO), false);
    assert.equal(Skills.maxPerLevel(ECO, 3, 'bay'), Infinity, '不受免费期每关次数限制（6 个栖位封顶）');
    const t = fresh(ECO, 9);
    t.tools.clear = 1;
    assert.equal(Skills.canUse(t, ECO, 'clear', 0, 9, 0), '', '清色有库存就能用');
    assert.equal(ECO.skills.freeAllUntil, 0, '本作不送前几关全免费（docs/01 4.3）');
  });

  it('加栖位金币价按这一关第几次：300、600', () => {
    assert.deepEqual(ECO.slotCoins, [300, 600]);
    assert.equal(ECO.features.skill_bay, 3);
  });
});
