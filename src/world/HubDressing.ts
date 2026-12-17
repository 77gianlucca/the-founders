import * as THREE from 'three';
import { ZoneId } from '../game/types';
import {
  BoxBatch,
  flatMat,
  InstanceSpec,
  makeInstanced,
  mergePainted,
  mulberry32,
  vertexColorMat,
} from './BuildKit';
import { buildInstancedCityTrees, buildInstancedStreetLamps, buildParkedCars } from './CityDistricts';
import {
  getBeachSandTexture,
  getCobblestoneTexture,
  getGlassFacadeTexture,
  getGrassTexture,
  getSnowTexture,
  GlassStyle,
} from './ProceduralTextures';

/**
 * "CENÁRIO" DOS HUBS INTERNACIONAIS (identidade visual + densidade)
 *
 * Antes, cada hub era uma ilha flutuante de raio ~30: além da borda via-se o vazio do domo.
 * Este módulo adiciona, SEMPRE FORA da área jogável (bounds ~17–23), sem colisores e sem
 * mudar gameplay:
 * - chão distante contínuo (grama tropical, neve, asfalto...) para fechar o horizonte;
 * - silhuetas de fundo (montanhas, morros, ilha, skyline) que dão escala;
 * - props instanciados com a assinatura de cada destino.
 *
 * Paletas/identidade:
 * - Trancoso: casinhas coloridas do Quadrado, coqueirais, morros verdes.
 * - Florianópolis: mansões de vidro em encosta, ilha no horizonte, barcos ancorados.
 * - Ibiza: casario branco cúbico em cascata, pinheiros-mansos, iates iluminados no pôr do sol.
 * - Courchevel: Alpes nevados, pinheiros com neve, chalés com janelas quentes.
 * - Vale do Silício: campus de vidro baixo, painéis solares, estacionamento de elétricos, colinas douradas.
 * - Moscou: blocos soviéticos com janelas acesas, torre de TV, pinheiros nevados, postes.
 * - Shenzhen: floresta de torres neon (cyber/crimson), letreiros verticais, supertall.
 *
 * Custo: ~10–20 draw calls por hub (tudo mesclado/instanciado), seed fixa por hub.
 */

export interface HubDressingDeps {
  texMat: (
    map: THREE.CanvasTexture,
    options?: { color?: number; roughness?: number; metalness?: number }
  ) => THREE.MeshStandardMaterial;
}

// ==================== GEOMETRIAS DE PROPS (cor por vértice) ====================

function palmGeometry(): THREE.BufferGeometry {
  const parts: Array<[THREE.BufferGeometry, number]> = [];
  // Tronco levemente curvo: 3 segmentos deslocados
  for (let i = 0; i < 3; i++) {
    parts.push([
      new THREE.CylinderGeometry(0.2 - i * 0.03, 0.26 - i * 0.03, 1.85, 6).translate(0.14 * i * i, 0.92 + 1.75 * i, 0),
      0x8b5a2b,
    ]);
  }
  const topX = 0.56;
  const topY = 5.3;
  for (let k = 0; k < 7; k++) {
    const leaf = new THREE.BoxGeometry(0.55, 0.05, 2.7)
      .translate(0, 0, 1.35)
      .rotateX(0.5)
      .rotateY((k / 7) * Math.PI * 2)
      .translate(topX, topY, 0);
    parts.push([leaf, k % 2 === 0 ? 0x15803d : 0x22c55e]);
  }
  for (const [ox, oz] of [
    [0.2, 0.15],
    [-0.15, 0.2],
    [0.05, -0.22],
  ]) {
    parts.push([new THREE.DodecahedronGeometry(0.2, 0).translate(topX + ox, topY - 0.25, oz), 0x78350f]);
  }
  return mergePainted(parts);
}

function pineGeometry(snowy: boolean): THREE.BufferGeometry {
  const parts: Array<[THREE.BufferGeometry, number]> = [
    [new THREE.CylinderGeometry(0.18, 0.25, 1.2, 6).translate(0, 0.6, 0), 0x4a2e1a],
    [new THREE.ConeGeometry(1.6, 2.2, 7).translate(0, 2.0, 0), 0x14532d],
    [new THREE.ConeGeometry(1.25, 1.9, 7).translate(0, 3.1, 0), 0x166534],
    [new THREE.ConeGeometry(0.85, 1.6, 7).translate(0, 4.1, 0), 0x15803d],
  ];
  if (snowy) {
    parts.push([new THREE.ConeGeometry(0.92, 0.72, 7).translate(0, 2.78, 0), 0xf8fafc]);
    parts.push([new THREE.ConeGeometry(0.72, 0.62, 7).translate(0, 3.78, 0), 0xf8fafc]);
    parts.push([new THREE.ConeGeometry(0.46, 0.56, 7).translate(0, 4.65, 0), 0xffffff]);
  }
  return mergePainted(parts);
}

