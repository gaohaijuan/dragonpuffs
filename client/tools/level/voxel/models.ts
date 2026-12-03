// 本作每一关的雕像（原创）：用代码把形状搭出来（一层一层的字符串，格式见 docs/levels-format.md）。
// 颜色编号：0 红 1 蓝 2 黄 3 绿 4 紫 5 橙 6 粉 7 青 8 白 9 炭黑 a 棕 b 青柠（和主题表 pieces 同序）。
// 约定：雕像里常藏一个「芯」（外面看不见的颜色），打开才露出来。新雕像在 MODELS 里加一项，./run.sh level-gen 出题。

import { Canvas3, bandsY, box, cylX, cylY, cylZ, deepen, depthMap, ell, hiddenShare, inner, onionize, recolor, skin, stamp, stats, thicken, variegate } from './shapes';
import { BASE51 } from './models51';
import { puff, readPixels } from './pixel';
import { SAMPLE_FROM } from '../../../assets/scripts/game/voxel/rules/types';

export { SAMPLE_FROM };
export { Canvas3 };

export interface ModelSpec {
  /** 雕像的名字（收藏、内部沟通用；玩家可见的名字走文案表） */
  name: string;
  size: [number, number, number];
  layers: string[][];
  /** 画成镶嵌宝石的颜色（颜色字符连写；只管显示） */
  gems?: string;
}

/** 第 1 关「蘑菇屋」：红伞盖带白点、白伞柄，伞盖里藏着一团金黄的芯 */
function toadstool(): ModelSpec {
  const m = new Canvas3(9, 8, 9);
  const r2 = (x: number, z: number): number => (x - 4) * (x - 4) + (z - 4) * (z - 4);
  // 伞柄：3×3、高 3
  m.fill((x, y, z) => (y <= 2 && Math.abs(x - 4) <= 1 && Math.abs(z - 4) <= 1 ? '8' : null));
  // 伞盖：一层层收小的圆盘
  const radius = [4.6, 4.6, 4.0, 3.1, 1.9];
  m.fill((x, y, z) => (y >= 3 && r2(x, z) <= radius[y - 3] * radius[y - 3] ? '0' : null));
  // 伞盖底下那一圈菌褶：白的
  m.fill((x, y, z, cur) => (y === 3 && cur === '0' && r2(x, z) <= 3.1 * 3.1 ? '8' : null));
  // 芯：伞盖里被包住的格子
  m.core('2', (_x, y) => y >= 4);
  // 白点：五处 2×2，落在伞盖表面
  const spots: [number, number][] = [
    [3, 3],
    [1, 5],
    [6, 6],
    [6, 1],
    [1, 1],
  ];
  for (const [sx, sz] of spots)
    for (let dx = 0; dx < 2; dx++)
      for (let dz = 0; dz < 2; dz++) {
        const y = m.top(sx + dx, sz + dz);
        if (y >= 4 && m.get(sx + dx, y, sz + dz) === '0') m.set(sx + dx, y, sz + dz, '8');
      }
  return { name: '蘑菇屋 Toadstool', size: [9, 8, 9], layers: m.layers() };
}


/** 一个格子的伪随机数（同一格每次一样）：撒点用 */
function hash(x: number, y: number, z: number, n: number): number {
  let h = (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) % n;
}

function spec(name: string, m: Canvas3, gems?: string): ModelSpec {
  return gems ? { name, size: [m.sx, m.sy, m.sz], layers: m.layers(), gems } : { name, size: [m.sx, m.sy, m.sz], layers: m.layers() };
}

/** 2「苹果」：红苹果，背面咬了一口露出果肉（转过去才看得见），棕柄绿叶 */
function apple(): ModelSpec {
  const m = new Canvas3(8, 9, 8);
  ell(m, 3.5, 3.6, 3.5, 3.6, 3.7, 3.6, '0');
  m.core('8');
  ell(m, 3.5, 4, -0.6, 2.4, 2.3, 2.2, '.');
  box(m, 3, 7, 3, 4, 8, 4, 'a');
  box(m, 5, 7, 3, 6, 7, 4, '3');
  return spec('苹果 Apple', m);
}

/**
 * 样板关 900「宝箱」：照首页 A 版浮岛上那只宝箱做（用户 2026-12-03：关卡从平面图吹出来的太扁、看不出是什么；
 * 要首页宝箱那种质感，上面的装饰也要有；先只管精致还原，块数不限。**不当第 1 关出，只拿它把模型质感做对**，
 * 做对了其他关照这个办法重做）。比例是从原画上量的：
 * 紫箱身 23 × 13 × 11，顶上一层内收一格的盖顶；装饰都比箱身凸出一格（首页宝箱的层次就在这）：
 * 两道 3 格宽的金竖箍（在宽度的 1/4、3/4 处）从正面绕过盖顶到背面、腰上一圈 3 格高的金横箍、
 * 八个角各一颗 3×3×3 的青色角块（朝外凸一格）、竖箍和横箍交叉处各一颗 3×3 的红宝石、
 * 正面中间 7 格宽的圆角金锁扣再凸一格、锁扣上一颗 3×3 的红宝石；红色在这一关画成镶嵌宝石（gems，连成一片的合起来画一颗大宝石）。
 * 箱壁只有一层，里面是空的，箱底堆着一堆蓝、绿、粉的宝石（打穿箱壁才看得见；不用橙色金币，和金箍太近）。
 */
function chestBox(): ModelSpec {
  // 箱身 x 1..23、y 0..12、z 1..11；盖顶 y 13；外面一层（x 0 / 24、z 0 / 12、y 14）只放装饰；锁扣在 z 12..13
  const X = 25, Y = 15, Z = 14;
  const m = new Canvas3(X, Y, Z);
  const bx0 = 1, bx1 = 23, by1 = 12, bz0 = 1, bz1 = 11;
  box(m, bx0, 0, bz0, bx1, by1, bz1, '4');
  box(m, bx0 + 1, by1 + 1, bz0 + 1, bx1 - 1, by1 + 1, bz1 - 1, '4');
  box(m, bx0 + 1, 1, bz0 + 1, bx1 - 1, by1 - 1, bz1 - 1, '.');
  // 箱底的宝石堆：蓝、绿、粉三种宝石，2×2 一颗错开摆（相邻两颗不同色，各画成一颗大宝石），三层往上收
  const pile = (x0: number, x1: number, y: number, z0: number, z1: number): void => {
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) m.set(x, y, z, '136'[(Math.floor((x - x0) / 2) + Math.floor((z - z0) / 2) + y) % 3]);
  };
  pile(4, 19, 1, 3, 8);
  pile(6, 17, 2, 4, 7);
  pile(8, 15, 3, 5, 6);
  const body = (x: number, y: number, z: number): boolean => m.get(x, y, z) === '4';
  const MID = 12, B0 = 7, B1 = 9;
  const STRAPS = [5, 6, 7, 17, 18, 19];
  const gold: [number, number, number][] = [];
  // 金竖箍：这几列里贴着箱身外皮走一圈（正面 → 盖顶 → 背面，拐角也补上，不断开）
  for (const x of STRAPS)
    for (let y = 0; y < Y; y++)
      for (let z = bz0 - 1; z <= bz1 + 1; z++) {
        if (m.get(x, y, z) !== '.' || (y <= by1 && z >= bz0 && z <= bz1)) continue;
        let near = false;
        for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) if (body(x, y + dy, z + dz)) near = true;
        if (near) gold.push([x, y, z]);
      }
  // 金横箍：这几层里贴着箱身外皮绕四面一圈
  for (let y = B0; y <= B1; y++)
    for (let z = bz0 - 1; z <= bz1 + 1; z++)
      for (let x = bx0 - 1; x <= bx1 + 1; x++) if (x < bx0 || x > bx1 || z < bz0 || z > bz1) gold.push([x, y, z]);
  for (const [x, y, z] of gold) m.set(x, y, z, '2');
  // 八个角的青色角块：3×3×3，朝外凸一格（上面四个和箱肩齐平，下面四个贴地）
  for (const x of [bx0 - 1, bx1 - 1])
    for (const z of [bz0 - 1, bz1 - 1]) {
      box(m, x, 0, z, x + 2, 2, z + 2, '7');
      box(m, x, by1 - 2, z, x + 2, by1, z + 2, '7');
    }
  // 竖箍和横箍交叉处：3×3 的红宝石（正面、背面都有）
  for (const x of [5, 17]) {
    box(m, x, B0, bz1 + 1, x + 2, B1, bz1 + 1, '0');
    box(m, x, B0, bz0 - 1, x + 2, B1, bz0 - 1, '0');
  }
  // 锁扣：横箍上再凸一格的圆角金牌（中间 7 格宽，上面收成 5 格宽的扣头、下面 5 格宽的垂片），扣头再凸一格
  const F = bz1 + 1;
  box(m, MID - 2, B0 - 1, F, MID + 2, B1 + 2, F + 1, '2');
  box(m, MID - 3, B0, F + 1, MID + 3, B1, F + 1, '2');
  box(m, MID - 1, B0, F + 1, MID + 1, B1, F + 1, '0');
  return spec('宝箱 Treasure Chest', m, '0136');
}

