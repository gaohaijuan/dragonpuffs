// 体素模型的 3D 显示：真 3D 网格放在界面树里（MeshRenderer + UIMeshRenderer，由界面相机按界面顺序画，弹窗、特效层照样盖在上面）。
// 5 个朝向各一个动态网格、各一个材质：方块没了只重建网格（每帧最多一次）；转动只改节点角度和各朝向材质的亮度，不重传顶点。
// 正交投影：模型坐标 → 界面坐标是一个固定公式（mesher.projectPoint），飞出去的方块、特效都按它算位置。
import { Material, MeshRenderer, Node, Texture2D, UIMeshRenderer, UITransform, Vec3, Vec4, Layers, gfx, utils } from 'cc';
import type { Mesh, primitives } from 'cc';
import type { Grid } from '../rules/types';
import { DIRS, buildFaces, emptyFaceMesh, faceLight, maxQuadsOf, projectPoint, type FaceMesh } from './mesher';

export interface ModelLook {
  /** 朝相机低头多少度（看得到顶面） */
  pitch: number;
  /** 光从哪来（屏幕坐标：x 右、y 上、z 朝相机），环境光、漫反射 */
  light: [number, number, number];
  ambient: number;
  diffuse: number;
  /** 角落遮蔽四档的亮度 */
  ao: [number, number, number, number];
  /** 面贴图：边长（像素）、倒角宽（占边长）、高光边、暗边、面中间的亮度（0–1） */
  texSize: number;
  bevel: number;
  bevelLight: number;
  bevelDark: number;
  faceBase: number;
}

export const DEFAULT_LOOK: ModelLook = {
  pitch: 30,
  light: [-0.5, 0.8, 0.62],
  ambient: 0.5,
  diffuse: 0.56,
  ao: [0.6, 0.76, 0.9, 1],
  texSize: 32,
  bevel: 0.14,
  bevelLight: 1,
  bevelDark: 0.74,
  faceBase: 0.86,
};

const RAD = Math.PI / 180;

interface FaceNode {
  node: Node;
  mr: MeshRenderer;
  mesh: Mesh | null;
  /** 共享材质（自己建的，要自己销毁） */
  shared: Material;
  /** 渲染时真正用的材质实例（UIMeshRenderer 提交的是它，亮度要设在它上面） */
  mat: Material;
  data: FaceMesh;
  light: number;
}

/** sRGB 感觉上的亮度 → 着色器里乘的线性值（builtin-unlit 在线性空间里乘） */
function toLinear(v: number): number {
  return Math.pow(Math.max(0, v), 2.2);
}

/** 面贴图：一张小方图，左上两条边亮、右下两条边暗、中间略暗一点（留出高光的余量）。程序画，不占包体 */
function faceTexture(look: ModelLook): Texture2D {
  const s = look.texSize;
  const px = new Uint8Array(s * s * 4);
  const b = Math.max(1, Math.round(s * look.bevel));
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      // 离左上两条边、右下两条边各有多近（0–1）
      const tl = Math.max(0, 1 - Math.min(x, y) / b);
      const br = Math.max(0, 1 - Math.min(s - 1 - x, s - 1 - y) / b);
      let v = look.faceBase;
      if (tl > 0 && tl >= br) v = look.faceBase + (look.bevelLight - look.faceBase) * tl * tl;
      else if (br > 0) v = look.faceBase + (look.bevelDark - look.faceBase) * br * br;
      const o = (y * s + x) * 4;
      const c = Math.round(Math.max(0, Math.min(1, v)) * 255);
      px[o] = px[o + 1] = px[o + 2] = c;
      px[o + 3] = 255;
    }
  }
  const tex = new Texture2D();
  tex.reset({ width: s, height: s, format: Texture2D.PixelFormat.RGBA8888 });
  tex.uploadData(px);
  tex.setFilters(Texture2D.Filter.LINEAR, Texture2D.Filter.LINEAR);
  tex.setWrapMode(Texture2D.WrapMode.CLAMP_TO_EDGE, Texture2D.WrapMode.CLAMP_TO_EDGE);
  return tex;
}

export class VoxelModel {
  /** 放模型的界面节点（位置 = 转盘中心，也就是模型底面的中心） */
  readonly node: Node;
  private readonly tilt: Node;
  private readonly spin: Node;
  private readonly faces: FaceNode[] = [];
  private readonly tex: Texture2D;
  private readonly rgb: number[];
  private yawDeg = 0;
  private dirty = true;
  /** 正在飞走、由场地单独画的格子（网格里不画） */
  readonly hidden: Uint8Array;

