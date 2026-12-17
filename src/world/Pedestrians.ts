import * as THREE from 'three';
import { mulberry32 } from './BuildKit';

/**
 * Pedestres ambientes (só decoração — sem colisão, sem gameplay).
 *
 * Desempenho: todos os pedestres compartilham 5 InstancedMesh (pernas, tronco, braços, cabeça,
 * cabelo) ⇒ 5 draw calls (+3 no shadow pass: só pernas/tronco/braços projetam sombra), qualquer
 * que seja a quantidade. A animação (passada, balanço dos braços, leve "bob") é feita reescrevendo
 * as matrizes de instância a cada frame — O(N) barato para algumas dezenas de pedestres.
 *
 * Proporções seguem o rig do jogador (quadril em 0.76, tronco em ~1.13, cabeça em ~1.7) para não
 * parecerem de outra escala ao lado do personagem.
 *
 * Rotas: polilinhas em XZ. Cada pedestre anda de um lado para o outro (ping-pong) com um desvio
 * lateral fixo, para não andarem em fila indiana. Jogador/carro no caminho ⇒ pausa e meia-volta.
 */

export type PedPath = Array<[number, number]>;

interface Ped {
  path: number; // índice da rota
  s: number; // distância percorrida ao longo da rota
  dir: 1 | -1;
  speed: number;
  lateral: number;
  phase: number;
  yaw: number;
  waitTimer: number;
}

interface PathData {
  pts: PedPath;
  cum: number[]; // comprimento acumulado até cada vértice
  length: number;
}

const HIP_Y = 0.76;
const SHOULDER_Y = 1.42;

const SHIRT_COLORS = [0xf1f5f9, 0x1e3a8a, 0x0f766e, 0xbe123c, 0xf59e0b, 0x334155, 0x7c3aed, 0x0ea5e9, 0x65a30d, 0xe11d48];
const PANTS_COLORS = [0x1e293b, 0x0f172a, 0x374151, 0x1e3a5f, 0x57534e, 0xd6d3d1];
const SKIN_COLORS = [0xf4c7a1, 0xe0a97a, 0xc68642, 0x8d5524, 0xf1d3b8, 0x6b4226];
const HAIR_COLORS = [0x0f0f0f, 0x2b1d14, 0x5b3a1e, 0xa16207, 0x9ca3af, 0x1c1917];

function preparePath(pts: PedPath): PathData {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0];
    const dz = pts[i][1] - pts[i - 1][1];
    cum.push(cum[i - 1] + Math.hypot(dx, dz));
  }
  return { pts, cum, length: cum[cum.length - 1] };
}

