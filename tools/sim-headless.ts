/**
 * Simulação headless da lógica do jogo (sem navegador): cria um jogo, roda ticks, contrata,
 * joga o Dilema do Prisioneiro, carrega um save antigo e faz Prestige. Pega erros de runtime
 * (ordem de import circular, campos faltando em saves) que o tsc não pega.
 *
 *   npx esbuild tools/sim-headless.ts --bundle --platform=node --outfile=/tmp/sim.cjs && node /tmp/sim.cjs
 */
const store: Record<string,string> = {};
(globalThis as any).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } };
import * as S from '../src/game/state';
import { TEAM_ROLES } from '../src/game/data';
const st = S.createInitialState();
S.startGameWithStarter(st, 'Ana', 'Nexus', st.starterId);
let evictions = 0, rentFails = 0;
for (let i = 0; i < 14 * 4 * 5; i++) { const ev = S.tickState(st, 0.25); if (ev.rentFailed) rentFails++; if (ev.evicted) evictions++; }
console.log('after idle: cash', Math.round(st.cash), 'strikes', st.rentStrikes, 'rentFails', rentFails, 'evictions', evictions, 'homeTier', st.homeTier);
st.cash = 5e6; st.level = 40;
for (const r of TEAM_ROLES) for (let k = 0; k < 6; k++) S.hireRole(st, r.id);
const eco = S.computeEconomy(st);
console.log('staff', eco.totalStaff, 'gross/s', eco.totalCashPerSec.toFixed(1), 'burn/s', eco.burnPerSec.toFixed(1), 'net/s', eco.netCashPerSec.toFixed(1));
for (let i = 0; i < 14 * 4 * 6; i++) S.tickState(st, 0.25);
console.log('growth', JSON.stringify(st.growth), 'valuation', st.valuation);
for (let i = 0; i < 6; i++) S.resolveClubActivity(st, i % 2 ? 'prisoner_cooperate' : 'prisoner_betray');
console.log('trust', st.trust.score, 'rounds', st.trust.rounds, 'predatory', st.trust.predatoryUntil > Date.now());
// old save without new fields
store['the_founders_save_v2'] = JSON.stringify({ started: true, cash: 999, prestigeCount: 2, level: 12 });
const old = S.loadState();
console.log('old save ->', old.cash, old.rentStrikes, old.trust.score, JSON.stringify(old.growth), JSON.stringify(old.legacy));
st.singularityAchieved = true; S.computeEconomy(st);
const before = st.legacy.points; S.triggerPrestigeCycle(st);
console.log('prestige: LP', before, '->', st.legacy.points, 'count', st.prestigeCount, 'trust kept', st.trust.rounds, 'cash', st.cash);
// micro-loop: 400 cliques em sequência (energia infinita) → faixas e críticos com pity
{
  const f = S.createInitialState(); S.startGameWithStarter(f, 'Bia', 'Flow', f.starterId);
  let crits = 0, maxGap = 0, gap = 0; const tiers: Record<string, number> = {};
  for (let i = 0; i < 400; i++) {
    f.energy = 100; f.stress = 0;
    const r = S.runClaudeCodeSprint(f);
    tiers[r.tier.id] = (tiers[r.tier.id] || 0) + 1;
    if (r.critical) { crits++; maxGap = Math.max(maxGap, gap); gap = 0; } else gap++;
  }
  console.log('flow: crits', crits, '/400 maxGap', maxGap, 'tiers', JSON.stringify(tiers), 'pity', f.critPity);
  store['the_founders_save_v2'] = JSON.stringify({ started: true, critPity: 999, comboCount: 17 });
  const l = S.loadState(); console.log('flow save sanitize -> critPity', l.critPity, 'combo', l.comboCount);
}
// Foundation Model: tempo de treino de cada geração com cluster típico do fim de jogo
{
  const FM = require('../src/game/systems/FoundationModel');
  const g = S.createInitialState(); S.startGameWithStarter(g, 'Caio', 'Nexus Labs', g.starterId);
  g.level = 40; g.stats.tech = 4; g.verticals = { shenzhen_hw: 2, mega_datacenter: 2, foundation_ai: 1 };
  const times: string[] = [];
  for (let gen = 1; gen <= FM.MODEL_GENS.length; gen++) {
    g.cash = 1e9;
    if (gen === 3) g.verticals.mega_datacenter = 4;
    if (gen === 4) { g.verticals.foundation_ai = 3; g.verticals.singularity_core = 1; }
    const r = FM.startModelTraining(g, 1);
    let t = 0; const pf0 = g.computePetaflops;
    while (g.model.training && t < 3600) { S.tickState(g, 0.5); t += 0.5; g.energy = 100; g.stress = 0; g.activeThreat = null; g.jailSeconds = 0; if (g.singularityAchieved) { g.singularityAchieved = false; g.singularityProgress = 0; } }
    times.push(`${r.name} ${t}s (PF/s ${S.computeEconomy(g).computePerSec.toFixed(0)}, estoque +${Math.round(g.computePetaflops - pf0)})`);
  }
  console.log('model gens:', times.join(' | '), 'gen', g.model.gen, 'mrrMult', FM.modelMrrMult(g).toFixed(2));
  store['the_founders_save_v2'] = JSON.stringify({ started: true, model: { gen: 99, training: true, progress: -5 } });
  console.log('model sanitize ->', JSON.stringify(S.loadState().model));
}
// Fechamento por âncora: valor esperado por estratégia
{
  const DC = require('../src/game/systems/DealClose');
  for (const [t, p, d] of [[66, 60, 3], [80, 100, 2], [100, 100, 1], [70, 40, 5]]) {
    const ev = DC.ANCHORS.map((a: any) => { const c = DC.anchorAcceptChance(a.id, t, p, d); return `${a.id} ${(c * 100).toFixed(0)}% EV ${(c * a.mult + (1 - c) * a.counterMult).toFixed(2)}`; });
    console.log(`anchor trust ${t} pat ${p} diff ${d}:`, ev.join(' | '));
  }
}