/** Pinheiro-manso mediterrâneo (copa achatada em guarda-chuva). */
function umbrellaPineGeometry(): THREE.BufferGeometry {
  return mergePainted([
    [new THREE.CylinderGeometry(0.16, 0.24, 3.6, 6).rotateZ(0.12).translate(0.2, 1.8, 0), 0x5b3a24],
    [new THREE.DodecahedronGeometry(1, 0).scale(2.2, 0.75, 2.0).translate(0.45, 3.9, 0), 0x3f6212],
    [new THREE.DodecahedronGeometry(1, 0).scale(1.4, 0.55, 1.3).translate(-0.3, 4.35, 0.3), 0x4d7c0f],
  ]);
}

/** Montanha low-poly com pico nevado (escala por instância: raio, altura, raio). */
function mountainGeometry(rock: number, cap: number): THREE.BufferGeometry {
  return mergePainted([
    [new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0), rock],
    [new THREE.ConeGeometry(0.38, 0.38, 7).translate(0, 0.815, 0), cap],
  ]);
}

/** Barco/iate simples (casco + cabine) para ancoradouros. */
function boatGeometry(): THREE.BufferGeometry {
  return mergePainted([
    [new THREE.BoxGeometry(1.6, 0.6, 5.2).translate(0, 0.3, 0), 0xf8fafc],
    [new THREE.ConeGeometry(0.8, 1.4, 4).rotateX(Math.PI / 2).rotateZ(Math.PI / 4).scale(1, 0.55, 1).translate(0, 0.3, 3.3), 0xf8fafc],
    [new THREE.BoxGeometry(1.2, 0.55, 2.0).translate(0, 0.88, -0.4), 0x0f172a],
    [new THREE.BoxGeometry(1.64, 0.12, 5.24).translate(0, 0.1, 0), 0x1d4ed8],
  ]);
}

// ==================== HELPERS ====================

/** Chão distante: placa grande logo abaixo do chão do hub (topo em y = -0.06). */
function farGround(
  deps: HubDressingDeps,
  tex: THREE.CanvasTexture,
  opts: { size?: number; minZ?: number; color?: number; top?: number } = {}
): THREE.Mesh {
  const size = opts.size ?? 280;
  const minZ = opts.minZ ?? -size / 2;
  const maxZ = size / 2;
  const depth = maxZ - minZ;
  const top = opts.top ?? -0.06;
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(size, 1, depth),
    deps.texMat(tex, { color: opts.color ?? 0xffffff, roughness: 0.92 })
  );
  mesh.position.set(0, top - 0.5, (minZ + maxZ) / 2);
  mesh.receiveShadow = true;
  return mesh;
}

/** Pontos em anel (raio entre rMin e rMax), ignorando um setor angular opcional. */
function ringPoints(
  rng: () => number,
  count: number,
  rMin: number,
  rMax: number,
  skip?: (x: number, z: number) => boolean
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 20) {
    const a = rng() * Math.PI * 2;
    const r = rMin + rng() * (rMax - rMin);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (skip && skip(x, z)) continue;
    out.push([x, z]);
  }
  return out;
}

function addAll(group: THREE.Group, objs: Array<THREE.Object3D | null>): void {
  for (const o of objs) if (o) group.add(o);
}

/** Torres de vidro mescladas por estilo (skyline de fundo). */
function towerField(
  deps: HubDressingDeps,
  rng: () => number,
  points: Array<[number, number]>,
  styles: GlassStyle[],
  hMin: number,
  hMax: number,
  wMin: number,
  wMax: number,
  tint = 0xffffff
): { meshes: THREE.Object3D[]; tops: Array<{ x: number; z: number; h: number; w: number; d: number }> } {
  const batches = styles.map(() => new BoxBatch(6, 10));
  const roofs = new BoxBatch(1, 1);
  const tops: Array<{ x: number; z: number; h: number; w: number; d: number }> = [];
  points.forEach(([x, z], i) => {
    const w = wMin + rng() * (wMax - wMin);
    const d = wMin + rng() * (wMax - wMin);
    const h = hMin + rng() * (hMax - hMin);
    batches[i % styles.length].addBox(x, -0.06, z, w, h, d, { top: false, uOffset: Math.floor(rng() * 6) / 6 });
    roofs.addBox(x, h - 0.06, z, w + 0.2, 0.4, d + 0.2);
    tops.push({ x, z, h, w, d });
  });
  const meshes: THREE.Object3D[] = styles.map(
    (s, i) =>
      new THREE.Mesh(
        batches[i].toGeometry(),
        deps.texMat(getGlassFacadeTexture(s, 1, 1), { color: tint, roughness: 0.22, metalness: 0.5 })
      )
  );
  meshes.push(new THREE.Mesh(roofs.toGeometry(), flatMat(0x111827, 0.85, 0.2)));
  return { meshes, tops };
}

