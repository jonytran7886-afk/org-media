'use strict';

import { esc } from '../../shared/utils.js';
import { fb } from '../../shared/data-service.js';
import { CW_ICONS } from './constants.js';
import { setupWorkspacePin, verifyWorkspacePin } from './api.js';

let lockCountdownTimer = null;

export function clearPinCountdown() {
  if (lockCountdownTimer) {
    clearInterval(lockCountdownTimer);
    lockCountdownTimer = null;
  }
}

export function renderPinGate(hostEl, state, { onUnlocked, onRefreshStatus, onBack }) {
  clearPinCountdown();

  if (state.checkingStatus) {
    hostEl.innerHTML = `
      <div class="cw-gate-shell">
        <div class="cw-gate-card">
          <div class="cw-gate-icon" aria-hidden="true">${CW_ICONS.lock}</div>
          <h1>Không gian nội dung nội bộ</h1>
          <p class="cw-gate-desc">Đang kiểm tra trạng thái phiên xác thực...</p>
        </div>
      </div>`;
    return;
  }

  if (state.statusError) {
    hostEl.innerHTML = `
      <div class="cw-gate-shell">
        <div class="cw-gate-card">
          <div class="cw-gate-icon" aria-hidden="true">${CW_ICONS.lock}</div>
          <h1>Không gian nội dung nội bộ</h1>
          <p class="cw-gate-desc">${esc(state.statusError)}</p>
          <div class="cw-gate-actions">
            <button type="button" class="btn" id="cw-gate-back">Quay lại</button>
            <button type="button" class="btn primary" id="cw-gate-retry">Thử lại</button>
          </div>
        </div>
      </div>`;

    hostEl.querySelector('#cw-gate-back')?.addEventListener('click', onBack);
    hostEl.querySelector('#cw-gate-retry')?.addEventListener('click', onRefreshStatus);
    return;
  }

  if (!state.authenticated) {
    const clientUser = fb?.getSyncState?.()?.user || null;
    const userLabel = clientUser?.email || clientUser?.displayName || '';
    let desc =
      'Vui lòng đăng nhập bằng tài khoản Google Organic Workplace đã xác minh trước khi nhập mã PIN truy cập khu vực quản lý kịch bản và nhật ký nội dung.';
    if (clientUser) {
      if (state.authError === 'domain_forbidden') {
        desc = `Tài khoản ${userLabel || 'Google hiện tại'} không thuộc tên miền nội bộ được cấp quyền truy cập phân hệ này.`;
      } else if (state.authError === 'email_unverified') {
        desc = `Tài khoản ${userLabel || 'Google hiện tại'} chưa xác minh email để truy cập phân hệ.`;
      } else {
        desc = `Đã nhận diện tài khoản ${userLabel || 'Google'}, nhưng máy chủ chưa xác thực được phiên đăng nhập. Vui lòng thử lại hoặc đăng nhập lại.`;
      }
    }

    hostEl.innerHTML = `
      <div class="cw-gate-shell">
        <div class="cw-gate-card">
          <div class="cw-gate-icon" aria-hidden="true">${CW_ICONS.lock}</div>
          <h1>Không gian nội dung nội bộ</h1>
          <p class="cw-gate-desc">${esc(desc)}</p>
          <div class="cw-gate-actions">
            <button type="button" class="btn" id="cw-gate-back">Quay lại</button>
            ${
              clientUser
                ? `<button type="button" class="btn" id="cw-gate-retry">Thử lại</button>
                   <button type="button" class="btn primary" id="cw-gate-signin">Đổi tài khoản Google</button>`
                : `<button type="button" class="btn primary" id="cw-gate-signin">Đăng nhập Google</button>`
            }
          </div>
        </div>
      </div>`;

    hostEl.querySelector('#cw-gate-back')?.addEventListener('click', onBack);
    hostEl.querySelector('#cw-gate-retry')?.addEventListener('click', onRefreshStatus);
    hostEl.querySelector('#cw-gate-signin')?.addEventListener('click', async () => {
      if (fb && typeof fb.signIn === 'function') {
        await fb.signIn();
        onRefreshStatus();
      }
    });
    return;
  }

  const isSetup = state.pinMode === 'setup';
  const title = isSetup ? 'Thiết lập mã PIN phân hệ' : 'Không gian nội dung nội bộ';
  const desc = isSetup
    ? 'Phân hệ chưa có mã PIN trên máy chủ. Vui lòng nhập mã PIN 6 chữ số để thiết lập lần đầu và mở khóa.'
    : 'Vui lòng nhập mã PIN để truy cập khu vực quản lý kịch bản và nhật ký nội dung.';

  hostEl.innerHTML = `
    <div class="cw-gate-shell">
      <form class="cw-gate-card" id="cw-pin-form" autocomplete="off" novalidate>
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
              data-pin-idx="${i}"
              aria-label="Chữ số PIN thứ ${i + 1}"
              autocomplete="one-time-code"
            />
          `).join('')}
        </div>

        <div class="cw-pin-feedback" id="cw-pin-feedback" role="alert" aria-live="polite"></div>

        <div class="cw-gate-actions">
          <button type="button" class="btn" id="cw-gate-back">Quay lại</button>
          <button type="submit" class="btn primary" id="cw-pin-submit">${isSetup ? 'Lưu & mở khóa' : 'Mở khóa'}</button>
        </div>
      </form>
    </div>`;

  const form = hostEl.querySelector('#cw-pin-form');
  const inputs = Array.from(hostEl.querySelectorAll('.cw-pin-digit'));
  const feedbackEl = hostEl.querySelector('#cw-pin-feedback');
  const submitBtn = hostEl.querySelector('#cw-pin-submit');
  const backBtn = hostEl.querySelector('#cw-gate-back');

  let submitting = false;
  let remainingLockSec = Number(state.lockRemainingSec || 0);

  function setInputsDisabled(disabled) {
    inputs.forEach((inp) => {
      inp.disabled = disabled;
    });
    if (submitBtn) submitBtn.disabled = disabled;
  }

  function clearInputs(focusFirst = true) {
    inputs.forEach((inp) => {
      inp.value = '';
    });
    if (focusFirst && inputs[0] && !inputs[0].disabled) {
      inputs[0].focus();
    }
  }

  function showLockCountdown(seconds) {
    clearPinCountdown();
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
        clearPinCountdown();
        setInputsDisabled(false);
        if (feedbackEl) feedbackEl.textContent = '';
        clearInputs(true);
      } else {
        renderTick();
      }
    }, 1000);
  }

  if (remainingLockSec > 0) {
    showLockCountdown(remainingLockSec);
  } else {
    requestAnimationFrame(() => inputs[0]?.focus());
  }

  async function handleSubmit() {
    if (submitting || remainingLockSec > 0) return;
    const pin = inputs.map((i) => i.value.replace(/\D/g, '')).join('');
    if (pin.length < 6) {
      if (feedbackEl) feedbackEl.textContent = 'Vui lòng nhập đủ 6 chữ số.';
      const firstEmpty = inputs.find((i) => !i.value);
      firstEmpty?.focus();
      return;
    }

    submitting = true;
    setInputsDisabled(true);
    if (feedbackEl) feedbackEl.textContent = '';

    try {
      const res = isSetup ? await setupWorkspacePin(pin) : await verifyWorkspacePin(pin);
      clearInputs(false);
      clearPinCountdown();
      onUnlocked(res);
    } catch (err) {
      const status = err?.status;
      const lockSec = err?.data?.lockRemainingSec;
      if (err?.data?.pinMode === 'setup') {
        state.pinMode = 'setup';
        renderPinGate(hostEl, state, { onUnlocked, onRefreshStatus, onBack });
        return;
      }
      if (status === 429 && lockSec > 0) {
        clearInputs(false);
        showLockCountdown(lockSec);
      } else {
        setInputsDisabled(false);
        clearInputs(true);
        if (feedbackEl) {
          feedbackEl.textContent =
            status === 401 || status === 400
              ? 'Mã PIN không chính xác. Vui lòng thử lại.'
              : err?.message || 'Không thể xác thực mã PIN.';
        }
      }
    } finally {
      submitting = false;
    }
  }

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
        // Multi-char input (e.g. mobile autofill / paste)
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
