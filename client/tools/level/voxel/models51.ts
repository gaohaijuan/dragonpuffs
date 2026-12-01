// 第 51–100 关的雕像（原创，2026-12-02）：写法同 models.ts。第 41 关起难度持平，这一批一律做「厚实」的（最深 ≥ 4 层），
// 这样 deepen 才藏得住颜色、难度调得动（docs/01 第 2 节：浅雕像出不了难度）。
// 颜色编号：0 红 1 蓝 2 黄 3 绿 4 紫 5 橙 6 粉 7 青 8 白 9 炭黑 a 棕 b 青柠。
import type { ModelSpec } from './models';
import { Canvas3, box, cylX, cylY, cylZ, ell, skin, stamp } from './shapes';

function spec(name: string, m: Canvas3): ModelSpec {
  return { name, size: [m.sx, m.sy, m.sz], layers: m.layers() };
}

/** 一个格子的伪随机数（同一格每次一样） */
function hash(x: number, y: number, z: number, n: number): number {
  let h = (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) % n;
}

/** 51「柠檬」：黄色椭圆、两头尖、顶上一片绿叶 */
function lemon(): ModelSpec {
  const m = new Canvas3(16, 11, 11);
  ell(m, 7.5, 5, 5, 6.4, 4.6, 4.6, '2');
  ell(m, 1.2, 5, 5, 1.4, 1.4, 1.4, '2');
  ell(m, 13.8, 5, 5, 1.4, 1.4, 1.4, '2');
  box(m, 7, 9, 5, 8, 10, 5, 'a');
  box(m, 8, 10, 4, 11, 10, 6, '3');
  return spec('柠檬 Lemon', m);
}

/** 52「蜂巢」：一圈圈黄橙相间的草编蜂巢、前面一个黑洞口、旁边停着一只小蜜蜂 */
function beehive(): ModelSpec {
  const m = new Canvas3(15, 15, 15);
  const radii = [5.4, 6.4, 6.8, 6.8, 6.4, 5.6, 4.4, 2.6];
  radii.forEach((r, i) => cylY(m, 7, 7, i * 2, i * 2 + 1, r, r, i % 2 ? '5' : '2'));
  box(m, 6, 1, 12, 8, 3, 14, '.');
  box(m, 6, 1, 11, 8, 3, 11, '9');
  box(m, 12, 9, 2, 13, 10, 3, '2');
  box(m, 12, 9, 4, 13, 10, 4, '9');
  box(m, 13, 11, 3, 13, 11, 3, '8');
  return spec('蜂巢 Beehive', m);
}

/** 53「橡果」：橙色果实、棕色帽子带格纹、帽顶一根小柄 */
function acorn(): ModelSpec {
  const m = new Canvas3(11, 14, 11);
  ell(m, 5, 4.6, 5, 4.4, 4.8, 4.4, '5');
  ell(m, 5, 8.6, 5, 5.2, 2.8, 5.2, 'a', (_x, y) => y >= 7);
  skin(m, (x, y, z, cur) => (cur === 'a' && (x + z + y) % 3 === 0 ? '9' : null));
  box(m, 5, 11, 5, 5, 12, 5, 'a');
  ell(m, 5, 0.8, 5, 1, 1, 1, '5');
  return spec('橡果 Acorn', m);
}

/** 54「灯笼」：红灯笼、金色上下盖、一道道金线、顶上黑提手 */
function lantern(): ModelSpec {
  const m = new Canvas3(13, 16, 13);
  for (let y = 2; y <= 11; y++) {
    const r = 4.4 + 1.6 * Math.sin((Math.PI * (y - 1.5)) / 10.5);
    cylY(m, 6, 6, y, y, r, r, '0');
  }
  skin(m, (x, _y, z, cur) => (cur === '0' && Math.floor(((Math.atan2(z - 6, x - 6) + Math.PI) / (2 * Math.PI)) * 12) % 3 === 0 ? '2' : null));
  cylY(m, 6, 6, 0, 1, 3.6, 3.6, '2');
  cylY(m, 6, 6, 12, 13, 3.6, 3.6, '2');
  box(m, 4, 14, 6, 8, 14, 6, '9');
  box(m, 4, 15, 6, 4, 15, 6, '9');
  box(m, 8, 15, 6, 8, 15, 6, '9');
  return spec('灯笼 Lantern', m);
}

/** 55「梨」：青柠色的梨、上小下大、棕柄绿叶 */
function pear(): ModelSpec {
  const m = new Canvas3(12, 16, 12);
  ell(m, 5.5, 4.6, 5.5, 4.8, 4.6, 4.8, 'b');
  ell(m, 5.5, 9.4, 5.5, 3.2, 3.6, 3.2, 'b');
  skin(m, (x, y, z, cur) => (cur === 'b' && hash(x, y, z, 9) === 0 ? '3' : null));
  box(m, 5, 13, 5, 6, 14, 6, 'a');
  box(m, 7, 14, 5, 9, 14, 6, '3');
  return spec('梨 Pear', m);
}

/** 56「蜂蜜罐」：金黄的罐子、红白格子的布盖、前面一张白标签、顶上插一根蜂蜜棒 */
function honeyJar(): ModelSpec {
  const m = new Canvas3(14, 17, 14);
  cylY(m, 6.5, 6.5, 0, 8, 5.6, 5.8, '2');
  cylY(m, 6.5, 6.5, 9, 9, 4.6, 4.6, '2');
  cylY(m, 6.5, 6.5, 10, 11, 6.2, 6.2, '0');
  skin(m, (x, y, z, cur) => (cur === '0' && (Math.floor(x / 2) + Math.floor(z / 2) + y) % 2 === 0 ? '8' : null));
  stamp(m, '+z', ['8888888', '8888888', '8888888'], 3, 6, {}, 1);
  box(m, 6, 12, 6, 7, 14, 7, 'a');
  ell(m, 6.5, 15, 6.5, 1.6, 1.4, 1.6, 'a');
  return spec('蜂蜜罐 Honey Jar', m);
}

