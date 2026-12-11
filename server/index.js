import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sanitizeContent } from './validate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
// Everything the site saves lives in one folder on disk (outside server/, so the
// dev file-watcher doesn't restart the server on every save). Survives restarts.
const STORAGE_DIR = path.resolve(ROOT, process.env.STORAGE_DIR || 'storage');
const DATA_FILE = path.join(STORAGE_DIR, 'content.json'); // published pages
const DRAFT_FILE = path.join(STORAGE_DIR, 'draft.json'); // editor work not yet published
const SECRET_FILE = path.join(STORAGE_DIR, '.session-secret');
const UPLOAD_DIR = path.join(STORAGE_DIR, 'uploads');
const DEFAULT_FILE = path.join(ROOT, 'src', 'data', 'defaultContent.json');
const DIST_DIR = path.join(ROOT, 'dist');

const PORT = Number(process.env.PORT) || 3001;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// One-time move of data saved by older versions (server/data, server/uploads).
for (const [from, to] of [
  [path.join(__dirname, 'data', 'content.json'), DATA_FILE],
  [path.join(__dirname, 'uploads'), UPLOAD_DIR],
]) {
  if (!fs.existsSync(from)) continue;
  if (fs.statSync(from).isDirectory()) {
    for (const f of fs.readdirSync(from)) if (!fs.existsSync(path.join(to, f))) fs.renameSync(path.join(from, f), path.join(to, f));
  } else if (!fs.existsSync(to)) fs.renameSync(from, to);
}

// Without a configured secret, keep a generated one on disk so logins survive restarts.
function loadSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  try {
    const s = fs.readFileSync(SECRET_FILE, 'utf8').trim();
    if (s) return s;
  } catch {}
  const s = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, s, { mode: 0o600 });
  return s;
}
const SESSION_SECRET = loadSecret();

const defaults = JSON.parse(fs.readFileSync(DEFAULT_FILE, 'utf8'));

// ---------- storage ----------
function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function writeJson(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file); // atomic replace
}

const removeFile = (file) => fs.rmSync(file, { force: true });

const readContent = () => readJson(DATA_FILE) ?? defaults;
const writeContent = (content) => writeJson(DATA_FILE, content);

// A draft may be half-finished (e.g. a new card without a link yet), so it is only
// checked for shape. It is never shown publicly; publishing runs the full validation.
function isDraftShape(draft) {
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return false;
  return Object.entries(defaults).every(([pageKey, pageDefaults]) => {
    const page = draft[pageKey];
    if (!page || typeof page !== 'object') return false;
    return Object.entries(pageDefaults).every(([field, def]) => (Array.isArray(def) ? Array.isArray(page[field]) : field in page));
  });
}

// ---------- auth ----------
const sign = (value) => crypto.createHmac('sha256', SESSION_SECRET).update(value).digest('hex');

function issueToken() {
  const exp = String(Date.now() + TOKEN_TTL_MS);
  return `${exp}.${sign(exp)}`;
}

function verifyToken(token) {
  const [exp, sig] = String(token || '').split('.');
  if (!exp || !sig) return false;
  const expected = Buffer.from(sign(exp));
  const given = Buffer.from(sig);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected) && Number(exp) > Date.now();
}

function passwordMatches(input) {
  if (!ADMIN_PASSWORD) return false;
  const a = crypto.createHash('sha256').update(String(input)).digest();
  const b = crypto.createHash('sha256').update(ADMIN_PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}

function requireAuth(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  if (!verifyToken(token)) return res.status(401).json({ error: 'Please log in again.' });
  next();
}

// Simple brute-force protection: 5 failed logins per IP per 15 minutes.
const failures = new Map();
function tooManyFailures(ip) {
  const entry = failures.get(ip);
  if (!entry || entry.until < Date.now()) return false;
  return entry.count >= 5;
}
function recordFailure(ip) {
  const entry = failures.get(ip);
  if (!entry || entry.until < Date.now()) failures.set(ip, { count: 1, until: Date.now() + 15 * 60 * 1000 });
  else entry.count += 1;
}

// ---------- uploads ----------
const ALLOWED_TYPES = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
};

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => cb(null, crypto.randomBytes(12).toString('hex') + ALLOWED_TYPES[file.mimetype]),
  }),
  limits: { fileSize: 300 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_TYPES[file.mimetype]) cb(null, true);
    else cb(new Error('Only images (PNG, JPG, GIF, WEBP) and videos (MP4, WEBM, MOV) are allowed.'));
  },
});

// ---------- app ----------
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

app.get('/api/content', (_req, res) => {
  res.set('Cache-Control', 'no-store').json(readContent());
});

app.post('/api/login', (req, res) => {
  const ip = req.ip;
  if (!ADMIN_PASSWORD) return res.status(503).json({ error: 'Admin password is not set on the server (ADMIN_PASSWORD).' });
  if (tooManyFailures(ip)) return res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' });
  if (!passwordMatches(req.body?.password)) {
    recordFailure(ip);
    return res.status(401).json({ error: 'Wrong password.' });
  }
  failures.delete(ip);
  res.json({ token: issueToken() });
});

app.put('/api/content', requireAuth, (req, res) => {
  const result = sanitizeContent(req.body, defaults);
  if (result.error) return res.status(400).json({ error: result.error });
  writeContent(result.content);
  removeFile(DRAFT_FILE);
  res.json(result.content);
});

app.post('/api/content/reset', requireAuth, (_req, res) => {
  writeContent(defaults);
  removeFile(DRAFT_FILE);
  res.json(defaults);
});

// The editor's working copy, autosaved so unpublished changes survive restarts.
app.get('/api/draft', requireAuth, (_req, res) => {
  res.set('Cache-Control', 'no-store').json({ draft: readJson(DRAFT_FILE) });
});

app.put('/api/draft', requireAuth, (req, res) => {
  if (!isDraftShape(req.body)) return res.status(400).json({ error: 'Invalid draft.' });
  writeJson(DRAFT_FILE, req.body);
  res.json({ ok: true });
});

app.delete('/api/draft', requireAuth, (_req, res) => {
  removeFile(DRAFT_FILE);
  res.json({ ok: true });
});

app.post('/api/upload', requireAuth, (req, res) => {
  upload.single('file')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: 'No file received.' });
    res.json({ src: `/uploads/${req.file.filename}` });
  });
});

app.use('/uploads', express.static(UPLOAD_DIR, { setHeaders: (res) => res.set('X-Content-Type-Options', 'nosniff') }));

// Serve the built React app in production.
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(DIST_DIR, 'index.html')));
}

app.listen(PORT, () => {
  console.log(`KVS portal server running on http://localhost:${PORT}`);
  console.log(`Saving data in ${STORAGE_DIR}`);
  if (!ADMIN_PASSWORD) console.warn('WARNING: ADMIN_PASSWORD is not set — the admin page will refuse all logins.');
});
