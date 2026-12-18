import { LandmarkId, WorldLandmark, ZoneId } from '../game/types';

export interface MinimapTelemetry {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  inCar: boolean;
  carX: number | null;
  carZ: number | null;
  worldRadius: number;
}

export interface MinimapNPC {
  x: number;
  z: number;
  color: string;
}

/** Corte dos cantos do radar (px), igual ao --hx-cut dos painéis. */
const CHAMFER = 10;

const LANDMARK_DEFAULT_COLORS: Record<LandmarkId, string> = {
  home: '#22d3ee',
  hq: '#6366f1',
  dealership: '#f59e0b',
  club: '#ec4899',
  airport: '#38bdf8',
  datacenter: '#a855f7',
};

const LANDMARK_SHORT_TAGS: Record<LandmarkId, string> = {
  home: 'CASA',
  hq: 'HQ',
  dealership: 'CAR',
  club: 'CLUB',
  airport: 'JET',
  datacenter: 'AGI',
};

const ZONE_PALETTES: Record<
  ZoneId,
  { bgInner: string; bgOuter: string; ringStroke: string; scanColor: string; accent: string }
> = {
  city: {
    bgInner: '#0e172a',
    bgOuter: '#060a14',
    ringStroke: 'rgba(56, 189, 248, 0.13)',
    scanColor: 'rgba(34, 211, 238, 0.06)',
    accent: '#22d3ee',
  },
  trancoso: {
    bgInner: '#102c2c',
    bgOuter: '#061518',
    ringStroke: 'rgba(249, 115, 22, 0.16)',
    scanColor: 'rgba(45, 212, 191, 0.07)',
    accent: '#f97316',
  },
  florianopolis: {
    bgInner: '#0c2838',
    bgOuter: '#05121d',
    ringStroke: 'rgba(6, 182, 212, 0.18)',
    scanColor: 'rgba(34, 211, 238, 0.08)',
    accent: '#06b6d4',
  },
  ibiza: {
    bgInner: '#241333',
    bgOuter: '#0c0718',
    ringStroke: 'rgba(236, 72, 153, 0.18)',
    scanColor: 'rgba(245, 158, 11, 0.07)',
    accent: '#ec4899',
  },
  courchevel: {
    bgInner: '#10243d',
    bgOuter: '#071120',
    ringStroke: 'rgba(125, 211, 252, 0.18)',
    scanColor: 'rgba(186, 230, 253, 0.07)',
    accent: '#7dd3fc',
  },
  silicon_valley: {
    bgInner: '#141930',
    bgOuter: '#080b18',
    ringStroke: 'rgba(251, 191, 36, 0.14)',
    scanColor: 'rgba(245, 158, 11, 0.06)',
    accent: '#fbbf24',
  },
  russia: {
    bgInner: '#220f17',
    bgOuter: '#0c0508',
    ringStroke: 'rgba(220, 38, 38, 0.2)',
    scanColor: 'rgba(248, 113, 113, 0.07)',
    accent: '#ef4444',
  },
  china: {
    bgInner: '#1c1028',
    bgOuter: '#090612',
    ringStroke: 'rgba(244, 63, 94, 0.16)',
    scanColor: 'rgba(236, 72, 153, 0.06)',
    accent: '#fb7185',
  },
};

