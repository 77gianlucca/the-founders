import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getAsphaltTexture, getGlassFacadeTexture, getSidewalkTexture, GlassStyle } from './ProceduralTextures';

/**
 * FOUNDERS CITY — DISTRITOS, PROPS URBANOS E SKYLINE (geração procedural com seed fixa).
 *
 * Orçamento de performance (decisão central deste módulo):
 * - Prédios são MESCLADOS em uma geometria por estilo de fachada (1 draw call por estilo),
 *   com UVs em unidades de mundo para as janelas não esticarem com a altura.
 * - Tudo que se repete (postes, árvores, carros parados, bancos, placas neon, caixas d'água...)
 *   é InstancedMesh: 1 draw call por tipo, independente da quantidade.
 * - Materiais são criados uma vez por build e compartilhados.
 * Resultado: ~70 prédios + ~300 props custam ~35 draw calls (antes, 16 postes + 22 árvores
 * + faixas já custavam ~250).
 *
 * Layout (coordenadas de mundo, cidade centrada na origem):
 * - Anel interno (já existente) em ±28. Avenidas em cruz em x=0 / z=0.
 * - NOVO anel externo em ±48 (pista de 6.4) + conectores Sul (x=0) e Oeste (z=0).
 *   Norte termina no Jato Executivo e Leste no Data Center (são os "destinos" desses eixos).
 * - Cinturão de lotes entre os anéis (|c| 34–43.6) e fileira externa além do anel (|c| 53–63.6).
 * - Distritos por quadrante: NO = Financeiro (torres de vidro), NE = Neon (cyber),
 *   SO = Residencial (blocos baixos com caixas d'água), SE = Comercial (toldos e lojas).
 */

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CityDistrictDeps {
  texMat: (
    map: THREE.CanvasTexture,
    options?: { color?: number; roughness?: number; metalness?: number }
  ) => THREE.MeshStandardMaterial;
}

export interface CityDistrictResult {
  group: THREE.Group;
  colliders: ColliderBox[];
}

/** Raio do anel viário externo e limites de jogo da cidade expandida. */
export const CITY_OUTER_RING = 48;
export const CITY_PLAYER_BOUNDS = 56;
export const CITY_WORLD_RADIUS = 58;

type District = 'finance' | 'neon' | 'residential' | 'commercial';
type Side = 'n' | 's' | 'e' | 'w';

interface Lot {
  cx: number;
  cz: number;
  /** Largura ao longo da rua (x para lados n/s, z para e/w). */
  span: number;
  /** Profundidade perpendicular à rua. */
  depth: number;
  side: Side;
  district: District;
  outer: boolean;
}

// PRNG determinístico (mesmo layout em toda execução).
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function districtAt(x: number, z: number): District {
  if (x < 0 && z < 0) return 'finance';
  if (x >= 0 && z < 0) return 'neon';
  if (x < 0) return 'residential';
  return 'commercial';
}

/** Converte (lado, t = posição ao longo da rua, c = distância do centro) em (x, z). */
function sideToWorld(side: Side, t: number, c: number): [number, number] {
  switch (side) {
    case 'n':
      return [t, -c];
    case 's':
      return [t, c];
    case 'e':
      return [c, t];
    case 'w':
      return [-c, t];
  }
}

/** Normal da fachada voltada para o centro da cidade. */
function inwardNormal(side: Side): [number, number] {
  switch (side) {
    case 'n':
      return [0, 1];
    case 's':
      return [0, -1];
    case 'e':
      return [-1, 0];
    case 'w':
      return [1, 0];
  }
}

/**
 * Áreas reservadas onde não pode haver lote/prop: Jato Executivo (norte), Data Center (leste)
 * e conectores viários (sul e oeste). Teste por centro + meia-largura.
 */
function isReserved(side: Side, t: number, halfSpan: number, outer: boolean): boolean {
  if (outer) return false;
  const a = Math.abs(t) - halfSpan;
  if (side === 'n') return a < 11.2; // Jato: x ∈ [-10.3, 10.3]
  if (side === 'e') return a < 10.2; // Data Center: z ∈ [-9, 9]
  return a < 4.6; // conectores Sul/Oeste (pista 8.2)
}

// ==================== GEOMETRIA MESCLADA DE CAIXAS ====================

