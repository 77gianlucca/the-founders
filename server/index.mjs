import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, 'db.json');
const PORT = Number(process.env.FOUNDERS_API_PORT || 3001);

const DEFAULT_DB = {
  players: {
    'r1': { id: 'r1', handle: '@lucas.ai', startupName: 'NeuralFlow', level: 32, valuation: 18_500_000, zone: 'courchevel', contracts: 2, updatedAt: Date.now() },
    'r2': { id: 'r2', handle: '@sofia.ventures', startupName: 'AetherLabs', level: 38, valuation: 64_000_000, zone: 'courchevel', contracts: 4, updatedAt: Date.now() },
    'r3': { id: 'r3', handle: '@diego_closer', startupName: 'ScaleVoice AI', level: 36, valuation: 42_000_000, zone: 'silicon_valley', contracts: 3, updatedAt: Date.now() },
    'r4': { id: 'r4', handle: '@marina.saas', startupName: 'PromptForge', level: 44, valuation: 145_000_000, zone: 'silicon_valley', contracts: 5, updatedAt: Date.now() },
    'r5': { id: 'r5', handle: '@kenji_gpu', startupName: 'TensorCore', level: 47, valuation: 310_000_000, zone: 'china', contracts: 6, updatedAt: Date.now() },
    'r6': { id: 'r6', handle: '@rafael.unicorn', startupName: 'OmniAgent OS', level: 52, valuation: 890_000_000, zone: 'china', contracts: 8, updatedAt: Date.now() },
  },
  saves: {},
  feed: [
    { id: 'f1', text: '@rafael.unicorn fechou Consórcio GPU em Shenzhen (+55% MRR)', zone: 'china', ts: Date.now() - 120000 },
    { id: 'f2', text: '@sofia.ventures assinou com Maison Moreau no Inverno de Courchevel', zone: 'courchevel', ts: Date.now() - 60000 },
    { id: 'f3', text: '@marina.saas levantou Series A na Sand Hill Road ($145M Valuation)', zone: 'silicon_valley', ts: Date.now() - 25000 },
  ],
};

function loadDb() {
  try {
    if (!fs.existsSync(DB_PATH)) {
      fs.writeFileSync(DB_PATH, JSON.stringify(DEFAULT_DB, null, 2));
      return structuredClone(DEFAULT_DB);
    }
    return JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
  } catch {
    return structuredClone(DEFAULT_DB);
  }
}

function saveDb(db) {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
  } catch (err) {
    console.error('Failed to persist db.json:', err);
  }
}

const MACRO_EVENTS = [
  { id: 'ai_boom', title: 'AI Enterprise Boom', desc: 'Demanda corporativa por agentes dispara: +25% MRR global.', mrrMult: 1.25, gpuCostMult: 1.0, valuationMult: 1.1 },
  { id: 'gpu_shortage', title: 'Escassez de GPUs', desc: 'Cluster caro no Ocidente — negociar em Shenzhen vale ouro!', mrrMult: 1.0, gpuCostMult: 1.3, valuationMult: 0.9 },
  { id: 'courchevel_summit', title: 'Alpine Founders Summit', desc: 'Bilionários reunidos nos Alpes: bônus de reputação em Courchevel.', mrrMult: 1.15, gpuCostMult: 0.95, valuationMult: 1.0 },
  { id: 'vc_frenzy', title: 'Sand Hill Road Frenzy', desc: 'VCs acelerando cheques: múltiplos de Valuation +20%.', mrrMult: 1.1, gpuCostMult: 1.0, valuationMult: 1.2 },
];

let db = loadDb();

function getActiveMacroEvent() {
  const idx = Math.floor(Date.now() / (1000 * 60 * 3)) % MACRO_EVENTS.length;
  return MACRO_EVENTS[idx];
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 512_000) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    return res.end();
  }

  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);

  try {
    if (req.method === 'GET' && url.pathname === '/api/health') {
      return sendJson(res, 200, { ok: true, playersOnline: Object.keys(db.players).length, macro: getActiveMacroEvent() });
    }

    if (req.method === 'GET' && url.pathname === '/api/world-state') {
      const leaderboard = Object.values(db.players)
        .sort((a, b) => b.valuation - a.valuation)
        .slice(0, 25);
      return sendJson(res, 200, {
        macro: getActiveMacroEvent(),
        leaderboard,
        feed: db.feed.slice(-10).reverse(),
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/sync') {
      const body = await readBody(req);
      const { playerId, state } = body;
      if (!playerId || !state) return sendJson(res, 400, { error: 'Missing playerId or state' });

      db.saves[playerId] = { state, updatedAt: Date.now() };
      db.players[playerId] = {
        id: playerId,
        handle: `@${String(state.founderName || 'founder').toLowerCase().replace(/\s+/g, '')}`,
        startupName: String(state.startupName || 'NexusAI'),
        level: Number(state.level || 1),
        valuation: Number(state.valuation || 50_000),
        zone: String(state.currentZone || 'city'),
        contracts: Array.isArray(state.completedDeals) ? state.completedDeals.length : 0,
        updatedAt: Date.now(),
      };
      saveDb(db);
      return sendJson(res, 200, { ok: true, macro: getActiveMacroEvent() });
    }

    if (req.method === 'POST' && url.pathname === '/api/feed') {
      const body = await readBody(req);
      const { text, zone } = body;
      if (!text) return sendJson(res, 400, { error: 'Missing text' });
      db.feed.push({
        id: `f_${Date.now()}`,
        text: String(text).slice(0, 180),
        zone: String(zone || 'city'),
        ts: Date.now(),
      });
      if (db.feed.length > 40) db.feed = db.feed.slice(-40);
      saveDb(db);
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'GET' && url.pathname.startsWith('/api/save/')) {
      const playerId = decodeURIComponent(url.pathname.slice('/api/save/'.length));
      const record = db.saves[playerId];
      if (!record) return sendJson(res, 404, { error: 'Not found' });
      return sendJson(res, 200, record);
    }

    return sendJson(res, 404, { error: 'Route not found' });
  } catch (err) {
    return sendJson(res, 500, { error: String(err) });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`THE FOUNDERS Backend API listening on http://127.0.0.1:${PORT}`);
});