export class Minimap {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly width: number;
  private readonly height: number;
  private readonly dpr: number;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.width = canvas.width || 168;
    this.height = canvas.height || 168;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);

    this.ctx = this.canvas.getContext('2d');
  }

  public render(
    telemetry: MinimapTelemetry,
    zone: ZoneId,
    landmarks: WorldLandmark[],
    npcs: MinimapNPC[],
    markers: { x: number; z: number; color: string; tag: string }[] = []
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const cornerRadius = 15;
    const pad = 12;
    const mapHalf = Math.min(cx, cy) - pad;
    const now = performance.now() * 0.001;
    const palette = zone === 'city' ? this.cityPalette() : (ZONE_PALETTES[zone] ?? ZONE_PALETTES.city);

    // Ensure ring road (±28) and outer city landmarks (airport z=-34, datacenter x=32) fit cleanly
    const baseRadius = telemetry.worldRadius > 0 ? telemetry.worldRadius : zone === 'city' ? 42 : 22;
    const worldRadius = zone === 'city' ? Math.max(baseRadius, 40) : Math.max(baseRadius, 16);
    const scale = mapHalf / worldRadius;

    const toMapX = (wx: number): number => clamp(cx + wx * scale, 9, w - 9);
    const toMapY = (wz: number): number => clamp(cy + wz * scale, 9, h - 9);

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // 1. Recorte chanfrado (mesma linguagem dos painéis do HUD v2)
    this.chamferPath(ctx, 0.5, 0.5, w - 1, h - 1, CHAMFER);
    ctx.clip();

    // 2. Dark radar backdrop gradient
    const bgGrad = ctx.createRadialGradient(cx, cy, 6, cx, cy, w * 0.72);
    bgGrad.addColorStop(0, palette.bgInner);
    bgGrad.addColorStop(1, palette.bgOuter);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 3. Subtle coordinate grid & concentric radar rings
    this.drawRadarGrid(ctx, w, h, cx, cy, mapHalf, palette, now);

    // 4. Zone road layout / terrain cues
    if (zone === 'city') {
      this.drawCityRoads(ctx, cx, cy, scale, mapHalf);
    } else {
      this.drawZoneTerrain(ctx, zone, cx, cy, mapHalf);
    }

    // 5. Color-coded landmark blips with crisp rings
    for (const lm of landmarks) {
      const lx = toMapX(lm.x);
      const ly = toMapY(lm.z);
      const color = lm.color || LANDMARK_DEFAULT_COLORS[lm.id] || '#38bdf8';
      const tag = LANDMARK_SHORT_TAGS[lm.id] ?? lm.id.slice(0, 3).toUpperCase();
      this.drawLandmarkBlip(ctx, lx, ly, color, tag, w, h);
    }

    // 6. Deal NPC gold dots (international zones & any active NPCs)
    if (npcs.length > 0) {
      const isInternational = zone === 'courchevel' || zone === 'silicon_valley' || zone === 'china';
      for (const npc of npcs) {
        const nx = toMapX(npc.x);
        const ny = toMapY(npc.z);
        const dotColor = npc.color || '#fbbf24';
        this.drawNpcBlip(ctx, nx, ny, dotColor, isInternational, now);
      }
    }

    // 6b. Marcadores de missão (systems/Street.ts): losango pulsante
    for (const mk of markers) {
      const mx = toMapX(mk.x);
      const my = toMapY(mk.z);
      const pulse = 5 + Math.sin(now * 5) * 1.6;
      ctx.save();
      ctx.strokeStyle = mk.color;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(mx, my, pulse + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = mk.color;
      ctx.beginPath();
      ctx.moveTo(mx, my - pulse);
      ctx.lineTo(mx + pulse, my);
      ctx.lineTo(mx, my + pulse);
      ctx.lineTo(mx - pulse, my);
      ctx.closePath();
      ctx.fill();
      ctx.font = '700 7px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(mk.tag, mx, Math.max(9, my - pulse - 4));
      ctx.restore();
    }

    // 7. Parked car blip (small yellow rectangle icon) when on foot
    if (!telemetry.inCar && telemetry.carX !== null && telemetry.carZ !== null) {
      const carMx = toMapX(telemetry.carX);
      const carMy = toMapY(telemetry.carZ);
      this.drawParkedCarBlip(ctx, carMx, carMy);
    }

    // 8. Player directional arrow triangle along playerYaw
    const px = toMapX(telemetry.playerX);
    const py = toMapY(telemetry.playerZ);
    this.drawPlayerArrow(ctx, px, py, telemetry.playerYaw, telemetry.inCar, now);

    // 9. Compass North marker & glass bezel border
    this.drawCompassAndFrame(ctx, w, h, cx, cornerRadius, palette.accent);

    ctx.restore();
  }

  private drawRadarGrid(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    cx: number,
    cy: number,
    mapHalf: number,
    palette: { ringStroke: string; scanColor: string },
    now: number
  ): void {
    // Faint rectilinear grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.055)';
    ctx.lineWidth = 1;
    const step = 24;
    ctx.beginPath();
    for (let x = cx % step; x < w; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = cy % step; y < h; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    // Subtle radar sonar sweep
    const sweepAngle = (now * 0.65) % (Math.PI * 2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, mapHalf * 1.25, sweepAngle, sweepAngle + 0.55);
    ctx.closePath();
    ctx.fillStyle = palette.scanColor;
    ctx.fill();
    ctx.restore();

    // Concentric range rings
    ctx.strokeStyle = palette.ringStroke;
    ctx.lineWidth = 1;
    for (const ratio of [0.34, 0.68, 1.0]) {
      ctx.beginPath();
      ctx.arc(cx, cy, mapHalf * ratio, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Subtle center crosshair ticks
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.beginPath();
    ctx.moveTo(cx, 12);
    ctx.lineTo(cx, h - 12);
    ctx.moveTo(12, cy);
    ctx.lineTo(w - 12, cy);
    ctx.stroke();
  }

  private drawCityRoads(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    scale: number,
    mapHalf: number
  ): void {
    const ringHalf = 28 * scale;
    const crossHalf = Math.min(mapHalf + 4, Math.max(ringHalf + 8, 35 * scale));
    const roadWidth = Math.max(5.5, Math.min(8, 3.6 * scale));

    // Faint urban city blocks inside the ring road
    const blockInset = roadWidth * 0.65;
    const blockSpan = ringHalf - blockInset * 2;
    if (blockSpan > 6) {
      ctx.fillStyle = 'rgba(30, 41, 59, 0.34)';
      ctx.fillRect(cx - ringHalf + blockInset, cy - ringHalf + blockInset, blockSpan, blockSpan);
      ctx.fillRect(cx + blockInset, cy - ringHalf + blockInset, blockSpan, blockSpan);
      ctx.fillRect(cx - ringHalf + blockInset, cy + blockInset, blockSpan, blockSpan);
      ctx.fillRect(cx + blockInset, cy + blockInset, blockSpan, blockSpan);
    }

    ctx.save();
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';

    // Cidade expandida: distritos (cinturão entre anéis) + anel externo (±48) e conectores Sul/Oeste
    const outerHalf = 48 * scale;
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.32)';
    ctx.lineWidth = Math.max(3, 9 * scale);
    ctx.strokeRect(cx - 38.9 * scale, cy - 38.9 * scale, 77.8 * scale, 77.8 * scale);
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.7)';
    ctx.lineWidth = roadWidth * 0.8 + 2;
    ctx.strokeRect(cx - outerHalf, cy - outerHalf, outerHalf * 2, outerHalf * 2);
    ctx.strokeStyle = '#2c3a4f';
    ctx.lineWidth = roadWidth * 0.8;
    ctx.strokeRect(cx - outerHalf, cy - outerHalf, outerHalf * 2, outerHalf * 2);
    ctx.beginPath();
    ctx.moveTo(cx, cy + 34 * scale);
    ctx.lineTo(cx, cy + outerHalf);
    ctx.moveTo(cx - 34 * scale, cy);
    ctx.lineTo(cx - outerHalf, cy);
    ctx.stroke();

    // Curb/edge shadow under roads
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.85)';
    ctx.lineWidth = roadWidth + 2.4;
    ctx.strokeRect(cx - ringHalf, cy - ringHalf, ringHalf * 2, ringHalf * 2);
    ctx.beginPath();
    ctx.moveTo(cx - crossHalf, cy);
    ctx.lineTo(cx + crossHalf, cy);
    ctx.moveTo(cx, cy - crossHalf);
    ctx.lineTo(cx, cy + crossHalf);
    ctx.stroke();

    // Main asphalt grey fill
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = roadWidth;
    ctx.strokeRect(cx - ringHalf, cy - ringHalf, ringHalf * 2, ringHalf * 2);
    ctx.beginPath();
    ctx.moveTo(cx - crossHalf, cy);
    ctx.lineTo(cx + crossHalf, cy);
    ctx.moveTo(cx, cy - crossHalf);
    ctx.lineTo(cx, cy + crossHalf);
    ctx.stroke();

    // Central intersection pad
    ctx.fillStyle = '#3b4960';
    ctx.beginPath();
    ctx.arc(cx, cy, roadWidth * 0.72, 0, Math.PI * 2);
    ctx.fill();

    // Faint dashed centerlines on outer ring road & cross-roads
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(cx - ringHalf, cy - ringHalf, ringHalf * 2, ringHalf * 2);
    ctx.beginPath();
    ctx.moveTo(cx - crossHalf, cy);
    ctx.lineTo(cx + crossHalf, cy);
    ctx.moveTo(cx, cy - crossHalf);
    ctx.lineTo(cx, cy + crossHalf);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawZoneTerrain(
    ctx: CanvasRenderingContext2D,
    zone: ZoneId,
    cx: number,
    cy: number,
    mapHalf: number
  ): void {
    ctx.save();
    if (zone === 'courchevel') {
      // Alpine slope contours & chalet plaza
      ctx.fillStyle = 'rgba(186, 230, 253, 0.06)';
      ctx.beginPath();
      ctx.arc(cx, cy, mapHalf * 0.85, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(186, 230, 253, 0.16)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.arc(cx, cy, mapHalf * 0.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (zone === 'silicon_valley') {
      // Sand Hill Road horizontal boulevard
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.85)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(cx - mapHalf, cy);
      ctx.lineTo(cx + mapHalf, cy);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(cx - mapHalf, cy);
      ctx.lineTo(cx + mapHalf, cy);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (zone === 'china') {
      // Shenzhen cyber plaza hexagon
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.24)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i - Math.PI / 6;
        const hx = cx + Math.cos(angle) * mapHalf * 0.62;
        const hy = cy + Math.sin(angle) * mapHalf * 0.62;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawLandmarkBlip(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: string,
    tag: string,
    w: number,
    h: number
  ): void {
    ctx.save();

    // Soft outer glow
    ctx.shadowColor = color;
    ctx.shadowBlur = 7;

    // Crisp dark backing disc
    ctx.fillStyle = '#070d1a';
    ctx.beginPath();
    ctx.arc(x, y, 5.4, 0, Math.PI * 2);
    ctx.fill();

    // Crisp colored outer ring
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.arc(x, y, 5.6, 0, Math.PI * 2);
    ctx.stroke();

    // Bright center pip
    ctx.shadowBlur = 0;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 2.3, 0, Math.PI * 2);
    ctx.fill();

    // Compact high-contrast micro-label
    ctx.font = '700 7.5px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const labelY = y > h - 22 ? y - 15 : y + 7.5;
    const labelX = clamp(x, 16, w - 16);
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = 'rgba(4, 8, 18, 0.92)';
    ctx.strokeText(tag, labelX, labelY);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(tag, labelX, labelY);

    ctx.restore();
  }

  private drawNpcBlip(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: string,
    pulseGold: boolean,
    now: number
  ): void {
    ctx.save();
    if (pulseGold) {
      const pulse = 0.5 + 0.5 * Math.sin(now * 4 + x * 0.2);
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.28 + pulse * 0.38})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x, y, 5.5 + pulse * 2.2, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 3.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#070b14';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  private drawParkedCarBlip(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.save();
    ctx.translate(x, y);

    ctx.shadowColor = 'rgba(250, 204, 21, 0.85)';
    ctx.shadowBlur = 7;

    // Small yellow car body rectangle
    const rw = 6.5;
    const rh = 10.5;
    this.roundedRectPath(ctx, -rw * 0.5, -rh * 0.5, rw, rh, 2);
    ctx.fillStyle = '#facc15';
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Windshield detail stripe
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-rw * 0.34, -rh * 0.2, rw * 0.68, 2.6);

    ctx.restore();
  }

  private drawPlayerArrow(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    playerYaw: number,
    inCar: boolean,
    now: number
  ): void {
    const primary = inCar ? '#f97316' : '#22d3ee';
    const core = inCar ? '#fff7ed' : '#ecfeff';
    const auraColor = inCar ? 'rgba(249, 115, 22, 0.28)' : 'rgba(34, 211, 238, 0.26)';
    const pulse = 0.5 + 0.5 * Math.sin(now * 5.2);

    ctx.save();
    ctx.translate(x, y);

    // Subtle pulsing radar aura around player
    ctx.fillStyle = auraColor;
    ctx.beginPath();
    ctx.arc(0, 0, 8.5 + pulse * 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Rotate arrow to match Three.js world heading (forward = (sin(yaw), cos(yaw)))
    ctx.rotate(-playerYaw);

    ctx.shadowColor = primary;
    ctx.shadowBlur = 11;

    // Sleek GTA chevron triangle pointing along forward (+Y in rotated local frame)
    ctx.beginPath();
    ctx.moveTo(0, 8.2);
    ctx.lineTo(5.6, -5.4);
    ctx.lineTo(0, -2.4);
    ctx.lineTo(-5.6, -5.4);
    ctx.closePath();

    ctx.fillStyle = primary;
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#040812';
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Inner bright highlight ridge
    ctx.beginPath();
    ctx.moveTo(0, 5.2);
    ctx.lineTo(2.4, -2.2);
    ctx.lineTo(0, -1.0);
    ctx.lineTo(-2.4, -2.2);
    ctx.closePath();
    ctx.fillStyle = core;
    ctx.fill();

    ctx.restore();
  }

  private drawCompassAndFrame(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    cx: number,
    cornerRadius: number,
    accent: string
  ): void {
    ctx.save();

    // Moldura chanfrada + colchetes nos cantos retos (cor do acento da zona/era)
    void cornerRadius;
    this.chamferPath(ctx, 1, 1, w - 2, h - 2, CHAMFER - 0.5);
    ctx.strokeStyle = 'rgba(160, 255, 230, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w - 14, 1.5);
    ctx.lineTo(w - 1.5, 1.5);
    ctx.lineTo(w - 1.5, 14);
    ctx.moveTo(1.5, h - 14);
    ctx.lineTo(1.5, h - 1.5);
    ctx.lineTo(14, h - 1.5);
    ctx.stroke();

    // Top-center North pill badge
    ctx.fillStyle = 'rgba(7, 11, 20, 0.88)';
    this.roundedRectPath(ctx, cx - 8, 3, 16, 11, 4);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = '800 8px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', cx, 9);

    ctx.restore();
  }

  private chamferPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number): void {
    ctx.beginPath();
    ctx.moveTo(x + c, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h - c);
    ctx.lineTo(x + w - c, y + h);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x, y + c);
    ctx.closePath();
  }

  /**
   * Paleta da cidade segue a era da interface (html[data-era], ver Hud.computeEra):
   * verde terminal → ciano → violeta. Cacheada por era (getComputedStyle por frame seria caro).
   */
  private cityEra: string | undefined = undefined;
  private cityPal = ZONE_PALETTES.city;
  private cityPalette(): (typeof ZONE_PALETTES)['city'] {
    const era = document.documentElement.dataset.era;
    if (era === this.cityEra) return this.cityPal;
    this.cityEra = era;
    const rgb = era === 'raw' ? '61, 252, 138' : era === 'singularity' ? '209, 139, 255' : '56, 232, 240';
    const hex = era === 'raw' ? '#3dfc8a' : era === 'singularity' ? '#d18bff' : '#38e8f0';
    this.cityPal = {
      bgInner: era === 'singularity' ? '#150b22' : era === 'raw' ? '#07140d' : '#0a1620',
      bgOuter: era === 'singularity' ? '#07030c' : era === 'raw' ? '#020604' : '#04080d',
      ringStroke: `rgba(${rgb}, 0.14)`,
      scanColor: `rgba(${rgb}, 0.07)`,
      accent: hex,
    };
    return this.cityPal;
  }

  private roundedRectPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    const radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}