// ==================== HUBS ====================

function dressTrancoso(deps: HubDressingDeps, g: THREE.Group): void {
  const rng = mulberry32(1401);
  // Grama tropical do platô para o sul e laterais (o mar fica ao norte, além da falésia em z≈-16.8)
  g.add(farGround(deps, getGrassTexture(28, 28, 'tropical'), { minZ: -16.2 }));
  // Falésia continuando para os lados (antes acabava em x=±31)
  const cliffMat = flatMat(0xb45309, 0.92, 0.02);
  for (const s of [-1, 1]) {
    const cliff = new THREE.Mesh(new THREE.BoxGeometry(110, 3.6, 3.5), cliffMat);
    cliff.position.set(s * 86, -2.0, -16.8);
    g.add(cliff);
  }

  // Segunda fileira de casinhas coloridas do Quadrado (atrás das existentes em x=±17.8) + fileira sul
  const palette = [0xf59e0b, 0x0ea5e9, 0xec4899, 0x22c55e, 0xfacc15, 0xf97316, 0x8b5cf6, 0x14b8a6, 0xef4444];
  const bodies: InstanceSpec[] = [];
  const roofs: InstanceSpec[] = [];
  const shutters: InstanceSpec[] = [];
  const addHouse = (x: number, z: number, faceX: number, faceZ: number) => {
    const w = 4.2 + rng() * 1.6;
    const h = 2.8 + rng() * 1.1;
    const d = 4.0 + rng() * 1.0;
    const alongX = faceX === 0;
    const bw = alongX ? w : d;
    const bd = alongX ? d : w;
    bodies.push({ x, y: 0, z, sx: bw, sy: h, sz: bd, color: palette[Math.floor(rng() * palette.length)] });
    roofs.push({ x, y: h, z, sx: bw * 1.08, sy: 1.1 + rng() * 0.4, sz: bd * 1.08, color: rng() < 0.5 ? 0xc2410c : 0x9a3412 });
    // Porta + 2 janelas azuis na fachada voltada para o Quadrado
    const fx = x + faceX * (bw / 2 + 0.04);
    const fz = z + faceZ * (bd / 2 + 0.04);
    const span = alongX ? bw : bd;
    for (const off of [-span * 0.3, 0, span * 0.3]) {
      const isDoor = off === 0;
      shutters.push({
        x: fx + (alongX ? off : 0),
        y: isDoor ? 0.95 : 1.7,
        z: fz + (alongX ? 0 : off),
        sx: alongX ? (isDoor ? 0.95 : 0.7) : 0.08,
        sy: isDoor ? 1.9 : 0.9,
        sz: alongX ? 0.08 : isDoor ? 0.95 : 0.7,
        color: isDoor ? 0x7c2d12 : 0x1d4ed8,
      });
    }
  };
  for (let z = -12; z <= 15; z += 5.4) {
    addHouse(-24.8, z, 1, 0);
    addHouse(24.8, z, -1, 0);
  }
  for (let x = -22; x <= 22; x += 5.6) {
    if (Math.abs(x) < 3) continue;
    addHouse(x, 22.5, 0, -1);
  }
  const unitBox = () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  addAll(g, [
    makeInstanced(unitBox(), flatMat(0xffffff, 0.8, 0.02), bodies, { cast: true, receive: true }),
    makeInstanced(
      new THREE.ConeGeometry(0.72, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0),
      flatMat(0xffffff, 0.78, 0.02),
      roofs,
      { cast: true }
    ),
    makeInstanced(new THREE.BoxGeometry(1, 1, 1), flatMat(0xffffff, 0.6, 0.05), shutters),
  ]);

  // Coqueiral denso ao sul e nas laterais
  const palms = ringPoints(rng, 70, 30, 95, (x, z) => z < -14).map(([x, z]) => ({
    x,
    y: -0.06,
    z,
    rotY: rng() * Math.PI * 2,
    sx: 0.9 + rng() * 0.5,
    sy: 0.9 + rng() * 0.5,
    sz: 0.9 + rng() * 0.5,
  }));
  addAll(g, [makeInstanced(palmGeometry(), vertexColorMat(), palms, { cast: true })]);

  // Morros verdes ao fundo (sul/leste/oeste)
  const hills = ringPoints(rng, 9, 110, 140, (x, z) => z < 10).map(([x, z]) => ({
    x,
    y: -6,
    z,
    sx: 28 + rng() * 20,
    sy: 14 + rng() * 10,
    sz: 24 + rng() * 16,
    color: rng() < 0.5 ? 0x15803d : 0x166534,
  }));
  addAll(g, [makeInstanced(new THREE.DodecahedronGeometry(1, 1), flatMat(0xffffff, 0.95, 0), hills)]);
}

