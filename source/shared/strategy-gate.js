'use strict';

import { esc, toast } from './utils.js';
import { portal } from './data-service.js';
import { CW_ICONS } from '../modules/content-workspace/constants.js';

const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const PING_MIN_INTERVAL_MS = 2 * 60 * 1000;

let strategyUnlockToken = null;
let strategyUnlocked = false;
let sessionExpiresAt = null;
let lastActivityMs = Date.now();
let lastServerPingMs = 0;
let idleTimer = null;
let lockCountdownTimer = null;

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
  let data = null;
  try {
    data = await res.json();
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
    throw err;
  }
  return data;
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
      lockStrategyAccess({ showToast: false, rerender: true, customToast: 'Khu vực Chiến lược đã tự động khóa sau 30 phút không hoạt động.' });
      onAutoLock?.();
    }
  }, 15000);
}

export function touchStrategyActivity() {
  lastActivityMs = Date.now();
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
  try {
    await requestStrategyJson('/api/strategy-access/lock', { method: 'POST' });
  } catch {
    // clear memory state regardless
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
    if (status?.unlocked) {
      strategyUnlocked = true;
      startStrategyIdleTimer();
      notifyStrategyLockChanged();
    }
  } catch {
    // offline or unconfigured: remain locked until opened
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
      const endpoint = isSetup ? '/api/strategy-access/pin/setup' : '/api/strategy-access/pin/verify';
      const data = await requestStrategyJson(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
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
    if (status?.unlocked) {
      strategyUnlocked = true;
      startStrategyIdleTimer();
      notifyStrategyLockChanged();
      renderFn();
      return;
    }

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
  } catch (err) {
    if (isStale()) return;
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