  /**
   * @param cell 一格在界面上多大（设计单位）
   * @param colors 调色板 0xRRGGBB
   */
  constructor(parent: Node, private readonly grid: Grid, colors: readonly number[], private cell: number, private readonly look: ModelLook = DEFAULT_LOOK) {
    this.rgb = [];
    for (const c of colors) this.rgb.push(((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255);
    this.hidden = new Uint8Array(grid.cells.length);
    this.node = this.uiNode('model', parent);
    this.tilt = this.uiNode('tilt', this.node);
    this.spin = this.uiNode('spin', this.tilt);
    this.tilt.setRotationFromEuler(look.pitch, 0, 0);
    this.tilt.setScale(cell, cell, cell);
    this.tex = faceTexture(look);
    const scale = 1 / toLinear(look.faceBase);
    const maxQuads = maxQuadsOf(grid);
    for (let d = 0; d < DIRS.length; d++) {
      const node = this.uiNode(`face${d}`, this.spin);
      const mat = new Material();
      mat.initialize({
        effectName: 'builtin-unlit',
        defines: { USE_VERTEX_COLOR: true, USE_TEXTURE: true },
        states: { rasterizerState: { cullMode: gfx.CullMode.NONE } },
      });
      mat.setProperty('mainTexture', this.tex);
      // 面贴图中间不是纯白（给高光边留余量），整体乘回来，方块颜色才是调色板的颜色
      mat.setProperty('colorScale', new Vec3(scale, scale, scale));
      const mr = node.addComponent(MeshRenderer);
      mr.setSharedMaterial(mat, 0);
      node.addComponent(UIMeshRenderer);
      this.faces.push({ node, mr, mesh: null, shared: mat, mat: mr.getMaterialInstance(0) ?? mat, data: emptyFaceMesh(maxQuads), light: -2 });
    }
    this.flush();
    this.setYaw(0);
  }

  private uiNode(name: string, parent: Node): Node {
    const n = new Node(name);
    n.layer = Layers.Enum.UI_2D;
    n.addComponent(UITransform);
    parent.addChild(n);
    return n;
  }

  get yaw(): number {
    return this.yawDeg;
  }

  get cellSize(): number {
    return this.cell;
  }

  setCell(cell: number): void {
    this.cell = cell;
    this.tilt.setScale(cell, cell, cell);
  }

  /** 转到多少度（绕竖轴）：只改节点角度和各朝向的亮度 */
  setYaw(deg: number): void {
    this.yawDeg = deg;
    this.spin.setRotationFromEuler(0, deg, 0);
    const L = this.look;
    for (let d = 0; d < this.faces.length; d++) {
      const f = this.faces[d];
      const v = faceLight(d, deg * RAD, L.pitch * RAD, L.light, L.ambient, L.diffuse);
      f.node.active = v >= 0 && f.data.indexCount > 0;
      if (v < 0 || Math.abs(v - f.light) < 0.002) continue;
      f.light = v;
      const k = toLinear(v);
      f.mat.setProperty('mainColor', new Vec4(k, k, k, 1));
    }
  }

  /** 方块变了（少了、藏了）：下一次 flush 时重建网格 */
  touch(): void {
    this.dirty = true;
  }

  /** 每帧调一次：变过才重建（一帧里收走几块也只建一次） */
  flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    const any = this.hidden.some((v) => v !== 0);
    for (let d = 0; d < this.faces.length; d++) {
      const f = this.faces[d];
      buildFaces(this.grid, d, this.rgb, this.look.ao, f.data, any ? this.hidden : null);
      const used = f.data.vertexCount;
      if (used === 0) {
        f.node.active = false;
        continue;
      }
      const geo: primitives.IDynamicGeometry = {
        positions: f.data.positions.subarray(0, used * 3),
        colors: f.data.colors.subarray(0, used * 4),
        uvs: f.data.uvs.subarray(0, used * 2),
        indices16: f.data.indices.subarray(0, f.data.indexCount),
      };
      if (!f.mesh) {
        const max = f.data.indices.length / 6;
        f.mesh = utils.MeshUtils.createDynamicMesh(0, geo, undefined, { maxSubMeshes: 1, maxSubMeshVertices: max * 4, maxSubMeshIndices: max * 6 });
        // 节点关着的时候设网格，MeshRenderer 不建子模型，之后再打开也不补（画不出来）：先打开再设
        f.node.active = true;
        f.mr.mesh = f.mesh;
      } else {
        f.mesh.updateSubMesh(0, geo);
        f.mr.onGeometryChanged();
      }
      f.node.active = f.light >= 0;
    }
  }

  /** 模型里一个点（格子坐标，可以带小数）在父节点里的位置（界面坐标）和深度（越大越靠前） */
  place(x: number, y: number, z: number): { x: number; y: number; z: number } {
    const g = this.grid;
    const p = projectPoint(x - g.sx / 2, y, z - g.sz / 2, this.yawDeg * RAD, this.look.pitch * RAD);
    return { x: this.node.position.x + p.x * this.cell, y: this.node.position.y + p.y * this.cell, z: p.z };
  }

  /** 一个格子中心的位置 */
  placeCell(i: number): { x: number; y: number; z: number } {
    const g = this.grid;
    const x = i % g.sx;
    const z = Math.floor(i / g.sx) % g.sz;
    const y = Math.floor(i / (g.sx * g.sz));
    return this.place(x + 0.5, y + 0.5, z + 0.5);
  }

  destroy(): void {
    for (const f of this.faces) {
      f.mesh?.destroy();
      f.shared.destroy();
    }
    this.tex.destroy();
    if (this.node.isValid) this.node.destroy();
  }
}