/** 57「番茄」：圆圆的红番茄、顶上绿色星形蒂 */
function tomato(): ModelSpec {
  const m = new Canvas3(14, 12, 14);
  ell(m, 6.5, 5, 6.5, 6.3, 5, 6.3, '0');
  stamp(m, '+y', ['...3...', '3..3..3', '.33333.', '3333333', '.33333.', '3..3..3', '...3...'], 3, 3);
  box(m, 6, 10, 6, 7, 11, 7, '3');
  return spec('番茄 Tomato', m);
}

/** 58「小猪存钱罐」：粉色胖身子、四条腿、前面猪鼻子、背上投币口 */
function piggyBank(): ModelSpec {
  const m = new Canvas3(16, 13, 12);
  ell(m, 7.5, 6.2, 5.5, 6.6, 4.8, 4.9, '6');
  for (const [x, z] of [[4, 3], [11, 3], [4, 8], [11, 8]]) cylY(m, x, z, 0, 2, 1.3, 1.3, '6');
  cylX(m, 6.5, 5.5, 14, 15, 1.9, '6');
  box(m, 15, 6, 4, 15, 6, 4, '9');
  box(m, 15, 6, 7, 15, 6, 7, '9');
  box(m, 11, 10, 2, 12, 12, 3, '6');
  box(m, 11, 10, 8, 12, 12, 9, '6');
  box(m, 6, 11, 5, 9, 11, 6, '9');
  box(m, 13, 8, 2, 13, 8, 2, '9');
  box(m, 13, 8, 9, 13, 8, 9, '9');
  box(m, 0, 7, 5, 0, 8, 6, '6');
  return spec('小猪存钱罐 Piggy Bank', m);
}

/** 59「奶酪」：一块三角奶酪、表面有几个洞 */
function cheese(): ModelSpec {
  const m = new Canvas3(16, 10, 14);
  m.fill((x, y, z) => (y <= 8 && z <= 13 - (x * 13) / 15 + 0.5 && z >= 0 ? '2' : null));
  for (const [x, y, z, r] of [[2, 6, 13, 1.6], [5, 3, 9, 1.3], [8, 7, 5, 1.2], [0, 2, 6, 1.4], [4, 8, 4, 1.5]]) ell(m, x, y, z, r, r, r, '.');
  skin(m, (x, y, z, cur) => (cur === '2' && hash(x, y, z, 14) === 0 ? '5' : null));
  return spec('奶酪 Cheese', m);
}

/** 60「钟楼」（超难）：白墙棕顶的大钟楼，四面都有钟面，红色尖顶 */
function clockTower(): ModelSpec {
  const m = new Canvas3(15, 18, 15);
  box(m, 2, 0, 2, 12, 5, 12, '8');
  box(m, 1, 6, 1, 13, 6, 13, 'a');
  box(m, 3, 7, 3, 11, 13, 11, '8');
  for (let y = 14; y <= 17; y++) {
    const h = 5 - (y - 14) * 1.5;
    box(m, Math.round(7 - h), y, Math.round(7 - h), Math.round(7 + h), y, Math.round(7 + h), '0');
  }
  const face = ['.888.', '89888', '89998', '88888', '.888.'];
  stamp(m, '+z', face, 5, 12, {}, 1);
  stamp(m, '-z', face, 9, 12, {}, 1);
  stamp(m, '+x', face, 9, 12, {}, 1);
  stamp(m, '-x', face, 5, 12, {}, 1);
  stamp(m, '+z', ['99', '99', '99'], 6, 3, {}, 1);
  for (const [x, z] of [[2, 2], [12, 2], [2, 12], [12, 12]]) box(m, x, 0, z, x, 5, z, 'a');
  return spec('钟楼 Clock Tower', m);
}

/** 61「牛油果」：深绿皮，前面切开露出青柠色果肉和棕色果核 */
function avocado(): ModelSpec {
  const m = new Canvas3(13, 16, 10);
  ell(m, 6, 5.6, 4.5, 5.6, 5.4, 4.4, '3');
  ell(m, 6, 10.4, 4.5, 4, 4.4, 3.4, '3');
  m.fill((_x, _y, z, cur) => (z >= 7 && cur !== '.' ? '.' : null));
  m.fill((_x, _y, z, cur) => (z === 6 && cur === '3' ? 'b' : null));
  ell(m, 6, 5.6, 6, 2.6, 2.6, 2.2, 'a', (_x, _y, z) => z <= 6);
  skin(m, (x, y, z, cur) => (cur === 'b' && z === 6 && ((x - 6) ** 2 / 25 + (y - 6.5) ** 2 / 64 > 0.92) ? '3' : null));
  return spec('牛油果 Avocado', m);
}

/** 62「木桶」：中间鼓起的棕色木桶、四道黑铁箍、橙色桶盖 */
function barrel(): ModelSpec {
  const m = new Canvas3(13, 14, 13);
  for (let y = 0; y <= 12; y++) {
    const r = 4.6 + 1.3 * Math.sin((Math.PI * y) / 12);
    cylY(m, 6, 6, y, y, r, r, 'a');
  }
  skin(m, (_x, y, _z, cur) => (cur === 'a' && [1, 4, 8, 11].includes(y) ? '9' : null));
  skin(m, (x, y, z, cur) => (cur === 'a' && y !== 12 && (Math.floor(((Math.atan2(z - 6, x - 6) + Math.PI) / (2 * Math.PI)) * 16) % 4 === 0) ? '5' : null));
  cylY(m, 6, 6, 13, 13, 3.4, 3.4, '5');
  return spec('木桶 Barrel', m);
}

