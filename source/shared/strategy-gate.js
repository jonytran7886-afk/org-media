/* global __OVN_STRATEGY_VERIFIER__ */
'use strict';

import { esc, toast } from './utils.js';
import { portal } from './data-service.js';
import { CW_ICONS } from '../modules/content-workspace/constants.js';

const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const PING_MIN_INTERVAL_MS = 2 * 60 * 1000;
const STATIC_MAX_ATTEMPTS = 5;
const STATIC_LOCK_MS = 60 * 1000;

// Pre-computed salted PBKDF2-SHA256 verifier used only when hosted statically without /api/strategy-access
const DEFAULT_STATIC_VERIFIER = {
  salt: 'b3e5f1f8ca70529e38c8f57b6f477ec7',
  iterations: 120000,
  hash: 'cc85cd64a9ecb082e372549732b1d6aa8e312d1a31ea26c399eae2064d5e4ada',
};

let strategyUnlockToken = null;
let strategyUnlocked = false;
let sessionExpiresAt = null;
let lastActivityMs = Date.now();
let lastServerPingMs = 0;
let idleTimer = null;
let lockCountdownTimer = null;

let staticModeActive = false;
let staticFailedAttempts = 0;
let staticLockUntilMs = 0;

function getStaticVerifier() {
  if (
    typeof __OVN_STRATEGY_VERIFIER__ !== 'undefined' &&
    __OVN_STRATEGY_VERIFIER__ &&
    typeof __OVN_STRATEGY_VERIFIER__.salt === 'string' &&
    typeof __OVN_STRATEGY_VERIFIER__.hash === 'string'
  ) {
    return __OVN_STRATEGY_VERIFIER__;
  }
  return DEFAULT_STATIC_VERIFIER;
}

function hexToBytes(hex) {
  const clean = String(hex || '').trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function constantTimeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyStaticPin(pin, verifier = getStaticVerifier()) {
  const clean = String(pin || '').trim();
  if (!/^\d{6}$/.test(clean)) return false;
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Trình duyệt không hỗ trợ Web Crypto để xác thực mã PIN trên trang tĩnh.');
  }
  const keyMaterial = await subtle.importKey(
    'raw',
    new TextEncoder().encode(clean),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(verifier.salt),
      iterations: Number(verifier.iterations) || 120000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  const candidateHex = bytesToHex(new Uint8Array(bits));
  return constantTimeHexEqual(candidateHex, verifier.hash);
}

export function clearStrategyPinCountdown() {
  if (lockCountdownTimer) {
    clearInterval(lockCountdownTimer);
    lockCountdownTimer = null;
  }
}

function stopStrategyIdleTimer() {
  if (idleTimer) {
    clearInterval(idleTimer);
    idleTimer = null;
  }
}

function notifyStrategyLockChanged() {
  window.dispatchEvent(
    new CustomEvent('ovn-strategy-lock-changed', {
      detail: { unlocked: strategyUnlocked },
    })
  );
}

export function isStrategyUnlocked() {
  if (!strategyUnlocked) return false;
  if (sessionExpiresAt && Date.now() >= sessionExpiresAt) {
    strategyUnlocked = false;
    strategyUnlockToken = null;
    sessionExpiresAt = null;
    stopStrategyIdleTimer();
    return false;
  }
  return true;
}

export function isStrategyDocument(docOrId) {
  const id = typeof docOrId === 'string' ? docOrId : docOrId?.id || '';
  const doc =
    typeof docOrId === 'object' && docOrId
      ? docOrId
      : (portal.documents || []).find((d) => d.id === id);
  if (doc) {
    if (doc.readerKind === 'strategy-v21' || doc.readerKind === 'business-plan') return true;
  }
  return /^DOC-STR-/i.test(id) || /^DOC-BIZ-/i.test(id);
}

export function isStrategyRoute(route) {
  if (!route) return false;
  if (
    [
      'strategies',
      'strategies-group',
      'departments-dir',
      'dept-workspace',
      'tracker',
      'all',
      'chapter',
    ].includes(route.handler)
  ) {
    return true;
  }
  if (route.handler === 'document-view' && route.docId) {
    return isStrategyDocument(route.docId);
  }
  return false;
}

async function requestStrategyJson(url, options = {}) {
  const headers = {
    ...(options.headers || {}),
  };
  if (strategyUnlockToken) {
    headers.Authorization = `Bearer ${strategyUnlockToken}`;
    headers['X-Strategy-Token'] = strategyUnlockToken;
  }
  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'same-origin',
  });
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  let data = null;
  try {
    const raw = await res.text();
    if (raw && (contentType.includes('application/json') || raw.trim().startsWith('{'))) {
      data = JSON.parse(raw);
    }
  } catch {
    data = null;
  }
  if (data && typeof data.expiresAt === 'number') {
    sessionExpiresAt = data.expiresAt;
  }
  if (!res.ok) {
    if ((res.status === 401 || res.status === 403) && data?.unlocked === false) {
      strategyUnlocked = false;
      strategyUnlockToken = null;
      sessionExpiresAt = null;
      notifyStrategyLockChanged();
    }
    const err = new Error(data?.error || `Yêu cầu thất bại (${res.status}).`);
    err.status = res.status;
    err.data = data;
    err.isMissingEndpoint = res.status === 404 || res.status === 405 || !data;
    throw err;
  }
  if (!data) {
    const err = new Error('Máy chủ không trả dữ liệu API JSON.');
    err.status = res.status;
    err.isMissingEndpoint = true;
    throw err;
  }
  return data;
}

