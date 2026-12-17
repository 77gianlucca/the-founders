/**
 * Burn rate de gestão + pipeline comercial SDR → Closer (bíblia §3.3, "Curva de Burn Rate Superlinear").
 *
 * Overhead de gestão (RH, comunicação, infra) = fração da receita de VENDAS que cresce com o
 * tamanho do time: 4% × N^0.18 (N = funcionários), teto de 15%. Como a receita de vendas cresce
 * ~linearmente com N, o custo total escala ~N^1.18 — empilhar gente rende cada vez menos e
 * investir em produtos de IA (que não pagam overhead) fica mais atraente. A renda líquida nunca
 * fica negativa por causa disso.
 */

const OVERHEAD_BASE = 0.04;
const OVERHEAD_EXP = 0.18;
const OVERHEAD_CAP = 0.15;

export function managementOverheadFraction(totalStaff: number): number {
  if (totalStaff <= 0) return 0;
  return Math.min(OVERHEAD_CAP, OVERHEAD_BASE * Math.pow(totalStaff, OVERHEAD_EXP));
}

export type PipelineBottleneck = 'none' | 'leads' | 'closers';

export interface PipelineStatus {
  /** Quanto da capacidade de fechamento está sendo usada (0–1). */
  utilization: number;
  /** Leads/s gerados que ninguém consegue fechar (faltam Closers). */
  lostLeadsPerSec: number;
  /** Capacidade de fechamento ociosa por falta de leads (faltam SDRs). */
  idleClosePerSec: number;
  bottleneck: PipelineBottleneck;
}

/** Diagnóstico do funil SDR → Closer a partir da economia calculada. */
export function pipelineStatus(leadsPerSec: number, closeCapacityPerSec: number): PipelineStatus {
  const lost = Math.max(0, leadsPerSec - closeCapacityPerSec);
  const idle = Math.max(0, closeCapacityPerSec - leadsPerSec);
  const utilization = closeCapacityPerSec > 0 ? Math.min(1, leadsPerSec / closeCapacityPerSec) : 0;
  // Folga de 15% antes de acusar gargalo (evita "piscar" entre os estados).
  const bottleneck: PipelineBottleneck =
    lost > closeCapacityPerSec * 0.15 ? 'closers' : idle > leadsPerSec * 0.15 ? 'leads' : 'none';
  return { utilization, lostLeadsPerSec: lost, idleClosePerSec: idle, bottleneck };
}
