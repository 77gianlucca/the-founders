import * as THREE from 'three';
import { mergePainted, vertexColorMat } from './BuildKit';

/**
 * Personagens low-poly (jogador, NPCs, rivais, guarda-costas, DJs/dançarinos).
 *
 * Decisões:
 * - Cada parte ANIMADA (corpo, 2 pernas, 2 braços, cabeça) é UMA malha mesclada com cor por
 *   vértice (`mergePainted`) → ~6–8 draw calls por personagem (antes ~25 malhas soltas), e o
 *   mesmo ganho no passe de sombra.
 * - Só o que brilha (acento emissivo: gola/relógio do jogador, ponto do ponto-eletrônico) fica em
 *   malha separada com material emissivo próprio.
 * - Proporções: tronco em "V" (ombro mais largo que a cintura), pélvis, perna em coxa+canela,
 *   braço em braço+antebraço, cabeça mais estreita com queixo afinado, orelhas, nariz e sobrancelhas.
 *   Alturas dos pivôs (quadril ~0.8, ombro ~1.46, pescoço 1.58) e altura total (~2.1) foram
 *   mantidas: etiquetas 3D, câmera e animações (`animateRig`) continuam alinhadas.
 */

export interface CharacterRig {
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  head?: THREE.Object3D;
  ring?: THREE.Mesh;
}

export interface CharacterOptions {
  isPlayer?: boolean;
  isBodyguard?: boolean;
  sunglasses?: boolean;
  earpiece?: boolean;
  shirtColor?: number;
  tieColor?: number;
  pantsColor?: number;
  hairColor?: number;
}

const SKIN = 0xf1c39b;
const SKIN_SHADE = 0xd9a47c;

type Part = [THREE.BufferGeometry, number];

/** Caixa já posicionada (transformação "assada" na geometria, para poder mesclar). */
function box(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0, rx = 0, rz = 0): Part {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return [g, color];
}

/**
 * Bloco afunilado de seção retangular: largura `wTop` em cima e `wBottom` embaixo, profundidade
 * `dTop`/`dBottom`. Feito com cilindro de 4 lados girado 45° (faces alinhadas aos eixos).
 */
function taper(
  wTop: number,
  wBottom: number,
  h: number,
  dTop: number,
  dBottom: number,
  color: number,
  x = 0,
  y = 0,
  z = 0
): Part {
  const s2 = Math.SQRT1_2;
  const g = new THREE.CylinderGeometry(wTop * s2, wBottom * s2, h, 4, 1);
  g.rotateY(Math.PI / 4);
  // Profundidade diferente da largura: escala z por vértice (topo/base podem ter razões diferentes).
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const top = pos.getY(i) > 0;
    const wHalf = (top ? wTop : wBottom) / 2;
    const dHalf = (top ? dTop : dBottom) / 2;
    pos.setZ(i, (pos.getZ(i) / wHalf) * dHalf);
  }
  g.computeVertexNormals();
  g.translate(x, y, z);
  return [g, color];
}

/** Cabeça: caixa com a metade de baixo afinada (queixo), mais natural que um cubo. */
function headBlock(w: number, h: number, d: number, color: number, y: number): Part {
  const g = new THREE.BoxGeometry(w, h, d, 1, 2, 1);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < -h * 0.25) {
      pos.setX(i, pos.getX(i) * 0.82);
      pos.setZ(i, pos.getZ(i) * 0.9 + d * 0.03);
    }
  }
  g.computeVertexNormals();
  g.translate(0, y, 0);
  return [g, color];
}

function mergedMesh(parts: Part[], mat: THREE.Material, shadow = true): THREE.Mesh {
  const mesh = new THREE.Mesh(mergePainted(parts), mat);
  mesh.castShadow = shadow;
  mesh.receiveShadow = shadow;
  return mesh;
}

