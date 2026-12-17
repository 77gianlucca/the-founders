import * as THREE from 'three';
import { ZoneId } from '../game/types';

export interface SkyDomePreset {
  topColor: number;
  midColor: number;
  horizonColor: number;
  bottomColor: number;
  sunDir: [number, number, number];
  sunColor: number;
  sunGlow: number;
  starIntensity: number;
  cloudOpacity: number;
}

export interface SkyDomeHandle {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  uniforms: {
    uTopColor: { value: THREE.Color };
    uMidColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uBottomColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uSunGlow: { value: number };
    uStarIntensity: { value: number };
    uCloudOpacity: { value: number };
    uTime: { value: number };
  };
}

export const SKY_PRESETS: Record<ZoneId, SkyDomePreset> = {
  city: {
    topColor: 0x1d4ed8,
    midColor: 0x38bdf8,
    horizonColor: 0xbae6fd,
    bottomColor: 0x64748b,
    sunDir: [0.52, 0.54, -0.66],
    sunColor: 0xfff4cc,
    sunGlow: 1.0,
    starIntensity: 0.0,
    cloudOpacity: 0.24,
  },
  trancoso: {
    topColor: 0x0284c7,
    midColor: 0x22d3ee,
    horizonColor: 0xfef3c7,
    bottomColor: 0x0e7490,
    sunDir: [0.35, 0.56, -0.75],
    sunColor: 0xfff7d6,
    sunGlow: 1.25,
    starIntensity: 0.0,
    cloudOpacity: 0.26,
  },
  florianopolis: {
    topColor: 0x0369a1,
    midColor: 0x38bdf8,
    horizonColor: 0xdcfce7,
    bottomColor: 0x0891b2,
    sunDir: [-0.38, 0.58, -0.72],
    sunColor: 0xfffbeb,
    sunGlow: 1.15,
    starIntensity: 0.0,
    cloudOpacity: 0.22,
  },
  ibiza: {
    topColor: 0x1e1048,
    midColor: 0x9d174d,
    horizonColor: 0xfb923c,
    bottomColor: 0x4c1d95,
    sunDir: [-0.14, 0.16, -0.97],
    sunColor: 0xfde047,
    sunGlow: 1.75,
    starIntensity: 0.42,
    cloudOpacity: 0.3,
  },
  courchevel: {
    topColor: 0x1e40af,
    midColor: 0x7dd3fc,
    horizonColor: 0xe0f2fe,
    bottomColor: 0xcbd5e1,
    sunDir: [0.45, 0.48, -0.75],
    sunColor: 0xfffbeb,
    sunGlow: 1.05,
    starIntensity: 0.0,
    cloudOpacity: 0.18,
  },
  silicon_valley: {
    topColor: 0x0284c7,
    midColor: 0x7dd3fc,
    horizonColor: 0xfde68a,
    bottomColor: 0x86efac,
    sunDir: [0.58, 0.42, -0.7],
    sunColor: 0xffedd5,
    sunGlow: 1.2,
    starIntensity: 0.0,
    cloudOpacity: 0.16,
  },
  russia: {
    topColor: 0x070b1f,
    midColor: 0x1e294b,
    horizonColor: 0x7f1d3a,
    bottomColor: 0x0f172a,
    sunDir: [-0.4, 0.22, -0.89],
    sunColor: 0xfda4af,
    sunGlow: 0.95,
    starIntensity: 0.85,
    cloudOpacity: 0.2,
  },
  china: {
    topColor: 0x090418,
    midColor: 0x2e1045,
    horizonColor: 0xbe123c,
    bottomColor: 0x111827,
    sunDir: [0.22, 0.2, -0.95],
    sunColor: 0xfb7185,
    sunGlow: 1.1,
    starIntensity: 0.78,
    cloudOpacity: 0.16,
  },
};

export const SINGULARITY_SKY_PRESET: SkyDomePreset = {
  topColor: 0x09031c,
  midColor: 0x3b0764,
  horizonColor: 0x9333ea,
  bottomColor: 0x1e1b4b,
  sunDir: [0.85, 0.35, 0.0],
  sunColor: 0xfde047,
  sunGlow: 1.5,
  starIntensity: 0.95,
  cloudOpacity: 0.22,
};

// Deterministic PRNG for consistent crisp procedural patterns
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function adjustRgb(rgb: [number, number, number], delta: number): string {
  const r = Math.max(0, Math.min(255, Math.round(rgb[0] + delta)));
  const g = Math.max(0, Math.min(255, Math.round(rgb[1] + delta)));
  const b = Math.max(0, Math.min(255, Math.round(rgb[2] + delta)));
  return `rgb(${r},${g},${b})`;
}