/** 3「小黄鸭」：黄身子、橙嘴、黑眼睛 */
function duckling(): ModelSpec {
  const m = new Canvas3(9, 10, 10);
  ell(m, 4, 2.6, 4, 3.8, 2.7, 4.2, '2');
  ell(m, 4, 6.4, 5.4, 2.6, 2.6, 2.4, '2');
  box(m, 3, 5, 8, 5, 6, 9, '5');
  box(m, 2, 0, 1, 6, 0, 3, '5');
  stamp(m, '+z', ['X...X'], 2, 7, { X: '9' });
  return spec('小黄鸭 Duckling', m);
}

/** 4「纸杯蛋糕」：棕纸杯、粉奶油、白糖粒、红樱桃 */
function cupcake(): ModelSpec {
  const m = new Canvas3(9, 11, 9);
  cylY(m, 4, 4, 0, 3, 3.0, 3.8, 'a');
  ell(m, 4, 4.6, 4, 4.3, 2.6, 4.3, '6', (_x, y) => y >= 4);
  ell(m, 4, 7.2, 4, 2.8, 1.8, 2.8, '6');
  ell(m, 4, 9.4, 4, 1.1, 1.1, 1.1, '0');
  skin(m, (x, y, z, cur) => (cur === '6' && hash(x, y, z, 6) === 0 ? '8' : null));
  inner(m, [[3, '2']]);
  return spec('纸杯蛋糕 Cupcake', m);
}

/** 5「西瓜片」：半圆的一片，绿皮白边红瓤黑籽，两面都有籽 */
function watermelon(): ModelSpec {
  const m = new Canvas3(15, 8, 5);
  m.fill((x, y, z) => {
    if (z < 1 || z > 3) return null;
    const r = Math.hypot(x - 7, y + 0.2);
    if (r > 7.2) return null;
    return r > 6.3 ? '3' : r > 5.5 ? '8' : '0';
  });
  const seeds = ['..X...X..', '.........', 'X...X...X', '.........', '..X...X..'];
  stamp(m, '+z', seeds, 3, 5, { X: '9' });
  stamp(m, '-z', seeds, 11, 5, { X: '9' });
  return spec('西瓜片 Watermelon', m);
}

/** 6「仙人掌盆栽」：棕盆、黑土、绿仙人掌两条胳膊、头顶一朵粉花 */
function cactus(): ModelSpec {
  const m = new Canvas3(11, 14, 9);
  cylY(m, 5, 4, 0, 3, 3.0, 3.8, 'a');
  cylY(m, 5, 4, 3, 3, 3.2, 3.2, '9');
  cylY(m, 5, 4, 4, 11, 1.8, 1.6, '3');
  box(m, 1, 6, 3, 3, 7, 5, '3');
  box(m, 1, 7, 3, 2, 9, 5, '3');
  box(m, 7, 7, 3, 9, 8, 5, '3');
  box(m, 8, 8, 3, 9, 10, 5, '3');
  ell(m, 5, 12.4, 4, 1.6, 1.2, 1.6, '6');
  return spec('仙人掌 Cactus', m);
}

/** 7「冰淇淋」：蛋筒、粉色和白色两个球、红樱桃 */
function iceCream(): ModelSpec {
  const m = new Canvas3(9, 15, 9);
  cylY(m, 4, 4, 0, 6, 0.7, 3.2, 'a');
  ell(m, 4, 8, 4, 3.7, 2.8, 3.7, '6');
  ell(m, 4, 11, 4, 3.1, 2.5, 3.1, '8');
  ell(m, 4, 13.6, 4, 1.1, 1.1, 1.1, '0');
  inner(m, [[3, '0']], (_x, _y, _z, cur) => cur === '6');
  inner(m, [[3, '9']], (_x, _y, _z, cur) => cur === '8');
  return spec('冰淇淋 Ice Cream', m);
}

/** 8「热气球」：红黄竖条纹的球、里面藏一团蓝、四根绳、棕篮子 */
function balloon(): ModelSpec {
  const m = new Canvas3(11, 17, 11);
  ell(m, 5, 10.5, 5, 5.2, 5.6, 5.2, '0', (_x, y) => y >= 5);
  m.fill((x, _y, z, cur) => (cur === '0' ? (Math.floor(((Math.atan2(z - 5, x - 5) + Math.PI) / (2 * Math.PI)) * 10) % 2 ? '2' : '0') : null));
  inner(m, [[2, '1'], [4, '7']], (_x, _y, _z, cur) => cur === '0' || cur === '2');
  for (const [x, z] of [[3, 3], [7, 3], [3, 7], [7, 7]]) box(m, x, 3, z, x, 5, z, '9');
  box(m, 3, 0, 3, 7, 2, 7, 'a');
  return spec('热气球 Balloon', m);
}

/** 9「雪人」：三个雪球、黑帽子、橙鼻子、红围巾、黑扣子 */
function snowman(): ModelSpec {
  const m = new Canvas3(9, 16, 9);
  ell(m, 4, 3, 4, 4.2, 3.3, 4.2, '8');
  ell(m, 4, 7.6, 4, 3.2, 2.7, 3.2, '8');
  ell(m, 4, 11.4, 4, 2.5, 2.4, 2.5, '8');
  cylY(m, 4, 4, 9, 9, 3.3, 3.3, '0', (x, _y, z) => (x - 4) ** 2 + (z - 4) ** 2 > 4.2);
  cylY(m, 4, 4, 13, 13, 3.2, 3.2, '9');
  cylY(m, 4, 4, 14, 15, 2.0, 2.0, '9');
  box(m, 4, 11, 7, 4, 11, 8, '5');
  stamp(m, '+z', ['X.X'], 3, 12, { X: '9' });
  stamp(m, '+z', ['X', '.', 'X'], 4, 8, { X: '9' });
  inner(m, [[2, '7']], (_x, _y, _z, cur) => cur === '8');
  return spec('雪人 Snowman', m);
}

/** 10「草莓」：上宽下尖的红果子、黄籽、绿叶冠 */
function strawberry(): ModelSpec {
  const m = new Canvas3(9, 11, 9);
  m.fill((x, y, z) => {
    if (y > 8) return null;
    const r = 0.9 + 3.3 * Math.sqrt(Math.min(1, (y + 0.5) / 7));
    return (x - 4) ** 2 + (z - 4) ** 2 <= r * r ? '0' : null;
  });
  skin(m, (x, y, z, cur) => (cur === '0' && y < 8 && hash(x, y, z, 5) === 0 ? '2' : null));
  stamp(m, '+y', ['..X..', '.XXX.', 'XXXXX', '.XXX.', '..X..'], 2, 2, { X: '3' });
  box(m, 4, 9, 4, 4, 10, 4, '3');
  inner(m, [[2, '6'], [3, '8']], (_x, _y, _z, cur) => cur === '0' || cur === '2');
  return spec('草莓 Strawberry', m);
}

/** 11「灯塔」：黑礁石、红白条纹塔身、黑色围栏、黄灯、红顶、棕门 */
function lighthouse(): ModelSpec {
  const m = new Canvas3(11, 19, 11);
  ell(m, 5, 0.5, 5, 5.2, 2.2, 5.2, '9', (_x, y) => y <= 1);
  cylY(m, 5, 5, 2, 13, 2.9, 2.1, '8');
  bandsY(m, ['0', '8'], 2, '8', 2);
  cylY(m, 5, 5, 14, 14, 3.1, 3.1, '9');
  cylY(m, 5, 5, 15, 16, 1.6, 1.6, '2');
  cylY(m, 5, 5, 17, 18, 1.8, 0.6, '0');
  stamp(m, '+z', ['X', 'X'], 5, 4, { X: 'a' });
  return spec('灯塔 Lighthouse', m);
}

/** 12「小丑鱼」：橙身子两道白纹、蓝鳍、两边各一只眼 */
function fish(): ModelSpec {
  const m = new Canvas3(16, 11, 7);
  ell(m, 9, 5, 3, 6.2, 4.2, 3.0, '5');
  m.fill((x, y, z) => (x <= 3 && z === 3 && Math.abs(y - 5) <= 0.6 + (3 - x) * 0.7 ? '1' : null));
  recolor(m, '5', '8', (x) => x === 7 || x === 11);
  box(m, 8, 9, 3, 10, 10, 3, '1');
  stamp(m, '+z', ['X'], 13, 6, { X: '9' });
  stamp(m, '-z', ['X'], 13, 6, { X: '9' });
  inner(m, [[2, '6']], (_x, _y, _z, cur) => cur === '5' || cur === '8');
  return spec('小丑鱼 Clownfish', m);
}

/** 13「企鹅」：黑背白肚、橙嘴橙脚、粉脸蛋，肚子里藏一团黄 */
function penguin(): ModelSpec {
  const m = new Canvas3(11, 14, 11);
  ell(m, 5, 6.5, 5, 4.6, 6.2, 4.2, '9', (_x, y) => y >= 1);
  m.core('2');
  skin(m, (x, y, z, cur) => (cur === '9' && z >= 6 && Math.abs(x - 5) <= 3 && y <= 10 ? '8' : null));
  box(m, 4, 8, 9, 6, 8, 10, '5');
  box(m, 2, 0, 5, 4, 0, 8, '5');
  box(m, 6, 0, 5, 8, 0, 8, '5');
  stamp(m, '+z', ['X...X', '.....', '6...6'], 3, 10, { X: '9', 6: '6' });
  return spec('企鹅 Penguin', m);
}