/**
 * Acumula caixas (sem índice) num único BufferGeometry. UVs em unidades de mundo
 * divididas pelo tamanho do "tile" da textura, para manter janelas do mesmo tamanho em
 * qualquer prédio.
 */
class BoxBatch {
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

  private quad(
    p: [number, number, number][],
    n: [number, number, number],
    uvs: [number, number][]
  ): void {
    const order = [0, 1, 2, 0, 2, 3];
    for (const i of order) {
      this.pos.push(p[i][0], p[i][1], p[i][2]);
      this.nor.push(n[0], n[1], n[2]);
      this.uv.push(uvs[i][0], uvs[i][1]);
    }
  }

  /** Caixa com base em y0. `uOffset` desloca o padrão de janelas entre prédios vizinhos. */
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
      // +Z
      this.quad(
        [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
        [0, 0, 1],
        [[uo, vb], [uo + uw, vb], [uo + uw, vt], [uo, vt]]
      );
      // -Z
      this.quad(
        [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]],
        [0, 0, -1],
        [[uo, vb], [uo + uw, vb], [uo + uw, vt], [uo, vt]]
      );
      // +X
      this.quad(
        [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]],
        [1, 0, 0],
        [[uo, vb], [uo + ud, vb], [uo + ud, vt], [uo, vt]]
      );
      // -X
      this.quad(
        [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]],
        [-1, 0, 0],
        [[uo, vb], [uo + ud, vb], [uo + ud, vt], [uo, vt]]
      );
    }
    if (opts.top !== false) {
      const topUV: [number, number][] = this.worldTopUV
        ? [
            [x0 / tw, z1 / tw],
            [x1 / tw, z1 / tw],
            [x1 / tw, z0 / tw],
            [x0 / tw, z0 / tw],
          ]
        : [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ];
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

// ==================== HELPERS DE INSTÂNCIA ====================

const tmpObj = new THREE.Object3D();
const tmpColor = new THREE.Color();

interface InstanceSpec {
  x: number;
  y: number;
  z: number;
  rotY?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  color?: number;
}

function makeInstanced(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  specs: InstanceSpec[],
  shadows: { cast?: boolean; receive?: boolean } = {}
): THREE.InstancedMesh | null {
  if (specs.length === 0) {
    geo.dispose();
    return null;
  }
  const mesh = new THREE.InstancedMesh(geo, mat, specs.length);
  const useColor = specs.some((s) => s.color !== undefined);
  for (let i = 0; i < specs.length; i++) {
    const s = specs[i];
    tmpObj.position.set(s.x, s.y, s.z);
    tmpObj.rotation.set(0, s.rotY ?? 0, 0);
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

function flatMat(color: number, roughness = 0.7, metalness = 0.1, emissive = 0x000000, emissiveIntensity = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity, flatShading: true });
}

// ==================== POSTES E ÁRVORES INSTANCIADOS ====================

/** Poste de rua (mesmas proporções do antigo addStreetLamp), todos em 2 draw calls. */
export function buildInstancedStreetLamps(
  lamps: ReadonlyArray<readonly [number, number, number]>,
  glowColor = 0xfbbf24
): THREE.Object3D[] {
  if (lamps.length === 0) return [];
  const base = new THREE.CylinderGeometry(0.16, 0.22, 0.55, 6).translate(0, 0.28, 0);
  const pole = new THREE.CylinderGeometry(0.08, 0.12, 4.8, 6).translate(0, 2.4, 0);
  const arm = new THREE.BoxGeometry(1.15, 0.08, 0.1).translate(0.52, 4.76, 0);
  const structure = mergeGeometries([base, pole, arm]);
  base.dispose();
  pole.dispose();
  arm.dispose();
  const bulb = new THREE.BoxGeometry(0.46, 0.12, 0.26).translate(0.98, 4.66, 0);

  const specs: InstanceSpec[] = lamps.map(([x, z, rotY]) => ({ x, y: 0, z, rotY }));
  const out: THREE.Object3D[] = [];
  const s = makeInstanced(structure, flatMat(0x273244, 0.45, 0.6), specs, { cast: true });
  const b = makeInstanced(bulb, flatMat(0xfef3c7, 0.15, 0.1, glowColor, 1.65), specs);
  if (s) out.push(s);
  if (b) out.push(b);
  return out;
}

/** Árvore low-poly (mesmas proporções do antigo addCityTree), todas em 3 draw calls. */
export function buildInstancedCityTrees(trees: ReadonlyArray<readonly [number, number]>): THREE.Object3D[] {
  if (trees.length === 0) return [];
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.65, 6).translate(0, 0.82, 0);
  const crownGeo = new THREE.DodecahedronGeometry(1.18, 0).translate(0, 2.25, 0);
  // Folhagem secundária (2 tons fixos) mesclada com cores por vértice.
  const f2 = new THREE.DodecahedronGeometry(0.78, 0).translate(0.36, 2.95, -0.22);
  const f3 = new THREE.DodecahedronGeometry(0.65, 0).translate(-0.42, 2.65, 0.3);
  const paint = (g: THREE.BufferGeometry, hex: number): THREE.BufferGeometry => {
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
  };
  const leaves = mergeGeometries([paint(f2, 0x4ade80), paint(f3, 0x22c55e)]);
  f2.dispose();
  f3.dispose();

  const specs: InstanceSpec[] = trees.map(([x, z]) => {
    const scale = 0.88 + Math.abs(Math.sin(x * 1.7 + z * 2.3)) * 0.42;
    const shade = Math.abs(Math.floor(x + z)) % 2 === 0 ? 0x16a34a : 0x15803d;
    return { x, y: 0, z, sx: scale, sy: scale, sz: scale, color: shade };
  });
  const out: THREE.Object3D[] = [];
  const trunk = makeInstanced(trunkGeo, flatMat(0x78350f), specs.map((s) => ({ ...s, color: undefined })), {
    cast: true,
  });
  const crown = makeInstanced(crownGeo, flatMat(0xffffff), specs, { cast: true });
  const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1, flatShading: true });
  const leaf = makeInstanced(leaves, leafMat, specs.map((s) => ({ ...s, color: undefined })), { cast: true });
  for (const m of [trunk, crown, leaf]) if (m) out.push(m);
  return out;
}

