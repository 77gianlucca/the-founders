import * as THREE from 'three';

/**
 * REDE DE DADOS DA SINGULARIDADE — Founders City
 *
 * Quando o Projeto Singularidade começa, a cidade ganha a mesma linguagem da interface no fim de
 * jogo: linhas de dados neon correndo sobre as ruas (pacotes fluindo) e "uplinks" verticais
 * subindo do chão para o céu. É o mundo 3D virando a rede que o founder lê e manipula.
 *
 * Custo: UMA LineSegments (1 draw call, ~250 segmentos), ShaderMaterial aditivo sem luz/sombra.
 * Invisível (zero custo de GPU) enquanto `intensity` = 0 ou fora da cidade.
 *
 * Layout (ver DEV_LOG "Layout da cidade"): anel interno ±28, anel externo ±48, avenidas em x=0 e
 * z=0 até ±56. Uplinks nos cantos dos anéis e em pontos do cinturão de lotes (|c| 34–43).
 */

const Y = 0.07; // logo acima do asfalto (evita z-fighting com as faixas em ~0.02–0.04)

function pushSeg(pos: number[], along: number[], kind: number[], a: THREE.Vector3, b: THREE.Vector3, start: number, k: number): number {
  pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
  const len = a.distanceTo(b);
  along.push(start, start + len);
  kind.push(k, k);
  return start + len;
}

/** Polilinha subdividida (segmentos de até `step` u) — dashes ficam uniformes. */
function pushPath(pos: number[], along: number[], kind: number[], pts: THREE.Vector3[], k: number, step = 6): void {
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const n = Math.max(1, Math.ceil(a.distanceTo(b) / step));
    for (let s = 0; s < n; s++) {
      const p0 = a.clone().lerp(b, s / n);
      const p1 = a.clone().lerp(b, (s + 1) / n);
      acc = pushSeg(pos, along, kind, p0, p1, acc, k);
    }
  }
}

function square(h: number): THREE.Vector3[] {
  return [
    new THREE.Vector3(-h, Y, -h),
    new THREE.Vector3(h, Y, -h),
    new THREE.Vector3(h, Y, h),
    new THREE.Vector3(-h, Y, h),
    new THREE.Vector3(-h, Y, -h),
  ];
}

export class DataGrid {
  readonly object: THREE.LineSegments;
  private readonly material: THREE.ShaderMaterial;

  constructor() {
    const pos: number[] = [];
    const along: number[] = [];
    const kind: number[] = []; // 0 = rua, 1 = uplink vertical

    pushPath(pos, along, kind, square(28), 0);
    pushPath(pos, along, kind, square(48), 0);
    pushPath(pos, along, kind, [new THREE.Vector3(0, Y, -56), new THREE.Vector3(0, Y, 56)], 0);
    pushPath(pos, along, kind, [new THREE.Vector3(-56, Y, 0), new THREE.Vector3(56, Y, 0)], 0);

    // Uplinks: cantos dos anéis + pontos do cinturão de lotes (seed fixa = mesmo layout sempre).
    const uplinks: Array<[number, number, number]> = [];
    for (const h of [28, 48]) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) uplinks.push([sx * h, sz * h, h === 28 ? 34 : 48]);
    }
    const belt = [
      [-38, -20], [-20, -38], [38, -22], [22, 38], [-38, 24], [40, 12], [-12, 40], [14, -40],
    ];
    for (const [x, z] of belt) uplinks.push([x, z, 26]);
    for (const [x, z, top] of uplinks) {
      pushPath(pos, along, kind, [new THREE.Vector3(x, Y, z), new THREE.Vector3(x, top, z)], 1, 4);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1));
    geo.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
        uColorA: { value: new THREE.Color(0x7c5cff) },
        uColorB: { value: new THREE.Color(0xff7ad9) },
      },
      vertexShader: /* glsl */ `
        attribute float aAlong;
        attribute float aKind;
        varying float vAlong;
        varying float vKind;
        void main() {
          vAlong = aAlong;
          vKind = aKind;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uIntensity;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying float vAlong;
        varying float vKind;
        void main() {
          // Pacotes: pulsos curtos correndo ao longo da linha (uplinks sobem mais rápido).
          float speed = mix(9.0, 16.0, vKind);
          float period = mix(14.0, 9.0, vKind);
          float ph = fract((vAlong - uTime * speed) / period);
          float packet = smoothstep(0.0, 0.06, ph) * (1.0 - smoothstep(0.06, 0.32, ph));
          vec3 col = mix(uColorA, uColorB, packet);
          float alpha = uIntensity * (0.22 + 0.78 * packet);
          gl_FragColor = vec4(col * (0.6 + 1.4 * packet), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      fog: false,
    });

    this.object = new THREE.LineSegments(geo, this.material);
    this.object.name = 'singularity-data-grid';
    this.object.frustumCulled = false; // cobre a cidade inteira; o bounding seria sempre visível
    this.object.renderOrder = 2;
    this.object.visible = false;
  }

  /**
   * @param ratio progresso da Singularidade 0..1 (0 = rede apagada). A rede "liga" com 35% de
   *              intensidade no primeiro % e cresce até 100% na convergência.
   */
  update(elapsed: number, ratio: number): void {
    const on = ratio > 0;
    if (this.object.visible !== on) this.object.visible = on;
    if (!on) return;
    this.material.uniforms.uTime.value = elapsed;
    this.material.uniforms.uIntensity.value = 0.35 + 0.65 * ratio;
  }

  hide(): void {
    this.object.visible = false;
  }
}