export function buildCharacterRig(coatColor: number, accentColor: number, opts: CharacterOptions = {}): CharacterRig {
  const isPlayer = Boolean(opts.isPlayer);
  const isGuard = Boolean(opts.isBodyguard);
  const group = new THREE.Group();

  const pants = opts.pantsColor ?? (isGuard ? 0x0b0f19 : 0x1e293b);
  const shirt = opts.shirtColor ?? (isGuard ? 0xf8fafc : isPlayer ? 0xf1f5f9 : 0xe2e8f0);
  const hair = opts.hairColor ?? (isGuard ? 0x090d16 : isPlayer ? 0x0f172a : 0x2b2d38);
  const shoe = isPlayer ? 0xf8fafc : 0x090d16;
  const beltColor = 0x090d16;

  // Um material de "tecido" por personagem (cor vem dos vértices). Guarda-costas: terno mais liso.
  const clothMat = vertexColorMat(isGuard ? 0.55 : 0.66, isGuard ? 0.14 : 0.06);
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: isPlayer ? 0.55 : 0.25,
    roughness: 0.35,
    metalness: 0.25,
    flatShading: true,
  });

  // ---------------- Pernas (pivô no quadril) ----------------
  const hipY = 0.8;
  const makeLeg = (x: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, hipY, 0);
    const parts: Part[] = [
      taper(0.22, 0.19, 0.42, 0.25, 0.21, pants, 0, -0.21, 0), // coxa
      taper(0.19, 0.16, 0.36, 0.21, 0.18, pants, 0, -0.6, 0.0), // canela
      box(0.2, 0.11, 0.33, shoe, 0, -0.74, 0.06), // sapato
      box(0.18, 0.06, 0.1, shoe, 0, -0.68, 0.17), // bico do sapato (dá forma de pé)
    ];
    if (isPlayer) parts.push(box(0.21, 0.03, 0.34, accentColor, 0, -0.78, 0.06)); // sola colorida
    pivot.add(mergedMesh(parts, clothMat));
    return pivot;
  };
  const leftLeg = makeLeg(-0.13);
  const rightLeg = makeLeg(0.13);

  // ---------------- Corpo (estático em relação ao grupo) ----------------
  const shoulderW = isGuard ? 0.78 : 0.7;
  const waistW = isGuard ? 0.6 : 0.52;
  const body: Part[] = [
    // pélvis
    taper(waistW, waistW - 0.04, 0.18, 0.3, 0.28, pants, 0, 0.86, 0),
    // tronco em V (cintura → ombros)
    taper(shoulderW, waistW, 0.62, 0.36, 0.3, coatColor, 0, 1.24, 0),
    // trapézio/ombros (suaviza a quina de cima)
    taper(shoulderW - 0.22, shoulderW, 0.08, 0.26, 0.36, coatColor, 0, 1.59, 0),
    // frente da camisa (V)
    taper(0.2, 0.08, 0.44, 0.04, 0.04, shirt, 0, 1.31, 0.165),
    // cinto + fivela
    box(waistW + 0.02, 0.07, 0.32, beltColor, 0, 0.95, 0),
    box(0.1, 0.07, 0.04, 0xfbbf24, 0, 0.95, 0.165),
    // pescoço
    taper(0.15, 0.17, 0.16, 0.15, 0.17, SKIN_SHADE, 0, 1.64, 0),
  ];
  if (isGuard || opts.tieColor !== undefined) {
    body.push(box(0.07, 0.4, 0.035, opts.tieColor ?? 0x090d16, 0, 1.3, 0.19));
    // lapelas do blazer
    for (const lx of [-0.12, 0.12]) {
      body.push(box(0.09, 0.36, 0.035, coatColor, lx, 1.36, 0.18, 0, lx > 0 ? -0.2 : 0.2));
    }
  }
  group.add(mergedMesh(body, clothMat));

  if (!isGuard && opts.tieColor === undefined) {
    // Gola com o acento (brilha de leve): marca visual de cada NPC/jogador.
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.08, 8), glowMat);
    collar.position.y = 1.6;
    group.add(collar);
  }

  // ---------------- Braços (pivô no ombro) ----------------
  const makeArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * (shoulderW * 0.5 + 0.08), 1.47, 0);
    const parts: Part[] = [
      box(0.19, 0.14, 0.22, coatColor, 0, -0.02, 0), // deltoide
      taper(0.18, 0.16, 0.36, 0.2, 0.18, coatColor, 0, -0.22, 0), // braço
      taper(0.16, 0.14, 0.3, 0.18, 0.16, coatColor, 0, -0.54, 0.01), // antebraço
      box(0.15, 0.06, 0.17, shirt, 0, -0.71, 0.01), // punho da camisa
      box(0.12, 0.15, 0.13, SKIN, 0, -0.81, 0.015), // mão
    ];
    pivot.add(mergedMesh(parts, clothMat));
    if (isPlayer && side === -1) {
      // Smartwatch do founder (brilha com o acento)
      const watch = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.05, 0.19), glowMat);
      watch.position.set(0, -0.665, 0.01);
      pivot.add(watch);
    }
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  group.add(leftLeg, rightLeg, leftArm, rightArm);

  // ---------------- Cabeça (pivô no pescoço) ----------------
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.58, 0);
  const hy = 0.31; // centro da cabeça
  const head: Part[] = [
    headBlock(0.36, 0.4, 0.38, SKIN, hy),
    box(0.05, 0.1, 0.08, SKIN_SHADE, -0.19, hy, -0.01), // orelhas
    box(0.05, 0.1, 0.08, SKIN_SHADE, 0.19, hy, -0.01),
    box(0.05, 0.08, 0.05, SKIN_SHADE, 0, hy - 0.03, 0.2), // nariz
    // cabelo: topo, nuca, laterais e topete
    box(0.39, 0.1, 0.41, hair, 0, hy + 0.21, -0.01),
    box(0.38, 0.24, 0.09, hair, 0, hy + 0.07, -0.17),
    box(0.04, 0.14, 0.3, hair, -0.185, hy + 0.12, -0.04),
    box(0.04, 0.14, 0.3, hair, 0.185, hy + 0.12, -0.04),
    box(0.32, 0.08, 0.16, hair, 0, hy + 0.26, 0.1, -0.2),
  ];
  if (opts.sunglasses || isGuard) {
    head.push(box(0.13, 0.08, 0.04, 0x05070d, -0.085, hy + 0.04, 0.195));
    head.push(box(0.13, 0.08, 0.04, 0x05070d, 0.085, hy + 0.04, 0.195));
    head.push(box(0.38, 0.022, 0.04, 0x94a3b8, 0, hy + 0.075, 0.195));
  } else {
    head.push(box(0.05, 0.05, 0.03, 0x0f172a, -0.08, hy + 0.03, 0.19)); // olhos
    head.push(box(0.05, 0.05, 0.03, 0x0f172a, 0.08, hy + 0.03, 0.19));
    head.push(box(0.09, 0.025, 0.03, hair, -0.08, hy + 0.085, 0.19)); // sobrancelhas
    head.push(box(0.09, 0.025, 0.03, hair, 0.08, hy + 0.085, 0.19));
  }
  if (opts.earpiece || isGuard) {
    // fio do ponto eletrônico (o ponto em si brilha, malha separada abaixo)
    head.push(box(0.018, 0.22, 0.018, 0x111827, 0.2, hy - 0.16, -0.03, 0, 0.22));
  }
  headGroup.add(mergedMesh(head, clothMat));

  if (opts.earpiece || isGuard) {
    const earDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 6, 6),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.8, roughness: 0.2 })
    );
    earDot.position.set(0.215, hy - 0.02, 0.02);
    headGroup.add(earDot);
  }
  group.add(headGroup);

  if (isGuard) group.scale.set(1.05, 1.06, 1.05);

  let ring: THREE.Mesh | undefined;
  if (isPlayer) {
    ring = new THREE.Mesh(
      new THREE.RingGeometry(0.58, 0.78, 16),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    group.add(ring);
  }

  return { group, leftLeg, rightLeg, leftArm, rightArm, head: headGroup, ring };
}