/** Faixas de pista (tracejadas/faixa de pedestre) instanciadas. Cada item: centro + tamanho no chão. */
export function buildInstancedRoadMarks(
  marks: ReadonlyArray<{ x: number; z: number; w: number; l: number; y?: number }>,
  color: number
): THREE.Object3D | null {
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const specs: InstanceSpec[] = marks.map((m) => ({ x: m.x, y: m.y ?? 0.092, z: m.z, sx: m.w, sz: m.l }));
  return makeInstanced(geo, new THREE.MeshBasicMaterial({ color }), specs);
}

// ==================== DISTRITOS ====================

const FACADE_STYLES: Record<District, Array<{ style: GlassStyle; tint: number }>> = {
  finance: [
    { style: 'corporate', tint: 0xffffff },
    { style: 'obsidian', tint: 0xffffff },
  ],
  neon: [
    { style: 'cyber', tint: 0xffffff },
    { style: 'crimson', tint: 0xffffff },
  ],
  residential: [
    { style: 'luxury', tint: 0xffe4c4 },
    { style: 'luxury', tint: 0xfde68a },
  ],
  commercial: [
    { style: 'sv', tint: 0xffffff },
    { style: 'luxury', tint: 0xffffff },
  ],
};

const NEON_COLORS = [0x22d3ee, 0xf43f5e, 0xfacc15, 0xa855f7, 0xec4899, 0x34d399];
const AWNING_COLORS = [0xef4444, 0xf59e0b, 0x10b981, 0x3b82f6, 0xf8fafc, 0xe879f9];
const PARKED_CAR_COLORS = [0xf8fafc, 0x1e293b, 0xdc2626, 0x2563eb, 0x94a3b8, 0xfacc15, 0x059669, 0x0f172a];

function heightFor(d: District, outer: boolean, rng: () => number): number {
  const r = rng();
  switch (d) {
    case 'finance':
      return outer ? 24 + r * 22 : 16 + r * 16;
    case 'neon':
      return outer ? 16 + r * 16 : 10 + r * 12;
    case 'residential':
      return outer ? 8 + r * 8 : 5 + r * 5;
    case 'commercial':
      return outer ? 10 + r * 10 : 6 + r * 7;
  }
}