function getStaticStatus() {
  const now = Date.now();
  const lockRemainingSec =
    staticLockUntilMs > now ? Math.ceil((staticLockUntilMs - now) / 1000) : 0;
  return {
    pinConfigured: true,
    pinMode: 'verify',
    unlocked: isStrategyUnlocked(),
    expiresAt: sessionExpiresAt,
    lockRemainingSec,
    isStaticHost: true,
  };
}

function startStrategyIdleTimer(onAutoLock) {
  stopStrategyIdleTimer();
  lastActivityMs = Date.now();
  lastServerPingMs = Date.now();
  idleTimer = setInterval(() => {
    if (!strategyUnlocked) {
      stopStrategyIdleTimer();
      return;
    }
    const idleExpired = Date.now() - lastActivityMs >= IDLE_TIMEOUT_MS;
    const serverExpired = sessionExpiresAt && Date.now() >= sessionExpiresAt;
    if (idleExpired || serverExpired) {
      lockStrategyAccess({
        showToast: false,
        rerender: true,
        customToast: 'Khu vực Chiến lược đã tự động khóa sau 30 phút không hoạt động.',
      });
      onAutoLock?.();
    }
  }, 15000);
}

export function touchStrategyActivity() {
  lastActivityMs = Date.now();
  if (staticModeActive) {
    if (strategyUnlocked) {
      sessionExpiresAt = lastActivityMs + IDLE_TIMEOUT_MS;
    }
    return;
  }
  if (strategyUnlocked && Date.now() - lastServerPingMs > PING_MIN_INTERVAL_MS) {
    lastServerPingMs = Date.now();
    requestStrategyJson('/api/strategy-access/ping', { method: 'POST' }).catch(() => {
      // handled on 403 inside requestStrategyJson
    });
  }
}

export async function lockStrategyAccess({
  showToast = true,
  rerender = true,
  customToast = '',
} = {}) {
  stopStrategyIdleTimer();
  clearStrategyPinCountdown();
  if (!staticModeActive) {
    try {
      await requestStrategyJson('/api/strategy-access/lock', { method: 'POST' });
    } catch {
      // clear memory state regardless
    }
  }
  strategyUnlocked = false;
  strategyUnlockToken = null;
  sessionExpiresAt = null;
  notifyStrategyLockChanged();
  if (customToast) toast(customToast);
  else if (showToast) toast('Đã khóa khu vực Chiến lược.');
  if (rerender) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
}

export async function initStrategyGateStatus() {
  try {
    const status = await requestStrategyJson('/api/strategy-access/status', { method: 'GET' });
    staticModeActive = false;
    if (status?.unlocked) {
      strategyUnlocked = true;
      startStrategyIdleTimer();
      notifyStrategyLockChanged();
    }
  } catch (err) {
    if (err?.isMissingEndpoint) {
      staticModeActive = true;
    }
  }
}

