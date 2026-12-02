'use strict';

import { toast } from '../../shared/utils.js';
import { fb } from '../../shared/data-service.js';
import {
  clearUnlockToken,
  fetchWorkspaceStatus,
  getSessionExpiresAt,
  lockWorkspaceSession,
  pingWorkspaceSession,
} from './api.js';
import { clearPinCountdown, renderPinGate } from './pin-gate.js';
import { clearDetailTimers, renderDetailWorkspace, resetDetailState } from './detail.js';
import { clearViewsModals, renderMainWorkspace } from './views.js';
import { cwState, resetUnlockedData } from './state.js';

const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const PING_MIN_INTERVAL_MS = 2 * 60 * 1000;

let activeHostEl = null;
let listenersSubscribed = false;
let idleCheckTimer = null;
let lastActivityMs = Date.now();
let lastServerPingMs = 0;
let authListenerBound = false;
let unloadListenerBound = false;

function stopSessionTimers() {
  if (idleCheckTimer) {
    clearInterval(idleCheckTimer);
    idleCheckTimer = null;
  }
}

function detachFirebaseListeners() {
  if (listenersSubscribed && fb?.contentWorkspace) {
    fb.contentWorkspace.unsubscribeAll();
    listenersSubscribed = false;
  }
}

export function cleanupContentWorkspaceView() {
  activeHostEl = null;
  clearPinCountdown();
  clearDetailTimers();
  clearViewsModals();
  stopSessionTimers();
  detachFirebaseListeners();
}

export async function lockContentWorkspace(showToast = true) {
  stopSessionTimers();
  clearDetailTimers();
  resetDetailState();
  clearViewsModals();
  detachFirebaseListeners();
  resetUnlockedData();
  clearUnlockToken();
  await lockWorkspaceSession();
  if (showToast) toast('Đã khóa phân hệ Kịch bản & Nhật ký.');
  const onCWRoute =
    location.hash.startsWith('#content-workspace') ||
    location.pathname.replace(/\/+$/, '') === '/content-workspace';
  if (activeHostEl && onCWRoute) {
    await refreshStatusAndRender(activeHostEl);
  }
}

function recordActivity() {
  lastActivityMs = Date.now();
  if (cwState.unlocked && Date.now() - lastServerPingMs > PING_MIN_INTERVAL_MS) {
    lastServerPingMs = Date.now();
    pingWorkspaceSession().catch((err) => {
      if (err?.status === 401 || err?.status === 403) {
        lockContentWorkspace(false);
      }
    });
  }
}

function startSessionTimers() {
  stopSessionTimers();
  lastActivityMs = Date.now();
  lastServerPingMs = Date.now();
  idleCheckTimer = setInterval(() => {
    if (!cwState.unlocked) {
      stopSessionTimers();
      return;
    }
    const exp = getSessionExpiresAt();
    const idleExpired = Date.now() - lastActivityMs >= IDLE_TIMEOUT_MS;
    const serverExpired = exp && Date.now() >= exp;
    if (idleExpired || serverExpired) {
      toast('Phân hệ đã tự động khóa sau 30 phút không hoạt động.');
      lockContentWorkspace(false);
    }
  }, 15000);
}

function subscribeFirebaseContentData() {
  if (!fb?.contentWorkspace || listenersSubscribed) return;
  listenersSubscribed = true;
  cwState.loadingData = true;
  cwState.dataError = null;

  fb.contentWorkspace.subscribe({
    onItems(items) {
      cwState.items = items;
      cwState.loadingData = false;
      renderCurrentWorkspaceView();
    },
    onSeries(series) {
      cwState.series = series;
      renderCurrentWorkspaceView();
    },
    onSettings(settings) {
      cwState.settings = settings;
      renderCurrentWorkspaceView();
    },
    onSources(sources) {
      cwState.sources = sources;
    },
    onError(msg) {
      cwState.dataError = msg;
      cwState.loadingData = false;
      renderCurrentWorkspaceView();
    },
  });
}