function generateLots(): Lot[] {
  const lots: Lot[] = [];
  const push = (side: Side, t: number, c: number, span: number, depth: number, outer: boolean) => {
    if (isReserved(side, t, span / 2, outer)) return;
    const [x, z] = sideToWorld(side, t, c);
    lots.push({ cx: x, cz: z, span, depth, side, district: districtAt(x, z), outer });
  };
  // Cinturão entre os anéis: profundidade 34.2 → 43.6 (faixa de estacionamento antes, 31.2–33.8).
  for (const side of ['n', 's'] as Side[]) {
    for (let t = -36; t <= 36; t += 9) push(side, t, 38.9, 7.8, 9.4, false);
  }
  for (const side of ['e', 'w'] as Side[]) {
    for (let t = -27; t <= 27; t += 9) push(side, t, 38.9, 7.8, 9.4, false);
  }
  // Fileira além do anel externo: 52.8 → 63.6.
  for (const side of ['n', 's'] as Side[]) {
    for (let t = -60; t <= 60; t += 10) push(side, t, 58.2, 8.6, 10.8, true);
  }
  for (const side of ['e', 'w'] as Side[]) {
    for (let t = -40; t <= 40; t += 10) push(side, t, 58.2, 8.6, 10.8, true);
  }
  return lots;
}

/**
 * Constrói distritos, anel externo, props e mobiliário urbano.
 * Tudo vai para um único `THREE.Group` que o World3D adiciona ao `zoneGroup`
 * (descartado automaticamente na troca de hub pelo `clearGroup`).
 */