function renderStrategyPinGateForm(hostEl, status, { onUnlocked, onBack }) {
  clearStrategyPinCountdown();
  const isSetup = status?.pinMode === 'setup';
  const title = isSetup ? 'Thiết lập mã PIN Chiến lược' : 'Khu vực Chiến lược & Kế hoạch';
  const desc = isSetup
    ? 'Khu vực Chiến lược chưa có mã PIN trên máy chủ. Vui lòng nhập mã PIN 6 chữ số để thiết lập và mở khóa.'
    : 'Các tính năng liên quan đến Chiến lược & Kế hoạch được bảo vệ. Vui lòng nhập mã PIN 6 chữ số để truy cập.';

  hostEl.innerHTML = `
    <div class="cw-gate-shell">
      <form class="cw-gate-card" id="str-pin-form" autocomplete="off" novalidate>
        <div class="cw-gate-icon" aria-hidden="true">${CW_ICONS.lock}</div>
        <h1>${esc(title)}</h1>
        <p class="cw-gate-desc">${esc(desc)}</p>

        <div class="cw-pin-boxes" role="group" aria-label="Nhập mã PIN 6 chữ số">
          ${Array.from({ length: 6 }, (_, i) => `
            <input
              type="password"
              inputmode="numeric"
              pattern="[0-9]*"
              maxlength="1"
              class="cw-pin-digit"
              data-str-pin-idx="${i}"
              aria-label="Chữ số PIN thứ ${i + 1}"
              autocomplete="one-time-code"
            />
          `).join('')}
        </div>

        <div class="cw-pin-feedback" id="str-pin-feedback" role="alert" aria-live="polite"></div>

        <div class="cw-gate-actions">
          <button type="button" class="btn" id="str-gate-back">Quay lại</button>
          <button type="submit" class="btn primary" id="str-pin-submit">${isSetup ? 'Lưu & mở khóa' : 'Mở khóa'}</button>
        </div>
      </form>
    </div>
  `;

  const form = hostEl.querySelector('#str-pin-form');
  const inputs = Array.from(hostEl.querySelectorAll('.cw-pin-digit'));
  const feedbackEl = hostEl.querySelector('#str-pin-feedback');
  const submitBtn = hostEl.querySelector('#str-pin-submit');
  const backBtn = hostEl.querySelector('#str-gate-back');

  let submitting = false;
  let remainingLockSec = Number(status?.lockRemainingSec || 0);

  const setInputsDisabled = (disabled) => {
    inputs.forEach((inp) => {
      inp.disabled = disabled;
    });
    if (submitBtn) submitBtn.disabled = disabled;
  };

  const clearInputs = (focusFirst = true) => {
    inputs.forEach((inp) => {
      inp.value = '';
    });
    if (focusFirst && inputs[0] && !inputs[0].disabled) {
      inputs[0].focus();
    }
  };

  const showLockCountdown = (seconds) => {
    clearStrategyPinCountdown();
    remainingLockSec = Math.max(0, Math.round(seconds));
    if (remainingLockSec <= 0) {
      setInputsDisabled(false);
      if (feedbackEl) feedbackEl.textContent = '';
      inputs[0]?.focus();
      return;
    }
    setInputsDisabled(true);
    const renderTick = () => {
      if (feedbackEl) {
        feedbackEl.textContent = `Bạn đã nhập sai 5 lần liên tiếp. Vui lòng thử lại sau ${remainingLockSec} giây.`;
      }
    };
    renderTick();
    lockCountdownTimer = setInterval(() => {
      remainingLockSec -= 1;
      if (remainingLockSec <= 0) {
        clearStrategyPinCountdown();
        setInputsDisabled(false);
        if (feedbackEl) feedbackEl.textContent = '';
        clearInputs(true);
      } else {
        renderTick();
      }
    }, 1000);
  };

  if (remainingLockSec > 0) {
    showLockCountdown(remainingLockSec);
  } else {
    requestAnimationFrame(() => inputs[0]?.focus());
  }

  const verifyViaStaticMode = async (pin) => {
    const now = Date.now();
    if (staticLockUntilMs > now) {
      return { ok: false, lockRemainingSec: Math.ceil((staticLockUntilMs - now) / 1000) };
    }
    const ok = await verifyStaticPin(pin);
    if (!ok) {
      staticFailedAttempts += 1;
      if (staticFailedAttempts >= STATIC_MAX_ATTEMPTS) {
        staticLockUntilMs = now + STATIC_LOCK_MS;
        staticFailedAttempts = 0;
        return { ok: false, lockRemainingSec: 60 };
      }
      return { ok: false, lockRemainingSec: 0 };
    }
    staticFailedAttempts = 0;
    staticLockUntilMs = 0;
    return { ok: true, expiresAt: now + IDLE_TIMEOUT_MS };
  };

  const handleSubmit = async () => {
    if (submitting || remainingLockSec > 0) return;
    const pin = inputs.map((i) => i.value.replace(/\D/g, '')).join('');
    if (pin.length < 6) {
      if (feedbackEl) feedbackEl.textContent = 'Vui lòng nhập đủ 6 chữ số.';
      inputs.find((i) => !i.value)?.focus();
      return;
    }

    submitting = true;
    setInputsDisabled(true);
    if (feedbackEl) feedbackEl.textContent = '';

    try {
      if (staticModeActive) {
        const res = await verifyViaStaticMode(pin);
        if (!res.ok) {
          if (res.lockRemainingSec > 0) {
            clearInputs(false);
            showLockCountdown(res.lockRemainingSec);
          } else {
            setInputsDisabled(false);
            clearInputs(true);
            if (feedbackEl) feedbackEl.textContent = 'Mã PIN không chính xác. Vui lòng thử lại.';
          }
          return;
        }
        sessionExpiresAt = res.expiresAt;
        strategyUnlocked = true;
        clearInputs(false);
        clearStrategyPinCountdown();
        startStrategyIdleTimer();
        notifyStrategyLockChanged();
        onUnlocked();
        return;
      }

      const endpoint = isSetup ? '/api/strategy-access/pin/setup' : '/api/strategy-access/pin/verify';
      let data;
      try {
        data = await requestStrategyJson(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin }),
        });
      } catch (err) {
        if (err?.isMissingEndpoint) {
          staticModeActive = true;
          const res = await verifyViaStaticMode(pin);
          if (!res.ok) {
            if (res.lockRemainingSec > 0) {
              clearInputs(false);
              showLockCountdown(res.lockRemainingSec);
            } else {
              setInputsDisabled(false);
              clearInputs(true);
              if (feedbackEl) feedbackEl.textContent = 'Mã PIN không chính xác. Vui lòng thử lại.';
            }
            return;
          }
          sessionExpiresAt = res.expiresAt;
          strategyUnlocked = true;
          clearInputs(false);
          clearStrategyPinCountdown();
          startStrategyIdleTimer();
          notifyStrategyLockChanged();
          onUnlocked();
          return;
        }
        throw err;
      }

      if (data?.unlockToken) strategyUnlockToken = data.unlockToken;
      if (data?.expiresAt) sessionExpiresAt = data.expiresAt;
      strategyUnlocked = true;
      clearInputs(false);
      clearStrategyPinCountdown();
      startStrategyIdleTimer();
      notifyStrategyLockChanged();
      onUnlocked();
    } catch (err) {
      const code = err?.status;
      const lockSec = err?.data?.lockRemainingSec;
      if (err?.data?.pinMode === 'setup') {
        renderStrategyPinGateForm(hostEl, { ...status, pinMode: 'setup' }, { onUnlocked, onBack });
        return;
      }
      if (code === 429 && lockSec > 0) {
        clearInputs(false);
        showLockCountdown(lockSec);
      } else {
        setInputsDisabled(false);
        clearInputs(true);
        if (feedbackEl) {
          feedbackEl.textContent =
            code === 401 || code === 400
              ? 'Mã PIN không chính xác. Vui lòng thử lại.'
              : err?.message || 'Không thể xác thực mã PIN.';
        }
      }
    } finally {
      submitting = false;
    }
  };

  inputs.forEach((inp, idx) => {
    inp.addEventListener('input', (e) => {
      const digits = String(e.target.value || '').replace(/\D/g, '');
      if (!digits) {
        inp.value = '';
        return;
      }
      if (digits.length === 1) {
        inp.value = digits;
        if (idx < 5) {
          inputs[idx + 1].focus();
        } else if (inputs.every((x) => /^\d$/.test(x.value))) {
          handleSubmit();
        }
      } else {
        for (let k = 0; k < digits.length && idx + k < 6; k++) {
          inputs[idx + k].value = digits[k];
        }
        const nextIdx = Math.min(5, idx + digits.length);
        inputs[nextIdx].focus();
        if (inputs.every((x) => /^\d$/.test(x.value))) {
          handleSubmit();
        }
      }
    });

    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace') {
        if (inp.value) {
          inp.value = '';
          e.preventDefault();
        } else if (idx > 0) {
          inputs[idx - 1].value = '';
          inputs[idx - 1].focus();
          e.preventDefault();
        }
      } else if (e.key === 'ArrowLeft' && idx > 0) {
        inputs[idx - 1].focus();
      } else if (e.key === 'ArrowRight' && idx < 5) {
        inputs[idx + 1].focus();
      }
    });

    inp.addEventListener('paste', (e) => {
      e.preventDefault();
      const text = (e.clipboardData || window.clipboardData)?.getData('text') || '';
      const digits = text.replace(/\D/g, '').slice(0, 6);
      if (!digits) return;
      for (let i = 0; i < 6; i++) {
        inputs[i].value = digits[i] || '';
      }
      if (digits.length === 6) {
        inputs[5].focus();
        handleSubmit();
      } else {
        inputs[Math.min(5, digits.length)].focus();
      }
    });
  });

  backBtn?.addEventListener('click', onBack);
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    handleSubmit();
  });
}