// Persistent caches across zone transitions
const canvasCache = new Map<string, HTMLCanvasElement>();
const textureCache = new Map<string, THREE.CanvasTexture>();

function getOrBuildTexture(
  baseKey: string,
  repeatX: number,
  repeatY: number,
  drawFn: () => HTMLCanvasElement,
  isColor = true
): THREE.CanvasTexture {
  const texKey = `${baseKey}@${repeatX.toFixed(2)}x${repeatY.toFixed(2)}`;
  const cached = textureCache.get(texKey);
  if (cached) return cached;

  let canvas = canvasCache.get(baseKey);
  if (!canvas) {
    canvas = drawFn();
    canvasCache.set(baseKey, canvas);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  textureCache.set(texKey, tex);
  return tex;
}

// ==================== ASPHALT ROAD TEXTURE ====================

export function getAsphaltTexture(repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  return getOrBuildTexture('asphalt_v2', repeatX, repeatY, () => {
    const size = 512;
    const { canvas, ctx } = makeCanvas(size, size);
    const rng = mulberry32(101);

    ctx.fillStyle = '#202733';
    ctx.fillRect(0, 0, size, size);

    // Subtle longitudinal tire wear lanes
    const wearGrad = ctx.createLinearGradient(0, 0, size, 0);
    wearGrad.addColorStop(0, 'rgba(15,20,28,0.22)');
    wearGrad.addColorStop(0.24, 'rgba(65,78,96,0.12)');
    wearGrad.addColorStop(0.5, 'rgba(15,20,28,0.18)');
    wearGrad.addColorStop(0.76, 'rgba(65,78,96,0.12)');
    wearGrad.addColorStop(1, 'rgba(15,20,28,0.22)');
    ctx.fillStyle = wearGrad;
    ctx.fillRect(0, 0, size, size);

    // Rich mineral aggregate speckles
    for (let i = 0; i < 6500; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const w = 1 + rng() * 2.4;
      const h = 1 + rng() * 2.2;
      const v = rng();
      if (v > 0.72) {
        ctx.fillStyle = `rgba(148, 163, 184, ${0.06 + rng() * 0.1})`;
      } else if (v < 0.35) {
        ctx.fillStyle = `rgba(9, 13, 20, ${0.18 + rng() * 0.16})`;
      } else {
        ctx.fillStyle = `rgba(71, 85, 105, ${0.08 + rng() * 0.1})`;
      }
      ctx.fillRect(x, y, w, h);
    }

    // Subtle weathered tar micro-cracks
    ctx.strokeStyle = 'rgba(10, 14, 22, 0.38)';
    ctx.lineWidth = 1.4;
    for (let c = 0; c < 6; c++) {
      ctx.beginPath();
      let cx = rng() * size;
      let cy = rng() * size;
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 8; s++) {
        cx += (rng() - 0.5) * 32;
        cy += (rng() - 0.5) * 32;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }

    return canvas;
  });
}

// ==================== SIDEWALK CONCRETE TEXTURE ====================

export function getSidewalkTexture(repeatX = 2, repeatY = 2): THREE.CanvasTexture {
  return getOrBuildTexture('sidewalk_v2', repeatX, repeatY, () => {
    const size = 512;
    const { canvas, ctx } = makeCanvas(size, size);
    const rng = mulberry32(202);
    const tiles = 4;
    const step = size / tiles;

    for (let gx = 0; gx < tiles; gx++) {
      for (let gy = 0; gy < tiles; gy++) {
        const shade = 166 + Math.floor((rng() - 0.5) * 16);
        ctx.fillStyle = `rgb(${shade}, ${shade + 8}, ${shade + 18})`;
        ctx.fillRect(gx * step, gy * step, step, step);

        // Top-left crisp highlight bevel
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(gx * step + 2, gy * step + 2, step - 4, 3);
        ctx.fillRect(gx * step + 2, gy * step + 2, 3, step - 4);
      }
    }

    // Concrete grain
    for (let i = 0; i < 3200; i++) {
      const x = rng() * size;
      const y = rng() * size;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(51,65,85,0.09)';
      ctx.fillRect(x, y, 2, 2);
    }

    // Expansion joints
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.45)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= tiles; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    return canvas;
  });
}

// ==================== LUSH STYLIZED GRASS TEXTURE ====================

export type GrassVariant = 'city' | 'tropical' | 'california';