function dressFlorianopolis(deps: HubDressingDeps, g: THREE.Group): void {
  const rng = mulberry32(2002);
  // Terra firme ao sul da orla (promenade até z=24.5; mar ao norte de z≈-11)
  g.add(farGround(deps, getGrassTexture(28, 24, 'tropical'), { minZ: 0.8 }));
  // Faixa de areia contínua nas laterais da praia (antes terminava em x=±48)
  const sand = new THREE.Mesh(new THREE.BoxGeometry(120, 0.7, 17), deps.texMat(getBeachSandTexture(14, 2), { roughness: 0.9 }));
  sand.position.set(0, -0.36, -7.8);
  sand.receiveShadow = true;
  for (const s of [-1, 1]) {
    const m = s === -1 ? sand : sand.clone();
    m.position.x = s * 108;
    g.add(m);
  }

  // Mansões de vidro em encosta ao sul (terraços subindo)
  const glass = new BoxBatch(6, 10);
  const slabs = new BoxBatch(1, 1);
  for (let i = 0; i < 16; i++) {
    const x = -54 + (i % 8) * 15 + (rng() - 0.5) * 4;
    const row = Math.floor(i / 8);
    const z = 36 + row * 16 + rng() * 4;
    const y = row * 4.5 + rng() * 1.5;
    const w = 9 + rng() * 4;
    const d = 6 + rng() * 2;
    // pódio/encosta de pedra + 2 pavimentos de vidro desencontrados + lajes brancas
    slabs.addBox(x, -0.06, z, w + 2, y + 0.06, d + 2);
    glass.addBox(x, y, z, w, 2.8, d, { top: false });
    slabs.addBox(x, y + 2.8, z, w + 1.2, 0.3, d + 1.2);
    glass.addBox(x + 1.2, y + 3.1, z - 0.6, w * 0.7, 2.6, d * 0.8, { top: false });
    slabs.addBox(x + 1.2, y + 5.7, z - 0.6, w * 0.7 + 1.2, 0.3, d * 0.8 + 1.2);
  }
  const gm = new THREE.Mesh(glass.toGeometry(), deps.texMat(getGlassFacadeTexture('luxury', 1, 1), { roughness: 0.12, metalness: 0.6 }));
  gm.castShadow = true;
  const sm = new THREE.Mesh(slabs.toGeometry(), flatMat(0xe7e5e4, 0.7, 0.05));
  sm.castShadow = true;
  sm.receiveShadow = true;
  g.add(gm, sm);

  // Morro verde atrás das mansões + ilha no horizonte do mar (norte)
  const hills: InstanceSpec[] = [
    { x: -40, y: -8, z: 110, sx: 60, sy: 26, sz: 30, color: 0x166534 },
    { x: 35, y: -8, z: 120, sx: 70, sy: 32, sz: 34, color: 0x14532d },
    { x: 0, y: -10, z: 150, sx: 90, sy: 38, sz: 30, color: 0x15803d },
    { x: 70, y: -5, z: -150, sx: 50, sy: 14, sz: 18, color: 0x166534 }, // ilha
    { x: -85, y: -5, z: -165, sx: 30, sy: 10, sz: 12, color: 0x14532d }, // ilhota
  ];
  addAll(g, [makeInstanced(new THREE.DodecahedronGeometry(1, 1), flatMat(0xffffff, 0.95, 0), hills)]);

  // Barcos ancorados na baía
  const boats: InstanceSpec[] = [];
  for (let i = 0; i < 14; i++) {
    const x = (i % 2 === 0 ? -1 : 1) * (26 + rng() * 50);
    const z = -24 - rng() * 40;
    boats.push({ x, y: -0.35, z, rotY: rng() * Math.PI * 2, sx: 0.8 + rng() * 0.6, sy: 1, sz: 0.8 + rng() * 0.6 });
  }
  addAll(g, [makeInstanced(boatGeometry(), vertexColorMat(0.4, 0.2), boats)]);

  // Coqueiros na orla lateral e jardins das mansões
  const palms = ringPoints(rng, 36, 32, 80, (x, z) => z < -1 || (Math.abs(x) < 30 && z < 26)).map(([x, z]) => ({
    x,
    y: -0.06,
    z,
    rotY: rng() * Math.PI * 2,
    sx: 1,
    sy: 0.9 + rng() * 0.4,
    sz: 1,
  }));
  addAll(g, [makeInstanced(palmGeometry(), vertexColorMat(), palms, { cast: true })]);
}

