'use strict';

import { portal, fb } from '../../shared/data-service.js';
import { getNow, toast } from '../../shared/utils.js';
import {
  ADIGO_STATUSES,
  ADIGO_APPLICABILITY,
  ADIGO_PRIORITIES,
  ADIGO_POLICY_STATUSES,
  ADIGO_EVIDENCE_KINDS,
  getTodayIso,
  isItemOverdue,
  sanitizeUrlValue,
  createInitialAdigoState,
  mergeAdigoItems,
  mergeAdigoPolicies,
  computeAdigoMetrics,
  getPolicyDependencyWarning,
  applyItemUpdateToState,
  applyPolicyUpdateToState,
  getAssignedDeadlineItems,
} from './logic.js';

export {
  ADIGO_STATUSES,
  ADIGO_APPLICABILITY,
  ADIGO_PRIORITIES,
  ADIGO_POLICY_STATUSES,
  ADIGO_EVIDENCE_KINDS,
  getTodayIso,
  isItemOverdue,
  sanitizeUrlValue,
  getPolicyDependencyWarning,
};

const STORAGE_KEY = 'ovn-adigo-legal-v1';
const listeners = new Set();

function getBaseline() {
  return portal.adigoLegalChecklist || { meta: {}, groups: [], policyDocuments: [], items: [] };
}

function loadLocalState() {
  const baseline = getBaseline();
  const initial = createInitialAdigoState(baseline);
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      if (raw.meta && typeof raw.meta === 'object') {
        initial.meta = { ...initial.meta, ...raw.meta };
      }
      if (raw.items && typeof raw.items === 'object') {
        for (const [code, rec] of Object.entries(raw.items)) {
          if (initial.items[code] && rec && typeof rec === 'object') {
            initial.items[code] = { ...initial.items[code], ...rec, itemCode: code };
          }
        }
      }
      if (raw.policies && typeof raw.policies === 'object') {
        for (const [code, rec] of Object.entries(raw.policies)) {
          if (initial.policies[code] && rec && typeof rec === 'object') {
            initial.policies[code] = { ...initial.policies[code], ...rec, policyCode: code };
          }
        }
      }
      if (Array.isArray(raw.history)) {
        initial.history = raw.history.slice(0, 250);
      }
    }
  } catch {
    // ignore storage read errors
  }
  return initial;
}

const storeState = loadLocalState();
let cloudSubscribedUid = null;

function saveLocalState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(storeState));
  } catch {
    // ignore storage quota limits
  }
}

function notifyListeners() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore render listener failures
    }
  });
}

function currentActorLabel() {
  const u = fb?.getSyncState().user;
  return u ? (u.displayName || u.email || 'Người dùng Google') : 'Lưu cục bộ (Trình duyệt)';
}

export function canAccessSensitiveEvidence() {
  const u = fb?.getSyncState().user;
  return Boolean(u && u.emailVerified);
}

export function isCloudConnected() {
  const u = fb?.getSyncState().user;
  return Boolean(u && u.emailVerified);
}

export function triggerCloudSignIn() {
  return fb?.signIn?.();
}