export function getGrassTexture(repeatX = 4, repeatY = 4, variant: GrassVariant = 'city'): THREE.CanvasTexture {
  return getOrBuildTexture(`grass_${variant}`, repeatX, repeatY, () => {
    const size = 512;
    const { canvas, ctx } = makeCanvas(size, size);
    const rng = mulberry32(hashString(variant) + 303);

    const palettes: Record<GrassVariant, { base: string; band: string; light: string; dark: string }> = {
      city: { base: '#2c7a48', band: '#328650', light: '#4ade80', dark: '#1e5834' },
      tropical: { base: '#2a8f46', band: '#34a353', light: '#86efac', dark: '#166534' },
      california: { base: '#4ea854', band: '#5cb860', light: '#a3e635', dark: '#2d7a38' },
    };
    const p = palettes[variant];

    ctx.fillStyle = p.base;
    ctx.fillRect(0, 0, size, size);

    // Subtle mowed lawn stripes
    ctx.fillStyle = p.band;
    for (let i = 0; i < size; i += 128) {
      ctx.fillRect(i, 0, 64, size);
    }

    // Organic grass blade tufts
    for (let i = 0; i < 4200; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const h = 4 + rng() * 8;
      ctx.fillStyle = rng() > 0.48 ? p.light : p.dark;
      ctx.globalAlpha = 0.16 + rng() * 0.2;
      ctx.fillRect(x, y, 2, h);
    }
    ctx.globalAlpha = 1;

    return canvas;
  });
}

// ==================== SKYSCRAPER GLASS FACADE TEXTURE ====================

export type GlassStyle = 'corporate' | 'obsidian' | 'cyber' | 'luxury' | 'sv' | 'crimson';

/** Liga cada textura de fachada à sua máscara emissiva (mesmo repeat), para o World3D achar automaticamente. */
const emissiveCompanions = new WeakMap<THREE.Texture, THREE.CanvasTexture>();

export function getEmissiveCompanion(tex: THREE.Texture): THREE.CanvasTexture | undefined {
  return emissiveCompanions.get(tex);
}

export function getGlassFacadeTexture(style: GlassStyle, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = getOrBuildTexture(`glass_${style}`, repeatX, repeatY, () => buildGlassCanvases(style).color);
  if (!emissiveCompanions.has(tex)) {
    emissiveCompanions.set(tex, getGlassEmissiveTexture(style, repeatX, repeatY));
  }
  return tex;
}

/**
 * Máscara emissiva da fachada: preta, com apenas as janelas "acesas" pintadas.
 * Usa exatamente o mesmo layout (mesma seed/sequência de RNG) da textura de cor, então
 * as janelas que brilham à noite são as mesmas que aparecem acesas de dia.
 * Usar como `emissiveMap` com o MESMO repeat da textura de cor.
 */
export function getGlassEmissiveTexture(style: GlassStyle, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  return getOrBuildTexture(`glass_${style}_emissive`, repeatX, repeatY, () => buildGlassCanvases(style).emissive);
}