function dressIbiza(deps: HubDressingDeps, g: THREE.Group): void {
  const rng = mulberry32(2626);
  // Terra calcária seca ao sul (mar ao norte da falésia em z≈-16)
  g.add(farGround(deps, getBeachSandTexture(26, 26), { minZ: -14.4, color: 0xd6c7a1 }));
  const cliffMat = flatMat(0xe7dcc8, 0.9, 0.02);
  for (const s of [-1, 1]) {
    const cliff = new THREE.Mesh(new THREE.BoxGeometry(110, 4.4, 4.5), cliffMat);
    cliff.position.set(s * 88, -3.2, -16.2);
    g.add(cliff);
  }

  // Casario branco cúbico em cascata (estilo Dalt Vila), subindo em direção ao sul
  const cubes: InstanceSpec[] = [];
  const doors: InstanceSpec[] = [];
  const whites = [0xffffff, 0xfafaf9, 0xf5f5f4, 0xfef3c7];
  for (let i = 0; i < 90; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (28 + rng() * 40);
    const z = -8 + rng() * 60;
    const terrace = Math.max(0, (z + 8) * 0.18);
    const w = 3 + rng() * 3;
    const h = 2.4 + rng() * 2.6;
    const d = 3 + rng() * 3;
    cubes.push({ x, y: terrace - 0.06, z, sx: w, sy: h, sz: d, color: whites[Math.floor(rng() * whites.length)] });
    if (rng() < 0.6) {
      doors.push({ x: x - side * (w / 2 + 0.04), y: terrace + 0.9, z, sx: 0.08, sy: 1.8, sz: 0.9, color: rng() < 0.5 ? 0x1d4ed8 : 0x0ea5e9 });
    }
    // pedestal de rocha sob casas no alto (evita "flutuar")
    if (terrace > 0.5) cubes.push({ x, y: -0.06, z, sx: w + 0.4, sy: terrace, sz: d + 0.4, color: 0xd6c7a1 });
  }
  addAll(g, [
    makeInstanced(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), flatMat(0xffffff, 0.85, 0.02), cubes, { cast: true, receive: true }),
    makeInstanced(new THREE.BoxGeometry(1, 1, 1), flatMat(0xffffff, 0.5, 0.1), doors),
  ]);

  // Catedral/fortaleza no alto do morro ao sul
  const fort = new BoxBatch(1, 1);
  fort.addBox(0, 6, 92, 34, 8, 12);
  fort.addBox(-12, 6, 92, 6, 14, 6);
  fort.addBox(8, 14, 92, 7, 12, 7);
  fort.addBox(8, 26, 92, 4, 4, 4);
  g.add(new THREE.Mesh(fort.toGeometry(), flatMat(0xe7d8bd, 0.9, 0.02)));
  addAll(g, [
    makeInstanced(new THREE.DodecahedronGeometry(1, 1), flatMat(0xffffff, 0.95, 0), [
      { x: 0, y: -6, z: 95, sx: 60, sy: 13, sz: 30, color: 0xa8a29e },
      { x: -70, y: -6, z: 120, sx: 50, sy: 22, sz: 30, color: 0x78716c },
      { x: 75, y: -6, z: 115, sx: 55, sy: 18, sz: 30, color: 0x78716c },
    ]),
  ]);

  // Pinheiros-mansos espalhados
  const pines = ringPoints(rng, 40, 30, 90, (x, z) => z < -12 || (Math.abs(x) < 28 && z < 20)).map(([x, z]) => ({
    x,
    y: -0.06,
    z,
    rotY: rng() * Math.PI * 2,
    sx: 0.9 + rng() * 0.4,
    sy: 0.9 + rng() * 0.4,
    sz: 0.9 + rng() * 0.4,
  }));
  addAll(g, [makeInstanced(umbrellaPineGeometry(), vertexColorMat(), pines, { cast: true })]);

  // Iates no mar ao pôr do sol + luzinhas quentes ao longo da falésia
  const yachts: InstanceSpec[] = [];
  for (let i = 0; i < 10; i++) {
    yachts.push({ x: -80 + rng() * 160, y: -3.3, z: -40 - rng() * 45, rotY: rng() * Math.PI, sx: 1.4, sy: 1.2, sz: 1.6 });
  }
  const bulbs: InstanceSpec[] = [];
  for (let x = -100; x <= 100; x += 3.2) {
    if (Math.abs(x) < 30) continue;
    bulbs.push({ x, y: 0.5 + Math.sin(x * 0.7) * 0.15, z: -14.2 });
  }
  addAll(g, [
    makeInstanced(boatGeometry(), vertexColorMat(0.4, 0.2), yachts),
    makeInstanced(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshBasicMaterial({ color: 0xfde68a }), bulbs),
  ]);
}

