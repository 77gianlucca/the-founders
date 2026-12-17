import { ZoneId } from '../game/types';

/**
 * Perfil de atmosfera/iluminação de cada hub.
 *
 * Antes cada `buildXxx()` do World3D setava ~12 valores de luz inline. Centralizar aqui
 * deixa a identidade visual de cada hub legível num único lugar e permite ajustar
 * exposição, contraste e "noite" sem caçar números no arquivo de 5 mil linhas.
 *
 * Convenções:
 * - Cores em hex (0xRRGGBB), intensidades em unidades físicas do three r155+ (sem `useLegacyLights`).
 * - O fill vem de 3 fontes: hemisférica (céu/chão), IBL do céu (`ENV_INTENSITY`, PMREM) e um ambient
 *   baixo. Somados ficam próximos do fill antigo (ambient ~0.46 + hemi ~0.78), mas com mais direção,
 *   o que preserva o sombreamento facetado (flatShading) do low-poly. Ambient alto achata tudo.
 * - `night` (0..1) controla o brilho das janelas emissivas. 0 = dia pleno.
 * - `shadowHalf` é a meia-largura do frustum de sombra que segue o jogador. Menor = sombra mais nítida
 *   (mapa 2048 px / (2 * shadowHalf) = texels por unidade de mundo).
 */
export interface HubAtmosphere {
  fogColor: number;
  fogDensity: number;
  exposure: number;
  ambient: number;
  sunColor: number;
  sunIntensity: number;
  /** Posição relativa do sol em relação ao foco (jogador); define a direção da luz e das sombras. */
  sunOffset: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  night: number;
  shadowHalf: number;
}

/** Intensidade global do environment map (IBL) gerado do céu. */
export const ENV_INTENSITY = 0.55;

export const HUB_ATMOSPHERE: Record<ZoneId, HubAtmosphere> = {
  city: {
    fogColor: 0x9bd0f8,
    fogDensity: 0.0052,
    exposure: 1.08,
    ambient: 0.18,
    sunColor: 0xfff3d6,
    sunIntensity: 2.1,
    sunOffset: [28, 46, -24],
    hemiSky: 0x93c5fd,
    hemiGround: 0x3f4a3a,
    hemiIntensity: 0.75,
    rimColor: 0x7dd3fc,
    rimIntensity: 0.6,
    night: 0,
    shadowHalf: 30,
  },
  trancoso: {
    fogColor: 0xd8f3f8,
    fogDensity: 0.0068,
    exposure: 1.1,
    ambient: 0.22,
    sunColor: 0xfff4cc,
    sunIntensity: 2.15,
    sunOffset: [24, 42, -30],
    hemiSky: 0x67e8f9,
    hemiGround: 0xd97706,
    hemiIntensity: 0.68,
    rimColor: 0x38bdf8,
    rimIntensity: 0.55,
    night: 0,
    shadowHalf: 26,
  },
  florianopolis: {
    fogColor: 0xcffafe,
    fogDensity: 0.0056,
    exposure: 1.08,
    ambient: 0.2,
    sunColor: 0xfffbeb,
    sunIntensity: 2.1,
    sunOffset: [-22, 46, -28],
    hemiSky: 0x7dd3fc,
    hemiGround: 0x0e7490,
    hemiIntensity: 0.74,
    rimColor: 0x22d3ee,
    rimIntensity: 0.62,
    night: 0,
    shadowHalf: 28,
  },
  ibiza: {
    // Pôr do sol: sol baixo e quente, sombras longas, janelas e neons já acesos.
    fogColor: 0x7c2d5a,
    fogDensity: 0.0072,
    exposure: 1.14,
    ambient: 0.2,
    sunColor: 0xfb923c,
    sunIntensity: 2.0,
    sunOffset: [-14, 18, -42],
    hemiSky: 0xf472b6,
    hemiGround: 0x3b0764,
    hemiIntensity: 0.7,
    rimColor: 0xe879f9,
    rimIntensity: 0.85,
    night: 0.55,
    shadowHalf: 26,
  },
  courchevel: {
    // Neve reflete muito: exposição um pouco menor evita "estourar" o branco com ACES.
    // Névoa mais leve que a original (0.0115) para os Alpes do HubDressing (raio ~140) aparecerem.
    fogColor: 0xd2e8fa,
    fogDensity: 0.0078,
    exposure: 1.0,
    ambient: 0.24,
    sunColor: 0xfffbeb,
    sunIntensity: 1.9,
    sunOffset: [26, 40, -28],
    hemiSky: 0xe0f2fe,
    hemiGround: 0x94a3b8,
    hemiIntensity: 0.76,
    rimColor: 0x93c5fd,
    rimIntensity: 0.65,
    night: 0.15,
    shadowHalf: 24,
  },
  silicon_valley: {
    fogColor: 0xfef3c7,
    fogDensity: 0.0082,
    exposure: 1.06,
    ambient: 0.2,
    sunColor: 0xfff7ed,
    sunIntensity: 2.1,
    sunOffset: [30, 38, -26],
    hemiSky: 0xbae6fd,
    hemiGround: 0x86efac,
    hemiIntensity: 0.72,
    rimColor: 0xfde68a,
    rimIntensity: 0.62,
    night: 0,
    shadowHalf: 26,
  },
  russia: {
    // Crepúsculo de inverno: luz fria e fraca, rim carmesim forte, janelas acesas.
    fogColor: 0x161d34,
    fogDensity: 0.0105,
    exposure: 1.18,
    ambient: 0.22,
    sunColor: 0xcbd5f5,
    sunIntensity: 1.25,
    sunOffset: [-22, 34, -26],
    hemiSky: 0x64748b,
    hemiGround: 0x1e1b2e,
    hemiIntensity: 0.66,
    rimColor: 0xf43f5e,
    rimIntensity: 0.95,
    night: 0.9,
    shadowHalf: 26,
  },
  china: {
    // Noite cyberpunk: neons dominam, sol vira "lua" rosada.
    fogColor: 0x1b0b20,
    fogDensity: 0.0105,
    exposure: 1.2,
    ambient: 0.22,
    sunColor: 0xfda4af,
    sunIntensity: 1.35,
    sunOffset: [16, 26, -36],
    hemiSky: 0xf43f5e,
    hemiGround: 0x1e1b4b,
    hemiIntensity: 0.72,
    rimColor: 0x22d3ee,
    rimIntensity: 0.95,
    night: 1,
    shadowHalf: 26,
  },
};

/** Intensidade emissiva das janelas em função da "noite" do hub (0 = dia, 1 = noite). */
export function windowGlowForNight(night: number): number {
  // De dia as janelas acesas ainda brilham levemente (interiores iluminados), à noite saturam.
  return 0.25 + Math.min(1, Math.max(0, night)) * 1.35;
}
