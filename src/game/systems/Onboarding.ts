/**
 * Onboarding dos primeiros minutos (Fase 3).
 *
 * 1. Coach: uma dica por vez, na base da tela, ensinando andar → codar → celular → objetivo.
 *    Cada passo some sozinho quando o jogador faz a ação. "Pular" encerra (tutorialDismissed).
 * 2. HUD progressiva: botões e métricas aparecem quando passam a fazer sentido, em vez de tudo de
 *    uma vez. Saves antigos e quem já fez Prestige veem tudo (as regras usam nível/progresso).
 */
import type { GameState } from '../types';

// --- Eventos de sessão (não vão para o save) ---
const events = new Set<string>();
let coachShownAt = new Map<string, number>();

export function noteOnboardingEvent(ev: 'moved' | 'phone' | 'map' | 'rank'): void {
  events.add(ev);
}

export interface CoachStep {
  id: string;
  /** Texto com teclas entre colchetes: "Aperte [ESPAÇO]". */
  text: string;
  done: (s: GameState, now: number) => boolean;
}

const shownFor = (id: string, now: number, secs: number) => {
  const t = coachShownAt.get(id);
  return t !== undefined && now - t > secs;
};

export const COACH_STEPS: CoachStep[] = [
  { id: 'walk', text: 'Ande com [WASD] ou as setas. Arraste o mouse para girar a câmera.',
    done: (s) => events.has('moved') || s.claudeCommits >= 10 },
  { id: 'code', text: 'Aperte [ESPAÇO] para codar com o Claude Code. Toques seguidos sobem o combo (Flow, Hyperfocus, 10x).',
    done: (s) => s.claudeCommits >= 10 },
  { id: 'phone', text: 'Abra o celular com [TAB]. Lá você contrata, compra, vê as missões e a sua casa.',
    done: (s) => events.has('phone') || (s.team['sdr_junior'] || 0) > 0 },
  { id: 'goal', text: 'O painel OBJETIVO (canto superior esquerdo) diz o próximo passo e a recompensa. Siga-o para crescer.',
    done: (s, now) => (s.quests?.main ?? 0) >= 3 || shownFor('goal', now, 9) },
];

/** Dica de sobrevivência que aparece uma vez, fora da sequência, quando a energia cai. */
export const ENERGY_TIP =
  'Energia baixa. Pare um pouco: andar ou dirigir alivia o estresse. Café e energético ficam na Casa, no celular [TAB].';

let energyTipDone = false;

export function coachFinished(s: GameState): boolean {
  return s.tutorialDismissed || s.prestigeCount > 0 || s.level >= 8;
}

/** Passo atual do coach (ou null). `now` em segundos de jogo. */
export function currentCoach(s: GameState, now: number): { id: string; text: string; index: number; total: number } | null {
  if (!s.started) return null;
  if (!coachFinished(s)) {
    for (let i = 0; i < COACH_STEPS.length; i++) {
      const step = COACH_STEPS[i];
      if (!coachShownAt.has(step.id)) coachShownAt.set(step.id, now);
      if (!step.done(s, now)) return { id: step.id, text: step.text, index: i + 1, total: COACH_STEPS.length };
    }
    s.tutorialDismissed = true;
  }
  if (!energyTipDone && s.level < 15 && s.energy < 25) {
    if (!coachShownAt.has('energy')) coachShownAt.set('energy', now);
    if (shownFor('energy', now, 12) || s.energy > 60) {
      energyTipDone = true;
      return null;
    }
    return { id: 'energy', text: ENERGY_TIP, index: 0, total: 0 };
  }
  return null;
}

export function skipCoach(s: GameState): void {
  s.tutorialDismissed = true;
  energyTipDone = true;
}

/** Para testes/novo jogo. */
export function resetOnboardingSession(): void {
  events.clear();
  coachShownAt = new Map();
  energyTipDone = false;
}

// --- HUD progressiva ---
export interface UiUnlocks {
  rank: boolean;
  cyber: boolean;
  map: boolean;
  /** Network e Escolta (as métricas de nicho do painel econômico). */
  extraMetrics: boolean;
}

export const UNLOCK_LABELS: Record<keyof UiUnlocks, string> = {
  rank: 'Rank e pontos de skill [R]',
  cyber: 'Cyber e escolta [C]',
  map: 'Mapa mundial e viagens [M]',
  extraMetrics: 'Network e Escolta no painel',
};

export function uiUnlocks(s: GameState): UiUnlocks {
  const veteran = s.prestigeCount > 0;
  return {
    rank: veteran || s.level >= 3 || s.skillPoints > 1,
    cyber: veteran || s.level >= 6 || s.govHeat > 0 || !!s.activeThreat,
    map: veteran || s.level >= 10 || s.currentZone !== 'city' || s.completedDeals.length > 0,
    extraMetrics: veteran || s.level >= 10,
  };
}
