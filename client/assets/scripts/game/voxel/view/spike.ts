// 临时：3D 渲染验证（网址带 ?voxspike=1 时在最上层放一个会转的体素模型）。验证完删掉。
import { EventTouch, Node, UITransform } from 'cc';
import { box } from '../../../ui/kit';
import { onTick } from '../../../ui/motion';
import type { Grid } from '../rules/types';
import { VoxelModel } from './model3d';

const COLORS = [0xff4757, 0x2e9bff, 0xffc21a, 0x2fcb55, 0xa259ff, 0xff7a12, 0xffffff, 0x2b2d42];

function demoGrid(): Grid {
  const s = 12;
  const cells = new Int8Array(s * s * s).fill(-1);
  for (let y = 0; y < s; y++)
    for (let z = 0; z < s; z++)
      for (let x = 0; x < s; x++) {
        const dx = x - 5.5;
        const dy = y - 5.5;
        const dz = z - 5.5;
        const r = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (r > 6.2) continue;
        let c = y < 4 ? 1 : y < 8 ? 0 : 2;
        if (r < 3.5) c = 3;
        if (Math.abs(dx) < 1 && dz > 0) c = 6;
        if (y > 9) c = 7;
        cells[(y * s + z) * s + x] = c;
      }
  return { sx: s, sy: s, sz: s, cells };
}

export function runSpike(parent: Node): void {
  const root = box('voxspike', parent, 750, 1334);
  const grid = demoGrid();
  const model = new VoxelModel(root, grid, COLORS, 36);
  model.node.setPosition(0, -120, 0);
  let yaw = 30;
  let dragging = false;
  let eat = 0;
  root.on(Node.EventType.TOUCH_START, () => (dragging = true));
  root.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => (yaw += e.getUIDelta().x * 0.5));
  root.on(Node.EventType.TOUCH_END, () => (dragging = false));
  root.on(Node.EventType.TOUCH_CANCEL, () => (dragging = false));
  void UITransform;
  onTick((dt) => {
    if (!root.isValid) return false;
    if (!dragging) yaw += dt * 20;
    model.setYaw(yaw);
    // 每 0.05 秒从上往下拿掉一块，看动态重建
    eat += dt;
    while (eat > 0.05) {
      eat -= 0.05;
      for (let i = grid.cells.length - 1; i >= 0; i--)
        if (grid.cells[i] >= 0) {
          grid.cells[i] = -1;
          model.touch();
          break;
        }
    }
    model.flush();
    return true;
  });
  (globalThis as unknown as Record<string, unknown>).voxSpike = { model, grid };
}
