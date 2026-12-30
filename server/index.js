import http from 'node:http';
import fs from 'node:fs/promises';
import { existsSync, createReadStream } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const PUBLIC_DIR = path.join(ROOT, 'public');
const DIST_DIR = path.join(ROOT, 'dist');

const IS_PROD = process.argv.includes('--prod');
const PORT = Number(process.env.PORT || (IS_PROD ? 4173 : 3123));

const ALLOWED_DATA_FILES = new Set([
  'closet.json',
  'ratings.json',
  'state.json',
  'weather.json',
]);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

async function ensureDataDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

async function readJson(file, fallback) {
  const full = path.join(DATA_DIR, file);
  try {
    const raw = await fs.readFile(full, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

const writeQueues = new Map();

function writeJson(file, data) {
  const prev = writeQueues.get(file) || Promise.resolve();
  const next = prev.catch(() => {}).then(async () => {
    await ensureDataDir();
    const full = path.join(DATA_DIR, file);
    const tmp = `${full}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf-8');
    await fs.rename(tmp, full);
  });
  writeQueues.set(file, next);
  return next;
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readBody(req) {
  const chunks = [];
  for await (const ch of req) chunks.push(ch);
  const text = Buffer.concat(chunks).toString('utf-8');
  return text ? JSON.parse(text) : {};
}

async function serveStatic(res, filePath, noCache = false) {
  if (!existsSync(filePath)) return false;
  const stat = await fs.stat(filePath);
  if (!stat.isFile()) return false;
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': noCache || ext === '.html' ? 'no-cache' : 'public, max-age=3600',
  });
  createReadStream(filePath).pipe(res);
  return true;
}

const DEFAULT_STATE = {
  location: null,
  onboardingDone: false,
  savedLooks: [],
  plannedDays: {},
  wornDays: {},
  occasionOverrides: {},
  fallbackTempF: null,
};

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url, `http://localhost:${PORT}`);
    const pathname = decodeURIComponent(urlObj.pathname);

    // CORS for local dev
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    // API routes
    if (pathname === '/api/bootstrap' && req.method === 'GET') {
      const [closet, ratings, state, weather] = await Promise.all([
        readJson('closet.json', []),
        readJson('ratings.json', []),
        readJson('state.json', DEFAULT_STATE),
        readJson('weather.json', {}),
      ]);
      sendJson(res, 200, {
        closet,
        ratings,
        state: { ...DEFAULT_STATE, ...state },
        weather,
      });
      return;
    }

    if (pathname.startsWith('/api/data/')) {
      const name = pathname.slice('/api/data/'.length);
      if (!ALLOWED_DATA_FILES.has(name)) {
        sendJson(res, 404, { error: 'Unknown data file' });
        return;
      }
      if (req.method === 'GET') {
        const fb = name === 'closet.json' || name === 'ratings.json' ? [] : {};
        const data = await readJson(name, fb);
        sendJson(res, 200, data);
        return;
      }
      if (req.method === 'PUT' || req.method === 'POST') {
        const body = await readBody(req);
        await writeJson(name, body);
        sendJson(res, 200, { ok: true });
        return;
      }
    }

    // Static pictures & thumbs from public/ (no-cache so Step B pressed photos appear immediately)
    if (pathname.startsWith('/pictures/') || pathname.startsWith('/thumbs/')) {
      const safeRel = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
      const full = path.join(PUBLIC_DIR, safeRel);
      if (full.startsWith(PUBLIC_DIR) && (await serveStatic(res, full, true))) return;
    }

    // Production static bundle from dist/
    if (IS_PROD) {
      const safeRel = path.normalize(pathname === '/' ? '/index.html' : pathname).replace(/^(\.\.[/\\])+/, '');
      const full = path.join(DIST_DIR, safeRel);
      if (full.startsWith(DIST_DIR) && (await serveStatic(res, full))) return;
      // SPA fallback
      const indexHtml = path.join(DIST_DIR, 'index.html');
      if (await serveStatic(res, indexHtml)) return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  } catch (err) {
    console.error(err);
    sendJson(res, 500, { error: err.message || 'Internal error' });
  }
});

const HOST = process.env.HOST || '0.0.0.0';

server.listen(PORT, HOST, () => {
  console.log(`My Closet server running at http://localhost:${PORT} (${IS_PROD ? 'prod' : 'api'})`);
});