function buildGlassCanvases(style: GlassStyle): { color: HTMLCanvasElement; emissive: HTMLCanvasElement } {
  const cachedColor = canvasCache.get(`glass_${style}`);
  const cachedEmissive = canvasCache.get(`glass_${style}_emissive`);
  if (cachedColor && cachedEmissive) return { color: cachedColor, emissive: cachedEmissive };
  {
    const size = 512;
    const { canvas, ctx } = makeCanvas(size, size);
    const emi = makeCanvas(size, size);
    emi.ctx.fillStyle = '#000000';
    emi.ctx.fillRect(0, 0, size, size);
    const rng = mulberry32(hashString(style) + 404);

    const configs: Record<
      GlassStyle,
      {
        frame: string;
        paneTop: string;
        paneBot: string;
        litColors: string[];
        litChance: number;
        cols: number;
        rows: number;
      }
    > = {
      corporate: {
        frame: '#0f1d32',
        paneTop: '#0e4f7a',
        paneBot: '#1d6fa3',
        litColors: ['#fef3c7', '#bae6fd', '#fde68a'],
        litChance: 0.34,
        cols: 6,
        rows: 8,
      },
      obsidian: {
        frame: '#070b14',
        paneTop: '#131d33',
        paneBot: '#1f2d4a',
        litColors: ['#fde68a', '#38bdf8', '#f8fafc'],
        litChance: 0.3,
        cols: 6,
        rows: 9,
      },
      cyber: {
        frame: '#080716',
        paneTop: '#161133',
        paneBot: '#24174d',
        litColors: ['#22d3ee', '#f43f5e', '#facc15', '#a855f7'],
        litChance: 0.42,
        cols: 6,
        rows: 10,
      },
      luxury: {
        frame: '#cbd5e1',
        paneTop: '#1b6d9e',
        paneBot: '#67c8eb',
        litColors: ['#fef9c3', '#e0f2fe', '#ffffff'],
        litChance: 0.26,
        cols: 4,
        rows: 4,
      },
      sv: {
        frame: '#dbeafe',
        paneTop: '#0369a1',
        paneBot: '#38bdf8',
        litColors: ['#fef3c7', '#e0f2fe', '#ffffff'],
        litChance: 0.3,
        cols: 5,
        rows: 6,
      },
      crimson: {
        frame: '#090910',
        paneTop: '#141724',
        paneBot: '#251a2e',
        litColors: ['#fb7185', '#fef3c7', '#38bdf8', '#ef4444'],
        litChance: 0.34,
        cols: 6,
        rows: 10,
      },
    };

    const cfg = configs[style];
    ctx.fillStyle = cfg.frame;
    ctx.fillRect(0, 0, size, size);

    const cellW = size / cfg.cols;
    const cellH = size / cfg.rows;
    const padX = style === 'luxury' ? 5 : 4;
    const padY = style === 'luxury' ? 6 : 5;

    for (let r = 0; r < cfg.rows; r++) {
      // Floor spandrel band
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(0, r * cellH, size, 3);

      for (let c = 0; c < cfg.cols; c++) {
        const px = c * cellW + padX;
        const py = r * cellH + padY;
        const pw = cellW - padX * 2;
        const ph = cellH - padY * 2;

        const isLit = rng() < cfg.litChance;
        if (isLit) {
          const col = cfg.litColors[Math.floor(rng() * cfg.litColors.length)];
          const g = ctx.createLinearGradient(px, py, px, py + ph);
          g.addColorStop(0, col);
          g.addColorStop(1, cfg.paneBot);
          ctx.fillStyle = g;
          const alpha = 0.72 + rng() * 0.25;
          ctx.globalAlpha = alpha;
          ctx.fillRect(px, py, pw, ph);
          ctx.globalAlpha = 1;
          // Emissivo: luz mais forte no topo da janela (luminária de teto), caindo para baixo.
          const eg = emi.ctx.createLinearGradient(px, py, px, py + ph);
          eg.addColorStop(0, col);
          eg.addColorStop(1, '#000000');
          emi.ctx.fillStyle = eg;
          emi.ctx.globalAlpha = alpha;
          emi.ctx.fillRect(px, py, pw, ph);
          emi.ctx.globalAlpha = 1;
        } else {
          const g = ctx.createLinearGradient(px, py, px, py + ph);
          g.addColorStop(0, cfg.paneTop);
          g.addColorStop(1, cfg.paneBot);
          ctx.fillStyle = g;
          ctx.fillRect(px, py, pw, ph);
        }

        // Subtle interior ceiling line / blind
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.fillRect(px, py, pw, ph * (0.14 + rng() * 0.18));
      }
    }

    // Crisp diagonal architectural sky sheen across glass panes
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const sheen = ctx.createLinearGradient(0, 0, size, size);
    sheen.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    sheen.addColorStop(0.28, 'rgba(255,255,255,0.16)');
    sheen.addColorStop(0.36, 'rgba(255,255,255,0.03)');
    sheen.addColorStop(0.68, 'rgba(186,230,253,0.14)');
    sheen.addColorStop(0.75, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, size, size);
    ctx.restore();

    canvasCache.set(`glass_${style}`, canvas);
    canvasCache.set(`glass_${style}_emissive`, emi.canvas);
    return { color: canvas, emissive: emi.canvas };
  }
}

// ==================== WOOD / CHALET / DECK TEXTURE ====================

export type WoodTone = 'chalet' | 'teak' | 'deck';

export function getWoodPlankTexture(tone: WoodTone = 'teak', repeatX = 2, repeatY = 2): THREE.CanvasTexture {
  return getOrBuildTexture(`wood_${tone}`, repeatX, repeatY, () => {
    const size = 512;
    const { canvas, ctx } = makeCanvas(size, size);
    const rng = mulberry32(hashString(tone) + 505);

    const bases: Record<WoodTone, [number, number, number]> = {
      chalet: [130, 74, 38],
      teak: [176, 122, 68],
      deck: [148, 102, 62],
    };
    const base = bases[tone];
    const planks = 8;
    const plankH = size / planks;

    for (let i = 0; i < planks; i++) {
      const y = i * plankH;
      const delta = (rng() - 0.5) * 24;
      ctx.fillStyle = adjustRgb(base, delta);
      ctx.fillRect(0, y, size, plankH);

      // Wood grain streaks
      for (let s = 0; s < 18; s++) {
        const sy = y + rng() * plankH;
        ctx.fillStyle = rng() > 0.5 ? 'rgba(255,235,205,0.09)' : 'rgba(40,20,8,0.14)';
        ctx.fillRect(0, sy, size, 1.2 + rng() * 2.2);
      }

      // Plank bevel shadow & top catchlight
      ctx.fillStyle = 'rgba(255,240,210,0.14)';
      ctx.fillRect(0, y + 2, size, 2);
      ctx.fillStyle = 'rgba(28,14,6,0.52)';
      ctx.fillRect(0, y + plankH - 3, size, 3);

      // Staggered vertical plank join + tiny nail heads
      const joinX = Math.floor(((i * 173 + 90) % (size - 80)) + 40);
      ctx.fillStyle = 'rgba(28,14,6,0.48)';
      ctx.fillRect(joinX, y, 3, plankH);
      ctx.fillStyle = 'rgba(30,20,14,0.65)';
      ctx.fillRect(joinX - 9, y + 12, 4, 4);
      ctx.fillRect(joinX - 9, y + plankH - 16, 4, 4);
      ctx.fillRect(joinX + 8, y + 12, 4, 4);
      ctx.fillRect(joinX + 8, y + plankH - 16, 4, 4);
    }

    return canvas;
  });
}