/** 63「铃铛」：金色大铃铛、橙色边、顶上黑色挂环、底下露出黑色铃舌 */
function bell(): ModelSpec {
  const m = new Canvas3(15, 15, 15);
  const radii = [6.8, 6.4, 5.8, 5.2, 4.8, 4.6, 4.4, 4.3, 4.1, 3.8, 3.2, 2.2];
  radii.forEach((r, i) => cylY(m, 7, 7, i + 1, i + 1, r, r, '2'));
  cylY(m, 7, 7, 1, 1, 6.8, 6.8, '5');
  ell(m, 7, 0.6, 7, 1.4, 1, 1.4, '9');
  box(m, 6, 13, 7, 8, 14, 7, '9');
  skin(m, (_x, y, _z, cur) => (cur === '2' && y === 4 ? '5' : null));
  return spec('铃铛 Bell', m);
}

/** 64「桃子」（难关）：粉色桃子带红晕、中间一道浅沟、棕柄两片叶子 */
function peach(): ModelSpec {
  const m = new Canvas3(14, 14, 14);
  ell(m, 6.5, 6, 6.5, 6.2, 5.8, 6.2, '6');
  skin(m, (x, y, z, cur) => (cur === '6' && x > 7 && hash(x, y, z, 3) !== 0 ? '0' : null));
  m.fill((x, y, z, cur) => (cur !== '.' && Math.abs(x - 6.5) < 0.6 && z > 10 && y > 2 ? '.' : null));
  box(m, 6, 11, 6, 7, 12, 7, 'a');
  box(m, 8, 12, 5, 10, 12, 7, '3');
  box(m, 3, 12, 6, 5, 12, 8, '3');
  return spec('桃子 Peach', m);
}

/** 65「浇水壶」：青色壶身、斜着的壶嘴、背后的提手 */
function wateringCan(): ModelSpec {
  const m = new Canvas3(17, 13, 11);
  cylY(m, 7, 5, 0, 8, 4.4, 4.2, '7');
  cylY(m, 7, 5, 9, 9, 2.6, 2.6, '9');
  for (let i = 0; i <= 5; i++) box(m, 11 + i, 3 + i, 4, 12 + i, 4 + i, 6, '7');
  box(m, 15, 9, 3, 16, 10, 7, '1');
  box(m, 1, 3, 4, 2, 9, 6, '1');
  box(m, 2, 9, 4, 6, 10, 6, '1');
  box(m, 2, 2, 4, 3, 3, 6, '1');
  skin(m, (_x, y, _z, cur) => (cur === '7' && y === 1 ? '1' : null));
  return spec('浇水壶 Watering Can', m);
}

/** 66「鸟窝」：棕色草编的窝、里面三颗蛋（白、青、黄） */
function nest(): ModelSpec {
  const m = new Canvas3(15, 10, 15);
  cylY(m, 7, 7, 0, 4, 5.2, 7, 'a');
  skin(m, (x, y, z, cur) => (cur === 'a' && hash(x, y, z, 3) === 0 ? '5' : null));
  cylY(m, 7, 7, 3, 4, 4.4, 4.4, '.');
  ell(m, 5, 4.6, 6, 2, 2.6, 2, '8');
  ell(m, 9, 4.6, 6, 2, 2.6, 2, '7');
  ell(m, 7, 4.6, 9.4, 2, 2.6, 2, '2');
  return spec('鸟窝 Nest', m);
}

/** 67「小鼓」：红鼓身、白鼓面、金色绳子交叉、两根棕鼓槌 */
function drum(): ModelSpec {
  const m = new Canvas3(15, 13, 15);
  cylY(m, 7, 7, 0, 9, 6.4, 6.4, '0');
  cylY(m, 7, 7, 9, 9, 6.4, 6.4, '8');
  cylY(m, 7, 7, 0, 0, 6.4, 6.4, '8');
  skin(m, (x, y, z, cur) => {
    if (cur !== '0') return null;
    const a = Math.floor(((Math.atan2(z - 7, x - 7) + Math.PI) / (2 * Math.PI)) * 18);
    return (a + y) % 6 === 0 || (a - y + 60) % 6 === 0 ? '2' : null;
  });
  for (let i = 0; i <= 8; i++) {
    box(m, 3 + i, 10 + Math.floor(i / 4), 4 + Math.floor(i / 2), 3 + i, 10 + Math.floor(i / 4), 4 + Math.floor(i / 2), 'a');
    box(m, 11 - i, 10 + Math.floor(i / 4), 4 + Math.floor(i / 2), 11 - i, 10 + Math.floor(i / 4), 4 + Math.floor(i / 2), 'a');
  }
  return spec('小鼓 Drum', m);
}

/** 68「信箱」（难关）：蓝色圆顶信箱立在棕柱子上、侧面红旗、前面黑色投信口 */
function mailbox(): ModelSpec {
  const m = new Canvas3(11, 15, 15);
  box(m, 4, 0, 6, 6, 6, 8, 'a');
  box(m, 1, 7, 1, 9, 10, 13, '1');
  cylZ(m, 5, 10, 1, 13, 4.2, '1');
  box(m, 0, 9, 4, 0, 13, 4, '0');
  box(m, 0, 12, 5, 0, 13, 7, '0');
  stamp(m, '+z', ['99999'], 3, 11, {}, 1);
  stamp(m, '+z', ['.888.', '88888'], 3, 9, {}, 1);
  return spec('信箱 Mailbox', m);
}

/** 69「牛奶盒」：白盒子、尖屋顶、蓝盖子、侧面蓝条和黑色奶牛斑点 */
function milkCarton(): ModelSpec {
  const m = new Canvas3(11, 16, 11);
  box(m, 1, 0, 1, 9, 10, 9, '8');
  for (let y = 11; y <= 14; y++) box(m, 1 + (y - 10), y, 1, 9 - (y - 10), y, 9, '8');
  box(m, 5, 15, 3, 5, 15, 7, '8');
  cylZ(m, 7, 13, 9, 10, 1.2, '1');
  skin(m, (_x, y, _z, cur) => (cur === '8' && y >= 1 && y <= 2 ? '1' : null));
  skin(m, (x, y, z, cur) => (cur === '8' && y >= 4 && y <= 9 && hash(Math.floor(x / 2), Math.floor(y / 2), Math.floor(z / 2), 4) === 0 ? '9' : null));
  return spec('牛奶盒 Milk Carton', m);
}

