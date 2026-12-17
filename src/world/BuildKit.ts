import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Kit de construção procedural compartilhado (cidade + hubs).
 *
 * Regras de performance que este kit impõe:
 * - Objetos repetidos → `makeInstanced` (1 draw call por tipo).
 * - Volumes estáticos texturizados (prédios, calçadas, pistas) → `BoxBatch` (1 draw call por material).
 * - Props multi-cor → geometria mesclada com cor por vértice (`paintGeometry` + `mergePainted`).
 */

/** PRNG determinístico: mesma seed = mesmo layout em toda execução. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function flatMat(
  color: number,
  roughness = 0.7,
  metalness = 0.1,
  emissive = 0x000000,
  emissiveIntensity = 0
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity, flatShading: true });
}

/** Material para geometrias pintadas por vértice (props multi-cor em 1 draw call). */
export function vertexColorMat(roughness = 0.72, metalness = 0.08): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness, flatShading: true });
}

/** Pinta toda a geometria com uma cor (atributo `color`). Retorna a mesma geometria. */
export function paintGeometry(g: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const c = new THREE.Color(hex);
  const n = g.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

/** Mescla partes [geometria, cor] numa só geometria com cores por vértice; descarta as partes. */
export function mergePainted(parts: Array<[THREE.BufferGeometry, number]>): THREE.BufferGeometry {
  // Partes não indexadas e indexadas não podem ser mescladas juntas: normaliza tudo para não indexado.
  const geos = parts.map(([g, hex]) => paintGeometry(g.index ? g.toNonIndexed() : g, hex));
  const merged = safeMerge(geos);
  for (const [g] of parts) g.dispose();
  for (const g of geos) g.dispose();
  return merged;
}

/** Mescla geometrias de um só material; descarta as partes. */
export function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = safeMerge(parts);
  for (const g of parts) g.dispose();
  return merged;
}

/**
 * `mergeGeometries` devolve null se as partes tiverem atributos diferentes. Em vez de quebrar o
 * mundo inteiro com um InstancedMesh sem geometria, loga e devolve uma caixinha de fallback.
 */
export function safeMerge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts);
  if (merged) return merged;
  console.error('[BuildKit] mergeGeometries falhou (atributos incompatíveis) — usando fallback.');
  return new THREE.BoxGeometry(0.01, 0.01, 0.01);
}

// ==================== INSTÂNCIAS ====================

export interface InstanceSpec {
  x: number;
  y: number;
  z: number;
  rotY?: number;
  /** Inclinação opcional (rad) em X/Z — útil para coqueiros/árvores tortas. */
  rotX?: number;
  rotZ?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  color?: number;
}

const tmpObj = new THREE.Object3D();
const tmpColor = new THREE.Color();

export function makeInstanced(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  specs: InstanceSpec[],
  shadows: { cast?: boolean; receive?: boolean } = {}
): THREE.InstancedMesh | null {
  if (specs.length === 0) {
    geo.dispose();
    mat.dispose();
    return null;
  }
  const mesh = new THREE.InstancedMesh(geo, mat, specs.length);
  const useColor = specs.some((s) => s.color !== undefined);
  for (let i = 0; i < specs.length; i++) {
    const s = specs[i];
    tmpObj.position.set(s.x, s.y, s.z);
    tmpObj.rotation.set(s.rotX ?? 0, s.rotY ?? 0, s.rotZ ?? 0, 'YXZ');
    tmpObj.scale.set(s.sx ?? 1, s.sy ?? 1, s.sz ?? 1);
    tmpObj.updateMatrix();
    mesh.setMatrixAt(i, tmpObj.matrix);
    if (useColor) mesh.setColorAt(i, tmpColor.setHex(s.color ?? 0xffffff));
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = shadows.cast ?? false;
  mesh.receiveShadow = shadows.receive ?? false;
  mesh.computeBoundingSphere();
  return mesh;
}

/** Remove a cor das specs (para partes que não usam cor por instância). */
export function withoutColor(specs: InstanceSpec[]): InstanceSpec[] {
  return specs.map((s) => ({ ...s, color: undefined }));
}

// ==================== CAIXAS MESCLADAS ====================

/**
 * Acumula caixas (sem índice) num único BufferGeometry. UVs em unidades de mundo
 * divididas pelo tamanho do "tile" da textura, para manter janelas do mesmo tamanho em
 * qualquer prédio.
 */
export class BoxBatch {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];

  constructor(
    private tileW: number,
    private tileH: number,
    private worldTopUV = false
  ) {}

  get isEmpty(): boolean {
    return this.pos.length === 0;
  }

  private quad(p: [number, number, number][], n: [number, number, number], uvs: [number, number][]): void {
    const order = [0, 1, 2, 0, 2, 3];
    for (const i of order) {
      this.pos.push(p[i][0], p[i][1], p[i][2]);
      this.nor.push(n[0], n[1], n[2]);
      this.uv.push(uvs[i][0], uvs[i][1]);
    }
  }

  /** Caixa alinhada aos eixos com base em y0. `uOffset` desloca o padrão de janelas entre vizinhos. */
  addBox(
    cx: number,
    y0: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    opts: { sides?: boolean; top?: boolean; uOffset?: number } = {}
  ): void {
    const x0 = cx - w / 2;
    const x1 = cx + w / 2;
    const z0 = cz - d / 2;
    const z1 = cz + d / 2;
    const y1 = y0 + h;
    const uo = opts.uOffset ?? 0;
    const tw = this.tileW;
    const th = this.tileH;
    const vb = y0 / th;
    const vt = y1 / th;

    if (opts.sides !== false) {
      const uw = w / tw;
      const ud = d / tw;
      this.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], [[uo, vb], [uo + uw, vb], [uo + uw, vt], [uo, vt]]);
      this.quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], [[uo, vb], [uo + uw, vb], [uo + uw, vt], [uo, vt]]);
      this.quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], [[uo, vb], [uo + ud, vb], [uo + ud, vt], [uo, vt]]);
      this.quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], [[uo, vb], [uo + ud, vb], [uo + ud, vt], [uo, vt]]);
    }
    if (opts.top !== false) {
      const topUV: [number, number][] = this.worldTopUV
        ? [[x0 / tw, z1 / tw], [x1 / tw, z1 / tw], [x1 / tw, z0 / tw], [x0 / tw, z0 / tw]]
        : [[0, 0], [1, 0], [1, 1], [0, 1]];
      this.quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], topUV);
    }
  }

  toGeometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  }
}