// ==================== COBBLESTONE / PLAZA TILE TEXTURE ====================

export type CobbleTone = 'colonial' | 'alpine' | 'travertine' | 'moscow' | 'shenzhen';

export function getCobblestoneTexture(tone: CobbleTone = 'colonial', repeatX = 4, repeatY = 4): THREE.CanvasTexture {
  return getOrBuildTexture(`cobble_${tone}`, repeatX, repeatY, () => {
    const size = 512;
    const { canvas, ctx } = makeCanvas(size, size);
    const rng = mulberry32(hashString(tone) + 606);

    const cfgMap: Record<
      CobbleTone,
      { grout: string; base: [number, number, number]; variance: number; rows: number; cols: number; frost?: boolean }
    > = {
      colonial: { grout: '#5c5346', base: [182, 168, 145], variance: 28, rows: 8, cols: 6 },
      alpine: { grout: '#64748b', base: [192, 204, 218], variance: 22, rows: 8, cols: 6, frost: true },
      travertine: { grout: '#b8a992', base: [232, 222, 204], variance: 18, rows: 6, cols: 4 },
      moscow: { grout: '#1e2433', base: [74, 82, 98], variance: 24, rows: 10, cols: 8, frost: true },
      shenzhen: { grout: '#0f172a', base: [34, 38, 62], variance: 16, rows: 6, cols: 6 },
    };

    const cfg = cfgMap[tone];
    ctx.fillStyle = cfg.grout;
    ctx.fillRect(0, 0, size, size);

    const rowH = size / cfg.rows;
    const colW = size / cfg.cols;

    for (let r = 0; r < cfg.rows; r++) {
      const offsetX = (r % 2) * (colW * 0.5);
      for (let c = -1; c <= cfg.cols; c++) {
        const x = c * colW + offsetX + 2.5;
        const y = r * rowH + 2.5;
        const w = colW - 5;
        const h = rowH - 5;
        const delta = (rng() - 0.5) * cfg.variance * 2;
        ctx.fillStyle = adjustRgb(cfg.base, delta);
        ctx.fillRect(x, y, w, h);

        // Top bevel light
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(x, y, w, 3);
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.fillRect(x, y + h - 3, w, 3);

        if (cfg.frost && rng() < 0.25) {
          ctx.fillStyle = 'rgba(241, 245, 249, 0.35)';
          ctx.fillRect(x + 3, y + 3, w * 0.55, h * 0.38);
        }
      }
    }

    if (tone === 'shenzhen') {
      // Subtle cyber amber-gold hairline inlay
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(4, 4, size - 8, size - 8);
    }

    return canvas;
  });
}

// ==================== GOLDEN BEACH SAND TEXTURE ====================

export function getBeachSandTexture(repeatX = 4, repeatY = 4): THREE.CanvasTexture {
  return getOrBuildTexture('beach_sand_v2', repeatX, repeatY, () => {
    const size = 512;
    const { canvas, ctx } = makeCanvas(size, size);
    const rng = mulberry32(707);

    ctx.fillStyle = '#ecd29b';
    ctx.fillRect(0, 0, size, size);

    // Gentle wind-sculpted ripples (seamless horizontally & vertically)
    for (let y = 0; y < size; y += 2) {
      const wave = Math.sin((y / size) * Math.PI * 16);
      ctx.fillStyle = wave > 0 ? `rgba(255, 248, 220, ${wave * 0.14})` : `rgba(180, 138, 76, ${-wave * 0.13})`;
      ctx.fillRect(0, y, size, 2);
    }

    // Fine warm sand & sunlit quartz sparkles
    for (let i = 0; i < 6000; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const v = rng();
      if (v > 0.92) {
        ctx.fillStyle = 'rgba(255, 253, 240, 0.55)';
      } else if (v > 0.45) {
        ctx.fillStyle = 'rgba(217, 178, 114, 0.24)';
      } else {
        ctx.fillStyle = 'rgba(161, 121, 66, 0.16)';
      }
      ctx.fillRect(x, y, 2, 2);
    }

    return canvas;
  });
}