export async function ensureStrategyAccessAndRender(hostEl, renderFn, isStale = () => false) {
  if (isStrategyUnlocked()) {
    touchStrategyActivity();
    renderFn();
    return;
  }

  const openGateForm = (status) => {
    renderStrategyPinGateForm(hostEl, status, {
      onUnlocked() {
        if (isStale()) return;
        renderFn();
      },
      onBack() {
        clearStrategyPinCountdown();
        location.hash = '#home';
      },
    });
  };

  if (staticModeActive) {
    openGateForm(getStaticStatus());
    return;
  }

  hostEl.innerHTML = `
    <div class="cw-gate-shell">
      <div class="cw-gate-card">
        <div class="cw-gate-icon" aria-hidden="true">${CW_ICONS.lock}</div>
        <h1>Khu vực Chiến lược &amp; Kế hoạch</h1>
        <p class="cw-gate-desc">Đang kiểm tra trạng thái mở khóa...</p>
      </div>
    </div>
  `;

  try {
    const status = await requestStrategyJson('/api/strategy-access/status', { method: 'GET' });
    if (isStale()) return;
    staticModeActive = false;
    if (status?.unlocked) {
      strategyUnlocked = true;
      startStrategyIdleTimer();
      notifyStrategyLockChanged();
      renderFn();
      return;
    }

    openGateForm(status);
  } catch (err) {
    if (isStale()) return;
    if (err?.isMissingEndpoint) {
      staticModeActive = true;
      openGateForm(getStaticStatus());
      return;
    }
    hostEl.innerHTML = `
      <div class="cw-gate-shell">
        <div class="cw-gate-card">
          <div class="cw-gate-icon" aria-hidden="true">${CW_ICONS.lock}</div>
          <h1>Khu vực Chiến lược &amp; Kế hoạch</h1>
          <p class="cw-gate-desc">${esc(err?.message || 'Không thể kết nối máy chủ kiểm tra mã PIN.')}</p>
          <div class="cw-gate-actions">
            <button type="button" class="btn" id="str-err-back">Trang chủ</button>
            <button type="button" class="btn primary" id="str-err-retry">Thử lại</button>
          </div>
        </div>
      </div>
    `;
    hostEl.querySelector('#str-err-back')?.addEventListener('click', () => {
      location.hash = '#home';
    });
    hostEl.querySelector('#str-err-retry')?.addEventListener('click', () => {
      ensureStrategyAccessAndRender(hostEl, renderFn, isStale);
    });
  }
}