export function buildCityDistricts(deps: CityDistrictDeps): CityDistrictResult {
  const rng = mulberry32(0xf0da5);
  const group = new THREE.Group();
  group.name = 'city-districts';
  const colliders: ColliderBox[] = [];

  // Lotes de fachada: uma geometria mesclada por (estilo, tint).
  const facadeBatches = new Map<string, { style: GlassStyle; tint: number; batch: BoxBatch }>();
  const getFacadeBatch = (style: GlassStyle, tint: number) => {
    const key = `${style}_${tint}`;
    let entry = facadeBatches.get(key);
    if (!entry) {
      entry = { style, tint, batch: new BoxBatch(6, 10) };
      facadeBatches.set(key, entry);
    }
    return entry.batch;
  };
  const roofBatch = new BoxBatch(1, 1);
  const padBatch = new BoxBatch(4, 4, true);

  const roofProps: InstanceSpec[] = [];
  const waterTanks: InstanceSpec[] = [];
  const neonSigns: InstanceSpec[] = [];
  const awnings: InstanceSpec[] = [];
  const spires: InstanceSpec[] = [];
  const benches: InstanceSpec[] = [];
  const hydrants: InstanceSpec[] = [];
  const bins: InstanceSpec[] = [];

  for (const lot of generateLots()) {
    const ns = lot.side === 'n' || lot.side === 's';
    const lotW = ns ? lot.span : lot.depth; // extensão em x
    const lotD = ns ? lot.depth : lot.span; // extensão em z

    // Calçada do lote
    padBatch.addBox(lot.cx, 0, lot.cz, lotW + 1.0, 0.16, lotD + 1.0);

    // Prédio: 78–100% do lote, com leve deslocamento
    const bw = lotW * (0.78 + rng() * 0.22);
    const bd = lotD * (0.78 + rng() * 0.22);
    const bx = lot.cx + (lotW - bw) * (rng() - 0.5);
    const bz = lot.cz + (lotD - bd) * (rng() - 0.5);
    const h = heightFor(lot.district, lot.outer, rng);
    const variants = FACADE_STYLES[lot.district];
    const v = variants[Math.floor(rng() * variants.length)];
    const batch = getFacadeBatch(v.style, v.tint);
    const uOffset = Math.floor(rng() * 6) / 6;
    batch.addBox(bx, 0, bz, bw, h, bd, { top: false, uOffset });
    roofBatch.addBox(bx, h - 0.01, bz, bw, 0.02, bd, { sides: false });
    // Platibanda (beiral) escura no topo: dá leitura de silhueta
    roofBatch.addBox(bx, h, bz, bw + 0.2, 0.35, bd + 0.2);

    let topY = h + 0.35;
    // Torres financeiras altas ganham um recuo (setback) e às vezes uma antena
    if (lot.district === 'finance' && h > 20) {
      const sw = bw * 0.68;
      const sd = bd * 0.68;
      const sh = h * 0.18;
      batch.addBox(bx, h + 0.35, bz, sw, sh, sd, { top: false, uOffset });
      roofBatch.addBox(bx, h + 0.35 + sh, bz, sw + 0.16, 0.3, sd + 0.16);
      topY = h + 0.65 + sh;
      if (rng() < 0.55) spires.push({ x: bx, y: topY + 2.2, z: bz });
    }

    // Equipamentos de telhado (ar-condicionado)
    const acCount = 1 + Math.floor(rng() * 3);
    for (let i = 0; i < acCount; i++) {
      roofProps.push({
        x: bx + (rng() - 0.5) * bw * 0.55,
        y: topY + 0.4,
        z: bz + (rng() - 0.5) * bd * 0.55,
        rotY: rng() < 0.5 ? 0 : Math.PI / 2,
      });
    }
    if (lot.district === 'residential') {
      waterTanks.push({ x: bx + bw * 0.22, y: topY + 0.75, z: bz - bd * 0.2 });
    }

    // Fachada voltada para o centro: placas neon / toldos
    const [nx, nz] = inwardNormal(lot.side);
    const faceX = bx + nx * (bw / 2);
    const faceZ = bz + nz * (bd / 2);
    const faceSpan = ns ? bw : bd;
    if (lot.district === 'neon') {
      const color = NEON_COLORS[Math.floor(rng() * NEON_COLORS.length)];
      const along = (rng() - 0.5) * faceSpan * 0.6;
      const vh = Math.min(h * 0.55, 9);
      neonSigns.push({
        x: faceX + nx * 0.14 + (ns ? along : 0),
        y: h * 0.42 + vh * 0.1,
        z: faceZ + nz * 0.14 + (ns ? 0 : along),
        sx: 0.3,
        sy: vh,
        sz: 0.3,
        color,
      });
      // Faixa horizontal luminosa perto do topo
      neonSigns.push({
        x: faceX + nx * 0.12,
        y: h - 1.2,
        z: faceZ + nz * 0.12,
        sx: ns ? faceSpan * 0.86 : 0.16,
        sy: 0.22,
        sz: ns ? 0.16 : faceSpan * 0.86,
        color: NEON_COLORS[Math.floor(rng() * NEON_COLORS.length)],
      });
    } else if (lot.district === 'commercial') {
      awnings.push({
        x: faceX + nx * 0.7,
        y: 3.1,
        z: faceZ + nz * 0.7,
        sx: ns ? faceSpan * 0.82 : 1.4,
        sy: 0.18,
        sz: ns ? 1.4 : faceSpan * 0.82,
        color: AWNING_COLORS[Math.floor(rng() * AWNING_COLORS.length)],
      });
    } else if (lot.district === 'finance' && !lot.outer) {
      // Marquise iluminada de entrada
      neonSigns.push({
        x: faceX + nx * 0.9,
        y: 3.4,
        z: faceZ + nz * 0.9,
        sx: ns ? faceSpan * 0.4 : 1.8,
        sy: 0.12,
        sz: ns ? 1.8 : faceSpan * 0.4,
        color: 0xbae6fd,
      });
    }

    // Mobiliário urbano na frente do lote (só no cinturão interno, onde o jogador anda mais)
    if (!lot.outer) {
      const fx = lot.cx + nx * (lotW / 2 + 0.2);
      const fz = lot.cz + nz * (lotD / 2 + 0.2);
      const along = (rng() - 0.5) * lot.span * 0.6;
      const px = fx + (ns ? along : 0);
      const pz = fz + (ns ? 0 : along);
      const rotY = ns ? 0 : Math.PI / 2;
      const roll = rng();
      if (roll < 0.4) benches.push({ x: px, y: 0.16, z: pz, rotY });
      else if (roll < 0.7) hydrants.push({ x: px, y: 0.16, z: pz });
      else bins.push({ x: px, y: 0.16, z: pz });
    }

    colliders.push({
      minX: bx - bw / 2 - 0.1,
      maxX: bx + bw / 2 + 0.1,
      minZ: bz - bd / 2 - 0.1,
      maxZ: bz + bd / 2 + 0.1,
    });
  }

  // ---------- Fachadas e telhados ----------
  for (const { style, tint, batch } of facadeBatches.values()) {
    if (batch.isEmpty) continue;
    const mesh = new THREE.Mesh(
      batch.toGeometry(),
      deps.texMat(getGlassFacadeTexture(style, 1, 1), { color: tint, roughness: 0.22, metalness: 0.5 })
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  const roofMesh = new THREE.Mesh(roofBatch.toGeometry(), flatMat(0x1e293b, 0.88, 0.15));
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  group.add(roofMesh);

  // ---------- Anel externo + conectores ----------
  addOuterRoads(group, deps, padBatch);

  // ---------- Estacionamento ao longo do cinturão + árvores de calçada ----------
  const parkedCars: InstanceSpec[] = [];
  const streetTrees: [number, number][] = [];
  for (const side of ['n', 's', 'e', 'w'] as Side[]) {
    const ns = side === 'n' || side === 's';
    const tMax = ns ? 39 : 30;
    for (let t = -tMax; t <= tMax; t += 6) {
      if (isReserved(side, t, 3, false)) continue;
      const [x, z] = sideToWorld(side, t, 32.5);
      const roll = rng();
      if (roll < 0.55) {
        padBatch.addBox(x, 0, z, ns ? 5.6 : 2.6, 0.12, ns ? 2.6 : 5.6);
        parkedCars.push({
          x,
          y: 0.12,
          z,
          rotY: (ns ? Math.PI / 2 : 0) + (rng() < 0.5 ? 0 : Math.PI),
          color: PARKED_CAR_COLORS[Math.floor(rng() * PARKED_CAR_COLORS.length)],
        });
        colliders.push(
          ns
            ? { minX: x - 2.2, maxX: x + 2.2, minZ: z - 1.0, maxZ: z + 1.0 }
            : { minX: x - 1.0, maxX: x + 1.0, minZ: z - 2.2, maxZ: z + 2.2 }
        );
      } else if (roll < 0.85) {
        streetTrees.push([x, z]);
      }
    }
  }

  // Calçadas mescladas (1 draw call)
  const pads = new THREE.Mesh(padBatch.toGeometry(), deps.texMat(getSidewalkTexture(1, 1), { roughness: 0.84 }));
  pads.receiveShadow = true;
  group.add(pads);

  // ---------- Postes no anel externo ----------
  const lamps: [number, number, number][] = [];
  for (const side of ['n', 's', 'e', 'w'] as Side[]) {
    for (let t = -42; t <= 42; t += 12) {
      if (side === 'e' && Math.abs(t) < 12) continue;
      if ((side === 's' || side === 'w') && Math.abs(t) < 6) continue;
      const [x, z] = sideToWorld(side, t, 44.45);
      // Braço do poste aponta para a pista (rotação em Y: +x local → (cos θ, 0, -sin θ)).
      const rotY = side === 'n' ? Math.PI / 2 : side === 's' ? -Math.PI / 2 : side === 'e' ? 0 : Math.PI;
      lamps.push([x, z, rotY]);
    }
  }
  for (const o of buildInstancedStreetLamps(lamps)) group.add(o);
  for (const o of buildInstancedCityTrees(streetTrees)) group.add(o);

  // ---------- Props instanciados ----------
  const add = (m: THREE.Object3D | null) => {
    if (m) group.add(m);
  };
  add(makeInstanced(new THREE.BoxGeometry(1.2, 0.8, 1.2), flatMat(0x94a3b8, 0.6, 0.4), roofProps));
  add(
    makeInstanced(
      new THREE.CylinderGeometry(0.75, 0.75, 1.5, 8),
      flatMat(0x64748b, 0.55, 0.35),
      waterTanks,
      { cast: true }
    )
  );
  add(
    makeInstanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), neonSigns)
  );
  add(makeInstanced(new THREE.BoxGeometry(1, 1, 1), flatMat(0xffffff, 0.75, 0.05), awnings, { cast: true }));
  add(
    makeInstanced(
      new THREE.CylinderGeometry(0.06, 0.16, 4.5, 5),
      flatMat(0x94a3b8, 0.4, 0.6, 0x38bdf8, 0.45),
      spires
    )
  );
  add(makeInstanced(buildBenchGeometry(), flatMat(0x92400e, 0.7, 0.1), benches, { cast: true }));
  add(
    makeInstanced(
      new THREE.CylinderGeometry(0.16, 0.2, 0.75, 7).translate(0, 0.375, 0),
      flatMat(0xdc2626, 0.5, 0.3),
      hydrants
    )
  );
  add(
    makeInstanced(
      new THREE.CylinderGeometry(0.28, 0.24, 0.9, 8).translate(0, 0.45, 0),
      flatMat(0x166534, 0.6, 0.2),
      bins
    )
  );
  for (const o of buildParkedCars(parkedCars)) group.add(o);

  return { group, colliders };
}