function renderCurrentWorkspaceView() {
  if (!activeHostEl) return;
  if (!cwState.unlocked) {
    renderPinGate(activeHostEl, cwState, {
      onUnlocked() {
        cwState.unlocked = true;
        startSessionTimers();
        subscribeFirebaseContentData();
        renderCurrentWorkspaceView();
      },
      onRefreshStatus() {
        if (activeHostEl) refreshStatusAndRender(activeHostEl);
      },
      onBack() {
        if (window.history.length > 1 && document.referrer) {
          window.history.back();
        } else {
          location.hash = '#home';
        }
      },
    });
    return;
  }

  const actions = {
    onActivity: recordActivity,
    rerender: () => renderCurrentWorkspaceView(),
    onLock: () => lockContentWorkspace(true),
    openDetail(itemId) {
      cwState.detailItemId = itemId;
      cwState.detailTab = 'content';
      cwState.detailDirty = false;
      cwState.saveState = 'idle';
      resetDetailState();
      const targetHash = `#content-workspace/item/${encodeURIComponent(itemId)}`;
      if (location.hash !== targetHash) {
        location.hash = targetHash;
      } else {
        renderCurrentWorkspaceView();
      }
    },
  };

  if (cwState.detailItemId) {
    const item = cwState.items.find((i) => i.id === cwState.detailItemId) || null;
    renderDetailWorkspace(activeHostEl, item, {
      onBack() {
        cwState.detailItemId = null;
        resetDetailState();
        if (location.hash !== '#content-workspace') {
          location.hash = '#content-workspace';
        } else {
          renderCurrentWorkspaceView();
        }
      },
      async onDuplicate(src) {
        if (!fb?.contentWorkspace) return;
        try {
          const newId = await fb.contentWorkspace.createItem({
            title: `${src.title} (Bản sao)`,
            summary: src.summary,
            originalContent: src.originalContent,
            content: src.content,
            voiceOver: src.voiceOver,
            caption: src.caption,
            hook: src.hook,
            cta: src.cta,
            contentType: src.contentType,
            category: src.category,
            seriesId: src.seriesId,
            seriesName: src.seriesName,
            episodeNumber: src.episodeNumber,
            brands: src.brands,
            channels: src.channels,
            tags: src.tags,
            scenes: (src.scenes || []).map((s) => ({ ...s, completed: false })),
            estimatedDuration: src.estimatedDuration,
            notes: src.notes,
            status: 'Bản nháp',
            parentContentId: src.id,
          });
          toast('Đã nhân bản kịch bản.');
          actions.openDetail(newId);
        } catch (err) {
          toast(err?.message || 'Không thể nhân bản kịch bản.');
        }
      },
      onActivity: recordActivity,
    });
    return;
  }

  renderMainWorkspace(activeHostEl, actions);
}

let statusRequestSeq = 0;

async function refreshStatusAndRender(hostEl) {
  const seq = ++statusRequestSeq;
  cwState.checkingStatus = true;
  cwState.statusError = null;
  cwState.authError = null;
  renderCurrentWorkspaceView();

  try {
    let status = await fetchWorkspaceStatus(false);
    const clientSignedIn = Boolean(fb?.getSyncState?.()?.user);
    if (!status?.authenticated && clientSignedIn) {
      status = await fetchWorkspaceStatus(true);
    }
    if (seq !== statusRequestSeq) return;

    cwState.checkingStatus = false;
    cwState.authenticated = Boolean(status?.authenticated);
    cwState.authError = status?.authError || null;
    cwState.statusError = null;
    cwState.pinMode = status?.pinMode || 'verify';
    cwState.lockRemainingSec = Number(status?.lockRemainingSec || 0);
    cwState.aiConfigured = Boolean(status?.aiConfigured);

    if (status?.unlocked && status?.authenticated) {
      cwState.unlocked = true;
      startSessionTimers();
      subscribeFirebaseContentData();
    } else {
      detachFirebaseListeners();
      resetUnlockedData();
    }
  } catch (err) {
    if (seq !== statusRequestSeq) return;
    cwState.checkingStatus = false;
    cwState.unlocked = false;
    cwState.statusError = err?.message || 'Không thể kết nối máy chủ xác thực phân hệ.';
  }

  if (activeHostEl === hostEl) {
    renderCurrentWorkspaceView();
  }
}

function bindGlobalLifecycleOnce() {
  if (!authListenerBound) {
    authListenerBound = true;
    window.addEventListener('ovn-auth-changed', (e) => {
      const detail = e?.detail || {};
      const syncUser = fb?.getSyncState?.()?.user || null;
      const isSignedIn = Boolean(detail.uid || detail.user || syncUser);
      const authReady = detail.ready ?? fb?.getSyncState?.()?.ready ?? true;
      const onCWRoute =
        location.hash.startsWith('#content-workspace') ||
        location.pathname.replace(/\/+$/, '') === '/content-workspace';
      if (!isSignedIn) {
        if (authReady) {
          lockContentWorkspace(false);
        }
      } else if (activeHostEl && onCWRoute && !cwState.unlocked) {
        refreshStatusAndRender(activeHostEl);
      }
    });
  }
  if (!unloadListenerBound) {
    unloadListenerBound = true;
    window.addEventListener('beforeunload', (e) => {
      if (cwState.unlocked && cwState.detailItemId && cwState.detailDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }
}

export function renderContentWorkspacePage(hostEl, subRoute = '') {
  bindGlobalLifecycleOnce();
  activeHostEl = hostEl;

  const segs = String(subRoute || '')
    .split('/')
    .filter(Boolean);
  if (segs[0] === 'item' && segs[1]) {
    cwState.detailItemId = decodeURIComponent(segs[1]);
  } else {
    cwState.detailItemId = null;
    if (segs[0] === 'calendar') cwState.activeTab = 'calendar';
    else if (segs[0] === 'kanban') cwState.activeTab = 'kanban';
    else if (segs[0] === 'series') cwState.activeTab = 'series';
    else if (segs[0] === 'ideas') cwState.activeTab = 'ideas';
    else if (segs[0] === 'trash') cwState.activeTab = 'trash';
  }

  if (cwState.unlocked) {
    recordActivity();
    subscribeFirebaseContentData();
    renderCurrentWorkspaceView();
    return;
  }

  refreshStatusAndRender(hostEl);
}