/** 14「火箭」：白箭身、红箭头、蓝舷窗、四片红尾翼、橙黄火焰 */
function rocket(): ModelSpec {
  const m = new Canvas3(11, 19, 11);
  cylY(m, 5, 5, 4, 13, 3.0, 3.0, '8');
  cylY(m, 5, 5, 14, 18, 3.0, 0.6, '0');
  stamp(m, '+z', ['.XX.', 'XXXX', 'XXXX', '.XX.'], 4, 12, { X: '1' });
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let k = 3; k <= 5; k++) box(m, 5 + dx * k, 2, 5 + dz * k, 5 + dx * k, 7 - k, 5 + dz * k, '0');
  }
  cylY(m, 5, 5, 1, 3, 1.4, 2.2, '5');
  cylY(m, 5, 5, 0, 0, 1.0, 1.0, '2');
  inner(m, [[2, '9']], (_x, y, _z, cur) => cur === '8' && y >= 4);
  return spec('火箭 Rocket', m);
}

/** 15「乌龟」：绿壳棕纹、青柠色的头和四条腿、黑眼睛 */
function turtle(): ModelSpec {
  const m = new Canvas3(14, 9, 15);
  ell(m, 6.5, 2, 7, 5.6, 5.0, 6.2, '3', (_x, y) => y >= 2);
  skin(m, (x, _y, z, cur) => (cur === '3' && ((x + z) % 5 === 0 || (x - z + 20) % 5 === 0) ? 'a' : null));
  ell(m, 6.5, 3, 13.2, 1.9, 1.7, 1.9, 'b');
  for (const [x, z] of [[2, 3], [11, 3], [2, 10], [11, 10]]) cylY(m, x, z, 0, 2, 1.3, 1.3, 'b');
  stamp(m, '+z', ['X.X'], 5, 4, { X: '9' });
  inner(m, [[2, '2']], (_x, _y, _z, cur) => cur === '3' || cur === 'a');
  return spec('乌龟 Turtle', m);
}

/** 16「南瓜灯」：橙南瓜一道道棱、棕柄绿叶、黑脸，里面亮着一团黄 */
function pumpkin(): ModelSpec {
  const m = new Canvas3(13, 12, 13);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    ell(m, 6 + Math.cos(a) * 2.2, 4.6, 6 + Math.sin(a) * 2.2, 3.9, 4.4, 3.9, '5');
  }
  ell(m, 6, 4.6, 6, 4.4, 4.6, 4.4, '5');
  inner(m, [[2, '2'], [4, '0']]);
  box(m, 6, 9, 6, 6, 11, 6, 'a');
  box(m, 7, 10, 5, 9, 10, 7, '3');
  stamp(m, '+z', ['XX...XX', 'XX...XX', '.......', '.X.X.X.', '.XXXXX.'], 3, 7, { X: '9' });
  return spec('南瓜灯 Pumpkin', m);
}

/** 17「橘猫」：橘色大头、粉耳朵粉鼻子、白嘴套、绿眼睛、棕条纹 */
function catHead(): ModelSpec {
  const m = new Canvas3(13, 13, 11);
  ell(m, 6, 5, 5, 6.0, 5.0, 4.6, '5');
  for (const sx of [-1, 1]) {
    for (let y = 9; y <= 12; y++) {
      const w = 12 - y;
      box(m, 6 + sx * 4 - w * 0.5, y, 4, 6 + sx * 4 + w * 0.5, y, 6, '5');
    }
  }
  stamp(m, '+z', ['X', 'X'], 2, 11, { X: '6' });
  stamp(m, '+z', ['X', 'X'], 10, 11, { X: '6' });
  ell(m, 6, 2.8, 8.6, 2.6, 1.8, 1.6, '8');
  box(m, 6, 4, 10, 6, 4, 10, '6');
  stamp(m, '+z', ['GG...GG', 'G9...9G'], 2, 7, { G: '3', 9: '9' });
  stamp(m, '+z', ['A.A.A'], 4, 9, { A: 'a' });
  inner(m, [[2, '8'], [4, '6']], (_x, _y, _z, cur) => cur === '5');
  return spec('橘猫 Ginger Cat', m);
}

/** 18「苹果树」：棕树干、绿树冠（顶上亮一点）、挂满红苹果 */
function appleTree(): ModelSpec {
  const m = new Canvas3(13, 16, 13);
  cylY(m, 6, 6, 0, 6, 1.6, 1.4, 'a');
  ell(m, 6, 10, 6, 6.0, 5.2, 6.0, '3');
  skin(m, (x, y, z, cur) => (cur !== '3' ? null : hash(x, y, z, 9) === 0 ? '0' : y >= 12 && hash(x, y, z, 3) === 0 ? 'b' : null));
  inner(m, [[2, 'b'], [4, 'a']], (_x, y, _z, cur) => cur === '3' && y >= 5);
  return spec('苹果树 Apple Tree', m);
}

/** 19「生日蛋糕」：两层（粉、白）、红樱桃一圈、三根黄蜡烛橙火苗、青色糖粒 */
function cake(): ModelSpec {
  const m = new Canvas3(13, 14, 13);
  cylY(m, 6, 6, 0, 4, 6.1, 6.1, '6');
  cylY(m, 6, 6, 5, 8, 4.3, 4.3, '8');
  skin(m, (x, y, z, cur) => (cur === '6' && y === 4 ? '8' : cur === '6' && hash(x, y, z, 7) === 0 ? '7' : null));
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    box(m, Math.round(6 + Math.cos(a) * 5), 5, Math.round(6 + Math.sin(a) * 5), Math.round(6 + Math.cos(a) * 5), 5, Math.round(6 + Math.sin(a) * 5), '0');
  }
  for (const x of [4, 6, 8]) {
    box(m, x, 9, 6, x, 11, 6, '2');
    box(m, x, 12, 6, x, 12, 6, '5');
  }
  inner(m, [[2, '2'], [4, '0']], (_x, y, _z, cur) => (cur === '6' || cur === '8' || cur === '7') && y <= 8);
  return spec('生日蛋糕 Birthday Cake', m);
}

/** 20「城堡」（超难）：白墙、四座圆塔蓝尖顶、中间主楼、红旗、棕门、黄窗 */
function castle(): ModelSpec {
  const m = new Canvas3(17, 17, 13);
  box(m, 1, 0, 2, 15, 5, 10, '8');
  for (let x = 1; x <= 15; x += 2) for (const z of [2, 10]) box(m, x, 6, z, x, 6, z, '8');
  for (const [x, z] of [[2, 2], [14, 2], [2, 10], [14, 10]]) {
    cylY(m, x, z, 0, 9, 2.2, 2.2, '8');
    cylY(m, x, z, 10, 13, 2.6, 0.5, '1');
  }
  box(m, 5, 6, 4, 11, 10, 8, '8');
  cylY(m, 8, 6, 11, 14, 3.4, 0.6, '1');
  box(m, 8, 15, 6, 8, 16, 6, '9');
  box(m, 9, 16, 6, 10, 16, 6, '0');
  stamp(m, '+z', ['.XXX.', 'XXXXX', 'XXXXX', 'XXXXX'], 6, 3, { X: 'a' });
  stamp(m, '+z', ['Y...Y...Y'], 4, 9, { Y: '2' });
  // 白墙后面整块紫色的芯（中间不夹别的颜色：夹一层表面也有的颜色就等于没藏，实测超难关要这样）
  inner(m, [[2, '4']], (_x, _y, _z, cur) => cur === '8');
  return spec('城堡 Castle', m);
}


/** 21「机器人」：蓝身子、白脑袋青眼睛、红天线、黄红面板，肚子里是齿轮（黑）和电池（黄） */
function robot(): ModelSpec {
  const m = new Canvas3(12, 17, 10);
  box(m, 3, 0, 4, 4, 3, 5, '9');
  box(m, 7, 0, 4, 8, 3, 5, '9');
  box(m, 2, 4, 2, 9, 9, 7, '1');
  box(m, 0, 6, 4, 1, 9, 5, '9');
  box(m, 10, 6, 4, 11, 9, 5, '9');
  box(m, 3, 10, 3, 8, 14, 6, '8');
  box(m, 5, 15, 4, 6, 15, 5, '9');
  box(m, 5, 16, 4, 6, 16, 5, '0');
  stamp(m, '+z', ['YY.RR', 'YY.RR'], 3, 8, { Y: '2', R: '0' });
  stamp(m, '+z', ['CC..CC', 'CC..CC'], 3, 13, { C: '7' });
  inner(m, [[2, '9'], [3, '2']], (_x, _y, _z, cur) => cur === '1');
  return spec('机器人 Robot', m);
}