function buildBenchGeometry(): THREE.BufferGeometry {
  const seat = new THREE.BoxGeometry(1.6, 0.1, 0.5).translate(0, 0.45, 0);
  const back = new THREE.BoxGeometry(1.6, 0.45, 0.08).translate(0, 0.75, -0.22);
  const legL = new THREE.BoxGeometry(0.08, 0.45, 0.45).translate(-0.7, 0.22, 0);
  const legR = new THREE.BoxGeometry(0.08, 0.45, 0.45).translate(0.7, 0.22, 0);
  const merged = mergeGeometries([seat, back, legL, legR]);
  for (const g of [seat, back, legL, legR]) g.dispose();
  return merged;
}

/** Carro estacionado low-poly: carroceria (cor por instância), vidros e rodas = 3 draw calls. */
function buildParkedCars(specs: InstanceSpec[]): THREE.Object3D[] {
  if (specs.length === 0) return [];
  const body = new THREE.BoxGeometry(1.9, 0.62, 4.2).translate(0, 0.62, 0);
  const cabin = new THREE.BoxGeometry(1.66, 0.5, 2.1).translate(0, 1.18, -0.15);
  const bodyGeo = mergeGeometries([body, cabin]);
  body.dispose();
  cabin.dispose();
  const glassGeo = new THREE.BoxGeometry(1.7, 0.34, 2.14).translate(0, 1.2, -0.15);
  const wheelParts: THREE.BufferGeometry[] = [];
  for (const [wx, wz] of [
    [-0.92, 1.35],
    [0.92, 1.35],
    [-0.92, -1.35],
    [0.92, -1.35],
  ]) {
    wheelParts.push(new THREE.CylinderGeometry(0.36, 0.36, 0.28, 10).rotateZ(Math.PI / 2).translate(wx, 0.36, wz));
  }
  const wheelGeo = mergeGeometries(wheelParts);
  for (const g of wheelParts) g.dispose();

  const out: THREE.Object3D[] = [];
  const noColor = specs.map((s) => ({ ...s, color: undefined }));
  const b = makeInstanced(bodyGeo, flatMat(0xffffff, 0.35, 0.55), specs, { cast: true });
  const g = makeInstanced(glassGeo, flatMat(0x0f172a, 0.12, 0.8), noColor);
  const w = makeInstanced(wheelGeo, flatMat(0x111827, 0.8, 0.1), noColor);
  for (const m of [b, g, w]) if (m) out.push(m);
  return out;
}