// ==================== ANIMATED TURQUOISE / SUNSET WATER TEXTURE ====================

export type WaterPalette = 'turquoise' | 'sunset' | 'pool';

export function getWaterTexture(palette: WaterPalette = 'turquoise', repeatX = 6, repeatY = 6): THREE.CanvasTexture {
  return getOrBuildTexture(`water_${palette}`, repeatX, repeatY, () => {
    const size = 512;
    const { canvas, ctx } = makeCanvas(size, size);
    const rng = mulberry32(hashString(palette) + 808);

    const colors: Record<WaterPalette, { bg: string; mid: string; caustic: string; highlight: string }> = {
      turquoise: {
        bg: '#0891b2',
        mid: '#06b6d4',
        caustic: 'rgba(165, 243, 252, 0.42)',
        highlight: 'rgba(255, 255, 255, 0.55)',
      },
      sunset: {
        bg: '#1e2959',
        mid: '#5b2166',
        caustic: 'rgba(251, 146, 60, 0.4)',
        highlight: 'rgba(254, 240, 138, 0.55)',
      },
      pool: {
        bg: '#06b6d4',
        mid: '#22d3ee',
        caustic: 'rgba(207, 250, 254, 0.55)',
        highlight: 'rgba(255, 255, 255, 0.72)',
      },
    };
    const c = colors[palette];

    ctx.fillStyle = c.bg;
    ctx.fillRect(0, 0, size, size);

    // Soft rolling wave patches (wrapped at edges for seamless tiling)
    for (let i = 0; i < 42; i++) {
      const cx = rng() * size;
      const cy = rng() * size;
      const rx = 38 + rng() * 68;
      const ry = 18 + rng() * 34;
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          ctx.fillStyle = c.mid;
          ctx.globalAlpha = 0.16;
          ctx.beginPath();
          ctx.ellipse(cx + ox, cy + oy, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Stylized caustic rings (wrapped seamlessly)
    ctx.globalAlpha = 1;
    ctx.lineWidth = 3.5;
    for (let i = 0; i < 55; i++) {
      const cx = rng() * size;
      const cy = rng() * size;
      const rad = 18 + rng() * 44;
      ctx.strokeStyle = c.caustic;
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          ctx.beginPath();
          ctx.ellipse(cx + ox, cy + oy, rad * 1.35, rad * 0.78, 0.15, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    // Crisp horizontal wave-crest foam glints
    ctx.strokeStyle = c.highlight;
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 48; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const len = 16 + rng() * 44;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + len * 0.5, y - 4, x + len, y);
      ctx.stroke();
    }

    return canvas;
  });
}

// ==================== STUCCO / PLASTER WALL TEXTURE ====================

export function getStuccoWallTexture(hexColor: string, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  return getOrBuildTexture(`stucco_${hexColor}`, repeatX, repeatY, () => {
    const size = 256;
    const { canvas, ctx } = makeCanvas(size, size);
    const rng = mulberry32(hashString(hexColor) + 909);
    const rgb = hexToRgb(hexColor);

    ctx.fillStyle = hexColor;
    ctx.fillRect(0, 0, size, size);

    // Subtle artisanal plaster trowel texture
    for (let i = 0; i < 1600; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const w = 3 + rng() * 10;
      const h = 2 + rng() * 6;
      const d = (rng() - 0.5) * 18;
      ctx.fillStyle = adjustRgb(rgb, d);
      ctx.globalAlpha = 0.25;
      ctx.fillRect(x, y, w, h);
    }
    ctx.globalAlpha = 1;

    // Subtle sun-warmed gradient from bottom weathering to sunlit top
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, 'rgba(255,255,255,0.09)');
    grad.addColorStop(0.8, 'rgba(0,0,0,0.0)');
    grad.addColorStop(1, 'rgba(30,20,10,0.16)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    return canvas;
  });
}

// ==================== SPARKLING SNOW TEXTURE ====================

export function getSnowTexture(repeatX = 4, repeatY = 4): THREE.CanvasTexture {
  return getOrBuildTexture('snow_v2', repeatX, repeatY, () => {
    const size = 512;
    const { canvas, ctx } = makeCanvas(size, size);
    const rng = mulberry32(1010);

    ctx.fillStyle = '#edf4fb';
    ctx.fillRect(0, 0, size, size);

    // Soft icy blue-white snow drifts
    for (let i = 0; i < 28; i++) {
      const cx = rng() * size;
      const cy = rng() * size;
      const rx = 50 + rng() * 95;
      const ry = 20 + rng() * 45;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.45)' : 'rgba(186,214,242,0.28)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp frost glints
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = rng() > 0.3 ? 'rgba(255,255,255,0.72)' : 'rgba(148,184,224,0.28)';
      ctx.fillRect(rng() * size, rng() * size, 2, 2);
    }

    return canvas;
  });
}

// ==================== BRICK & ROOF TILE & FLOOR TEXTURES ====================

export function getBrickTexture(tone: 'loft' | 'kremlin' = 'loft', repeatX = 2, repeatY = 2): THREE.CanvasTexture {
  return getOrBuildTexture(`brick_${tone}`, repeatX, repeatY, () => {
    const size = 256;
    const { canvas, ctx } = makeCanvas(size, size);
    const rng = mulberry32(hashString(tone) + 1111);

    const base: [number, number, number] = tone === 'kremlin' ? [146, 36, 40] : [156, 62, 34];
    ctx.fillStyle = tone === 'kremlin' ? '#d6ccc2' : '#473d38';
    ctx.fillRect(0, 0, size, size);

    const rows = 12;
    const cols = 6;
    const rh = size / rows;
    const cw = size / cols;

    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        ctx.fillStyle = adjustRgb(base, (rng() - 0.5) * 32);
        ctx.fillRect(c * cw + off + 1.5, r * rh + 1.5, cw - 3, rh - 3);
      }
    }

    return canvas;
  });
}

