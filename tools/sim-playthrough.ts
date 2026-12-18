/**
 * Simulação de uma partida inteira com um "jogador típico" (sem navegador).
 * Mede quanto tempo real leva até cada marco, para guiar o balanceamento.
 *
 *   npm run sim:playthrough            (perfil "ativo" e "casual", até 3 h de jogo)
 *
 * Modelo do jogador:
 *  - coda em rajadas (Espaço) enquanto tem energia e o estresse não estourou;
 *    o combo zera se ficar 3,2 s sem codar (igual ao main.ts);
 *  - quando a energia acaba ou o estresse passa de 90, "anda até casa" (tempo parado) e descansa;
 *  - a cada 2 s compra a melhoria mais barata que cabe no caixa (time, produto, escritório,
 *    casa, carro, vertical), investe pontos de skill e aceita rodadas VC (oferta do meio);
 *  - a cada ~4 min fecha uma negociação com o NPC do hub atual (recompensa média).
 */
const store: Record<string, string> = {};
(globalThis as any).localStorage = {
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => { store[k] = v; },
  removeItem: (k: string) => { delete store[k]; },
};

import * as S from '../src/game/state';
import { TEAM_ROLES, AI_PRODUCTS, OFFICE_TIERS, HOMES, CARS, VERTICALS, VC_AUCTIONS, ZONES } from '../src/game/data';
import { flowTier } from '../src/game/systems/Flow';
import { DEAL_NPCS } from '../src/game/puzzles';
import { canTrainModels, startModelTraining } from '../src/game/systems/FoundationModel';
import { resolveDilemma, tickDilemmas } from '../src/game/systems/Dilemmas';
import { tickNemesis } from '../src/game/systems/Nemesis';
import { checkAchievements } from '../src/game/systems/Achievements';
import { overridePacing, setExploring } from '../src/game/systems/Pacing';
import * as ST from '../src/game/systems/Street';
import { canExit, currentEra, convergenceForExit, overrideCareer, ERAS } from '../src/game/systems/Convergence';
if (process.env.CAREER) overrideCareer(JSON.parse(process.env.CAREER));
if (process.env.ERA_PTS) JSON.parse(process.env.ERA_PTS).forEach((v: number, i: number) => { ERAS[i + 1].minPoints = v; });
import { LEGACY_PERKS, buyPerk, legacyPointsForExit, perkCost, perkLevel } from '../src/game/systems/Legacy';
if (process.env.PACING) overridePacing(JSON.parse(process.env.PACING));
import type { GameState, StatKey } from '../src/game/types';

interface Profile {
  name: string;
  /** Toques por segundo enquanto coda. */
  clickRate: number;
  /** Fração do tempo ativo em que a pessoa está codando (o resto é andar, ler, comprar). */
  codeShare: number;
  /** Segundos para ir até casa e descansar. */
  restTrip: number;
  /** Sai para missões de rua (senão fica na base o tempo todo). */
  street: boolean;
  /** Segundos na base entre uma saída e outra. */
  baseStint: number;
}

const PROFILES: Profile[] = [
  { name: 'ativo', clickRate: 4, codeShare: 0.7, restTrip: 20, street: true, baseStint: 240 },
  { name: 'casual', clickRate: 1.5, codeShare: 0.4, restTrip: 30, street: false, baseStint: 0 },
];

const DT = 0.25;
const CAREER = !!process.env.SIM_CAREER;
const MAX_SECONDS = Number(process.env.SIM_SECONDS ?? (CAREER ? 200 * 3600 : 3 * 3600));
/** Modo carreira: faz Exit quando o LP para de crescer (menos de +15% em 10 min) ou após 6 h. */
const EXIT_STALL = Number(process.env.SIM_EXIT_STALL ?? 1.15);

function fmt(t: number): string {
  if (t < 60) return `${t.toFixed(0)}s`;
  if (t < 3600) return `${Math.floor(t / 60)}m${String(Math.round(t % 60)).padStart(2, '0')}s`;
  return `${Math.floor(t / 3600)}h${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}m`;
}