/** 22「汉堡」：一层层叠：橙面包（里面是白面包心）、棕肉饼、黄芝士、青柠生菜、红番茄、白芝麻 */
function burger(): ModelSpec {
  const m = new Canvas3(13, 12, 13);
  cylY(m, 6, 6, 0, 2, 5.6, 6.1, '5');
  cylY(m, 6, 6, 3, 4, 6.3, 6.3, 'a');
  box(m, 0, 5, 0, 12, 5, 12, '2');
  m.fill((x, y, z, cur) => (y === 5 && cur === '2' && (x - 6) ** 2 + (z - 6) ** 2 > 7.4 ** 2 ? '.' : null));
  cylY(m, 6, 6, 6, 6, 6.6, 6.6, 'b');
  cylY(m, 6, 6, 7, 7, 5.9, 5.9, '0');
  ell(m, 6, 8, 6, 6.1, 3.9, 6.1, '5', (_x, y) => y >= 8);
  skin(m, (x, y, z, cur) => (cur === '5' && y >= 10 && hash(x, y, z, 5) === 0 ? '8' : null));
  inner(m, [[2, '8']], (_x, _y, _z, cur) => cur === '5');
  return spec('汉堡 Burger', m);
}

/** 23「宝箱」：棕木箱、黄铜箍、红宝石锁，里面金币（黄）和钻石（青） */
function chest(): ModelSpec {
  const m = new Canvas3(14, 13, 10);
  box(m, 1, 0, 1, 12, 6, 8, 'a');
  cylX(m, 6.5, 4.5, 1, 12, 4.6, 'a');
  m.fill((_x, y, z, cur) => (cur === 'a' && y < 7 && (z < 1 || z > 8) ? '.' : null));
  recolor(m, 'a', '2', (x) => x === 3 || x === 10);
  stamp(m, '+z', ['YYY', 'YRY', 'YYY'], 6, 8, { Y: '2', R: '0' });
  inner(m, [[2, '2'], [4, '7']]);
  return spec('宝箱 Treasure Chest', m);
}

/** 24「猫头鹰」：棕身子、奶白肚子、黄圈大眼、橙嘴橙脚，肚子里藏着一团紫（魔法） */
function owl(): ModelSpec {
  const m = new Canvas3(12, 16, 11);
  ell(m, 6, 6.5, 5, 5.2, 6.4, 4.5, 'a', (_x, y) => y >= 1);
  box(m, 2, 12, 4, 3, 14, 5, 'a');
  box(m, 8, 12, 4, 9, 14, 5, 'a');
  skin(m, (x, y, z, cur) => (cur === 'a' && z >= 6 && Math.abs(x - 6) <= 3 && y <= 7 ? (hash(x, y, z, 4) === 0 ? 'a' : '8') : null));
  stamp(m, '+z', ['YYY.YYY', 'Y9Y.Y9Y', 'YYY.YYY', '...O...'], 2, 11, { Y: '2', 9: '9', O: '5' });
  box(m, 3, 0, 4, 4, 0, 7, '5');
  box(m, 7, 0, 4, 8, 0, 7, '5');
  inner(m, [[2, '5'], [4, '4']], (_x, _y, _z, cur) => cur === 'a' || cur === '8');
  return spec('猫头鹰 Owl', m);
}

/** 25「寿司卷」：黑海苔一圈、白米饭、橙三文鱼、绿黄瓜芯，顶上几颗红鱼籽 */
function sushi(): ModelSpec {
  const m = new Canvas3(13, 9, 13);
  m.fill((x, y, z) => {
    if (y > 6) return null;
    const r = Math.hypot(x - 6, z - 6);
    if (r > 6.2) return null;
    return r > 5.2 ? '9' : r > 2.6 ? '8' : r > 1.3 ? '5' : '3';
  });
  skin(m, (x, y, z, cur) => (cur === '8' && y === 6 && hash(x, y, z, 4) === 0 ? '0' : null));
  ell(m, 6, 7, 6, 3.5, 1.4, 2.2, '5', (_x, y) => y >= 7);
  return spec('寿司卷 Sushi Roll', m);
}

/** 26「茶壶」：青色壶身、白盖子、壶嘴和把手、粉花黄蕊，里面是蓝色釉和棕色的茶 */
function teapot(): ModelSpec {
  const m = new Canvas3(17, 12, 11);
  ell(m, 8, 4.6, 5, 5.2, 4.6, 4.6, '7');
  cylY(m, 8, 5, 9, 9, 2.8, 2.8, '8');
  cylY(m, 8, 5, 10, 10, 1.6, 1.6, '8');
  box(m, 8, 11, 5, 8, 11, 5, '8');
  for (let k = 0; k < 4; k++) box(m, 13 + k, 3 + k, 4, 13 + k, 4 + k, 6, '7');
  for (let y = 3; y <= 7; y++) box(m, y === 3 || y === 7 ? 1 : 0, y, 4, y === 3 || y === 7 ? 3 : 1, y, 6, '7');
  const flower = ['.P.', 'PYP', '.P.'];
  stamp(m, '+z', flower, 6, 6, { P: '6', Y: '2' });
  stamp(m, '-z', flower, 10, 6, { P: '6', Y: '2' });
  inner(m, [[2, '1'], [3, 'a']], (_x, _y, _z, cur) => cur === '7');
  return spec('茶壶 Teapot', m);
}

/** 27「熊猫」：白脸、黑耳朵黑眼圈、粉脸蛋、叼着一根绿竹子，脑袋里粉色、竹子芯青柠 */
function panda(): ModelSpec {
  const m = new Canvas3(14, 13, 11);
  ell(m, 7, 5.5, 5, 6.0, 5.4, 4.8, '8');
  ell(m, 2.6, 10, 5, 1.9, 1.9, 1.5, '9');
  ell(m, 11.4, 10, 5, 1.9, 1.9, 1.5, '9');
  stamp(m, '+z', ['99...99', '98...89', '99...99', '...9...', '6.....6'], 3, 8, { 9: '9', 8: '8', 6: '6' });
  box(m, 0, 3, 8, 13, 3, 9, '3');
  inner(m, [[2, '6']], (_x, _y, _z, cur) => cur === '8');
  inner(m, [[2, 'b']], (_x, _y, _z, cur) => cur === '3');
  return spec('熊猫 Panda', m);
}

/** 28「帆船」：棕船身一道蓝边、白帆两张、黑桅杆、红旗，船舱里是橙色货物 */
function sailboat(): ModelSpec {
  const m = new Canvas3(17, 18, 8);
  for (let y = 0; y <= 3; y++) box(m, 3 - y, y, 1, 13 + y, y, 6, 'a');
  recolor(m, 'a', '1', (_x, y) => y === 2);
  box(m, 8, 4, 3, 8, 15, 4, '9');
  for (let y = 5; y <= 14; y++) {
    const w = Math.round((14 - y) * 0.6) + 1;
    box(m, 9, y, 3, 8 + w, y, 3, '8');
    if (y <= 11) box(m, 7 - Math.round((11 - y) * 0.5), y, 4, 7, y, 4, '8');
  }
  box(m, 9, 16, 3, 11, 17, 3, '0');
  box(m, 8, 16, 3, 8, 17, 3, '9');
  inner(m, [[2, '5']], (_x, _y, _z, cur) => cur === 'a' || cur === '1');
  return spec('帆船 Sailboat', m);
}

/** 29「甜甜圈」：橙面圈、上半粉糖霜撒青黄白糖粒，里面是黄色奶油 */
function donut(): ModelSpec {
  const m = new Canvas3(15, 7, 15);
  m.fill((x, y, z) => ((Math.hypot(x - 7, z - 7) - 4.4) ** 2 + (y - 3) ** 2 <= 2.8 ** 2 ? '5' : null));
  skin(m, (x, y, z, cur) => {
    if (cur !== '5' || y < 3) return null;
    const h = hash(x, y, z, 9);
    return h === 0 ? '7' : h === 1 ? '2' : h === 2 ? '8' : '6';
  });
  inner(m, [[2, '2']]);
  return spec('甜甜圈 Donut', m);
}

/** 30「风车」：绿草地、白塔身、红尖顶、棕风叶白帆布、青窗棕门，塔里是黄色面粉 */
function windmill(): ModelSpec {
  const m = new Canvas3(15, 18, 14);
  cylY(m, 7, 6, 0, 0, 6.4, 6.4, '3');
  cylY(m, 7, 6, 1, 11, 3.6, 2.6, '8');
  cylY(m, 7, 6, 12, 15, 3.2, 0.5, '0');
  stamp(m, '+z', ['A', 'A'], 7, 3, { A: 'a' });
  stamp(m, '+z', ['C...C'], 5, 7, { C: '7' });
  box(m, 1, 12, 10, 13, 12, 10, 'a');
  box(m, 7, 6, 10, 7, 17, 10, 'a');
  box(m, 2, 13, 10, 6, 13, 10, '8');
  box(m, 8, 11, 10, 12, 11, 10, '8');
  box(m, 8, 13, 10, 8, 16, 10, '8');
  box(m, 6, 7, 10, 6, 10, 10, '8');
  inner(m, [[2, '2']], (_x, y, _z, cur) => cur === '8' && y <= 11);
  return spec('风车 Windmill', m);
}