function dressCourchevel(deps: HubDressingDeps, g: THREE.Group): void {
  const rng = mulberry32(1850);
  g.add(farGround(deps, getSnowTexture(30, 30)));

  // Pinheiros nevados em anel (floresta alpina)
  const pines = ringPoints(rng, 140, 31, 100).map(([x, z]) => {
    const s = 0.9 + rng() * 0.9;
    return { x, y: -0.06, z, rotY: rng() * Math.PI * 2, sx: s, sy: s * (0.9 + rng() * 0.3), sz: s };
  });
  addAll(g, [makeInstanced(pineGeometry(true), vertexColorMat(), pines, { cast: true })]);

  // Cordilheira dos Alpes (picos nevados) no horizonte
  const peaks: InstanceSpec[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rng() * 0.2;
    const r = 125 + rng() * 35;
    const R = 26 + rng() * 22;
    peaks.push({ x: Math.cos(a) * r, y: -2, z: Math.sin(a) * r, rotY: rng() * Math.PI, sx: R, sy: 45 + rng() * 45, sz: R * (0.8 + rng() * 0.4) });
  }
  addAll(g, [makeInstanced(mountainGeometry(0x64748b, 0xf8fafc), vertexColorMat(0.9, 0.02), peaks)]);

  // Chalés distantes com janelas quentes acesas
  const chalets: InstanceSpec[] = [];
  const chaletRoofs: InstanceSpec[] = [];
  const windows: InstanceSpec[] = [];
  for (const [x, z] of ringPoints(rng, 18, 34, 62)) {
    const w = 5 + rng() * 2;
    const h = 3.2 + rng() * 1.2;
    const d = 4.5 + rng() * 1.5;
    const rotY = Math.atan2(-x, -z); // fachada para o centro
    chalets.push({ x, y: -0.06, z, rotY, sx: w, sy: h, sz: d });
    chaletRoofs.push({ x, y: h - 0.06, z, rotY, sx: w * 1.1, sy: 2.2, sz: d * 1.1 });
    const fx = x + Math.sin(rotY) * (d / 2 + 0.05);
    const fz = z + Math.cos(rotY) * (d / 2 + 0.05);
    windows.push({ x: fx, y: h * 0.55, z: fz, rotY, sx: w * 0.6, sy: 0.9, sz: 0.08 });
  }
  addAll(g, [
    makeInstanced(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), flatMat(0x7c4a24, 0.85, 0.02), chalets, { cast: true }),
    // Cone de 4 lados pré-girado 45° → base quadrada alinhada aos eixos antes da escala por instância
    makeInstanced(
      new THREE.ConeGeometry(0.72, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0),
      flatMat(0xf1f5f9, 0.8, 0.02),
      chaletRoofs,
      { cast: true }
    ),
    makeInstanced(new THREE.BoxGeometry(1, 1, 1), flatMat(0xfde68a, 0.4, 0, 0xf59e0b, 1.4), windows),
  ]);

  // Teleférico: pilones subindo para a montanha ao norte + cabo
  const pylons: InstanceSpec[] = [];
  let prev: [number, number, number] | null = null;
  for (let i = 0; i < 7; i++) {
    const z = -34 - i * 14;
    const y = i * 4.2;
    // Pilone vai do chão até o cabo (a encosta sobe mais devagar que o cabo)
    pylons.push({ x: 26, y: -0.06, z, sx: 0.5, sy: y + 9, sz: 0.5 });
    const top: [number, number, number] = [26, y + 8.9, z];
    if (prev) {
      const midZ = (prev[2] + top[2]) / 2;
      const midY = (prev[1] + top[1]) / 2;
      const len = Math.hypot(prev[2] - top[2], prev[1] - top[1]);
      const cable = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, len), flatMat(0x1e293b, 0.6, 0.6));
      cable.position.set(26, midY, midZ);
      cable.rotation.x = Math.atan2(top[1] - prev[1], prev[2] - top[2]);
      g.add(cable);
    }
    prev = top;
  }
  addAll(g, [makeInstanced(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), flatMat(0x334155, 0.5, 0.7), pylons, { cast: true })]);
  // Encosta sob o teleférico
  addAll(g, [
    makeInstanced(mountainGeometry(0xe2e8f0, 0xffffff), vertexColorMat(0.9, 0.02), [
      { x: 30, y: -2, z: -120, sx: 45, sy: 40, sz: 40 },
    ]),
  ]);
}

