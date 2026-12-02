import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getAIConfig } from '../ai/ai-config.js';
import { root } from '../ai/document-parser.js';
import {
  analyzeContentWithAI,
  isContentAIConfigured,
  runContentToolWithAI,
} from './content-ai-service.js';
import { TOOL_ACTIONS } from './content-ai-prompt.js';

const PIN_IDLE_TTL_MS = 30 * 60 * 1000;
const PIN_LOCK_DURATION_MS = 60 * 1000;
const PIN_MAX_ATTEMPTS = 5;
const COOKIE_NAME = 'ovn_cw_session';
const PIN_STORE_PATH = path.join(root, 'server/.cache/content-pin.json');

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
    const hostHeader = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim().toLowerCase();
    return Boolean(hostHeader && originHost === hostHeader);
  } catch {
    return false;
  }
}

export function createContentWorkspaceRouter({
  verifyToken,
  analyzeFn = analyzeContentWithAI,
  toolFn = runContentToolWithAI,
  aiConfiguredFn = isContentAIConfigured,
  config = getAIConfig(),
  pinStorePath = PIN_STORE_PATH,
} = {}) {
  const router = express.Router();
  const pinSessions = new Map();
  const attempts = new Map();
  const rates = new Map();

  const resolvedProjectId = config?.projectId || getAIConfig().projectId;
  const verifyFirebase =
    verifyToken ||
    (async (token) => {
      const appName = `organic-cw-${resolvedProjectId}`;
      const app =
        getApps().find((a) => a.name === appName) ||
        initializeApp({ projectId: resolvedProjectId }, appName);
      return getAuth(app).verifyIdToken(token);
    });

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
    const envPin = String(process.env.CONTENT_WORKSPACE_PIN || '').trim();
    if (/^\d{6}$/.test(envPin)) {
      return { configured: true, source: 'env', envPin };
    }
    const stored = await readStoredPinRecord();
    if (stored) {
      return { configured: true, source: 'store', stored };
    }
    return { configured: false, source: 'none' };
  }

  async function verifyRequestUser(req) {
    const authHeader = req.get('authorization');
    if (!authHeader) return { user: null, authError: null };
    const token = authHeader.match(/^Bearer (.{1,8000})$/i)?.[1];
    if (!token) return { user: null, authError: 'token_invalid' };
    try {
      const decoded = await verifyFirebase(token);
      if (!decoded?.uid) return { user: null, authError: 'token_invalid' };
      if (!decoded.email_verified) return { user: null, authError: 'email_unverified' };
      const domains = Array.isArray(config?.domains) ? config.domains : [];
      if (domains.length && !domains.includes(decoded.email?.split('@')[1]?.toLowerCase())) {
        return { user: null, authError: 'domain_forbidden' };
      }
      return { user: decoded, authError: null };
    } catch (err) {
      console.warn('[content-workspace] ID token verification failed:', err?.code || err?.message || 'unknown');
      return { user: null, authError: 'token_invalid' };
    }
  }

  async function requireVerifiedUser(req, res) {
    const { user, authError } = await verifyRequestUser(req);
    if (!user) {
      const message =
        authError === 'domain_forbidden'
          ? 'Tài khoản Google hiện tại không thuộc tên miền nội bộ được cấp quyền.'
          : authError === 'email_unverified'
          ? 'Tài khoản Google hiện tại chưa xác minh email.'
          : 'Vui lòng đăng nhập tài khoản Google đã xác minh để truy cập phân hệ.';
      res.status(401).json({ error: message, authError: authError || 'missing_token' });
      return null;
    }
    return user;
  }

  function resolvePinSession(req, uid) {
    cleanExpiredSessions();
    const cookies = parseCookies(req.get('cookie'));
    const tokenFromHeader = req.get('x-content-token');
    const sid = tokenFromHeader || cookies[COOKIE_NAME] || '';
    if (!sid || !/^[a-f0-9]{64}$/.test(sid)) return null;
    const sess = pinSessions.get(sid);
    if (!sess || sess.uid !== uid || sess.expiresAt <= Date.now()) {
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

  function issuePinSession(req, res, uid) {
    cleanExpiredSessions();
    for (const [k, v] of pinSessions) {
      if (v.uid === uid) pinSessions.delete(k);
    }
    const sid = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    const expiresAt = now + PIN_IDLE_TTL_MS;
    pinSessions.set(sid, { uid, createdAt: now, lastActivityAt: now, expiresAt });
    setSessionCookie(req, res, sid);
    return { sid, expiresAt };
  }

  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!rateLimit('cw-ip:' + req.ip, 120)) {
      return res.status(429).json({ error: 'Có quá nhiều yêu cầu. Vui lòng thử lại sau một phút.' });
    }
    if (req.method !== 'GET' && !isSameOriginRequest(req)) {
      return res.status(403).json({ error: 'Nguồn gốc yêu cầu không hợp lệ.' });
    }
    next();
  });

  router.get('/status', async (req, res) => {
    const mode = await getPinMode();
    const { user, authError } = await verifyRequestUser(req);
    const attemptKey = user ? `uid:${user.uid}` : `ip:${req.ip}`;
    const att = attempts.get(attemptKey);
    const lockRemainingSec = att && att.lockedUntil > Date.now() ? Math.ceil((att.lockedUntil - Date.now()) / 1000) : 0;
    const activeSess = user ? resolvePinSession(req, user.uid) : null;
    res.json({
      pinConfigured: mode.configured,
      pinMode: mode.configured ? 'verify' : 'setup',
      authenticated: Boolean(user),
      authError,
      unlocked: Boolean(activeSess),
      expiresAt: activeSess ? activeSess.sess.expiresAt : null,
      lockRemainingSec,
      aiConfigured: aiConfiguredFn(),
    });
  });

  router.post('/pin/setup', express.json({ limit: '4kb' }), async (req, res) => {
    const user = await requireVerifiedUser(req, res);
    if (!user) return;

    const mode = await getPinMode();
    if (mode.configured) {
      return res.status(403).json({ error: 'Mã PIN đã được thiết lập trước đó.' });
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
      JSON.stringify({ salt, hash, createdAt: Date.now(), configuredByUid: user.uid }),
      { mode: 0o600 }
    );

    const { sid, expiresAt } = issuePinSession(req, res, user.uid);
    res.json({ unlocked: true, expiresAt, unlockToken: sid, pinConfigured: true });
  });

  router.post('/pin/verify', express.json({ limit: '4kb' }), async (req, res) => {
    const user = await requireVerifiedUser(req, res);
    if (!user) return;

    const mode = await getPinMode();
    if (!mode.configured) {
      return res.status(409).json({ error: 'Mã PIN chưa được thiết lập lần đầu.', pinMode: 'setup' });
    }

    const attemptKey = `uid:${user.uid}`;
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
    const { sid, expiresAt } = issuePinSession(req, res, user.uid);
    res.json({ unlocked: true, expiresAt, unlockToken: sid });
  });

  router.post('/ping', async (req, res) => {
    const user = await requireVerifiedUser(req, res);
    if (!user) return;
    const activeSess = resolvePinSession(req, user.uid);
    if (!activeSess) {
      clearSessionCookie(req, res);
      return res.status(403).json({ unlocked: false, error: 'Phiên mở khóa đã hết hạn.' });
    }
    res.json({ unlocked: true, expiresAt: activeSess.sess.expiresAt });
  });

  router.post('/lock', async (req, res) => {
    const cookies = parseCookies(req.get('cookie'));
    const tokenFromHeader = req.get('x-content-token');
    const sid = tokenFromHeader || cookies[COOKIE_NAME];
    if (sid) pinSessions.delete(sid);
    clearSessionCookie(req, res);
    res.json({ unlocked: false });
  });

  router.post('/analyze', express.json({ limit: '128kb' }), async (req, res) => {
    const user = await requireVerifiedUser(req, res);
    if (!user) return;
    const activeSess = resolvePinSession(req, user.uid);
    if (!activeSess) {
      return res.status(403).json({ error: 'Phân hệ đang bị khóa hoặc hết phiên làm việc. Vui lòng nhập mã PIN để tiếp tục.' });
    }
    if (!rateLimit('cw-ai:' + user.uid, config.rpm)) {
      return res.status(429).json({ error: 'Bạn thao tác AI quá nhanh. Vui lòng đợi một lát và thử lại.' });
    }
    const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText.trim() : '';
    if (!rawText || rawText.length > 60000) {
      return res.status(400).json({ error: 'Nội dung phân tích không hợp lệ hoặc vượt quá 60.000 ký tự.' });
    }
    if (!aiConfiguredFn()) {
      return res.status(503).json({
        error: 'Dịch vụ AI chưa được cấu hình API Key trên máy chủ. Nội dung gốc đã được lưu bản nháp an toàn.',
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeout);
    req.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    const started = Date.now();
    try {
      const result = await analyzeFn({ rawText, signal: controller.signal });
      console.info(
        JSON.stringify({
          event: 'organic_content_ai',
          action: 'analyze',
          provider: result.provider,
          model: result.model,
          durationMs: Date.now() - started,
          count: result.items?.length || 0,
        })
      );
      res.json({
        analysisType: result.analysisType,
        items: result.items,
        expiresAt: activeSess.sess.expiresAt,
      });
    } catch (error) {
      const status = error?.status === 503 ? 503 : error?.status === 429 ? 429 : 502;
      const message =
        controller.signal.aborted
          ? 'Yêu cầu phân tích AI đã hết thời gian chờ. Nội dung gốc vẫn được giữ an toàn.'
          : status === 503
          ? 'Dịch vụ AI chưa được cấu hình trên máy chủ. Nội dung gốc đã được lưu bản nháp.'
          : status === 429
          ? 'AI đang chạm giới hạn lượt hoặc hạn mức. Nội dung gốc vẫn được giữ an toàn để bạn phân tích lại sau.'
          : 'Không thể phân tích nội dung lúc này. Nội dung gốc đã được giữ an toàn.';
      res.status(status).json({ error: message });
    } finally {
      clearTimeout(timer);
    }
  });

  router.post('/tool', express.json({ limit: '128kb' }), async (req, res) => {
    const user = await requireVerifiedUser(req, res);
    if (!user) return;
    const activeSess = resolvePinSession(req, user.uid);
    if (!activeSess) {
      return res.status(403).json({ error: 'Phân hệ đang bị khóa hoặc hết phiên làm việc. Vui lòng nhập mã PIN để tiếp tục.' });
    }
    if (!rateLimit('cw-ai:' + user.uid, config.rpm)) {
      return res.status(429).json({ error: 'Bạn thao tác AI quá nhanh. Vui lòng đợi một lát và thử lại.' });
    }
    const action = String(req.body?.action || '').trim();
    if (!TOOL_ACTIONS[action]) {
      return res.status(400).json({ error: 'Tác vụ AI không hợp lệ.' });
    }
    const item = req.body?.item;
    if (!item || typeof item !== 'object') {
      return res.status(400).json({ error: 'Thiếu dữ liệu kịch bản cần xử lý.' });
    }
    if (!aiConfiguredFn()) {
      return res.status(503).json({
        error: 'Dịch vụ AI chưa được cấu hình API Key trên máy chủ.',
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeout);
    req.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    try {
      const result = await toolFn({ action, item, signal: controller.signal });
      res.json({ result, expiresAt: activeSess.sess.expiresAt });
    } catch (error) {
      const status = error?.status === 503 ? 503 : error?.status === 429 ? 429 : 502;
      const message =
        controller.signal.aborted
          ? 'Yêu cầu AI đã hết thời gian chờ. Vui lòng thử lại.'
          : status === 429
          ? 'AI đang chạm giới hạn lượt hoặc hạn mức. Vui lòng thử lại sau.'
          : 'Công cụ AI chưa thể xử lý lúc này. Vui lòng thử lại.';
      res.status(status).json({ error: message });
    } finally {
      clearTimeout(timer);
    }
  });

  router.use((error, _req, res, _next) => {
    res.status(error?.type === 'entity.too.large' ? 413 : 400).json({ error: 'Yêu cầu không hợp lệ hoặc quá dài.' });
  });

  return router;
}
