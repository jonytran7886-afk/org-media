import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { root } from '../ai/document-parser.js';

const PIN_IDLE_TTL_MS = 30 * 60 * 1000;
const PIN_LOCK_DURATION_MS = 60 * 1000;
const PIN_MAX_ATTEMPTS = 5;
const COOKIE_NAME = 'ovn_str_session';
const DEFAULT_PIN_STORE_PATH = path.join(root, 'server/.cache/strategy-pin.json');

function parseCookies(header) {
  const out = {};
  if (!header || typeof header !== 'string') return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function hashPin(pin, saltHex) {
  return crypto.scryptSync(pin, Buffer.from(saltHex, 'hex'), 32).toString('hex');
}

function safeEqualStr(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isSameOriginRequest(req) {
  const origin = req.get('origin');
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const hostHeader = String(req.get('x-forwarded-host') || req.get('host') || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    return Boolean(hostHeader && originHost === hostHeader);
  } catch {
    return false;
  }
}

export function createStrategyAccessRouter({
  pinStorePath = DEFAULT_PIN_STORE_PATH,
  envPinGetter = () => String(process.env.STRATEGY_PIN || '').trim(),
} = {}) {
  const router = express.Router();
  const pinSessions = new Map();
  const attempts = new Map();
  const rates = new Map();

  function rateLimit(key, maxPerMin) {
    const now = Date.now();
    for (const [k, v] of rates) if (v.until < now) rates.delete(k);
    const entry = rates.get(key) || { count: 0, until: now + 60000 };
    rates.set(key, entry);
    return ++entry.count <= maxPerMin;
  }

  function cleanExpiredSessions() {
    const now = Date.now();
    for (const [sid, sess] of pinSessions) {
      if (sess.expiresAt <= now) pinSessions.delete(sid);
    }
    for (const [k, st] of attempts) {
      if (st.lockedUntil <= now && now - st.lastAttemptAt > 15 * 60 * 1000) attempts.delete(k);
    }
  }

  async function readStoredPinRecord() {
    try {
      const raw = await fs.readFile(pinStorePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
        return parsed;
      }
      return null;
    } catch (err) {
      if (err && err.code === 'ENOENT') return null;
      throw err;
    }
  }

  async function getPinMode() {
    const envPin = envPinGetter();
    if (/^\d{6}$/.test(envPin)) {
      return { configured: true, source: 'env', envPin };
    }
    const stored = await readStoredPinRecord();
    if (stored) {
      return { configured: true, source: 'store', stored };
    }
    return { configured: false, source: 'none' };
  }

  function extractToken(req) {
    const authHeader = req.get('authorization');
    const bearer = authHeader ? authHeader.match(/^Bearer (.{1,256})$/i)?.[1] : '';
    const custom = req.get('x-strategy-token');
    const cookies = parseCookies(req.get('cookie'));
    return bearer || custom || cookies[COOKIE_NAME] || '';
  }

  function resolvePinSession(req) {
    cleanExpiredSessions();
    const sid = extractToken(req);
    if (!sid || !/^[a-f0-9]{64}$/.test(sid)) return null;
    const sess = pinSessions.get(sid);
    if (!sess || sess.expiresAt <= Date.now()) {
      if (sess) pinSessions.delete(sid);
      return null;
    }
    sess.lastActivityAt = Date.now();
    sess.expiresAt = sess.lastActivityAt + PIN_IDLE_TTL_MS;
    return { sid, sess };
  }

  function setSessionCookie(req, res, sid) {
    const isHttps = req.secure || req.get('x-forwarded-proto') === 'https';
    const parts = [`${COOKIE_NAME}=${encodeURIComponent(sid)}`, 'Path=/', 'HttpOnly'];
    if (isHttps) {
      parts.push('SameSite=None', 'Secure', 'Partitioned');
    } else {
      parts.push('SameSite=Lax');
    }
    res.setHeader('Set-Cookie', parts.join('; '));
  }

  function clearSessionCookie(req, res) {
    const isHttps = req.secure || req.get('x-forwarded-proto') === 'https';
    const parts = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
    if (isHttps) {
      parts.push('SameSite=None', 'Secure', 'Partitioned');
    } else {
      parts.push('SameSite=Lax');
    }
    res.setHeader('Set-Cookie', parts.join('; '));
  }

  function issuePinSession(req, res) {
    cleanExpiredSessions();
    const sid = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    const expiresAt = now + PIN_IDLE_TTL_MS;
    pinSessions.set(sid, { createdAt: now, lastActivityAt: now, expiresAt });
    setSessionCookie(req, res, sid);
    return { sid, expiresAt };
  }

  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!rateLimit('str-ip:' + req.ip, 120)) {
      return res.status(429).json({ error: 'Có quá nhiều yêu cầu. Vui lòng thử lại sau một phút.' });
    }
    if (req.method !== 'GET' && !isSameOriginRequest(req)) {
      return res.status(403).json({ error: 'Nguồn gốc yêu cầu không hợp lệ.' });
    }
    next();
  });

  router.get('/status', async (req, res) => {
    const mode = await getPinMode();
    const attemptKey = `ip:${req.ip}`;
    const att = attempts.get(attemptKey);
    const lockRemainingSec =
      att && att.lockedUntil > Date.now() ? Math.ceil((att.lockedUntil - Date.now()) / 1000) : 0;
    const activeSess = resolvePinSession(req);
    res.json({
      pinConfigured: mode.configured,
      pinMode: mode.configured ? 'verify' : 'setup',
      unlocked: Boolean(activeSess),
      expiresAt: activeSess ? activeSess.sess.expiresAt : null,
      lockRemainingSec,
    });
  });

  router.post('/pin/setup', express.json({ limit: '4kb' }), async (req, res) => {
    const mode = await getPinMode();
    if (mode.configured) {
      return res.status(403).json({ error: 'Mã PIN khu vực Chiến lược đã được thiết lập trước đó.' });
    }
    const pin = String(req.body?.pin ?? '').trim();
    if (!/^\d{6}$/.test(pin)) {
      return res.status(400).json({ error: 'Mã PIN phải gồm đúng 6 chữ số.' });
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPin(pin, salt);
    await fs.mkdir(path.dirname(pinStorePath), { recursive: true });
    await fs.writeFile(
      pinStorePath,
      JSON.stringify({ salt, hash, createdAt: Date.now() }),
      { mode: 0o600 }
    );

    const { sid, expiresAt } = issuePinSession(req, res);
    res.json({ unlocked: true, expiresAt, unlockToken: sid, pinConfigured: true });
  });

  router.post('/pin/verify', express.json({ limit: '4kb' }), async (req, res) => {
    const mode = await getPinMode();
    if (!mode.configured) {
      return res.status(409).json({ error: 'Mã PIN chưa được thiết lập lần đầu.', pinMode: 'setup' });
    }

    const attemptKey = `ip:${req.ip}`;
    const now = Date.now();
    const att = attempts.get(attemptKey) || { count: 0, lockedUntil: 0, lastAttemptAt: 0 };
    if (att.lockedUntil > now) {
      const lockRemainingSec = Math.ceil((att.lockedUntil - now) / 1000);
      return res.status(429).json({
        error: `Bạn đã nhập sai quá 5 lần. Vui lòng thử lại sau ${lockRemainingSec} giây.`,
        lockRemainingSec,
      });
    }

    const pin = String(req.body?.pin ?? '').trim();
    if (!/^\d{6}$/.test(pin)) {
      return res.status(400).json({ error: 'Mã PIN không chính xác. Vui lòng thử lại.' });
    }

    let ok = false;
    if (mode.source === 'env') {
      ok = safeEqualStr(pin, mode.envPin);
    } else if (mode.source === 'store' && mode.stored) {
      const candidate = hashPin(pin, mode.stored.salt);
      ok = safeEqualStr(candidate, mode.stored.hash);
    }

    if (!ok) {
      att.count += 1;
      att.lastAttemptAt = now;
      if (att.count >= PIN_MAX_ATTEMPTS) {
        att.lockedUntil = now + PIN_LOCK_DURATION_MS;
        att.count = 0;
        attempts.set(attemptKey, att);
        return res.status(429).json({
          error: 'Bạn đã nhập sai 5 lần liên tiếp. Tạm khóa trong 60 giây.',
          lockRemainingSec: 60,
        });
      }
      attempts.set(attemptKey, att);
      return res.status(401).json({
        error: 'Mã PIN không chính xác. Vui lòng thử lại.',
        attemptsRemaining: PIN_MAX_ATTEMPTS - att.count,
      });
    }

    attempts.delete(attemptKey);
    const { sid, expiresAt } = issuePinSession(req, res);
    res.json({ unlocked: true, expiresAt, unlockToken: sid });
  });

  router.post('/ping', (req, res) => {
    const activeSess = resolvePinSession(req);
    if (!activeSess) {
      clearSessionCookie(req, res);
      return res.status(403).json({ unlocked: false, error: 'Phiên mở khóa chiến lược đã hết hạn.' });
    }
    res.json({ unlocked: true, expiresAt: activeSess.sess.expiresAt });
  });

  router.post('/lock', (req, res) => {
    const sid = extractToken(req);
    if (sid) pinSessions.delete(sid);
    clearSessionCookie(req, res);
    res.json({ unlocked: false });
  });

  router.use((error, _req, res, _next) => {
    res.status(error?.type === 'entity.too.large' ? 413 : 400).json({ error: 'Yêu cầu không hợp lệ.' });
  });

  return router;
}