/** 31「青蛙」：绿身子青柠肚皮、白眼睛黑眼珠、粉嘴巴，里面黄、再里面粉 */
function frog(): ModelSpec {
  const m = new Canvas3(13, 10, 12);
  ell(m, 6, 3.6, 5.5, 5.6, 3.6, 5.0, '3');
  ell(m, 2, 1.2, 6, 1.8, 1.2, 3.0, '3');
  ell(m, 10, 1.2, 6, 1.8, 1.2, 3.0, '3');
  skin(m, (_x, y, z, cur) => (cur === '3' && z >= 8 && y <= 3 ? 'b' : null));
  ell(m, 3.5, 7, 7, 1.8, 1.8, 1.6, '8');
  ell(m, 8.5, 7, 7, 1.8, 1.8, 1.6, '8');
  stamp(m, '+z', ['9....9'], 3, 7, { 9: '9' });
  stamp(m, '+z', ['PPPP'], 4, 4, { P: '6' });
  inner(m, [[2, '2'], [3, '6']], (_x, _y, _z, cur) => cur === '3' || cur === 'b');
  return spec('青蛙 Frog', m);
}

/** 32「叶子上的瓢虫」：绿叶子青柠叶脉、红壳黑点、黑脑袋白眼睛，壳里橙、再里黄 */
function ladybug(): ModelSpec {
  const m = new Canvas3(17, 8, 17);
  m.fill((x, y, z) => (y <= 1 && ((x - 8) / 8.2) ** 2 + ((z - 8) / 6.2) ** 2 <= 1 ? '3' : null));
  m.fill((x, y, z, cur) => (cur === '3' && y === 1 && (z === 8 || Math.abs(x - 8) === Math.abs(z - 8) * 2) ? 'b' : null));
  ell(m, 8, 2, 8, 4.6, 3.6, 5.0, '0', (_x, y) => y >= 2);
  ell(m, 8, 3, 13.4, 2.3, 2.0, 1.8, '9', (_x, y) => y >= 2);
  skin(m, (x, y, z, cur) => (cur === '0' && (x === 8 || (hash(Math.floor(x / 2), Math.floor(y / 2), Math.floor(z / 2), 4) === 0)) ? '9' : null));
  stamp(m, '+z', ['8.8'], 7, 4, { 8: '8' });
  inner(m, [[2, '5'], [3, '2']], (_x, _y, _z, cur) => cur === '0' || (cur === '9' && _y >= 3));
  return spec('瓢虫 Ladybug', m);
}

/** 33「菠萝」：黄身子橙棕菱格、绿叶冠青柠叶尖，果肉白、芯黄 */
function pineapple(): ModelSpec {
  const m = new Canvas3(11, 19, 11);
  ell(m, 5, 6.2, 5, 4.7, 6.3, 4.7, '2');
  skin(m, (x, y, z, cur) => {
    if (cur !== '2') return null;
    const a = Math.round(((Math.atan2(z - 5, x - 5) + Math.PI) / (2 * Math.PI)) * 16);
    return (a + y) % 4 === 0 || (a - y + 40) % 4 === 0 ? ((a + y) % 8 === 0 ? 'a' : '5') : null;
  });
  for (let y = 12; y <= 18; y++) {
    const r = 2.8 - (y - 12) * 0.38;
    cylY(m, 5, 5, y, y, r, r, y >= 16 ? 'b' : '3', (x, _y, z) => (x + z + y) % 2 === 0 || r < 1.5);
  }
  inner(m, [[2, '8'], [4, '2']], (_x, y, _z, cur) => y <= 12 && (cur === '2' || cur === '5' || cur === 'a'));
  return spec('菠萝 Pineapple', m);
}

/** 34「姜饼屋」：棕墙、白糖霜屋顶撒红绿糖豆、粉门，墙里是橙色姜饼、屋顶里粉 */
function gingerHouse(): ModelSpec {
  const m = new Canvas3(15, 16, 13);
  box(m, 2, 0, 2, 12, 7, 10, 'a');
  for (let y = 8; y <= 14; y++) box(m, 1, y, 1 + (y - 8), 13, y, 11 - (y - 8), '8');
  skin(m, (x, y, z, cur) => (cur === '8' && hash(x, y, z, 7) === 0 ? '0' : cur === '8' && hash(x, y, z, 7) === 1 ? '3' : null));
  box(m, 10, 11, 4, 11, 15, 5, '0');
  stamp(m, '+z', ['.PP.', 'PPPP', 'PPPP', 'PPPP'], 6, 4, { P: '6' });
  stamp(m, '+z', ['88..88', '88..88'], 3, 6, { 8: '8' });
  inner(m, [[2, '5']], (_x, _y, _z, cur) => cur === 'a');
  inner(m, [[2, '6']], (_x, y, _z, cur) => y >= 8 && cur !== '.');
  return spec('姜饼屋 Gingerbread House', m);
}

/** 35「章鱼」：紫脑袋、八条腿底下粉吸盘、白眼黑珠，里面粉、再里蓝 */
function octopus(): ModelSpec {
  const m = new Canvas3(15, 12, 15);
  ell(m, 7, 7, 7, 4.6, 4.6, 4.4, '4');
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    for (let t = 0; t <= 6; t++) {
      const x = Math.round(7 + Math.cos(a) * (2 + t));
      const z = Math.round(7 + Math.sin(a) * (2 + t));
      const y = t < 3 ? 2 - Math.floor(t / 2) : t === 6 ? 1 : 0;
      box(m, x, y, z, x, y + 1, z, '4');
    }
  }
  skin(m, (_x, y, _z, cur) => (cur === '4' && y === 0 ? '6' : null));
  stamp(m, '+z', ['88.88', '89.98'], 5, 8, { 8: '8', 9: '9' });
  inner(m, [[2, '6'], [3, '1']], (_x, y, _z, cur) => cur === '4' && y >= 3);
  return spec('章鱼 Octopus', m);
}

/** 36「水晶球」：棕底座黄金边、青色玻璃球，里面白雪、绿松树挂红球、顶上黄星 */
function snowGlobe(): ModelSpec {
  const m = new Canvas3(13, 16, 13);
  cylY(m, 6, 6, 0, 2, 5.6, 5.0, 'a');
  recolor(m, 'a', '2', (_x, y) => y === 1);
  ell(m, 6, 8.6, 6, 5.7, 5.7, 5.7, '7', (_x, y) => y >= 3);
  inner(m, [[2, '8']], (_x, _y, _z, cur) => cur === '7');
  const d = depthMap(m);
  m.fill((x, y, z, cur) => {
    if (cur !== '8' || y < 5 || y > 12) return null;
    if (d[(y * m.sz + z) * m.sx + x] < 2) return null;
    const r = 3.0 - (y - 5) * 0.38;
    if ((x - 6) ** 2 + (z - 6) ** 2 > r * r) return null;
    return hash(x, y, z, 6) === 0 ? '0' : y === 12 ? '2' : '3';
  });
  return spec('水晶球 Snow Globe', m);
}

/** 37「小蜜蜂」：黄黑条纹、白翅膀青边、脸朝左，里面橙色蜂蜜、再里黄 */
function bee(): ModelSpec {
  const m = new Canvas3(15, 12, 12);
  ell(m, 7.5, 5, 6, 6.2, 4.3, 4.6, '2');
  recolor(m, '2', '9', (x) => x === 6 || x === 7 || x === 10 || x === 11);
  box(m, 14, 5, 6, 14, 5, 6, '9');
  ell(m, 5.5, 10, 4, 2.2, 1.4, 1.2, '8');
  ell(m, 9.5, 10, 4, 2.2, 1.4, 1.2, '8');
  ell(m, 5.5, 10, 8, 2.2, 1.4, 1.2, '7');
  ell(m, 9.5, 10, 8, 2.2, 1.4, 1.2, '7');
  stamp(m, '-x', ['9..9'], 4, 7, { 9: '9' });
  inner(m, [[2, '5'], [3, '2']], (_x, y, _z, cur) => (cur === '2' || cur === '9') && y <= 9);
  return spec('小蜜蜂 Bee', m);
}

/** 38「小木屋」：白墙红顶、黑烟囱、棕门、青窗、窗下粉花绿叶，墙里木头（棕）、屋顶里橙 */
function cottage(): ModelSpec {
  const m = new Canvas3(15, 16, 14);
  box(m, 2, 0, 2, 12, 6, 11, '8');
  for (let y = 7; y <= 13; y++) box(m, 1, y, 1 + (y - 7), 13, y, 12 - (y - 7), '0');
  box(m, 10, 10, 5, 11, 15, 6, '9');
  stamp(m, '+z', ['....AA....', '....AA....', 'CC..AA..CC', 'CC..AA..CC', 'PG......GP'], 2, 5, { A: 'a', C: '7', P: '6', G: '3' });
  inner(m, [[2, 'a']], (_x, _y, _z, cur) => cur === '8');
  inner(m, [[2, '5']], (_x, y, _z, cur) => y >= 7 && cur === '0');
  return spec('小木屋 Cottage', m);
}