function dressSiliconValley(deps: HubDressingDeps, g: THREE.Group): void {
  const rng = mulberry32(3434);
  g.add(farGround(deps, getGrassTexture(30, 30, 'california')));

  // Campus de pavilhões de vidro baixos ao redor
  const pts = ringPoints(rng, 22, 40, 78);
  const campus = towerField(deps, rng, pts, ['sv', 'luxury'], 5, 13, 10, 18);
  for (const m of campus.meshes) {
    m.castShadow = true;
    g.add(m);
  }
  // Painéis solares nos telhados + estacionamento de elétricos ao lado
  const panels: InstanceSpec[] = [];
  const cars: InstanceSpec[] = [];
  const evColors = [0xf8fafc, 0x111827, 0xdc2626, 0x64748b, 0x1d4ed8];
  for (const t of campus.tops) {
    for (let i = -1; i <= 1; i++) {
      panels.push({ x: t.x + i * (t.w * 0.28), y: t.h + 0.6, z: t.z, sx: t.w * 0.22, sy: 0.08, sz: t.d * 0.7 });
    }
    if (rng() < 0.6) {
      for (let k = 0; k < 5; k++) {
        cars.push({
          x: t.x - t.w / 2 - 4 + (k % 2) * 0.1,
          y: -0.06,
          z: t.z - 6 + k * 3,
          rotY: Math.PI / 2,
          color: evColors[Math.floor(rng() * evColors.length)],
        });
      }
    }
  }
  addAll(g, [
    makeInstanced(new THREE.BoxGeometry(1, 1, 1).rotateX(-0.35), flatMat(0x1e3a8a, 0.25, 0.7, 0x1d4ed8, 0.15), panels),
  ]);
  for (const o of buildParkedCars(cars)) g.add(o);

  // Palmeiras e carvalhos californianos
  const palms = ringPoints(rng, 30, 35, 90).map(([x, z]) => ({ x, y: -0.06, z, rotY: rng() * 6.28, sx: 0.9, sy: 1.1 + rng() * 0.4, sz: 0.9 }));
  addAll(g, [makeInstanced(palmGeometry(), vertexColorMat(), palms, { cast: true })]);
  for (const o of buildInstancedCityTrees(ringPoints(rng, 36, 36, 95))) g.add(o);

  // Colinas douradas no horizonte
  const hills = ringPoints(rng, 12, 120, 150).map(([x, z]) => ({
    x,
    y: -7,
    z,
    sx: 36 + rng() * 20,
    sy: 14 + rng() * 10,
    sz: 30 + rng() * 14,
    color: rng() < 0.5 ? 0xca8a04 : 0xa16207,
  }));
  addAll(g, [makeInstanced(new THREE.DodecahedronGeometry(1, 1), flatMat(0xffffff, 0.95, 0), hills)]);
}

function dressRussia(deps: HubDressingDeps, g: THREE.Group): void {
  const rng = mulberry32(3838);
  g.add(farGround(deps, getSnowTexture(30, 30)));

  // Blocos soviéticos (panelka) com janelas acesas em anel externo
  const pts = ringPoints(rng, 26, 52, 92);
  const blocks = towerField(deps, rng, pts, ['obsidian', 'crimson'], 14, 32, 8, 16, 0xcbd5e1);
  for (const m of blocks.meshes) g.add(m);
  // Luzes vermelhas de aviação nos topos
  addAll(g, [
    makeInstanced(
      new THREE.OctahedronGeometry(0.35, 0),
      new THREE.MeshBasicMaterial({ color: 0xef4444 }),
      blocks.tops.map((t) => ({ x: t.x, y: t.h + 0.8, z: t.z }))
    ),
  ]);

  // Torre de TV (silhueta estilo Ostankino) ao fundo
  const tower = mergePainted([
    [new THREE.CylinderGeometry(1.2, 6, 60, 8).translate(0, 30, 0), 0xcbd5e1],
    [new THREE.CylinderGeometry(4.5, 4.5, 4, 10).translate(0, 62, 0), 0x94a3b8],
    [new THREE.CylinderGeometry(0.5, 1.0, 40, 6).translate(0, 84, 0), 0xe2e8f0],
  ]);
  const tv = new THREE.Mesh(tower, vertexColorMat(0.6, 0.3));
  tv.position.set(-70, 0, -130);
  g.add(tv);
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(1.2, 0), new THREE.MeshBasicMaterial({ color: 0xff2d2d }));
  beacon.position.set(-70, 105, -130);
  g.add(beacon);

  // Pinheiros nevados (taiga) entre a praça e os blocos
  const pines = ringPoints(rng, 90, 44, 100).map(([x, z]) => {
    const s = 0.9 + rng() * 0.8;
    return { x, y: -0.06, z, rotY: rng() * 6.28, sx: s, sy: s, sz: s };
  });
  addAll(g, [makeInstanced(pineGeometry(true), vertexColorMat(), pines, { cast: true })]);

  // Postes de luz quente na avenida que circunda a praça
  const lamps: Array<[number, number, number]> = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    lamps.push([Math.cos(a) * 46, Math.sin(a) * 46, -a + Math.PI]);
  }
  for (const o of buildInstancedStreetLamps(lamps, 0xfde68a)) g.add(o);
}