/** 70「泰迪熊」：棕熊、橙色肚皮和口鼻、黑眼睛黑鼻子 */
function teddy(): ModelSpec {
  const m = new Canvas3(15, 16, 12);
  ell(m, 7, 4.6, 5.5, 4.8, 4.4, 4.2, 'a');
  ell(m, 7, 10.6, 5.5, 4.2, 3.8, 3.8, 'a');
  ell(m, 3.6, 13.4, 5.5, 1.6, 1.6, 1.2, 'a');
  ell(m, 10.4, 13.4, 5.5, 1.6, 1.6, 1.2, 'a');
  ell(m, 2.4, 5.6, 5.5, 1.6, 2.6, 1.6, 'a');
  ell(m, 11.6, 5.6, 5.5, 1.6, 2.6, 1.6, 'a');
  ell(m, 4.6, 1.2, 8, 1.8, 1.4, 2, 'a');
  ell(m, 9.4, 1.2, 8, 1.8, 1.4, 2, 'a');
  ell(m, 7, 9.6, 9.2, 1.8, 1.4, 1.2, '5');
  stamp(m, '+z', ['.555.', '55555', '55555', '.555.'], 5, 6, {}, 1);
  stamp(m, '+z', ['9...9'], 5, 11, {}, 1);
  box(m, 7, 10, 10, 7, 10, 10, '9');
  return spec('泰迪熊 Teddy Bear', m);
}

/** 71「冰屋」：白色雪砖圆顶、青色砖缝、前面一条小隧道 */
function igloo(): ModelSpec {
  const m = new Canvas3(16, 9, 17);
  ell(m, 7.5, -0.5, 7.5, 7.4, 8.6, 7.4, '8');
  skin(m, (x, y, z, cur) => (cur === '8' && (y % 3 === 0 || (Math.floor(((Math.atan2(z - 7.5, x - 7.5) + Math.PI) / (2 * Math.PI)) * 14) + Math.floor(y / 3)) % 2 === 0 && hash(x, y, z, 5) === 0) ? '7' : null));
  for (let z = 13; z <= 16; z++) for (let y = 0; y <= 4; y++) for (let x = 5; x <= 10; x++) if ((x - 7.5) ** 2 / 9 + y ** 2 / 20 <= 1.1) m.set(x, y, z, '8');
  box(m, 7, 0, 16, 8, 2, 16, '9');
  return spec('冰屋 Igloo', m);
}

/** 72「绵羊」（难关）：一团团白羊毛、黑脸黑耳朵、四条黑腿 */
function sheep(): ModelSpec {
  const m = new Canvas3(16, 12, 12);
  ell(m, 7, 6.4, 5.5, 6, 4, 4.6, '8');
  for (const [x, y, z] of [[3, 8, 3], [7, 9.4, 5.5], [11, 8, 8], [4, 8, 8], [10, 8, 3]]) ell(m, x, y, z, 2.6, 2, 2.4, '8');
  ell(m, 13.2, 7.6, 5.5, 2.4, 2.4, 2, '9');
  box(m, 12, 9, 2, 13, 9, 3, '9');
  box(m, 12, 9, 8, 13, 9, 9, '9');
  for (const [x, z] of [[4, 3], [10, 3], [4, 8], [10, 8]]) box(m, x, 0, z, x + 1, 2, z + 1, '9');
  box(m, 15, 8, 4, 15, 8, 4, '8');
  box(m, 15, 8, 7, 15, 8, 7, '8');
  return spec('绵羊 Sheep', m);
}

/** 73「鲸鱼」：蓝色大鲸鱼、白肚皮、翘起的尾巴、头顶喷着青色水柱 */
function whale(): ModelSpec {
  const m = new Canvas3(18, 13, 11);
  ell(m, 9.5, 4.6, 5, 7.6, 4.4, 4.6, '1');
  skin(m, (_x, y, _z, cur) => (cur === '1' && y <= 2 ? '8' : null));
  box(m, 0, 5, 3, 2, 8, 7, '1');
  box(m, 0, 8, 1, 1, 9, 9, '1');
  box(m, 14, 6, 1, 14, 6, 1, '9');
  box(m, 14, 6, 9, 14, 6, 9, '9');
  box(m, 11, 9, 5, 11, 10, 5, '7');
  box(m, 10, 11, 4, 12, 11, 6, '7');
  box(m, 9, 12, 5, 13, 12, 5, '7');
  return spec('鲸鱼 Whale', m);
}

/** 74「三明治」：三角三明治，一层层面包、生菜、番茄、奶酪、火腿 */
function sandwich(): ModelSpec {
  const m = new Canvas3(16, 9, 15);
  const layer = ['a', 'a', '3', '0', '2', '6', 'a', 'a'];
  m.fill((x, y, z) => (y < layer.length && z <= 14 - (x * 14) / 15 + 0.5 ? layer[y] : null));
  skin(m, (x, y, z, cur) => (cur === 'a' && (y === 1 || y === 6) && hash(x, y, z, 2) === 0 ? '5' : null));
  m.fill((x, y, z, cur) => (cur === '3' && hash(x, y, z, 3) === 0 && z + 1 <= 14 - (x * 14) / 15 + 1 ? '3' : null));
  return spec('三明治 Sandwich', m);
}

/** 75「饭团」：白色三角饭团、下半截包着黑海苔、里面藏着红梅子 */
function onigiri(): ModelSpec {
  const m = new Canvas3(14, 14, 10);
  m.fill((x, y, z) => {
    if (z < 1 || z > 8) return null;
    const w = 6.6 - y * 0.48;
    return Math.abs(x - 6.5) <= w && y <= 12 ? '8' : null;
  });
  m.fill((x, y, z, cur) => (cur === '8' && y <= 4 && Math.abs(x - 6.5) <= 2.6 && (z === 1 || z === 8 || y === 0) ? '9' : null));
  ell(m, 6.5, 6, 4.5, 2.2, 2.2, 1.8, '0');
  return spec('饭团 Rice Ball', m);
}