/** 39「芭菲杯」：青色玻璃杯（打破才看见里面一层层：红莓、白奶油、紫莓、黄芒果），顶上奶油、红樱桃、绿薄荷 */
function parfait(): ModelSpec {
  const m = new Canvas3(11, 18, 11);
  cylY(m, 5, 5, 0, 0, 3.2, 3.2, '7');
  cylY(m, 5, 5, 1, 3, 1.0, 1.0, '7');
  cylY(m, 5, 5, 4, 14, 3.4, 4.7, '8');
  const bands = ['0', '0', '0', '8', '8', '4', '4', '2', '2', '8', '8'];
  m.fill((_x, y, _z, cur) => (cur === '8' && y >= 4 && y <= 14 ? bands[y - 4] : null));
  const d = depthMap(m);
  m.fill((x, y, z, cur) => (y >= 4 && y <= 13 && cur !== '.' && d[(y * m.sz + z) * m.sx + x] === 1 ? '7' : null));
  ell(m, 5, 15, 5, 3.6, 1.8, 3.6, '8', (_x, y) => y >= 15);
  box(m, 5, 17, 5, 5, 17, 5, '0');
  box(m, 6, 16, 5, 7, 16, 5, '3');
  return spec('芭菲杯 Parfait', m);
}

/** 41「刺猬」：棕身子黑刺、奶白小脸、黑鼻子、背上一颗红苹果，里面橙、再里黄 */
function hedgehog(): ModelSpec {
  const m = new Canvas3(14, 11, 14);
  ell(m, 7, 4.2, 6, 6.0, 4.5, 6.0, 'a');
  ell(m, 7, 3.4, 11.4, 2.7, 2.4, 2.0, '8');
  box(m, 7, 3, 13, 7, 3, 13, '9');
  skin(m, (x, y, z, cur) => (cur === 'a' && z <= 9 && hash(x, y, z, 2) === 0 ? '9' : null));
  stamp(m, '+z', ['9.9'], 6, 5, { 9: '9' });
  box(m, 6, 9, 5, 8, 10, 7, '0');
  inner(m, [[2, '5'], [3, '2']], (_x, _y, _z, cur) => cur === 'a' || cur === '9');
  return spec('刺猬 Hedgehog', m);
}

/** 42「蘑菇丛」：绿草堆上三朵蘑菇：红白、紫黄、蓝白，伞盖里都是青柠色 */
function mushrooms(): ModelSpec {
  const m = new Canvas3(17, 13, 14);
  ell(m, 8, 0, 7, 8.0, 2.2, 6.6, '3', (_x, y) => y >= 0);
  const one = (cx: number, cz: number, stemH: number, r: number, cap: string, dot: string) => {
    cylY(m, cx, cz, 1, stemH, r * 0.35, r * 0.35, '8');
    ell(m, cx, stemH + 1, cz, r, r * 0.7, r, cap, (_x, y) => y >= stemH + 1);
    skin(m, (x, y, z, cur) => (cur === cap && y > stemH + 1 && hash(x, y, z, 5) === 0 ? dot : null));
  };
  one(5, 7, 6, 4.2, '0', '8');
  one(12, 5, 4, 3.0, '4', '2');
  one(11, 10, 2, 2.4, '1', '8');
  inner(m, [[2, 'b']], (_x, y, _z, cur) => y >= 3 && (cur === '0' || cur === '4' || cur === '1'));
  return spec('蘑菇丛 Mushrooms', m);
}

/** 43「塔可」：黄饼皮、里面棕肉、白芝士、青柠生菜、红番茄 */
function taco(): ModelSpec {
  const m = new Canvas3(16, 11, 11);
  m.fill((x, y, z) => {
    if (x < 1 || x > 14 || y > 8) return null;
    const r = Math.hypot(y - 8, z - 5);
    return r <= 5.2 && r >= 3.8 ? '2' : r < 3.8 ? 'a' : null;
  });
  m.fill((x, y, z, cur) => (cur === 'a' && y === 8 ? (hash(x, y, z, 3) === 0 ? '0' : 'b') : cur === 'a' && y === 7 && hash(x, y, z, 2) === 0 ? '8' : null));
  for (let x = 1; x <= 14; x++) for (const z of [1, 9]) if (hash(x, 9, z, 2) === 0) box(m, x, 9, z, x, 9, z, 'b');
  inner(m, [[2, '5']], (_x, _y, _z, cur) => cur === '2');
  return spec('塔可 Taco', m);
}

/** 44「锦鲤」：白身子橙红花斑、橙尾鳍、黑眼睛，肉是粉色、再里红 */
function koi(): ModelSpec {
  const m = new Canvas3(18, 9, 9);
  ell(m, 9, 4, 4, 7.0, 3.3, 3.0, '8');
  m.fill((x, y, z) => (x <= 2 && z === 4 && Math.abs(y - 4) <= 0.6 + (2 - x) * 0.9 ? '5' : null));
  box(m, 8, 7, 4, 11, 8, 4, '5');
  skin(m, (x, y, z, cur) => {
    if (cur !== '8') return null;
    const v = Math.sin(x * 0.9) + Math.cos(z * 1.3 + y * 0.7);
    return v > 0.9 ? '0' : v > 0.3 ? '5' : null;
  });
  stamp(m, '+z', ['9'], 14, 5, { 9: '9' });
  stamp(m, '-z', ['9'], 14, 5, { 9: '9' });
  inner(m, [[2, '6'], [3, '0']], (_x, _y, _z, cur) => cur === '8' || cur === '0' || cur === '5');
  return spec('锦鲤 Koi', m);
}

/** 45「宝藏岛」：蓝海、黄沙滩（里面橙沙）、棕椰树绿叶青柠叶尖、红叉记号 */
function island(): ModelSpec {
  const m = new Canvas3(18, 14, 18);
  cylY(m, 9, 9, 0, 0, 8.6, 8.6, '1');
  ell(m, 9, 1, 9, 6.2, 3.2, 6.2, '2', (_x, y) => y >= 1);
  for (let y = 4; y <= 10; y++) box(m, 9 + Math.round((y - 4) * 0.35), y, 9, 9 + Math.round((y - 4) * 0.35), y, 9, 'a');
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
    for (let t = 1; t <= 4; t++) box(m, 11 + dx * t, 11 - (t >= 3 ? 1 : 0), 9 + dz * t, 11 + dx * t, 11 - (t >= 3 ? 1 : 0), 9 + dz * t, t === 4 ? 'b' : '3');
  }
  box(m, 11, 11, 9, 11, 11, 9, '3');
  stamp(m, '+y', ['0...0', '.0.0.', '..0..', '.0.0.', '0...0'], 4, 10, { 0: '0' });
  inner(m, [[2, '5']], (_x, _y, _z, cur) => cur === '2');
  return spec('宝藏岛 Treasure Island', m);
}

/** 46「热可可」：红杯子白雪花、棕可可、白粉棉花糖，杯壁里白、可可里黑巧克力 */
function cocoa(): ModelSpec {
  const m = new Canvas3(14, 13, 11);
  cylY(m, 6, 5, 0, 9, 4.6, 4.6, '0');
  cylY(m, 6, 5, 7, 9, 3.6, 3.6, 'a');
  for (let y = 2; y <= 7; y++) box(m, y === 2 || y === 7 ? 11 : 12, y, 4, y === 2 || y === 7 ? 13 : 13, y, 6, '0');
  box(m, 4, 10, 4, 5, 11, 5, '8');
  box(m, 7, 10, 5, 8, 11, 6, '6');
  box(m, 5, 10, 6, 6, 10, 7, '8');
  stamp(m, '+z', ['8.8', '.8.', '8.8'], 5, 6, { 8: '8' });
  inner(m, [[2, '8']], (_x, _y, _z, cur) => cur === '0');
  inner(m, [[2, '9']], (_x, _y, _z, cur) => cur === 'a');
  return spec('热可可 Hot Cocoa', m);
}

/** 47「独角兽」：白脑袋粉鼻子、黄独角、紫粉青的鬃毛、黑眼睛，里面粉、再里紫 */
function unicorn(): ModelSpec {
  const m = new Canvas3(13, 17, 13);
  ell(m, 6, 6, 5.5, 4.6, 5.6, 4.4, '8');
  ell(m, 6, 3.4, 9.6, 3.0, 2.4, 2.4, '6');
  for (let y = 11; y <= 16; y++) box(m, 6, y, 7, 6, y, 7, '2');
  box(m, 3, 11, 4, 4, 12, 5, '8');
  box(m, 8, 11, 4, 9, 12, 5, '8');
  const mane = ['4', '6', '7'];
  for (let y = 2; y <= 11; y++) box(m, 5, y, 0, 7, y, 1, mane[Math.floor(y / 2) % 3]);
  stamp(m, '+z', ['9...9'], 4, 8, { 9: '9' });
  inner(m, [[2, '6'], [4, '4']], (_x, _y, _z, cur) => cur === '8');
  return spec('独角兽 Unicorn', m);
}