function dressChina(deps: HubDressingDeps, g: THREE.Group): void {
  const rng = mulberry32(4040);
  g.add(farGround(deps, getCobblestoneTexture('shenzhen', 30, 30), { color: 0x9ca3af }));

  // Floresta de torres neon (Nanshan/Futian) — densa e alta
  const pts = ringPoints(rng, 46, 38, 110);
  const city = towerField(deps, rng, pts, ['cyber', 'crimson', 'obsidian'], 24, 70, 8, 15);
  for (const m of city.meshes) g.add(m);

  // Supertall icônico (silhueta tipo Ping An) ao norte
  const st = new BoxBatch(6, 10);
  st.addBox(10, -0.06, -120, 16, 90, 16, { top: false });
  st.addBox(10, 89.94, -120, 11, 24, 11, { top: false });
  st.addBox(10, 113.94, -120, 6, 14, 6, { top: false });
  g.add(new THREE.Mesh(st.toGeometry(), deps.texMat(getGlassFacadeTexture('cyber', 1, 1), { roughness: 0.18, metalness: 0.6 })));
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 1.2, 22, 6), flatMat(0xe2e8f0, 0.3, 0.8, 0x22d3ee, 0.6));
  spire.position.set(10, 139, -120);
  g.add(spire);

  // Letreiros verticais e coroas de LED (cores por instância, sem iluminação = "neon")
  const neonColors = [0xf43f5e, 0x22d3ee, 0xfacc15, 0xa855f7, 0x34d399, 0xfb923c];
  const signs: InstanceSpec[] = [];
  for (const t of city.tops) {
    const toCenter = Math.atan2(-t.x, -t.z);
    const fx = t.x + Math.sin(toCenter) * (t.d / 2 + 0.2);
    const fz = t.z + Math.cos(toCenter) * (t.d / 2 + 0.2);
    signs.push({ x: fx, y: t.h * 0.45, z: fz, rotY: toCenter, sx: 0.9, sy: Math.min(t.h * 0.5, 16), sz: 0.2, color: neonColors[Math.floor(rng() * neonColors.length)] });
    signs.push({ x: t.x, y: t.h + 0.6, z: t.z, sx: t.w + 0.5, sy: 0.35, sz: t.d + 0.5, color: neonColors[Math.floor(rng() * neonColors.length)] });
  }
  addAll(g, [makeInstanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), signs)]);

  // Fios de lanternas vermelhas na borda da praça
  const lanterns: InstanceSpec[] = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    lanterns.push({ x: Math.cos(a) * 33, y: 3.4 + Math.sin(i * 1.3) * 0.2, z: Math.sin(a) * 33, sx: 0.45, sy: 0.6, sz: 0.45 });
  }
  addAll(g, [
    makeInstanced(new THREE.SphereGeometry(1, 8, 6), flatMat(0xdc2626, 0.5, 0.1, 0xef4444, 1.3), lanterns),
  ]);
}

/** Monta o cenário do hub. Retorna null para a cidade (tratada em CityDistricts). */
export function buildHubDressing(zone: ZoneId, deps: HubDressingDeps): THREE.Group | null {
  if (zone === 'city') return null;
  const g = new THREE.Group();
  g.name = `hub-dressing-${zone}`;
  switch (zone) {
    case 'trancoso':
      dressTrancoso(deps, g);
      break;
    case 'florianopolis':
      dressFlorianopolis(deps, g);
      break;
    case 'ibiza':
      dressIbiza(deps, g);
      break;
    case 'courchevel':
      dressCourchevel(deps, g);
      break;
    case 'silicon_valley':
      dressSiliconValley(deps, g);
      break;
    case 'russia':
      dressRussia(deps, g);
      break;
    case 'china':
      dressChina(deps, g);
      break;
  }
  return g;
}