export function getRoofTileTexture(hexColor = '#c2410c', repeatX = 2, repeatY = 2): THREE.CanvasTexture {
  return getOrBuildTexture(`rooftile_${hexColor}`, repeatX, repeatY, () => {
    const size = 256;
    const { canvas, ctx } = makeCanvas(size, size);
    const rng = mulberry32(hashString(hexColor) + 1212);
    const rgb = hexToRgb(hexColor);

    ctx.fillStyle = adjustRgb(rgb, -28);
    ctx.fillRect(0, 0, size, size);

    const rows = 8;
    const cols = 8;
    const rh = size / rows;
    const cw = size / cols;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = adjustRgb(rgb, (rng() - 0.5) * 26);
        ctx.beginPath();
        ctx.roundRect(c * cw + 1, r * rh + 1, cw - 2, rh - 2, 6);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(c * cw + 3, r * rh + 2, cw - 6, 3);
      }
    }

    return canvas;
  });
}

export function getShowroomFloorTexture(repeatX = 3, repeatY = 2): THREE.CanvasTexture {
  return getOrBuildTexture('showroom_floor', repeatX, repeatY, () => {
    const size = 512;
    const { canvas, ctx } = makeCanvas(size, size);
    const tiles = 4;
    const step = size / tiles;
    for (let x = 0; x < tiles; x++) {
      for (let y = 0; y < tiles; y++) {
        const dark = (x + y) % 2 === 0;
        ctx.fillStyle = dark ? '#1e293b' : '#f1f5f9';
        ctx.fillRect(x * step, y * step, step, step);
        ctx.strokeStyle = 'rgba(148,163,184,0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x * step + 1, y * step + 1, step - 2, step - 2);
      }
    }
    return canvas;
  });
}

export function getDanceFloorTexture(repeatX = 2, repeatY = 2): THREE.CanvasTexture {
  return getOrBuildTexture('dance_floor', repeatX, repeatY, () => {
    const size = 512;
    const { canvas, ctx } = makeCanvas(size, size);
    ctx.fillStyle = '#090d1a';
    ctx.fillRect(0, 0, size, size);

    const cells = 8;
    const step = size / cells;
    const glows = ['#e879f9', '#22d3ee', '#fbbf24', '#a855f7'];
    for (let x = 0; x < cells; x++) {
      for (let y = 0; y < cells; y++) {
        const col = glows[(x + y * 2) % glows.length];
        ctx.fillStyle = '#111827';
        ctx.fillRect(x * step + 4, y * step + 4, step - 8, step - 8);
        ctx.strokeStyle = col;
        ctx.lineWidth = 3;
        ctx.strokeRect(x * step + 5, y * step + 5, step - 10, step - 10);
      }
    }
    return canvas;
  });
}