function run(p: Profile, seed: number) {
  let rngState = seed >>> 0;
  const rng = () => {
    rngState = (rngState + 0x6d2b79f5) >>> 0;
    let t = rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  Math.random = rng;

  const st: GameState = S.createInitialState();
  S.startGameWithStarter(st, 'Sim', 'SimAI', st.starterId);

  const marks: Record<string, number> = {};
  const mark = (k: string, t: number) => { if (marks[k] === undefined) marks[k] = t; };
  let t = 0;
  let clickAcc = 0;
  let sinceClick = 99;
  let restLeft = 0;
  let buyTimer = 0;
  let dealTimer = 240;
  let restSeconds = 0;
  const questLog: [number, string][] = [];
  let dilemmas = 0;
  let nemesisAttacks = 0;
  let feats = 0;
  let pauseSeconds = 0;
  let pausing = false;
  let exhaustedClicks = 0;
  let clicks = 0;
  let maxTierSeen = 'warmup';
  let evictions = 0;
  let purchases = 0;
  let lastPurchaseT = 0;
  let longestGapNoPurchase = 0;
  const statKeys: StatKey[] = ['tech', 'distribuicao', 'pitch', 'negociacao'];
  let statIdx = 0;
  const tierRank: Record<string, number> = { warmup: 0, flow: 1, hyper: 2, tenx: 3 };
  const careerLog: string[] = [];
  let runStart = 0;
  let lpCheckT = 0;
  let lpCheck = 0;
  const streetOn = process.env.SIM_STREET ? process.env.SIM_STREET === '1' : p.street;
  let phase: 'base' | 'out' | 'return' = 'base';
  let phaseLeft = 0;
  let baseTimer = 0;
  let streetSeconds = 0;
  let missions = 0;
  let rooms = 0;

  while (t < MAX_SECONDS) {
    // --- rua: sai, faz missões até encher a mochila, volta para entregar ---
    const trip = st.equippedCar ? 16 : 38;
    if (streetOn && ST.streetUnlocked(st) && restLeft <= 0) {
      if (phase === 'base') {
        baseTimer += DT;
        if (baseTimer >= p.baseStint && st.street.board.length > 0 && st.energy >= 25) { phase = 'out'; phaseLeft = trip; }
      } else {
        streetSeconds += DT;
        phaseLeft -= DT;
        if (phaseLeft <= 0 && phase === 'out') {
          const m = st.street.board[0];
          if (m && ST.acceptMission(st, m.id)) {
            st.street.arrivedId = m.id;
            const r = ST.attemptMission(st, rng() < 0.3 ? 'bold' : 'safe', rng);
            if (r.xp) S.addXp(st, r.xp);
            if (r.ok) { missions++; mark('1ª missão de rua', t); }
          }
          const full = st.street.backpack.length >= ST.backpackCapacity(st);
          if (full || st.street.board.length === 0 || st.energy < 12) { phase = 'return'; phaseLeft = trip; }
          else phaseLeft = trip * 0.6;
        } else if (phaseLeft <= 0 && phase === 'return') { phase = 'base'; baseTimer = 0; }
      }
    }
    const onStreet = phase !== 'base';
    // --- descanso (viagem até casa) ---
    setExploring(restLeft > 0 || pausing);
    if (pausing && st.stress < 35) pausing = false;
    if (restLeft > 0) {
      restLeft -= DT;
      restSeconds += DT;
      if (restLeft <= 0) S.restAtHome(st);
    } else if (st.energy < 6) {
      restLeft = p.restTrip;
    } else if (pausing || st.stress >= 85) {
      // passeia/dirige pela cidade até o estresse baixar
      pausing = true;
      pauseSeconds += DT;
    } else if (!onStreet) {
      // --- codar ---
      const coding = (t % 10) / 10 < p.codeShare;
      if (coding) {
        clickAcc += p.clickRate * DT;
        while (clickAcc >= 1) {
          clickAcc -= 1;
          const r = S.runClaudeCodeSprint(st);
          clicks++;
          sinceClick = 0;
          if (r.exhausted) exhaustedClicks++;
          if (tierRank[r.tier.id] > tierRank[maxTierSeen]) {
            maxTierSeen = r.tier.id;
            mark(`combo ${r.tier.label}`, t);
          }
        }
      }
    }
    sinceClick += DT;
    if (sinceClick > 3.2) st.comboCount = 0;

    const ev = S.tickState(st, DT);
    const stk = ST.tickStreet(st, DT, !onStreet, S.computeEconomy(st).totalCashPerSec, t * 1000, rng);
    if (stk.delivery) { S.addXp(st, stk.delivery.xp); mark('1ª entrega', t); }
    if ((ev as any).evicted) evictions++;

    // --- compras ---
    buyTimer -= DT;
    if (buyTimer <= 0) {
      buyTimer = 2;
      for (const c of S.tickQuests(st).completions) if (c.main) questLog.push([t, c.quest.title]);
      if (tickDilemmas(st, 2, rng)) { dilemmas++; resolveDilemma(st, rng() < 0.5 ? 0 : 1, S.computeEconomy(st).totalCashPerSec); }
      for (const ev of tickNemesis(st, 2, rng)) if (ev.kind === 'attack') { nemesisAttacks++; st.activeThreat = null; }
      feats += checkAchievements(st).length;
      while (st.skillPoints > 0) S.investSkillPoint(st, statKeys[statIdx++ % statKeys.length]);
      for (const round of VC_AUCTIONS) {
        if (!st.completedAuctions.includes(round.id) && st.valuation >= round.minValuation) {
          const res = S.acceptVCOffer(st, round.id, Math.min(1, round.offers.length - 1));
          if (res.ok) mark(`VC ${round.id}`, t);
        }
      }
      type Opt = { cost: number; buy: () => boolean; tag: string };
      const opts: Opt[] = [];
      for (const r of TEAM_ROLES) if (st.level >= r.unlockLevel) opts.push({ cost: S.getRoleCost(st, r.id), buy: () => S.hireRole(st, r.id), tag: 'time' });
      for (const pr of AI_PRODUCTS) if (st.level >= pr.unlockLevel) opts.push({ cost: S.getProductCost(st, pr.id), buy: () => S.upgradeProduct(st, pr.id), tag: 'produto' });
      const off = OFFICE_TIERS[st.officeTier + 1];
      if (off && st.level >= off.unlockLevel) opts.push({ cost: off.cost, buy: () => S.upgradeOffice(st), tag: `escritório ${off.tier}` });
      const home = HOMES[st.homeTier + 1];
      if (home && st.level >= home.unlockLevel) opts.push({ cost: home.cost, buy: () => S.upgradeHome(st), tag: `casa ${home.tier}` });
      for (const c of CARS) if (!st.ownedCars.includes(c.id) && st.level >= c.unlockLevel) opts.push({ cost: c.cost, buy: () => S.buyOrEquipCar(st, c.id).ok, tag: `carro ${c.tier}` });
      for (const v of VERTICALS) {
        if ((st.verticals[v.id] || 0) > 0 || st.level < v.unlockLevel) continue;
        if (v.requires && !(st.verticals[v.requires] > 0)) continue;
        opts.push({ cost: S.getVerticalCost(st, v.id), buy: () => S.openVertical(st, v.id).ok, tag: `vertical ${v.id}` });
      }
      if (canTrainModels(st) && !st.model.training) {
        try { (startModelTraining as any)(st, 1); } catch { /* sem caixa */ }
      }
      for (const room of ST.ROOMS) if (ST.buildRoom(st, room.id, S.computeEconomy(st).totalCashPerSec).ok) { rooms++; mark(`sala ${room.id} 1`, t); }
      opts.sort((a, b) => a.cost - b.cost);
      for (const o of opts) {
        if (o.cost > st.cash * 0.9) break;
        if (o.buy()) {
          purchases++;
          longestGapNoPurchase = Math.max(longestGapNoPurchase, t - lastPurchaseT);
          lastPurchaseT = t;
          if (o.tag !== 'time' && o.tag !== 'produto') mark(o.tag, t);
          if (purchases === 1) mark('1ª compra', t);
          if (purchases === 10) mark('10 compras', t);
        }
      }
      if (CAREER && !st.singularityAchieved) {
        const runT = t - runStart;
        if (t - lpCheckT >= 600) {
          const lpNow = legacyPointsForExit(st);
          const stalled = runT >= 1200 && lpNow < lpCheck * EXIT_STALL;
          lpCheckT = t;
          lpCheck = Math.max(1, lpNow);
          if ((stalled || runT >= 6 * 3600) && canExit(st).ok) {
            const lv = st.level;
            const val = st.valuation;
            const res = S.exitStartup(st);
            careerLog.push(`  ${fmt(t).padStart(7)}  Exit #${st.convergence.exits} após ${fmt(runT)} · nv ${lv} · val ${S.formatMoney(val)} · +${res.lp} LP · +${res.convergence} conv → ${st.convergence.points} (${currentEra(st).name})`);
            if (res.newEra) mark(res.newEra.name, t);
            // compra perks: o mais barato que couber, repetidamente
            for (;;) {
              const cand = LEGACY_PERKS.filter((d) => perkLevel(st, d.id) < d.maxLevel).sort((a, b) => perkCost(a, perkLevel(st, a.id)) - perkCost(b, perkLevel(st, b.id)))[0];
              if (!cand || !buyPerk(st, cand.id).ok) break;
            }
            runStart = t;
            lpCheck = 1;
            st.comboCount = 0;
          }
        }
      }
      if (st.singularityProgress !== undefined && (st.verticals['singularity_core'] || 0) > 0) {
        const r = S.boostSingularity(st);
        if (r.singularityCompleted) mark('SINGULARIDADE', t);
      }
    }

    // --- negociação periódica ---
    dealTimer -= DT;
    if (dealTimer <= 0) {
      dealTimer = 240;
      try {
        const avail = DEAL_NPCS.filter((n) => S.canTravelTo(st, n.zone).ok);
        const npc = avail.find((n) => !st.completedDeals.includes(n.id)) ?? avail[avail.length - 1];
        const res = npc ? S.completeDealReward(st, npc.id, rng() < 0.4, 1) : null;
        if (res && (res as any).cash) mark('1ª negociação', t);
      } catch { /* NPC desconhecido: ignora */ }
    }

    for (const L of [2, 5, 10, 15, 20, 30, 40, 50]) if (st.level >= L) mark(`nível ${L}`, t);
    for (const z of ZONES) if (z.unlockLevel > 1 && st.level >= z.unlockLevel) mark(`hub ${z.id}`, t);
    if (st.singularityAchieved) mark('SINGULARIDADE', t);
    if (st.model && JSON.stringify(st.model).match(/"trained":\s*[1-9]|"gen":\s*[1-9]/)) mark('1º Foundation Model', t);
    if (process.env.SIM_TRACE && Math.abs(t % 5) < 1e-9) {
      const e = S.computeEconomy(st);
      console.log(`[${fmt(t)}] nv ${st.level} caixa ${S.formatMoney(st.cash)} liq/s ${S.formatMoney(e.netCashPerSec)} clique ${S.formatMoney(e.clickCash)} xp/s ${e.xpPerSec.toFixed(0)} xpToNext ${st.xpToNext} val ${S.formatMoney(st.valuation)}`);
    }
    t += DT;
    if (st.singularityAchieved) break;
  }

  if (CAREER) {
    console.log(`\n--- carreira (${p.name}) ---`);
    for (const l of careerLog) console.log(l);
    console.log(`  agora: conv ${st.convergence.points} · ${currentEra(st).name} · nv ${st.level} · val ${S.formatMoney(st.valuation)} · exit renderia ${convergenceForExit(st)} conv`);
  }
  return {
    profile: p.name,
    marks,
    questLog,
    summary: {
      tempo: fmt(t),
      nível: st.level,
      caixa: S.formatMoney(st.cash),
      valuation: S.formatMoney(st.valuation),
      toques: clicks,
      'toques em burnout': exhaustedClicks,
      'tempo descansando em casa': `${fmt(restSeconds)} (${Math.round((restSeconds / t) * 100)}%)`,
      'tempo passeando p/ aliviar estresse': `${fmt(pauseSeconds)} (${Math.round((pauseSeconds / t) * 100)}%)`,
      'maior combo': flowTier(maxTierSeen === 'tenx' ? 20 : maxTierSeen === 'hyper' ? 10 : maxTierSeen === 'flow' ? 5 : 0).label,
      compras: purchases,
      'maior intervalo sem compra': fmt(longestGapNoPurchase),
      despejos: evictions,
      dilemas: dilemmas,
      'ataques do nêmesis': nemesisAttacks,
      conquistas: feats,
      'tempo na rua': `${fmt(streetSeconds)} (${Math.round((streetSeconds / t) * 100)}%)`,
      'missões de rua': missions,
      'salas construídas': rooms,
      supervisão: `${Math.round(st.street.supervision * 100)}%`,
    },
  };
}

for (const p of PROFILES.filter((x) => !process.env.SIM_PROFILE || x.name === process.env.SIM_PROFILE)) {
  const r = run(p, 1234);
  console.log(`\n=== Perfil ${r.profile} (${p.clickRate} toques/s, codando ${Math.round(p.codeShare * 100)}% do tempo) ===`);
  const entries = Object.entries(r.marks).sort((a, b) => a[1] - b[1]);
  for (const [k, v] of entries) console.log(`  ${fmt(v).padStart(7)}  ${k}`);
  if (process.env.SIM_QUESTS) {
    console.log('  --- missões principais');
    let prev = 0;
    for (const [qt, title] of r.questLog) { console.log(`  ${fmt(qt).padStart(7)}  (+${fmt(qt - prev)})  ${title}`); prev = qt; }
  }
  console.log('  ---');
  for (const [k, v] of Object.entries(r.summary)) console.log(`  ${k}: ${v}`);
}
