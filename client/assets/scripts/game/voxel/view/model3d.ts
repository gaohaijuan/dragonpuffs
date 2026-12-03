// 体素模型的 3D 显示：真 3D 网格放在界面树里（MeshRenderer + UIMeshRenderer，由界面相机按界面顺序画，弹窗、特效层照样盖在上面）。
// 6 个朝向各一个动态网格、各一个材质：方块没了只重建网格（每帧最多一次）；转动只改节点角度和各朝向材质的亮度，不重传顶点。
// 正交投影：模型坐标 → 界面坐标是一个固定公式（mesher.projectPoint），子弹、特效都按它算位置。
// 自己留一份格子（显示用）：规则层那边方块是当场没的，画面上要等子弹飞到才没，两边各记各的。
import { Director, Material, MeshRenderer, Node, director, Texture2D, UIMeshRenderer, UITransform, Vec3, Vec4, Layers, gfx, utils } from 'cc';
import type { Mesh, primitives } from 'cc';
import type { Grid } from '../rules/types';
import { DIRS, buildFaces, emptyFaceMesh, faceLight, gemSpans, maxQuadsOf, projectPoint, type FaceMesh, type TileAtlas, type TileOpts } from './mesher';

export interface ModelLook {
  /** 光从哪来（屏幕坐标：x 右、y 上、z 朝相机），环境光、漫反射 */
  light: [number, number, number];
  ambient: number;
  diffuse: number;
  /** 角落遮蔽四档的亮度 */
  ao: [number, number, number, number];
  /** 暗面偏暖多少（0 = 纯灰地变暗） */
  warm: number;
  /** 面贴图：边长（像素）、倒角宽（占边长）、高光边、暗边、面中间的亮度（0–1） */
  texSize: number;
  bevel: number;
  bevelLight: number;
  bevelDark: number;
  faceBase: number;
  /** 糖果块（用户 2026-12-03：要首页宝箱那种一颗颗发亮的方块）：左上一团柔光高光的强度（0 = 没有）、四边一圈暗缝宽（占边长，0 = 没有） */
  gloss?: number;
  seam?: number;
  /** 每个面从上往下的渐变（上亮下暗的幅度，0 = 没有；首页宝箱每颗方块都是这样） */
  grad?: number;
  /** 受光面最亮能到原色的几倍（> 1 时顶面会泛亮，像首页宝箱；默认 1） */
  maxLight?: number;
  /** 背光面怎么暗：红、绿、蓝各按亮度的几次方暗下去（绿暗得最多 = 暗处往紫红偏：黄变橙金、紫更浓、青变蓝，不发灰；不写就按 warm） */
  shade?: [number, number, number];
}

export const DEFAULT_LOOK: ModelLook = {
  light: [-0.45, 0.8, 0.6],
  ambient: 0.8,
  diffuse: 0.24,
  ao: [0.74, 0.85, 0.94, 1],
  warm: 0.25,
  texSize: 32,
  bevel: 0.14,
  bevelLight: 1,
  bevelDark: 0.8,
  faceBase: 0.9,
};

/** 宝石块图集的排法（art/briefs/blocks_gem.md 第 4 节：1024×1024，8 × 8 格，一格 128 = 112 的贴图 + 四周各 8 像素外延） */
export const GEM_ATLAS: TileAtlas = { cols: 8, rows: 8, pad: 8 / 128 };