/** Anel viário externo (±48) e conectores Sul/Oeste com faixas tracejadas instanciadas. */
function addOuterRoads(group: THREE.Group, deps: CityDistrictDeps, padBatch: BoxBatch): void {
  // Asfalto mesclado com UV em unidades de mundo (tile 8u), 1 draw call para todas as pistas.
  const road = new BoxBatch(8, 8, true);
  const R = CITY_OUTER_RING;
  const half = 3.2;
  road.addBox(0, 0, -R, (R + half) * 2, 0.08, half * 2, { sides: false });
  road.addBox(0, 0, R, (R + half) * 2, 0.08, half * 2, { sides: false });
  road.addBox(-R, 0, 0, half * 2, 0.08, (R - half) * 2, { sides: false });
  road.addBox(R, 0, 0, half * 2, 0.08, (R - half) * 2, { sides: false });
  // Conectores: Sul (avenida N-S continua de z=34 até o anel) e Oeste (avenida L-O de x=-34).
  road.addBox(0, 0, (34 + R - half) / 2, 8.2, 0.08, R - half - 34);
  road.addBox(-(34 + R - half) / 2, 0, 0, R - half - 34, 0.08, 8.2);
  const roadMesh = new THREE.Mesh(
    road.toGeometry(),
    deps.texMat(getAsphaltTextureCompat(), { roughness: 0.82, metalness: 0.06 })
  );
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // Meio-fio claro na borda interna e externa do anel (via calçada mesclada, fino)
  for (const s of [-1, 1]) {
    padBatch.addBox(0, 0, s * (R + half + 0.6), (R + half + 1.2) * 2, 0.14, 1.2);
    padBatch.addBox(s * (R + half + 0.6), 0, 0, 1.2, 0.14, (R + half) * 2);
  }

  const white: { x: number; z: number; w: number; l: number }[] = [];
  const yellow: { x: number; z: number; w: number; l: number }[] = [];
  for (let p = -44; p <= 44; p += 4) {
    white.push({ x: p, z: -R, w: 2.0, l: 0.22 });
    white.push({ x: p, z: R, w: 2.0, l: 0.22 });
    white.push({ x: -R, z: p, w: 0.22, l: 2.0 });
    white.push({ x: R, z: p, w: 0.22, l: 2.0 });
  }
  for (let p = 36; p <= 42; p += 4) {
    yellow.push({ x: 0, z: p, w: 0.24, l: 2.1 });
    yellow.push({ x: -p, z: 0, w: 2.1, l: 0.24 });
  }
  const wm = buildInstancedRoadMarks(white, 0xf8fafc);
  const ym = buildInstancedRoadMarks(yellow, 0xfacc15);
  if (wm) group.add(wm);
  if (ym) group.add(ym);
}

