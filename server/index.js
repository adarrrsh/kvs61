import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sanitizeContent } from './validate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'content.json');
const DEFAULT_FILE = path.join(ROOT, 'src', 'data', 'defaultContent.json');
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const DIST_DIR = path.join(ROOT, 'dist');

const PORT = Number(process.env.PORT) || 3001;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
// If no secret is configured, a random one is used (logins reset when the server restarts).
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const defaults = JSON.parse(fs.readFileSync(DEFAULT_FILE, 'utf8'));

// ---------- storage ----------
function readContent() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    return defaults;
  }
}

function writeContent(content) {
  const tmp = `${DATA_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(content, null, 2));
  fs.renameSync(tmp, DATA_FILE); // atomic replace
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
  res.json(result.content);
});

app.post('/api/content/reset', requireAuth, (_req, res) => {
  writeContent(defaults);
  res.json(defaults);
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
  if (!ADMIN_PASSWORD) console.warn('WARNING: ADMIN_PASSWORD is not set — the admin page will refuse all logins.');
});