// ==================== MESCLA DE OBJETOS ESTÁTICOS ====================

/** Deixa a geometria só com position/normal/uv, não indexada (todas as partes ficam compatíveis). */
function normalizeForMerge(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g.clone();
  for (const name of Object.keys(out.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') out.deleteAttribute(name);
  }
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  if (!out.getAttribute('uv')) {
    out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.getAttribute('position').count * 2), 2));
  }
  out.morphAttributes = {};
  return out;
}

/**
 * Junta, dentro de `root`, todas as malhas que compartilham o MESMO material numa só malha
 * (transformações assadas no espaço local de `root`). O visual fica idêntico e o número de draw
 * calls cai para ~1 por material. Use só em montagens cujas partes não são animadas/referenciadas
 * individualmente; `exclude` protege as que são (ex.: fachos de farol que piscam).
 * Grupos vazios que sobrarem continuam na árvore (inofensivos).
 */
export function mergeStaticByMaterial(root: THREE.Object3D, exclude: (m: THREE.Mesh) => boolean = () => false): void {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const rel = new THREE.Matrix4();
  const buckets = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; cast: boolean; receive: boolean }>();
  const merged: THREE.Mesh[] = [];

  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh) return;
    if (Array.isArray(o.material) || o.morphTargetInfluences || exclude(o)) return;
    if (!o.visible) return;
    rel.multiplyMatrices(inv, o.matrixWorld);
    const g = normalizeForMerge(o.geometry);
    g.applyMatrix4(rel);
    let b = buckets.get(o.material);
    if (!b) {
      b = { geos: [], cast: false, receive: false };
      buckets.set(o.material, b);
    }
    b.geos.push(g);
    b.cast ||= o.castShadow;
    b.receive ||= o.receiveShadow;
    merged.push(o);
  });

  for (const o of merged) {
    o.parent?.remove(o);
    o.geometry.dispose();
  }
  for (const [mat, b] of buckets) {
    const mesh = new THREE.Mesh(mergeParts(b.geos), mat);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.receive;
    root.add(mesh);
  }
}

/**
 * Caixa com as arestas SUPERIORES longitudinais chanfradas (seção transversal em x/y, extrudada
 * ao longo de z). `topInset` estreita o topo ("tumblehome" de cabine de carro).
 * Mesmas dimensões externas de `BoxGeometry(w, h, d)` e centrada na origem: dá para trocar uma
 * pela outra sem reposicionar peças vizinhas.
 */
export function chamferBoxGeometry(w: number, h: number, d: number, chamfer: number, topInset = 0): THREE.BufferGeometry {
  const hw = w / 2;
  const hh = h / 2;
  const c = Math.min(chamfer, hh, hw * 0.5);
  const ti = Math.min(topInset, hw * 0.5);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh - c);
  shape.lineTo(hw - c - ti, hh);
  shape.lineTo(-hw + c + ti, hh);
  shape.lineTo(-hw, hh - c);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, steps: 1 });
  g.translate(0, 0, -d / 2);
  return g;
}