/** 宝石块材质：图集贴图 + 哪些颜色画成镶嵌宝石（按颜色编号，1 = 是） */
export interface ModelTiles {
  tex: Texture2D;
  gems?: Uint8Array | null;
}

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
      // 左上一团柔光高光（离中心越近越亮）
      const g = look.gloss ?? 0;
      if (g > 0) {
        const dx = (x + 0.5) / s - 0.34, dy = (y + 0.5) / s - 0.3;
        const r = Math.sqrt(dx * dx + dy * dy) / 0.26;
        if (r < 1) v += g * (1 - r * r);
      }
      // 上亮下暗的渐变
      const gr = look.grad ?? 0;
      if (gr > 0) v *= 1 + gr * (0.5 - (y + 0.5) / s);
      // 四边一圈暗缝：每颗方块分得开
      const sw = (look.seam ?? 0) * s;
      if (sw > 0) {
        const e = Math.min(x, y, s - 1 - x, s - 1 - y);
        if (e < sw) v *= 0.62 + 0.38 * (e / sw);
      }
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
  /** 放模型的界面节点（位置 = 模型中心） */
  readonly node: Node;
  private readonly tilt: Node;
  private readonly spin: Node;
  private readonly faces: FaceNode[] = [];
  private readonly tex: Texture2D;
  /** 贴图是不是自己建的（图集是公用的，不归自己销毁） */
  private readonly ownTex: boolean;
  private readonly rgb: number[];
  private readonly tileOpts: TileOpts | null;
  /** 显示用的格子（自己的一份） */
  private readonly grid: Grid;
  private yawDeg = 0;
  private pitchDeg = 0;
  private dirty = true;

  /**
   * @param src 开局的格子（拷一份）
   * @param colors 调色板 0xRRGGBB
   * @param cell 一格在界面上多大（设计单位）
   * @param tiles 宝石块图集（没读到就不给，退回程序画的面贴图）
   */
  constructor(parent: Node, src: Grid, colors: readonly number[], private cell: number, private readonly look: ModelLook = DEFAULT_LOOK, tiles: ModelTiles | null = null) {
    this.rgb = [];
    for (const c of colors) this.rgb.push(((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255);
    this.grid = { sx: src.sx, sy: src.sy, sz: src.sz, cells: src.cells.slice() };
    this.node = this.uiNode('model', parent);
    this.tilt = this.uiNode('tilt', this.node);
    this.spin = this.uiNode('spin', this.tilt);
    this.tilt.setScale(cell, cell, cell);
    this.ownTex = !tiles;
    this.tex = tiles ? tiles.tex : faceTexture(look);
    this.tileOpts = tiles ? { atlas: GEM_ATLAS, gems: tiles.gems, spans: tiles.gems && tiles.gems.some((v) => v > 0) ? gemSpans(this.grid, tiles.gems) : null } : null;
    const scale = tiles ? 1 : 1 / toLinear(look.faceBase);
    const maxQuads = maxQuadsOf(src);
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
      // 实例材质不带共享材质上设过的数：贴图和倍率在实例上再设一遍（只设在共享材质上，颜色整体暗一成）
      const inst = mr.getMaterialInstance(0) ?? mat;
      inst.setProperty('mainTexture', this.tex);
      inst.setProperty('colorScale', new Vec3(scale, scale, scale));
      const face: FaceNode = { node, mr, mesh: null, shared: mat, mat: inst, data: emptyFaceMesh(maxQuads), light: -2 };
      this.faces.push(face);
      node.on(Node.EventType.ACTIVE_IN_HIERARCHY_CHANGED, () => {
        if (!node.activeInHierarchy) return;
        // 子模型这一帧刚重建：当场和下一帧各传一次
        this.refit(face);
        director.once(Director.EVENT_BEFORE_DRAW, () => this.refit(face));
      });
    }
    this.flush();
    this.setView(0, 0);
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

  get pitch(): number {
    return this.pitchDeg;
  }

  get cellSize(): number {
    return this.cell;
  }

  /** 模型转起来最远伸到多远（格）：外接球半径 */
  get radius(): number {
    const g = this.grid;
    return Math.hypot(g.sx, g.sy, g.sz) / 2;
  }

  /** 转到这个角度（度；yaw 绕竖轴，pitch 朝相机低头）：只改节点角度和各朝向的亮度 */
  setView(yawDeg: number, pitchDeg: number): void {
    this.yawDeg = yawDeg;
    this.pitchDeg = pitchDeg;
    this.tilt.setRotationFromEuler(pitchDeg, 0, 0);
    this.spin.setRotationFromEuler(0, yawDeg, 0);
    const L = this.look;
    for (let d = 0; d < this.faces.length; d++) {
      const f = this.faces[d];
      const v = faceLight(d, yawDeg * RAD, pitchDeg * RAD, L.light, L.ambient, L.diffuse, L.maxLight ?? 1);
      this.show(f, v >= 0 && f.data.indexCount > 0);
      if (v < 0 || Math.abs(v - f.light) < 0.002) continue;
      f.light = v;
      // 暗面往暖色偏一点（红少暗、蓝多暗）：黄不发绿、白不发灰
      const w = this.look.warm;
      const e = v >= 1 ? [1, 1, 1] : this.look.shade ?? [1 - w, 1, 1 + w];
      f.mat.setProperty('mainColor', new Vec4(toLinear(Math.pow(v, e[0])), toLinear(Math.pow(v, e[1])), toLinear(Math.pow(v, e[2])), 1));
    }
  }

  /** 这一格还画着吗 */
  has(i: number): boolean {
    return this.grid.cells[i] >= 0;
  }

  /** 这一格的颜色（-1 = 空） */
  colorAt(i: number): number {
    return this.grid.cells[i];
  }

  /** 拿掉一格（下一次 flush 重建网格） */
  remove(i: number): void {
    if (this.grid.cells[i] < 0) return;
    this.grid.cells[i] = -1;
    this.dirty = true;
  }

  /** 整个换成这份格子（续局、复位） */
  reset(src: Grid): void {
    this.grid.cells.set(src.cells);
    this.dirty = true;
  }

  /** 每帧调一次：变过才重建（一帧里打掉几块也只建一次） */
  flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    for (let d = 0; d < this.faces.length; d++) {
      const f = this.faces[d];
      buildFaces(this.grid, d, this.rgb, this.look.ao, f.data, null, this.look.warm, this.tileOpts);
      const used = f.data.vertexCount;
      if (used === 0) {
        this.show(f, false);
        continue;
      }
      const geo = this.geoOf(f);
      if (!f.mesh) {
        const max = f.data.indices.length / 6;
        f.mesh = utils.MeshUtils.createDynamicMesh(0, geo, undefined, { maxSubMeshes: 1, maxSubMeshVertices: max * 4, maxSubMeshIndices: max * 6 });
        // 面节点一直开着（节点关着的时候设网格，MeshRenderer 不建子模型）
        f.mr.mesh = f.mesh;
        // 原生包（安卓实测）新建的子模型按缓冲容量画索引，后半截是没写过的显存：某几个朝向拉出彩色乱面和尖刺。
        // 建完当场、下一帧（子模型这时肯定建好了）各按实际数量传一次
        f.mesh.updateSubMesh(0, geo);
        f.mr.onGeometryChanged();
        director.once(Director.EVENT_BEFORE_DRAW, () => this.refit(f));
      } else {
        f.mesh.updateSubMesh(0, geo);
        f.mr.onGeometryChanged();
      }
      this.show(f, f.light >= 0);
    }
  }

  private geoOf(f: FaceNode): primitives.IDynamicGeometry {
    const used = f.data.vertexCount;
    return {
      positions: f.data.positions.subarray(0, used * 3),
      colors: f.data.colors.subarray(0, used * 4),
      uvs: f.data.uvs.subarray(0, used * 2),
      indices16: f.data.indices.subarray(0, f.data.indexCount),
    };
  }

  /**
   * 显示 / 藏起一个朝向的面：缩放到 0，不开关节点。
   * 原生包（安卓实测）里挂着动态网格的节点关了再开，MeshRenderer 重建子模型时按网格的最大容量画，
   * 雕像上拉出很长的乱三角面、彩色碎面；转动时背光面一直在藏、显，进别的页再回来也会整页关、开
   */
  private show(f: FaceNode, on: boolean): void {
    const s = on ? 1 : 0;
    if (f.node.scale.x !== s) f.node.setScale(s, s, s);
  }

  /** 整页关过又打开（进商城再回主页、弹窗盖住再关）：重新传一遍几何，子模型按现在的顶点数画 */
  private refit(f: FaceNode): void {
    if (!f.mesh || !f.node.activeInHierarchy || f.data.vertexCount === 0) return;
    f.mesh.updateSubMesh(0, this.geoOf(f));
    f.mr.onGeometryChanged();
  }

  /** 模型里一个点（格子坐标，可以带小数）在父节点里的位置（界面坐标）和深度（越大越靠前） */
  place(x: number, y: number, z: number): { x: number; y: number; z: number } {
    const g = this.grid;
    const p = projectPoint(x - g.sx / 2, y - g.sy / 2, z - g.sz / 2, this.yawDeg * RAD, this.pitchDeg * RAD);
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

  /**
   * 先把网格从渲染器上摘下、节点销毁，网格、材质、贴图等两帧画完再释放。
   * 原来同一帧里一起销毁：原生包（安卓实测）这一帧的界面批次还引用着旧网格的顶点缓冲，
   * 首页换雕像（切语言、从商城回来）时闪出拉得很长的乱三角面
   */
  destroy(): void {
    const faces = this.faces.slice();
    const tex = this.ownTex ? this.tex : null;
    for (const f of faces) if (f.mr.isValid) f.mr.mesh = null;
    if (this.node.isValid) this.node.destroy();
    let frames = 0;
    const release = (): void => {
      if (++frames < 2) {
        director.once(Director.EVENT_END_FRAME, release);
        return;
      }
      for (const f of faces) {
        f.mesh?.destroy();
        f.shared.destroy();
      }
      tex?.destroy();
    };
    director.once(Director.EVENT_END_FRAME, release);
  }
}
