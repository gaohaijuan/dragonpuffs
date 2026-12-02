// 活的小龙（docs/11 第 5 节）：身体、左右翅膀、眼皮四个部件（client/tools/art/dragon_rig.py 从 vx_unit_<色> 切的），
// 待机时一直在呼吸、翅膀轻轻收放，隔一会眨眼、扑几下翅膀（身子跟着离地）、歪一下头、小跳一下；点它会开心地扑翅蹦一下。
// 首页先用；以后局内坐巢的龙、电子宠物页也用它（换更大的部件图只改 dragon_rig.py 和 rigParts）。
// 快慢、幅度在 config/game/voxel/tuning.json 的 rig；部件位置在 rigParts（脚本写的）。
import { Node, Tween, UITransform, Vec3, tween } from 'cc';
import { App } from '../../../services/app';
import * as fx from '../../../ui/fx';
import { at, box, img } from '../../../ui/kit';
import { hasFrame } from '../../../ui/res';
import { unitFrame } from './unit';

interface Part {
  x: number;
  y: number;
  w: number;
  h: number;
  rootX?: number;
}
interface Parts {
  size: number;
  wl: Part;
  wr: Part;
  lid: Part;
}
interface RigMotion {
  breath: [number, number];
  wingIdle: [number, number];
  blink: [number, number, number];
  flutter: [number, number, number, number, number, number];
  lift: number;
  tilt: [number, number, number];
  hop: [number, number, number];
}

export interface Dragon {
  node: Node;
  /** 扑几下翅膀，身子离地一点再落下 */
  flutter(): void;
  /** 小跳一下，落地压扁 */
  hop(): void;
  /** 开心：扑翅 + 跳 + 眨眼（点它、过关时用） */
  cheer(): void;
}

const rand = (a: number, b: number): number => a + Math.random() * (b - a);

/** 这个颜色有没有切好的部件（没有就退回整张图） */
export function hasRig(color: number): boolean {
  return !!App.config.tuning.rigParts && hasFrame(`game/vx_rig_${color}_body`);
}

/**
 * 一只会动的小龙，节点原点在整张图中心、大小 s×s（和 img(unitFrame(c), s, s) 一样，可以直接替换）。
 * idle = false 时只摆好不自己动（别处要自己驱动时用）
 */
