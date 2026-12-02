'use strict';

import { fb } from '../../shared/data-service.js';

let unlockToken = null;
let sessionExpiresAt = null;

export function getUnlockToken() {
  return unlockToken;
}

export function getSessionExpiresAt() {
  return sessionExpiresAt;
}

export function clearUnlockToken() {
  unlockToken = null;
  sessionExpiresAt = null;
}

async function getBearerHeader(forceRefresh = false) {
  if (!fb || typeof fb.getAIAuthToken !== 'function') return {};
  try {
    const token = await fb.getAIAuthToken(forceRefresh);
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

async function requestJson(url, options = {}) {
  const { forceRefresh = false, ...fetchOptions } = options;
  const authHeaders = await getBearerHeader(forceRefresh);
  const headers = {
    ...(fetchOptions.headers || {}),
    ...authHeaders,
  };
  if (unlockToken) {
    headers['X-Content-Token'] = unlockToken;
  }

  const res = await fetch(url, {
    ...fetchOptions,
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
    if (res.status === 401 || res.status === 403) {
      if (data && data.unlocked === false) {
        clearUnlockToken();
      }
    }
    const err = new Error(data?.error || `Yêu cầu thất bại (${res.status}).`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export async function fetchWorkspaceStatus(forceRefresh = false) {
  const data = await requestJson('/api/content-workspace/status', { method: 'GET', forceRefresh });
  if (!data?.unlocked) {
    clearUnlockToken();
  }
  return data;
}

export async function setupWorkspacePin(pin) {
  const data = await requestJson('/api/content-workspace/pin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  });
  if (data?.unlockToken) unlockToken = data.unlockToken;
  if (data?.expiresAt) sessionExpiresAt = data.expiresAt;
  return data;
}

export async function verifyWorkspacePin(pin) {
  const data = await requestJson('/api/content-workspace/pin/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  });
  if (data?.unlockToken) unlockToken = data.unlockToken;
  if (data?.expiresAt) sessionExpiresAt = data.expiresAt;
  return data;
}

export async function pingWorkspaceSession() {
  return requestJson('/api/content-workspace/ping', { method: 'POST' });
}

export async function lockWorkspaceSession() {
  try {
    await requestJson('/api/content-workspace/lock', { method: 'POST' });
  } catch {
    // Clear local state regardless of network status
  } finally {
    clearUnlockToken();
  }
}

export async function analyzeContentWithServerAI(rawText) {
  return requestJson('/api/content-workspace/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rawText }),
  });
}

export async function runContentToolWithServerAI(action, item) {
  return requestJson('/api/content-workspace/tool', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, item }),
  });
}