function getAsphaltTextureCompat(): THREE.CanvasTexture {
  return getAsphaltTexture(1, 1);
}

// ==================== SKYLINE DE FUNDO (MESCLADO) ====================

/**
 * Skyline decorativo além dos limites jogáveis. Antes: 34 torres com materiais próprios
 * (~100 draw calls). Agora: 3 fachadas mescladas + telhados + coroas/antenas instanciadas (~6).
 */
export function buildMergedSkyline(deps: CityDistrictDeps): THREE.Group {
  const group = new THREE.Group();
  group.name = 'city-skyline';
  const styles: GlassStyle[] = ['corporate', 'obsidian', 'luxury'];
  const batches = styles.map(() => new BoxBatch(6, 10));
  const roofs = new BoxBatch(1, 1);
  const crowns: InstanceSpec[] = [];
  const spires: InstanceSpec[] = [];
  const accents = [0x38bdf8, 0xf59e0b, 0xe879f9, 0x34d399];
  const count = 52;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + 0.03;
    const dist = 76 + (i % 4) * 6.5;
    const bx = Math.cos(angle) * dist;
    const bz = Math.sin(angle) * dist;
    const w = 6.0 + (i % 3) * 2.6;
    const h = 18 + (i % 6) * 7.5 + ((i * 7) % 5) * 2;
    const d = 6.0 + ((i + 1) % 3) * 2.4;
    batches[i % styles.length].addBox(bx, -0.5, bz, w, h, d, { top: false, uOffset: (i % 6) / 6 });
    roofs.addBox(bx, h - 0.5, bz, w, 0.3, d);
    if (i % 2 === 0) {
      crowns.push({ x: bx, y: h - 1.6, z: bz, sx: w + 0.24, sy: 0.38, sz: d + 0.24, color: accents[i % accents.length] });
    }
    if (i % 3 === 0) spires.push({ x: bx, y: h + 1.7, z: bz });
  }
  for (let s = 0; s < styles.length; s++) {
    const mesh = new THREE.Mesh(
      batches[s].toGeometry(),
      deps.texMat(getGlassFacadeTexture(styles[s], 1, 1), { roughness: 0.24, metalness: 0.45 })
    );
    group.add(mesh);
  }
  group.add(new THREE.Mesh(roofs.toGeometry(), flatMat(0x1e293b)));
  const crownMesh = makeInstanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), crowns);
  if (crownMesh) group.add(crownMesh);
  const spireMesh = makeInstanced(
    new THREE.CylinderGeometry(0.06, 0.16, 4.5, 5),
    flatMat(0x94a3b8, 0.4, 0.6, 0x38bdf8, 0.45),
    spires
  );
  if (spireMesh) group.add(spireMesh);
  return group;
}