/** 76「郁金香盆栽」（难关）：橙色花盆、黑土、绿茎绿叶、红色郁金香 */
function tulipPot(): ModelSpec {
  const m = new Canvas3(13, 18, 13);
  cylY(m, 6, 6, 0, 6, 4.2, 5.6, '5');
  cylY(m, 6, 6, 6, 6, 5.6, 5.6, 'a');
  cylY(m, 6, 6, 7, 7, 4.8, 4.8, '9');
  box(m, 6, 8, 6, 6, 11, 6, '3');
  box(m, 2, 8, 5, 5, 10, 7, '3');
  box(m, 7, 8, 5, 10, 9, 7, '3');
  ell(m, 6, 14, 6, 3.4, 3.6, 3.4, '0');
  for (const [x, z] of [[4, 4], [8, 4], [6, 8]]) box(m, x, 16, z, x, 17, z, '0');
  ell(m, 6, 14, 6, 1.6, 2, 1.6, '2');
  return spec('郁金香 Tulip Pot', m);
}

/** 77「王冠」：金色厚王冠、红丝绒垫子、尖顶上镶红蓝宝石 */
function crown(): ModelSpec {
  const m = new Canvas3(15, 11, 15);
  cylY(m, 7, 7, 0, 5, 6.8, 6.8, '2');
  cylY(m, 7, 7, 2, 6, 4.8, 4.8, '0');
  ell(m, 7, 5.6, 7, 4.6, 2.6, 4.6, '0', (_x, y) => y >= 5);
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    const x = Math.round(7 + Math.cos(a) * 5.8);
    const z = Math.round(7 + Math.sin(a) * 5.8);
    box(m, x - 1, 6, z - 1, x, 8, z, '2');
    m.set(x, 9, z, k % 2 ? '1' : '0');
  }
  skin(m, (x, y, z, cur) => (cur === '2' && y === 2 && Math.floor(((Math.atan2(z - 7, x - 7) + Math.PI) / (2 * Math.PI)) * 16) % 2 === 0 ? (hash(x, 0, z, 2) ? '0' : '1') : null));
  return spec('王冠 Crown', m);
}

/** 78「潜水艇」：黄色潜艇、指挥塔、黑色潜望镜、两侧青色舷窗、尾巴上的螺旋桨 */
function submarine(): ModelSpec {
  const m = new Canvas3(18, 12, 10);
  ell(m, 9, 4.6, 4.5, 7.6, 4, 4, '2');
  box(m, 7, 8, 3, 11, 10, 6, '2');
  box(m, 9, 11, 4, 9, 11, 4, '9');
  box(m, 9, 11, 4, 10, 11, 4, '9');
  box(m, 0, 3, 4, 1, 6, 5, '9');
  box(m, 0, 4, 2, 0, 5, 7, '9');
  for (const x of [5, 9, 13]) {
    stamp(m, '+z', ['77', '77'], x, 6, {}, 1);
    stamp(m, '-z', ['77', '77'], x + 1, 6, {}, 1);
  }
  skin(m, (_x, y, _z, cur) => (cur === '2' && y === 2 ? '5' : null));
  return spec('潜水艇 Submarine', m);
}

/** 79「玩具车」：红车身、青色车窗、四个黑轮子、黄车灯 */
function toyCar(): ModelSpec {
  const m = new Canvas3(16, 11, 12);
  box(m, 1, 2, 1, 14, 5, 10, '0');
  box(m, 4, 6, 2, 11, 9, 9, '0');
  stamp(m, '+z', ['.777777.', '.77..77.', '.777777.'], 4, 8, {}, 1);
  stamp(m, '-z', ['.777777.', '.77..77.', '.777777.'], 11, 8, {}, 1);
  stamp(m, '+x', ['777777', '777777'], 8, 8, {}, 1);
  stamp(m, '-x', ['777777', '777777'], 3, 8, {}, 1);
  for (const x of [3.5, 11.5]) {
    cylZ(m, x, 2, 0, 1, 2.2, '9');
    cylZ(m, x, 2, 10, 11, 2.2, '9');
  }
  stamp(m, '+x', ['2..2'], 7, 4, {}, 1);
  return spec('玩具车 Toy Car', m);
}

/** 80「海盗船」（超难）：棕色船身带黄条、两根黑桅杆、厚厚的白帆、黑旗 */
function pirateShip(): ModelSpec {
  const m = new Canvas3(18, 18, 11);
  for (let y = 0; y <= 6; y++) {
    const half = 5.6 + y * 0.45;
    const zr = 2.4 + y * 0.38;
    m.fill((x, yy, z) => (yy === y && Math.abs(x - 8.5) <= half && Math.abs(z - 5) <= zr ? 'a' : null));
  }
  box(m, 14, 5, 3, 17, 7, 7, 'a');
  skin(m, (_x, y, _z, cur) => (cur === 'a' && y === 4 ? '2' : null));
  box(m, 6, 7, 5, 6, 16, 5, '9');
  box(m, 11, 7, 5, 11, 14, 5, '9');
  box(m, 3, 10, 4, 9, 15, 6, '8');
  box(m, 9, 9, 4, 13, 13, 6, '8');
  box(m, 6, 17, 5, 8, 17, 5, '9');
  stamp(m, '+z', ['.99.', '9..9', '.99.'], 4, 14, {}, 1);
  return spec('海盗船 Pirate Ship', m);
}

/** 81「地球仪」：蓝色球、绿色大陆、黄色支架、棕色底座 */
function globe(): ModelSpec {
  const m = new Canvas3(14, 17, 14);
  cylY(m, 6.5, 6.5, 0, 1, 4.2, 4.2, 'a');
  box(m, 6, 2, 6, 7, 3, 7, '2');
  ell(m, 6.5, 9.6, 6.5, 5.8, 5.8, 5.8, '1');
  skin(m, (x, y, z, cur) => (cur === '1' && Math.sin(x * 0.8) + Math.cos(z * 0.7) + Math.sin(y * 0.9 + x * 0.3) > 1.0 ? '3' : null));
  box(m, 6, 15, 6, 7, 16, 7, '2');
  return spec('地球仪 Globe', m);
}