/** 48「飞碟」：白碟身一圈黄红灯、青玻璃罩里坐着绿色外星人，碟身里黑、再里紫 */
function ufo(): ModelSpec {
  const m = new Canvas3(17, 11, 17);
  ell(m, 8, 4, 8, 8.2, 2.3, 8.2, '8');
  skin(m, (x, y, z, cur) => (cur === '8' && y === 4 && Math.hypot(x - 8, z - 8) > 7 ? ((x + z) % 2 ? '2' : '0') : null));
  ell(m, 8, 6, 8, 3.8, 3.8, 3.8, '7', (_x, y) => y >= 6);
  ell(m, 8, 7, 8, 1.8, 1.8, 1.8, '3', (_x, y) => y >= 6);
  box(m, 7, 8, 9, 7, 8, 9, '9');
  box(m, 9, 8, 9, 9, 8, 9, '9');
  for (const [x, z] of [[5, 5], [11, 5], [5, 11], [11, 11]]) box(m, x, 0, z, x, 1, z, '9');
  inner(m, [[2, '9'], [3, '4']], (_x, y, _z, cur) => y <= 5 && cur === '8');
  return spec('飞碟 UFO', m);
}

/** 49「樱花盆景」：蓝花盆、棕土、弯弯的棕树干、粉樱花团撒白花，花团里红、土上绿苔 */
function bonsai(): ModelSpec {
  const m = new Canvas3(17, 16, 13);
  box(m, 3, 0, 3, 13, 3, 9, '1');
  box(m, 4, 3, 4, 12, 3, 8, 'a');
  m.fill((x, y, z, cur) => (cur === 'a' && hash(x, y, z, 3) === 0 ? '3' : null));
  for (let y = 4; y <= 10; y++) box(m, 8 + Math.round(Math.sin(y * 0.7) * 2), y, 6, 9 + Math.round(Math.sin(y * 0.7) * 2), y, 6, 'a');
  ell(m, 5, 11.5, 6, 3.6, 2.6, 3.4, '6');
  ell(m, 11, 12.5, 6, 3.9, 2.8, 3.6, '6');
  ell(m, 8, 13.5, 6, 3.2, 2.2, 3.0, '6');
  skin(m, (x, y, z, cur) => (cur === '6' && hash(x, y, z, 4) === 0 ? '8' : null));
  inner(m, [[2, '0']], (_x, y, _z, cur) => y >= 9 && (cur === '6' || cur === '8'));
  return spec('樱花盆景 Bonsai', m);
}

/** 50「小火车」：红车头锅炉、蓝驾驶室黑顶、黑烟囱、黑轮子黄轮毂、青窗、黄车灯，车身里橙、再里黄 */
function train(): ModelSpec {
  const m = new Canvas3(18, 13, 10);
  box(m, 2, 1, 2, 16, 2, 7, '9');
  cylX(m, 5.5, 4.5, 8, 16, 2.6, '0');
  box(m, 2, 3, 2, 7, 9, 7, '1');
  box(m, 1, 10, 1, 8, 10, 8, '9');
  box(m, 13, 8, 4, 14, 11, 5, '9');
  stamp(m, '+z', ['CCCC', 'CCCC'], 3, 8, { C: '7' });
  stamp(m, '-z', ['CCCC', 'CCCC'], 6, 8, { C: '7' });
  box(m, 17, 5, 4, 17, 6, 5, '2');
  for (const x of [4, 9, 14]) {
    cylZ(m, x, 1.5, 0, 1, 1.6, '9');
    cylZ(m, x, 1.5, 8, 9, 1.6, '9');
    box(m, x, 1, 0, x, 2, 0, '2');
    box(m, x, 1, 9, x, 2, 9, '2');
  }
  inner(m, [[2, '5'], [3, '2']], (_x, _y, _z, cur) => cur === '0' || cur === '1');
  return spec('火车 Train', m);
}

/**
 * 主题造型（美术出的正面像素图鼓成 3D，pixel.ts；docs/01 第 2.5 节）：名字 = art/raw/levels/figures_XX.json 里的英文名，
 * n = 缩成几格宽（教学关小、难关大：大的才藏得住颜色）
 */
function theme(name: string, n: number, label: string): () => ModelSpec {
  return () => {
    const m = puff(readPixels(name, n));
    return { name: label, size: [m.sx, m.sy, m.sz], layers: m.layers() };
  };
}

/** 关卡编号 → 雕像 */
// 难关号上放厚实的雕像（藏色才够）：27↔28、32↔34、44↔46、47↔48 对调过。
// 2026-12-02 主题造型（宝石拼成的宝物，第 01、02 批）接进第 1–40 关：第 1–10 关 6 座（第 1 关就是金币），之后约每 3 关一座；
// 用户定「雕像里不要有龙」：原第 40 关的小龙换成魔法书；
// 换下来的 16 座原有雕像挪到第 101–116 关（加厚一圈，见 THICK）。原有的厚雕像留在难关号上
const BASE: Record<number, () => ModelSpec> = {
  // 样板关（不进主线）：质感样板宝箱
  900: chestBox,
  // 2026-12-03 前 3 关重排（docs/01 2.4、4.2b）：第 1 关宝箱（里面藏金色 = 打穿外壳露出芯），第 2 关蘑菇屋（转过去看背面），
  // 苹果挪到第 5 关；原第 1 关的星星金币先不用
  1: theme('chest_closed', 10, '宝箱 Treasure Chest'),
  2: toadstool,
  3: theme('ruby', 12, '红宝石 Ruby'),
  4: theme('diamond', 12, '钻石 Diamond'),
  5: apple,
  // 星星金币放大加厚放第 6 关仍是 100%（太扁、颜色全露在外面），2026-12-03 撤下；宝物袋挪到第 6 关，16 格宝箱挪到第 7 关
  6: theme('loot_sack', 16, '宝物袋 Loot Sack'),
  7: theme('chest_closed', 16, '宝箱 Treasure Chest'),
  8: balloon,
  9: snowman,
  10: theme('heart_emerald', 16, '绿宝石心 Emerald Heart'),
  11: lighthouse,
  12: theme('crown', 16, '皇冠 Crown'),
  13: theme('chest_open', 16, '打开的宝箱 Open Chest'),
  14: penguin,
  15: theme('sapphire', 16, '蓝宝石 Sapphire'),
  16: pumpkin,
  17: theme('potion_round', 16, '魔药瓶 Potion'),
  18: rocket,
  19: catHead,
  20: castle,
  21: theme('goblet_gold', 16, '金杯 Gold Goblet'),
  22: appleTree,
  23: cake,
  24: theme('crystal_ball', 16, '水晶球 Crystal Ball'),
  25: robot,
  26: chest,
  27: theme('shield_gem', 16, '宝石盾牌 Gem Shield'),
  28: panda,
  29: sailboat,
  30: theme('magic_lamp', 16, '神灯 Magic Lamp'),
  31: owl,
  32: gingerHouse,
  33: theme('key_gold', 20, '金钥匙 Gold Key'),
  34: windmill,
  35: octopus,
  36: theme('cauldron', 16, '魔法锅 Cauldron'),
  37: snowGlobe,
  38: mushrooms,
  39: cottage,
  40: theme('spell_book', 16, '魔法书 Spell Book'),
  41: theme('gem_drop', 16, '紫水晶水滴 Amethyst Drop'),
  42: bee,
  43: taco,
  44: theme('emerald_cushion', 16, '方形祖母绿 Emerald'),
  45: island,
  46: theme('amulet', 16, '护身符 Amulet'),
  47: ufo,
  48: theme('hourglass', 16, '沙漏 Hourglass'),
  49: bonsai,
  50: theme('perfume_bottle', 16, '香水瓶 Perfume'),
  // 第 51–100 关在 models51.ts；下面几关换成主题造型（第 02、03 批，2026-12-02）
  ...BASE51,
  52: theme('treasure_map', 16, '藏宝图 Treasure Map'),
  54: theme('gem_star', 16, '星形黄玉 Star Topaz'),
  56: theme('crystal_lantern', 16, '水晶灯笼 Crystal Lantern'),
  58: theme('wizard_hat', 16, '巫师帽 Wizard Hat'),
  // 第 60、80 关超难原来用 20 格（3000 多块）：龙最多约 60 条、一条最多 60 口，cap 没得挑，怎么调都 100%，估时也到 300 秒；改 16 格（2026-12-03）
  60: theme('rainbow_gem', 16, '彩虹宝石 Rainbow Gem'),
  // 63 原来的铃铛、65 鸟窝（窝里三颗蛋，和局内点的龙蛋混）、77 皇冠（和第 12 关重复）直接换掉，不挪
  63: theme('golden_bell', 16, '金铃铛 Golden Bell'),
  65: theme('trophy_gold', 16, '金奖杯 Gold Trophy'),
  68: theme('pearl_shell', 16, '珍珠贝 Pearl Shell'),
  72: theme('magic_mirror', 16, '魔镜 Magic Mirror'),
  77: theme('gold_bars', 16, '金条堆 Gold Bars'),
  80: theme('jewelry_box', 16, '首饰盒 Jewelry Box'),
  // 主题造型第 01 批换下来的（原第 3–39 关），2026-12-02
  101: duckling,
  102: cupcake,
  103: watermelon,
  104: cactus,
  105: iceCream,
  106: strawberry,
  107: fish,
  108: turtle,
  109: burger,
  110: teapot,
  111: sushi,
  112: donut,
  113: frog,
  114: ladybug,
  115: pineapple,
  116: parfait,
  // 主题造型第 02、03 批换下来的（原第 41–72 关），2026-12-02；深的放难关号（120 超难、124、128 难）
  117: hedgehog,
  118: cocoa,
  119: koi,
  120: BASE51[60],
  121: train,
  122: BASE51[52],
  123: BASE51[54],
  124: unicorn,
  125: BASE51[58],
  126: BASE51[68],
  127: BASE51[72],
  128: BASE51[56],
  129: BASE51[80],
};