export function dragon(parent: Node, color: number, s: number, name = 'dragon', idle = true): Dragon {
  const root = box(name, parent, s, s);
  const t = App.config.tuning;
  if (!t.rigParts || !t.rig || !hasRig(color)) {
    const flat = img(root, unitFrame(color), s, s, 'flat');
    return { node: root, flutter: () => fx.squash(flat, 0.9), hop: () => fx.squash(flat, 0.9), cheer: () => fx.squash(flat, 0.86) };
  }
  const P = t.rigParts as Parts;
  const M = t.rig as RigMotion;
  const k = s / P.size;
  // 分层，各管各的、互不打断：root 给外面摆位置、弹出；mover 上下（扑翅离地、小跳）；lean 歪头；pose 呼吸、压扁。
  // lean、pose 的原点在脚底：歪头、呼吸、压扁都以脚为轴
  const mover = box('mover', root, s, s);
  const lean = box('lean', mover, s, s);
  at(lean, 0, -s / 2);
  const pose = box('pose', lean, s, s);
  const up = s / 2;
  const wing = (key: 'wl' | 'wr'): Node => {
    const p = P[key];
    const n = img(pose, `game/vx_rig_${color}_${key}`, p.w * k, p.h * k, key);
    const ax = ((p.rootX as number) - (p.x - p.w / 2)) / p.w;
    (n.getComponent(UITransform) as UITransform).setAnchorPoint(ax, 0.5);
    at(n, (p.rootX as number) * k, p.y * k + up);
    return n;
  };
  const wl = wing('wl');
  const wr = wing('wr');
  img(pose, `game/vx_rig_${color}_body`, s, s, 'body').setPosition(0, up, 0);
  const lid = img(pose, `game/vx_rig_${color}_lid`, P.lid.w * k, P.lid.h * k, 'lid');
  (lid.getComponent(UITransform) as UITransform).setAnchorPoint(0.5, 1);
  at(lid, P.lid.x * k, P.lid.y * k + P.lid.h * k * 0.5 + up);
  lid.setScale(1, 0, 1);

  let busy = false;
  const alive = (): boolean => root.isValid && root.activeInHierarchy;

  // 呼吸：身子以脚为轴一高一矮（体积不变：高了就窄一点）
  const [bAmp, bPer] = M.breath;
  const breathe = (): void => {
    Tween.stopAllByTarget(pose);
    pose.setScale(1, 1, 1);
    tween(pose)
      .repeatForever(
        tween(pose)
          .to(bPer / 2, { scale: new Vec3(1 - bAmp * 0.5, 1 + bAmp, 1) }, { easing: 'sineInOut' })
          .to(bPer / 2, { scale: new Vec3(1, 1, 1) }, { easing: 'sineInOut' }),
      )
      .start();
  };
  // 翅膀平时：跟着呼吸轻轻收一点、抬一点（左翅抬起 = 顺时针 = 角度为负）
  const [wFold, wDeg] = M.wingIdle;
  const wingsIdle = (): void => {
    for (const [w, sign] of [
      [wl, -1],
      [wr, 1],
    ] as [Node, number][]) {
      Tween.stopAllByTarget(w);
      w.setScale(1, 1, 1);
      w.angle = 0;
      tween(w)
        .repeatForever(
          tween(w)
            .to(bPer / 2, { scale: new Vec3(wFold, 1, 1), angle: sign * wDeg }, { easing: 'sineInOut' })
            .to(bPer / 2, { scale: new Vec3(1, 1, 1), angle: 0 }, { easing: 'sineInOut' }),
        )
        .start();
    }
  };

  const blink = (twice = false): void => {
    Tween.stopAllByTarget(lid);
    const once = tween(lid)
      .to(0.06, { scale: new Vec3(1, 1, 1) }, { easing: 'quadIn' })
      .delay(0.05)
      .to(0.08, { scale: new Vec3(1, 0, 1) }, { easing: 'quadOut' });
    if (twice) tween(lid).then(once).delay(0.1).then(tween(lid).to(0.06, { scale: new Vec3(1, 1, 1) }).delay(0.05).to(0.08, { scale: new Vec3(1, 0, 1) })).start();
    else once.start();
  };

  const flutter = (times?: number): void => {
    if (busy || !alive()) return;
    busy = true;
    const [, , n0, half, fold, deg] = M.flutter;
    const n = times ?? n0;
    for (const [w, sign] of [
      [wl, -1],
      [wr, 1],
    ] as [Node, number][]) {
      Tween.stopAllByTarget(w);
      w.setScale(1, 1, 1);
      w.angle = 0;
      const beat = tween(w)
        .to(half, { scale: new Vec3(fold, 1, 1), angle: sign * deg }, { easing: 'sineOut' })
        .to(half, { scale: new Vec3(1, 1, 1), angle: 0 }, { easing: 'sineIn' });
      tween(w).repeat(n, beat).start();
    }
    // 身子离地：扑翅期间抬起，落回时压一下
    const dur = n * half * 2;
    const lift = M.lift * s;
    Tween.stopAllByTarget(mover);
    mover.setPosition(0, 0, 0);
    tween(mover)
      .to(dur * 0.45, { position: new Vec3(0, lift, 0) }, { easing: 'quadOut' })
      .to(dur * 0.55, { position: new Vec3(0, 0, 0) }, { easing: 'quadIn' })
      .call(() => {
        land(0.93);
        wingsIdle();
        busy = false;
      })
      .start();
  };

  /** 落地：压扁一下再弹回（以脚为轴），然后接着呼吸 */
  const land = (q: number): void => {
    Tween.stopAllByTarget(pose);
    tween(pose)
      .to(0.07, { scale: new Vec3(1 + (1 - q) * 0.8, q, 1) }, { easing: 'quadOut' })
      .to(0.18, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
      .call(breathe)
      .start();
  };

  const hop = (h?: number): void => {
    if (busy || !alive()) return;
    busy = true;
    const height = (h ?? M.hop[2]) * s;
    Tween.stopAllByTarget(mover);
    mover.setPosition(0, 0, 0);
    // 起跳前先蹲一下
    Tween.stopAllByTarget(pose);
    tween(pose)
      .to(0.08, { scale: new Vec3(1.06, 0.92, 1) }, { easing: 'quadOut' })
      .to(0.1, { scale: new Vec3(0.96, 1.05, 1) })
      .start();
    tween(mover)
      .delay(0.08)
      .to(0.2, { position: new Vec3(0, height, 0) }, { easing: 'quadOut' })
      .to(0.18, { position: new Vec3(0, 0, 0) }, { easing: 'quadIn' })
      .call(() => {
        land(0.88);
        busy = false;
      })
      .start();
  };

  const tilt = (): void => {
    if (busy || !alive()) return;
    const deg = M.tilt[2] * (Math.random() < 0.5 ? -1 : 1);
    Tween.stopAllByTarget(lean);
    tween(lean)
      .to(0.25, { angle: deg }, { easing: 'sineOut' })
      .delay(rand(0.5, 1.1))
      .to(0.3, { angle: 0 }, { easing: 'sineInOut' })
      .start();
  };

  const cheer = (): void => {
    blink();
    if (busy) return;
    flutter(4);
  };

  breathe();
  wingsIdle();
  if (idle) {
    // 各自独立的随机节奏：两只龙不会同时眨眼、同时扑翅
    const loop = (fn: () => void, lo: number, hi: number): void => {
      const next = (): void => {
        if (!root.isValid) return;
        if (root.activeInHierarchy) fn();
        fx.delay(root, rand(lo, hi), next);
      };
      fx.delay(root, rand(lo * 0.4, hi), next);
    };
    loop(() => blink(Math.random() < M.blink[2]), M.blink[0], M.blink[1]);
    loop(() => flutter(), M.flutter[0], M.flutter[1]);
    loop(tilt, M.tilt[0], M.tilt[1]);
    loop(() => hop(), M.hop[0], M.hop[1]);
  }
  root.on(Node.EventType.NODE_DESTROYED, () => {
    for (const n of [mover, lean, pose, wl, wr, lid]) Tween.stopAllByTarget(n);
  });
  return { node: root, flutter: () => flutter(), hop: () => hop(), cheer };
}