/** 82「热狗」：橙色面包、红香肠、黄芥末酱弯弯曲曲 */
function hotDog(): ModelSpec {
  const m = new Canvas3(18, 9, 10);
  cylX(m, 3.6, 4.5, 1, 16, 3.6, '5');
  m.fill((_x, y, z, cur) => (cur === '5' && y >= 5 && Math.abs(z - 4.5) <= 1.2 ? '.' : null));
  cylX(m, 5, 4.5, 0, 17, 2, '0');
  skin(m, (x, y, z, cur) => (cur === '0' && y >= 6 && Math.round(4.5 + Math.sin(x * 0.9) * 1.2) === z ? '2' : null));
  return spec('热狗 Hot Dog', m);
}

/** 83「哈密瓜」：圆圆的绿瓜、浅绿网纹，里面是橙色瓜肉 */
function melon(): ModelSpec {
  const m = new Canvas3(14, 14, 14);
  ell(m, 6.5, 6.5, 6.5, 6.3, 6.1, 6.3, '3');
  skin(m, (x, y, z, cur) => (cur === '3' && ((x + y) % 3 === 0 || (z + y) % 3 === 0) ? 'b' : null));
  m.core('5');
  box(m, 6, 12, 6, 7, 13, 7, 'a');
  return spec('哈密瓜 Melon', m);
}

/** 84「葡萄」（难关）：一串紫葡萄、棕柄绿叶 */
function grapes(): ModelSpec {
  const m = new Canvas3(14, 17, 12);
  const rows: [number, number[]][] = [
    [13, [2.5, 5.5, 8.5, 11.5]],
    [10.4, [3.5, 6.5, 9.5]],
    [7.8, [3, 6.5, 10]],
    [5.2, [4.5, 8.5]],
    [2.6, [6.5]],
  ];
  for (const [y, xs] of rows) for (const x of xs) for (const z of [3.8, 7.2]) ell(m, x, y, z, 2.3, 2.3, 2.3, '4');
  skin(m, (x, y, z, cur) => (cur === '4' && hash(x, y, z, 7) === 0 ? '6' : null));
  box(m, 6, 15, 5, 7, 16, 6, 'a');
  box(m, 8, 16, 3, 12, 16, 7, '3');
  return spec('葡萄 Grapes', m);
}

/** 85「小萝卜」：红色圆萝卜、白色尖底、头顶一丛绿叶 */
function radish(): ModelSpec {
  const m = new Canvas3(12, 17, 12);
  ell(m, 5.5, 6, 5.5, 5, 5.2, 5, '0');
  cylY(m, 5.5, 5.5, 0, 1, 0.8, 1.6, '8');
  for (const [x, z, h] of [[5, 5, 16], [3, 6, 14], [8, 5, 15], [6, 8, 14], [5, 3, 15]]) box(m, x, 11, z, x + 1, h, z + 1, '3');
  return spec('小萝卜 Radish', m);
}

/** 86「饼干罐」：青色玻璃罐、红盖子、盖顶红球 */
function cookieJar(): ModelSpec {
  const m = new Canvas3(14, 16, 14);
  cylY(m, 6.5, 6.5, 0, 10, 5.6, 5.6, '7');
  cylY(m, 6.5, 6.5, 11, 12, 4.8, 5.2, '0');
  ell(m, 6.5, 14, 6.5, 1.8, 1.6, 1.8, '0');
  skin(m, (x, y, z, cur) => (cur === '7' && y >= 2 && y <= 8 && hash(Math.floor(x / 2), Math.floor(y / 2), Math.floor(z / 2), 5) === 0 ? 'a' : null));
  return spec('饼干罐 Cookie Jar', m);
}

/** 87「闹钟」：红色圆闹钟、白钟面黑指针、两个金铃、黑脚 */
function alarmClock(): ModelSpec {
  const m = new Canvas3(16, 16, 10);
  cylZ(m, 7.5, 7.5, 1, 8, 6.2, '0');
  stamp(m, '+z', ['..88888..', '.8888888.', '888898888', '888898888', '888899988', '888888888', '888888888', '.8888888.', '..88888..'], 4, 11, {}, 1);
  ell(m, 3.4, 13.6, 4.5, 2, 1.8, 2, '2');
  ell(m, 11.6, 13.6, 4.5, 2, 1.8, 2, '2');
  box(m, 3, 0, 4, 4, 1, 5, '9');
  box(m, 11, 0, 4, 12, 1, 5, '9');
  return spec('闹钟 Alarm Clock', m);
}

/** 88「照相机」（难关）：黑机身、白镜头圈套蓝镜片、白闪光灯、红快门 */
function camera(): ModelSpec {
  const m = new Canvas3(16, 12, 12);
  box(m, 0, 1, 2, 15, 9, 8, '9');
  box(m, 4, 10, 3, 9, 11, 7, '9');
  cylZ(m, 7.5, 5, 9, 10, 3.6, '8');
  cylZ(m, 7.5, 5, 10, 11, 2.4, '1');
  box(m, 12, 8, 9, 13, 9, 9, '8');
  box(m, 12, 10, 4, 13, 10, 5, '0');
  skin(m, (_x, y, _z, cur) => (cur === '9' && y >= 3 && y <= 6 ? 'a' : null));
  return spec('照相机 Camera', m);
}

/** 89「收音机」：橙色收音机、前面黑色喇叭网、白旋钮、黑提手和天线 */
function radio(): ModelSpec {
  const m = new Canvas3(16, 15, 10);
  box(m, 0, 0, 1, 15, 8, 8, '5');
  stamp(m, '+z', ['9.9.9.9', '.9.9.9.', '9.9.9.9', '.9.9.9.', '9.9.9.9'], 1, 6, {}, 1);
  stamp(m, '+z', ['88..88', '88..88'], 9, 6, {}, 1);
  box(m, 3, 9, 4, 3, 10, 5, '9');
  box(m, 12, 9, 4, 12, 10, 5, '9');
  box(m, 3, 10, 4, 12, 10, 5, '9');
  box(m, 14, 9, 4, 14, 14, 4, '9');
  return spec('收音机 Radio', m);
}