// 换位（后写的盖掉上面 BASE 里同号的）
Object.assign(BASE, {
  // 2026-12-03 用户：难的、块多的关用现实里的大物件（轮船难玩家觉得应该，瓜子难就觉得故意卡人）。
  // 第 11–40 关的小宝物（皇冠、宝石、药瓶、金杯、水晶球、盾牌、神灯、钥匙、魔法书）换成大物件，小宝物缩到 12 格挪去后面的放松关（单号）
  12: island,
  45: theme('crown', 12, '皇冠 Crown'),
  15: ufo,
  47: theme('sapphire', 12, '蓝宝石 Sapphire'),
  17: BASE51[73],
  73: theme('potion_round', 12, '魔药瓶 Potion'),
  21: train,
  121: theme('goblet_gold', 12, '金杯 Gold Goblet'),
  24: BASE51[80],
  129: theme('crystal_ball', 12, '水晶球 Crystal Ball'),
  27: BASE51[72],
  127: theme('shield_gem', 12, '宝石盾牌 Gem Shield'),
  30: BASE51[78],
  78: theme('magic_lamp', 12, '神灯 Magic Lamp'),
  33: BASE51[98],
  98: theme('key_gold', 12, '金钥匙 Gold Key'),
  40: theme('castle_tower', 20, '城堡塔 Castle Tower'),
  // 风车扇叶薄、颜色全露在外面，怎么调都 100%：和第 62 关的木桶对调（大物件简单不要紧）
  34: BASE51[62],
  62: windmill,
  // 第 05 批大物件（Codex 2026-12-03，20 格）：放到第 41 关以后原来是小东西的难关、超难关（小东西先不放，像素图留着给放松关）
  44: theme('treasure_galleon', 20, '宝船 Treasure Galleon'),
  48: theme('gem_lighthouse', 20, '宝石灯塔 Gem Lighthouse'),
  52: theme('jungle_temple', 20, '宝藏神庙 Jungle Temple'),
  56: theme('royal_carriage', 20, '金马车 Royal Carriage'),
  // 第 60 关宝石城堡撤回（塔身细、颜色全露，3 列 + 加厚 + 10 色仍 93–100%，超难做不出）：第 60 关用回彩虹宝石
  64: theme('gold_balloon', 20, '金色热气球 Gold Balloon'),
  68: theme('treasure_train', 20, '运宝火车 Treasure Train'),
  72: theme('crystal_tower', 20, '水晶塔 Crystal Tower'),
  76: theme('royal_throne', 20, '王座 Royal Throne'),
  80: theme('golden_palace', 20, '金顶宫殿 Golden Palace'),
  84: theme('golden_pagoda', 20, '金宝塔 Golden Pagoda'),
  88: theme('gem_gate', 20, '宝石城门 Gem Gate'),
  92: theme('gold_airship', 20, '金飞艇 Gold Airship'),
  112: theme('gem_clocktower', 20, '宝石钟楼 Gem Clock Tower'),
  116: theme('gem_windmill', 20, '宝石风车 Gem Windmill'),
});

/**
 * 每关雕像至少要有几成藏色（只在里面的颜色；docs/01 第 2.3 节：难度主要靠它）：第 8 关起普通关 35%、难关 50%、超难 55%；
 * 不够的按 deepen 把里面换成表面没有的颜色。难关 / 超难关号和 gen.json 一致（4 的倍数里的难关、20 的倍数超难）
 */
const HARD = new Set([8, 13, 16, 24, 28, 32, 36, 44, 48, 52, 56, 64, 68, 72, 76, 84, 88, 92, 96, 104, 108, 112, 116, 124, 128]);
/**
 * 浅雕像（最深只有 3 层，藏色一剥就露，怎么排队都 100% 过）放进第 41 关以后的普通关时加厚一圈（shapes.ts 的 thicken）。
 * 前面的浅雕像放在放松关（目标 ≥ 80%）不加厚；2026-12-02 换位：25↔27、33↔34、37↔42（深的进中等关、浅的进放松关）
 */
// 第 101 关起挪过来的都是前期的浅雕像，一律加厚；2026-12-02 主题造型接进前 40 关后，挪到第 25、29、31、33、38 关的浅雕像（机器人、帆船、猫头鹰、金钥匙、蘑菇丛）随手玩 100%，也加厚
// 2026-12-03 按部位配色后第 2、5、11、18、34 关（苹果、蘑菇屋、灯塔、火箭、风车，薄）随手玩还是 90–100%，也加厚
const THICK = new Set([2, 5, 11, 12, 15, 18, 21, 24, 62, 25, 29, 31, 38, 43, 49, 119, ...Array.from({ length: 16 }, (_v, i) => 101 + i).filter((id) => ![112, 116].includes(id))]);
const BOSS = new Set([20, 40, 60, 80, 100, 120]);
export function hiddenMin(id: number): number {
  if (id < 8 || id >= SAMPLE_FROM) return 0;
  return BOSS.has(id) ? 0.55 : HARD.has(id) ? 0.5 : 0.35;
}

/**
 * 第 1–40 关按部位配色（shapes.ts 的 variegate；docs/01 第 2.4 节，用户 2026-12-03 定「照参考项目加颜色」）：[一共几色, 其中几种藏在里面]。
 * 参考游戏第 1 关 3 色（外面两色、芯一色），第 3–10 关 5–8 色，第 1–28 关中位数 7 色，每关 1–4 种藏色。
 * 这些关不再走下面的 deepen / onionize（一层包一层）
 */
const PARTS: Record<number, [number, number]> = { 1: [3, 1], 2: [4, 1], 3: [5, 1], 4: [5, 2], 5: [6, 2], 6: [6, 2], 7: [6, 2], 8: [7, 3], 9: [7, 2], 10: [6, 2] };
// 第 05 批大物件放的难关、超难关也按部位配色（不走一层包一层）
for (const id of [44, 48, 52, 56, 64, 68, 72, 76, 80, 84, 88, 92, 112, 116]) PARTS[id] = BOSS.has(id) ? [10, 4] : [9, 3];
for (let id = 11; id <= 40; id++) {
  const hard = HARD.has(id) || BOSS.has(id);
  PARTS[id] = id <= 20 ? (hard ? [8, 3] : [7, 2]) : hard ? [9, 3] : [8, 2];
}

export const MODELS: Record<number, () => ModelSpec> = Object.fromEntries(
  Object.entries(BASE).map(([k, f]) => [
    Number(k),
    (): ModelSpec => {
      const spec = f();
      const parts = PARTS[Number(k)];
      if (parts) {
        let c = new Canvas3(spec.size[0], spec.size[1], spec.size[2]);
        spec.layers.forEach((rows, y) => rows.forEach((r, z) => [...r].forEach((ch, x) => c.set(x, y, z, ch))));
        if (THICK.has(Number(k))) c = thicken(c);
        variegate(c, { colors: parts[0], hidden: parts[1] });
        return { ...spec, size: [c.sx, c.sy, c.sz], layers: c.layers() };
      }
      const min = hiddenMin(Number(k));
      if (min <= 0) return spec;
      let c = new Canvas3(spec.size[0], spec.size[1], spec.size[2]);
      spec.layers.forEach((rows, y) => rows.forEach((r, z) => [...r].forEach((ch, x) => c.set(x, y, z, ch))));
      if (THICK.has(Number(k))) c = thicken(c);
      deepen(c, min);
      // 难关、超难关：藏色分成两种颜色一层层交替（一整块同色的芯一露就被同色单位一路打穿，等于不难）
      if (HARD.has(Number(k)) || BOSS.has(Number(k))) onionize(c, 2);
      return { ...spec, size: [c.sx, c.sy, c.sz], layers: c.layers() };
    },
  ]),
);

/** 看一眼每个雕像多大、几色、几块（tsx tools/level/voxel/models.ts） */
export function report(): void {
  for (const [id, f] of Object.entries(MODELS)) {
    const m = f();
    const c = new Canvas3(m.size[0], m.size[1], m.size[2]);
    m.layers.forEach((rows, y) => rows.forEach((r, z) => [...r].forEach((ch, x) => c.set(x, y, z, ch))));
    const st = stats(c);
    const hs = hiddenShare(c).share;
    console.log(`${id.padStart(3)} ${m.name.padEnd(24)} ${m.size.join('×').padEnd(9)} ${st.colors} 色 ${st.cubes} 块 藏色 ${(hs * 100).toFixed(0)}%（要 ${(hiddenMin(Number(id)) * 100).toFixed(0)}%）`);
  }
}