function lerpAngle(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export class PedestrianCrowd {
  readonly group = new THREE.Group();

  private paths: PathData[];
  private peds: Ped[] = [];
  private legs: THREE.InstancedMesh;
  private torsos: THREE.InstancedMesh;
  private arms: THREE.InstancedMesh;
  private heads: THREE.InstancedMesh;
  private hair: THREE.InstancedMesh;

  // Temporários reutilizados (zero alocação por frame).
  private base = new THREE.Matrix4();
  private part = new THREE.Matrix4();
  private tmp = new THREE.Matrix4();
  private quat = new THREE.Quaternion();
  private pos = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  private up = new THREE.Vector3(0, 1, 0);
  private sample = { x: 0, z: 0, dx: 0, dz: 1 };

  constructor(paths: PedPath[], perPath: number, seed: number) {
    this.paths = paths.map(preparePath).filter((p) => p.length > 0.5);
    const rand = mulberry32(seed);

    this.paths.forEach((p, pi) => {
      for (let k = 0; k < perPath; k++) {
        this.peds.push({
          path: pi,
          s: ((k + rand() * 0.6) / perPath) * p.length,
          dir: rand() < 0.5 ? 1 : -1,
          speed: 1.05 + rand() * 0.55,
          lateral: (rand() - 0.5) * 0.6,
          phase: rand() * Math.PI * 2,
          yaw: 0,
          waitTimer: 0,
        });
      }
    });

    const n = this.peds.length;
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.02, flatShading: true });

    // Geometrias com o pivô na origem (quadril/ombro) para a rotação da passada ficar natural.
    const legGeo = new THREE.BoxGeometry(0.21, 0.74, 0.23).translate(0, -0.37, 0);
    const torsoGeo = new THREE.BoxGeometry(0.58, 0.74, 0.32);
    const armGeo = new THREE.BoxGeometry(0.16, 0.6, 0.18).translate(0, -0.29, 0);
    const headGeo = new THREE.BoxGeometry(0.34, 0.36, 0.34);
    const hairGeo = new THREE.BoxGeometry(0.37, 0.12, 0.37);

    this.legs = new THREE.InstancedMesh(legGeo, mat, n * 2);
    this.torsos = new THREE.InstancedMesh(torsoGeo, mat.clone(), n);
    this.arms = new THREE.InstancedMesh(armGeo, mat.clone(), n * 2);
    this.heads = new THREE.InstancedMesh(headGeo, mat.clone(), n);
    this.hair = new THREE.InstancedMesh(hairGeo, mat.clone(), n);

    const c = new THREE.Color();
    const pick = (arr: number[]) => arr[Math.floor(rand() * arr.length)];
    for (let i = 0; i < n; i++) {
      const shirt = pick(SHIRT_COLORS);
      const pants = pick(PANTS_COLORS);
      this.torsos.setColorAt(i, c.setHex(shirt));
      this.arms.setColorAt(i * 2, c.setHex(shirt));
      this.arms.setColorAt(i * 2 + 1, c.setHex(shirt));
      this.legs.setColorAt(i * 2, c.setHex(pants));
      this.legs.setColorAt(i * 2 + 1, c.setHex(pants));
      this.heads.setColorAt(i, c.setHex(pick(SKIN_COLORS)));
      this.hair.setColorAt(i, c.setHex(pick(HAIR_COLORS)));
    }

    for (const m of [this.legs, this.torsos, this.arms, this.heads, this.hair]) {
      // As instâncias se movem: a esfera de culling calculada uma vez ficaria errada.
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.receiveShadow = true;
      this.group.add(m);
    }
    this.legs.castShadow = true;
    this.torsos.castShadow = true;
    this.arms.castShadow = true;

    // Pose inicial (antes do primeiro update).
    for (const p of this.peds) {
      this.samplePath(this.paths[p.path], p.s, p.lateral);
      p.yaw = Math.atan2(this.sample.dx * p.dir, this.sample.dz * p.dir);
    }
    this.update(0, 0, []);
  }

  /** Posição + direção na rota (com desvio lateral perpendicular ao segmento). */
  private samplePath(path: PathData, s: number, lateral: number): void {
    const { pts, cum } = path;
    let i = 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    const a = pts[i - 1];
    const b = pts[i];
    const segLen = Math.max(1e-4, cum[i] - cum[i - 1]);
    const t = THREE.MathUtils.clamp((s - cum[i - 1]) / segLen, 0, 1);
    const dx = (b[0] - a[0]) / segLen;
    const dz = (b[1] - a[1]) / segLen;
    // Perpendicular (dz, -dx).
    this.sample.x = a[0] + (b[0] - a[0]) * t + dz * lateral;
    this.sample.z = a[1] + (b[1] - a[1]) * t - dx * lateral;
    this.sample.dx = dx;
    this.sample.dz = dz;
  }

  /**
   * @param avoid obstáculos móveis (jogador r≈1.25, carro r≈2.6). Se o próximo passo entra num
   *              deles, o pedestre para um instante e dá meia-volta (nunca fica travado parado
   *              para sempre na frente de um carro estacionado na calçada).
   */
  update(dt: number, elapsed: number, avoid: Array<{ x: number; z: number; r: number }>): void {
    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i];
      const path = this.paths[p.path];

      // Testa um ponto ~0.5 u à frente na direção de marcha.
      const probeS = THREE.MathUtils.clamp(p.s + p.dir * 0.5, 0, path.length);
      this.samplePath(path, probeS, p.lateral);
      let blocked = false;
      for (const a of avoid) {
        const ax = a.x - this.sample.x;
        const az = a.z - this.sample.z;
        if (ax * ax + az * az < a.r * a.r) {
          blocked = true;
          break;
        }
      }
      this.samplePath(path, p.s, p.lateral);

      let moving = false;
      if (p.waitTimer > 0) {
        p.waitTimer -= dt;
      } else if (blocked) {
        p.dir = p.dir === 1 ? -1 : 1;
        p.waitTimer = 0.7;
      } else {
        moving = true;
        p.s += p.speed * p.dir * dt;
        if (p.s >= path.length) {
          p.s = path.length;
          p.dir = -1;
          p.waitTimer = 0.6 + ((i * 0.37) % 1.2); // pausa curta antes de voltar
        } else if (p.s <= 0) {
          p.s = 0;
          p.dir = 1;
          p.waitTimer = 0.6 + ((i * 0.53) % 1.2);
        }
        this.samplePath(path, p.s, p.lateral);
      }

      const targetYaw = Math.atan2(this.sample.dx * p.dir, this.sample.dz * p.dir);
      p.yaw = lerpAngle(p.yaw, targetYaw, Math.min(1, dt * 7));

      // Passada: frequência proporcional à velocidade; parado = pose neutra com respiração.
      if (moving) p.phase += dt * p.speed * 5.2;
      const swing = moving ? Math.sin(p.phase) * 0.55 : 0;
      const bob = moving ? Math.abs(Math.cos(p.phase)) * 0.05 : Math.sin(elapsed * 1.6 + i) * 0.008;

      this.pos.set(this.sample.x, bob, this.sample.z);
      this.quat.setFromAxisAngle(this.up, p.yaw);
      this.base.compose(this.pos, this.quat, this.one);

      // Pernas (pivô no quadril)
      this.setPart(this.legs, i * 2, -0.14, HIP_Y, 0, swing);
      this.setPart(this.legs, i * 2 + 1, 0.14, HIP_Y, 0, -swing);
      // Tronco
      this.setPart(this.torsos, i, 0, 1.13, 0, 0);
      // Braços (pivô no ombro, opostos às pernas)
      this.setPart(this.arms, i * 2, -0.38, SHOULDER_Y, 0, -swing * 0.8);
      this.setPart(this.arms, i * 2 + 1, 0.38, SHOULDER_Y, 0, swing * 0.8);
      // Cabeça + cabelo
      this.setPart(this.heads, i, 0, 1.7, 0, 0);
      this.setPart(this.hair, i, 0, 1.92, -0.01, 0);
    }

    this.legs.instanceMatrix.needsUpdate = true;
    this.torsos.instanceMatrix.needsUpdate = true;
    this.arms.instanceMatrix.needsUpdate = true;
    this.heads.instanceMatrix.needsUpdate = true;
    this.hair.instanceMatrix.needsUpdate = true;
  }

  private setPart(mesh: THREE.InstancedMesh, index: number, x: number, y: number, z: number, rotX: number): void {
    this.part.makeTranslation(x, y, z);
    if (rotX !== 0) this.part.multiply(this.tmp.makeRotationX(rotX));
    this.tmp.multiplyMatrices(this.base, this.part);
    mesh.setMatrixAt(index, this.tmp);
  }
}

/**
 * Rotas da Founders City: calçadas internas dos 4 quarteirões centrais, em "L" ao longo das
 * avenidas (|c| = 6.1 ± 0.3 de desvio lateral, de 6.1 a 22). Ficam longe dos colisores dos
 * landmarks (cantos externos dos quarteirões, |c| ≥ 16.8), a ≥0.6 u dos postes (|c| = 5.2) e
 * ≥0.8 u das árvores (7.2, 7.2).
 */
export function cityPedestrianPaths(): PedPath[] {
  const paths: PedPath[] = [];
  const W = 6.1;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      paths.push([
        [sx * W, sz * 22],
        [sx * W, sz * W],
        [sx * 22, sz * W],
      ]);
    }
  }
  return paths;
}