/** 90「台灯」：黑底座、黑灯杆、黄色大灯罩 */
function lamp(): ModelSpec {
  const m = new Canvas3(13, 18, 13);
  cylY(m, 6, 6, 0, 1, 4.2, 4.2, '9');
  cylY(m, 6, 6, 2, 9, 1, 1, '9');
  cylY(m, 6, 6, 10, 16, 5.8, 3.6, '2');
  skin(m, (_x, y, _z, cur) => (cur === '2' && (y === 10 || y === 16) ? '5' : null));
  ell(m, 6, 17, 6, 1, 1, 1, '9');
  return spec('台灯 Lamp', m);
}

/** 91「骰子」：圆角白骰子、黑点（1 点是红的） */
function dice(): ModelSpec {
  const m = new Canvas3(11, 11, 11);
  m.fill((x, y, z) => {
    const dx = Math.max(0, Math.abs(x - 5) - 3.5);
    const dy = Math.max(0, Math.abs(y - 5) - 3.5);
    const dz = Math.max(0, Math.abs(z - 5) - 3.5);
    return dx * dx + dy * dy + dz * dz <= 2.4 ? '8' : null;
  });
  const one = ['.....', '.....', '..0..', '.....', '.....'];
  const two = ['9....', '.....', '.....', '.....', '....9'];
  const three = ['9....', '.....', '..9..', '.....', '....9'];
  const four = ['9...9', '.....', '.....', '.....', '9...9'];
  const five = ['9...9', '.....', '..9..', '.....', '9...9'];
  const six = ['9...9', '.....', '9...9', '.....', '9...9'];
  stamp(m, '+z', one, 3, 7, {}, 1);
  stamp(m, '-z', six, 7, 7, {}, 1);
  stamp(m, '+x', three, 7, 7, {}, 1);
  stamp(m, '-x', four, 3, 7, {}, 1);
  stamp(m, '+y', two, 3, 3, {}, 1);
  void five;
  return spec('骰子 Dice', m);
}

/** 92「魔方」（难关）：3×3 的六色魔方、黑色缝 */
function rubik(): ModelSpec {
  const m = new Canvas3(11, 11, 11);
  box(m, 0, 0, 0, 10, 10, 10, '9');
  const sticker = (u: number, v: number): boolean => u % 4 !== 3 && v % 4 !== 3;
  skin(m, (x, y, z) => {
    if (z === 10 && sticker(x, y)) return '0';
    if (z === 0 && sticker(x, y)) return '5';
    if (x === 10 && sticker(z, y)) return '3';
    if (x === 0 && sticker(z, y)) return '1';
    if (y === 10 && sticker(x, z)) return '8';
    if (y === 0 && sticker(x, z)) return '2';
    return null;
  });
  return spec('魔方 Puzzle Cube', m);
}

/** 93「魔法锅」：黑色大锅、绿色魔药冒着青柠泡泡、棕色木勺 */
function cauldron(): ModelSpec {
  const m = new Canvas3(16, 14, 16);
  ell(m, 7.5, 5, 7.5, 7.2, 5.2, 7.2, '9', (_x, y) => y >= 1 && y <= 8);
  cylY(m, 7.5, 7.5, 9, 9, 6.6, 6.6, '9');
  cylY(m, 7.5, 7.5, 9, 9, 5.4, 5.4, '3');
  for (const [x, z] of [[5, 6], [9, 9], [7, 4], [10, 6]]) ell(m, x, 10, z, 1.1, 1, 1.1, 'b');
  for (const [x, z] of [[4, 4], [11, 4], [7, 12]]) box(m, x, 0, z, x, 0, z, '9');
  for (let i = 0; i <= 3; i++) box(m, 9 + i, 9 + i, 8, 9 + i, 9 + i, 8, 'a');
  box(m, 12, 13, 8, 13, 13, 8, 'a');
  return spec('魔法锅 Cauldron', m);
}

/** 94「蛋糕切块」：粉白棕三层夹心、粉色糖霜顶、红樱桃 */
function cakeSlice(): ModelSpec {
  const m = new Canvas3(15, 13, 15);
  const layer = ['a', 'a', 'a', '8', '6', '6', '6', '8', 'a', 'a', '6'];
  m.fill((x, y, z) => {
    if (y >= layer.length) return null;
    const a = Math.atan2(z - 1, x - 1);
    const r = Math.hypot(x - 1, z - 1);
    return r <= 13.4 && a >= 0 && a <= Math.PI / 2.6 + 0.15 ? layer[y] : null;
  });
  m.fill((x, y, z, cur) => (cur === 'a' && y >= 8 && Math.hypot(x - 1, z - 1) > 12.2 ? '6' : null));
  ell(m, 9, 11.6, 6, 1.4, 1.4, 1.4, '0');
  return spec('蛋糕 Cake Slice', m);
}

/** 95「母鸡」：白母鸡、红鸡冠、黄嘴、橙脚 */
function hen(): ModelSpec {
  const m = new Canvas3(15, 15, 11);
  ell(m, 7, 5.6, 5, 5.6, 4.6, 4.2, '8');
  ell(m, 10, 10, 5, 3.2, 3.4, 2.8, '8');
  ell(m, 2, 8.4, 5, 2.2, 3, 2.6, '8');
  box(m, 9, 13, 5, 11, 14, 5, '0');
  box(m, 13, 9, 4, 14, 10, 6, '2');
  box(m, 13, 7, 5, 13, 8, 5, '0');
  stamp(m, '+z', ['9'], 11, 11, {}, 1);
  stamp(m, '-z', ['9'], 11, 11, {}, 1);
  box(m, 5, 0, 4, 5, 1, 6, '5');
  box(m, 9, 0, 4, 9, 1, 6, '5');
  return spec('母鸡 Hen', m);
}

