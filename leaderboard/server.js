/* ============ Bongdroid leaderboard server ============
 * Zero dependencies. Node 16+.
 *
 *   node leaderboard/server.js        -> http://localhost:8080
 *   PORT=3000 node leaderboard/server.js
 *
 * Serves the game (files live one folder up) and a shared top-10
 * leaderboard at GET/POST /api/scores, persisted to leaderboard/scores.json
 * ========================================================== */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 8080;
const ROOT = path.resolve(__dirname, '..');          // game files live here
const SCORES_FILE = path.join(__dirname, 'scores.json');
const MAX_ENTRIES = 50;
const TOP_N = 10;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8',
};

function loadScores() {
  try {
    const raw = JSON.parse(fs.readFileSync(SCORES_FILE, 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveScores(list) {
  const sorted = list
    .filter(e => e && typeof e.score === 'number' && typeof e.name === 'string')
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_ENTRIES);
  fs.writeFile(SCORES_FILE, JSON.stringify(sorted, null, 2), err => {
    if (err) console.error('[bongdroid] failed to save scores:', err.message);
  });
}

function sendJSON(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function handleScores(req, res) {
  if (req.method === 'GET') {
    return sendJSON(res, 200, loadScores().slice(0, TOP_N));
  }
  if (req.method === 'POST') {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 10_000) req.destroy(); // sanity cap
    });
    req.on('end', () => {
      let entry;
      try { entry = JSON.parse(body); } catch { return sendJSON(res, 400, { error: 'bad json' }); }
      const name = String(entry && entry.name || '').trim().slice(0, 14) || 'ANON';
      const score = Math.floor(Number(entry && entry.score));
      if (!Number.isFinite(score) || score < 0 || score > 10_000_000) {
        return sendJSON(res, 400, { error: 'bad score' });
      }
      const list = loadScores();
      list.push({ name, score, ts: Date.now() });
      saveScores(list);
      const top = loadScores().slice(0, TOP_N);
      sendJSON(res, 200, { ok: true, rank: list.findIndex(e => e.name === name && e.score === score) + 1 || null, top });
    });
    return;
  }
  sendJSON(res, 405, { error: 'method not allowed' });
}

function serveStatic(req, res) {
  let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';
  const filePath = path.resolve(ROOT, '.' + urlPath);
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403); return res.end('forbidden');
  }
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('404 not found'); }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  if (req.url && req.url.startsWith('/api/scores')) return handleScores(req, res);
  if (req.method === 'OPTIONS') { // CORS preflight for the scores API
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    return res.end();
  }
  serveStatic(req, res);
});

server.listen(PORT, () => {
  console.log(` Bongdroid is live:  http://localhost:${PORT}`);
  console.log(` Leaderboard:        GET/POST http://localhost:${PORT}/api/scores`);
  console.log(` Scores stored at:   ${SCORES_FILE}`);
});