export function subscribeAdigoStore(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function initAdigoCloudSync() {
  const attachForUser = () => {
    const user = fb?.getSyncState()?.user;
    if (!user || !user.emailVerified || !fb?.adigoLegal) {
      cloudSubscribedUid = null;
      return;
    }
    if (cloudSubscribedUid === user.uid) return;
    cloudSubscribedUid = user.uid;

    fb.adigoLegal.subscribeAll({
      onItems: (remoteItems) => {
        let changed = false;
        for (const [code, rec] of Object.entries(remoteItems)) {
          if (storeState.items[code]) {
            const localMs = Number(storeState.items[code].updatedAtMs || 0);
            if (!localMs || rec.updatedAtMs >= localMs) {
              storeState.items[code] = { ...storeState.items[code], ...rec, itemCode: code };
              changed = true;
            }
          }
        }
        if (changed) {
          saveLocalState();
          notifyListeners();
        }
      },
      onPolicies: (remotePolicies) => {
        let changed = false;
        for (const [code, rec] of Object.entries(remotePolicies)) {
          if (storeState.policies[code]) {
            const localMs = Number(storeState.policies[code].updatedAtMs || 0);
            if (!localMs || rec.updatedAtMs >= localMs) {
              storeState.policies[code] = { ...storeState.policies[code], ...rec, policyCode: code };
              changed = true;
            }
          }
        }
        if (changed) {
          saveLocalState();
          notifyListeners();
        }
      },
      onHistory: (remoteLogs) => {
        if (Array.isArray(remoteLogs) && remoteLogs.length) {
          const seen = new Set(remoteLogs.map((x) => x.id));
          const localOnly = (storeState.history || []).filter((x) => !seen.has(x.id));
          storeState.history = [...remoteLogs, ...localOnly]
            .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
            .slice(0, 250);
          saveLocalState();
          notifyListeners();
        }
      },
      onError: () => {
        toast('Không thể đồng bộ checklist ADIGO từ Cloud — đang dùng dữ liệu cục bộ.');
      },
    });
  };

  window.addEventListener('ovn-auth-changed', () => {
    attachForUser();
    notifyListeners();
  });
  attachForUser();
}

export function getAdigoMeta() {
  const baseMeta = getBaseline().meta || {};
  return {
    ...baseMeta,
    docStatus: storeState.meta.docStatus || baseMeta.initialStatus || 'Đang chuẩn bị',
    leadAssignee: storeState.meta.leadAssignee || baseMeta.coordinatingDeptName || 'Phòng Sản phẩm & Công nghệ',
    lastUpdatedAt: storeState.meta.lastUpdatedAt || '07/12/2026',
  };
}

export function getAdigoGroups() {
  return getBaseline().groups || [];
}

export function getAdigoItems() {
  return mergeAdigoItems(getBaseline(), storeState.items);
}

export function getAdigoPolicies() {
  return mergeAdigoPolicies(getBaseline(), storeState.policies);
}

export function getAdigoPoliciesMap() {
  return Object.fromEntries(getAdigoPolicies().map((p) => [p.code, p]));
}

export function getAdigoHistory() {
  return storeState.history || [];
}

export function getAdigoMetrics() {
  const todayIso = getTodayIso(getNow());
  return computeAdigoMetrics(getAdigoItems(), getAdigoGroups(), todayIso);
}

export function getAdigoAssignedDeadlineTasks() {
  const todayIso = getTodayIso(getNow());
  return getAssignedDeadlineItems(getAdigoItems(), todayIso);
}

export async function updateAdigoItem(itemCode, patch) {
  const baseline = getBaseline();
  const itemDef = (baseline.items || []).find((i) => i.code === itemCode);
  if (itemDef?.sensitive && ('evidences' in patch) && !canAccessSensitiveEvidence()) {
    toast('Vui lòng đăng nhập Google để cập nhật minh chứng cho hồ sơ pháp lý nhạy cảm.');
    return { ok: false, error: 'Cần đăng nhập Google để cập nhật minh chứng nhạy cảm.' };
  }

  const now = getNow();
  const actor = currentActorLabel();
  const res = applyItemUpdateToState(storeState, baseline, itemCode, patch, actor, now);
  if (!res.ok) {
    toast(res.error);
    return res;
  }

  saveLocalState();
  notifyListeners();

  if (isCloudConnected() && fb?.adigoLegal) {
    try {
      await fb.adigoLegal.saveItem(res.item);
      await fb.adigoLegal.addHistoryLog({
        targetType: 'item',
        targetCode: itemCode,
        action: res.historyEntry.action,
        summary: res.historyEntry.summary,
      });
    } catch {
      toast('Đã lưu cục bộ; lỗi đồng bộ Cloud cho mục ' + itemCode);
    }
  }
  return res;
}

export async function updateAdigoPolicy(policyCode, patch) {
  const baseline = getBaseline();
  const now = getNow();
  const actor = currentActorLabel();
  const res = applyPolicyUpdateToState(storeState, baseline, policyCode, patch, actor, now);
  if (!res.ok) {
    toast(res.error);
    return res;
  }

  saveLocalState();
  notifyListeners();

  if (isCloudConnected() && fb?.adigoLegal) {
    try {
      await fb.adigoLegal.savePolicy(res.policy);
      for (const flagged of res.flaggedItems || []) {
        await fb.adigoLegal.saveItem(flagged);
      }
      await fb.adigoLegal.addHistoryLog({
        targetType: 'policy',
        targetCode: policyCode,
        action: res.historyEntry.action,
        summary: res.historyEntry.summary,
      });
    } catch {
      toast('Đã lưu cục bộ; lỗi đồng bộ Cloud cho tài liệu ' + policyCode);
    }
  }
  return res;
}

export function updateAdigoDocMeta(patch) {
  storeState.meta = {
    ...storeState.meta,
    ...patch,
    lastUpdatedAt: getTodayIso(getNow()),
  };
  saveLocalState();
  notifyListeners();
}