/** 96「校车」（难关）：黄色大巴、两侧青色车窗、红色腰线、黑轮子 */
function bus(): ModelSpec {
  const m = new Canvas3(18, 12, 10);
  box(m, 0, 2, 1, 17, 9, 8, '2');
  box(m, 15, 2, 1, 17, 5, 8, '2');
  stamp(m, '+z', ['77.77.77.77.77.77'], 0, 8, {}, 1);
  stamp(m, '+z', ['77.77.77.77.77.77'], 0, 7, {}, 1);
  stamp(m, '-z', ['77.77.77.77.77.77'], 17, 8, {}, 1);
  stamp(m, '-z', ['77.77.77.77.77.77'], 17, 7, {}, 1);
  skin(m, (_x, y, _z, cur) => (cur === '2' && y === 5 ? '0' : null));
  stamp(m, '+x', ['777777', '777777'], 7, 8, {}, 1);
  for (const x of [3.5, 13.5]) {
    cylZ(m, x, 2, 0, 1, 2.2, '9');
    cylZ(m, x, 2, 8, 9, 2.2, '9');
  }
  return spec('校车 School Bus', m);
}

/** 97「帐篷」：橙白条纹的三角帐篷、前面黑门 */
function tent(): ModelSpec {
  const m = new Canvas3(16, 11, 14);
  m.fill((x, y, z) => (z >= 1 && z <= 12 && y <= 9.6 - Math.abs(x - 7.5) * 1.3 ? (Math.floor(x / 2) % 2 ? '5' : '8') : null));
  m.fill((x, y, z, cur) => (cur !== '.' && z === 12 && y <= 4.6 - Math.abs(x - 7.5) * 1.3 ? '9' : null));
  box(m, 7, 10, 6, 8, 10, 7, '0');
  return spec('帐篷 Tent', m);
}

/** 98「小海豹」：白色海豹、黑眼睛黑鼻子、鼻尖顶着红黄蓝的球 */
function seal(): ModelSpec {
  const m = new Canvas3(16, 15, 11);
  ell(m, 7, 3.8, 5, 6.6, 3.8, 4, '8');
  ell(m, 11, 7.6, 5, 3, 3.4, 3, '8');
  box(m, 1, 0, 3, 3, 1, 7, '8');
  box(m, 6, 0, 1, 8, 1, 2, '8');
  box(m, 6, 0, 8, 8, 1, 9, '8');
  stamp(m, '+x', ['9...9', '.....', '..9..'], 7, 9, {}, 1);
  ell(m, 13, 12.4, 5, 2.4, 2.4, 2.4, '0');
  skin(m, (_x, y, _z, cur) => (cur === '0' && y >= 13 ? '2' : cur === '0' && y <= 11 ? '1' : null));
  return spec('小海豹 Seal Pup', m);
}

/** 99「扭蛋机」：红底座、青色玻璃球里装满彩色扭蛋、红盖子、金投币口 */
function gumball(): ModelSpec {
  const m = new Canvas3(13, 18, 13);
  cylY(m, 6, 6, 0, 5, 4.6, 3.8, '0');
  ell(m, 6, 10.6, 6, 5.4, 5, 5.4, '7');
  const balls = ['0', '2', '1', '6', '3', '4'];
  skin(m, (x, y, z, cur) => (cur === '7' && hash(x, y, z, 3) !== 0 ? balls[hash(x + 1, y, z, balls.length)] : null));
  cylY(m, 6, 6, 15, 16, 3, 2, '0');
  stamp(m, '+z', ['22', '22'], 5, 4, {}, 1);
  return spec('扭蛋机 Gumball Machine', m);
}

/** 100「宝塔」（超难）：三层红墙宝塔、每层蓝色飞檐、顶上金色尖顶 */
function pagoda(): ModelSpec {
  const m = new Canvas3(18, 18, 18);
  const tiers: [number, number, number][] = [
    [0, 4, 5],
    [6, 9, 3.8],
    [11, 13, 2.6],
  ];
  for (const [y0, y1, h] of tiers) {
    box(m, Math.round(8.5 - h), y0, Math.round(8.5 - h), Math.round(8.5 + h), y1, Math.round(8.5 + h), '0');
    box(m, Math.round(8.5 - h - 2), y1 + 1, Math.round(8.5 - h - 2), Math.round(8.5 + h + 2), y1 + 1, Math.round(8.5 + h + 2), '1');
  }
  box(m, 7, 15, 7, 10, 15, 10, '1');
  box(m, 8, 16, 8, 9, 17, 9, '2');
  stamp(m, '+z', ['8.8.8', '8.8.8'], 6, 3, {}, 1);
  stamp(m, '-z', ['8.8.8', '8.8.8'], 11, 3, {}, 1);
  stamp(m, '+z', ['99'], 8, 8, {}, 1);
  return spec('宝塔 Pagoda', m);
}

export const BASE51: Record<number, () => ModelSpec> = {
  51: lemon,
  52: beehive,
  53: acorn,
  54: lantern,
  55: pear,
  56: honeyJar,
  57: tomato,
  58: piggyBank,
  59: cheese,
  60: clockTower,
  61: avocado,
  62: barrel,
  63: bell,
  64: peach,
  65: nest,
  66: wateringCan,
  67: drum,
  68: mailbox,
  69: milkCarton,
  70: teddy,
  71: igloo,
  72: sheep,
  73: whale,
  74: sandwich,
  75: onigiri,
  76: tulipPot,
  77: crown,
  78: submarine,
  79: toyCar,
  80: pirateShip,
  81: hotDog,
  82: globe,
  83: melon,
  84: grapes,
  85: radish,
  86: cookieJar,
  87: alarmClock,
  88: camera,
  89: lamp,
  90: radio,
  91: dice,
  92: rubik,
  93: cauldron,
  94: cakeSlice,
  95: hen,
  96: bus,
  97: seal,
  98: tent,
  99: gumball,
  100: pagoda,
};