// ==================== GLOWING GRADIENT SKY DOME SHADER ====================

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uBottomColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunGlow;
  uniform float uStarIntensity;
  uniform float uCloudOpacity;
  uniform float uTime;

  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = dir.y;

    // 3-stop smooth atmospheric gradient
    vec3 col;
    if (y >= 0.0) {
      float tLow = smoothstep(0.0, 0.28, y);
      float tHigh = smoothstep(0.22, 0.88, y);
      col = mix(uHorizonColor, uMidColor, tLow);
      col = mix(col, uTopColor, tHigh);
    } else {
      float tDown = smoothstep(0.0, -0.35, y);
      col = mix(uHorizonColor, uBottomColor, tDown);
    }

    // Subtle glowing horizon mist band
    float horizonGlow = exp(-abs(y) * 9.0);
    col += uHorizonColor * horizonGlow * 0.14;

    // Sun / moon disc + rich atmospheric scattering halo
    vec3 sDir = normalize(uSunDir);
    float sunDot = max(dot(dir, sDir), 0.0);
    float halo = pow(sunDot, 10.0) * 0.42 * uSunGlow;
    float tightHalo = pow(sunDot, 96.0) * 0.85 * uSunGlow;
    float sunDisc = smoothstep(0.9965, 0.9988, sunDot) * 1.4;
    col += uSunColor * (halo + tightHalo + sunDisc);

    // Stylized drifting high-altitude clouds
    if (y > 0.04 && uCloudOpacity > 0.01) {
      vec2 uv = dir.xz / (y + 0.18) * 1.15;
      float c1 = sin(uv.x * 1.9 + uTime * 0.03) * cos(uv.y * 1.6 - uTime * 0.02);
      float c2 = sin(uv.x * 4.1 - uv.y * 2.7 + uTime * 0.045);
      float cloud = smoothstep(0.22, 0.78, c1 * 0.55 + c2 * 0.45 + 0.25);
      float fade = smoothstep(0.04, 0.26, y) * smoothstep(0.85, 0.35, y);
      vec3 cloudCol = mix(uHorizonColor, uSunColor, 0.45 + halo * 0.5);
      col = mix(col, cloudCol, cloud * fade * uCloudOpacity);
    }

    // Twinkling stars in twilight/night/singularity skies
    if (y > 0.05 && uStarIntensity > 0.01) {
      vec2 starGrid = floor((dir.xz / (y + 0.25)) * 75.0);
      float h = hash21(starGrid);
      if (h > 0.986) {
        float twinkle = 0.55 + 0.45 * sin(uTime * (2.2 + h * 4.0) + h * 62.0);
        float starMask = smoothstep(0.06, 0.32, y);
        col += vec3(0.92, 0.96, 1.0) * twinkle * starMask * uStarIntensity * 1.1;
      }
    }

    gl_FragColor = vec4(col, 1.0);
    // As cores dos uniforms chegam em espaço linear (ColorManagement). Sem estes includes o céu
    // era escrito "cru" no framebuffer sRGB e ficava mais escuro que a névoa (que passa por
    // tone mapping + conversão), criando uma emenda visível no horizonte.
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSkyDome(preset: SkyDomePreset): SkyDomeHandle {
  const uniforms = {
    uTopColor: { value: new THREE.Color(preset.topColor) },
    uMidColor: { value: new THREE.Color(preset.midColor) },
    uHorizonColor: { value: new THREE.Color(preset.horizonColor) },
    uBottomColor: { value: new THREE.Color(preset.bottomColor) },
    uSunDir: { value: new THREE.Vector3(preset.sunDir[0], preset.sunDir[1], preset.sunDir[2]).normalize() },
    uSunColor: { value: new THREE.Color(preset.sunColor) },
    uSunGlow: { value: preset.sunGlow },
    uStarIntensity: { value: preset.starIntensity },
    uCloudOpacity: { value: preset.cloudOpacity },
    uTime: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(185, 32, 20), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;

  return { mesh, material, uniforms };
}

export function applySkyPreset(handle: SkyDomeHandle, preset: SkyDomePreset): void {
  handle.uniforms.uTopColor.value.setHex(preset.topColor);
  handle.uniforms.uMidColor.value.setHex(preset.midColor);
  handle.uniforms.uHorizonColor.value.setHex(preset.horizonColor);
  handle.uniforms.uBottomColor.value.setHex(preset.bottomColor);
  handle.uniforms.uSunDir.value.set(preset.sunDir[0], preset.sunDir[1], preset.sunDir[2]).normalize();
  handle.uniforms.uSunColor.value.setHex(preset.sunColor);
  handle.uniforms.uSunGlow.value = preset.sunGlow;
  handle.uniforms.uStarIntensity.value = preset.starIntensity;
  handle.uniforms.uCloudOpacity.value = preset.cloudOpacity;
}
