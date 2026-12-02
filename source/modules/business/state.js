'use strict';

const BIZ_STORAGE_KEY = 'ovn-business-2027-state-v1';

export const BIZ_TASK_STATUSES = [
  'Chưa thực hiện',
  'Đang thực hiện',
  'Chờ thông tin',
  'Chờ xác nhận',
  'Chờ phê duyệt',
  'Bị chặn',
  'Hoàn thành',
];

export const BIZ_APPROVAL_STATUSES = [
  'Chờ trình duyệt',
  'Đang xem xét',
  'Cần bổ sung',
  'Đã phê duyệt',
  'Không phê duyệt',
];

export const BIZ_READINESS_STATUSES = [
  'Chưa cập nhật',
  'Chờ xác nhận',
  'Đang chuẩn bị',
  'Sẵn sàng',
];

const DEFAULT_STATE = {
  channelMetric: 'tetChicken', // 'tetChicken' | 'tetPig' | 'postTetChickenPerDay'
  sellingDays: 30,
  postTetDays: 30,
  paymentOrderValue: '',
  taskFilter: '',
  tasks: {},
  readiness: {},
  approvals: {},
  kpiActuals: {},
  training: {},
  supplySlots: {},
  channelProgress: {},
};

let cachedState = null;

export function getBusinessState() {
  if (cachedState) return cachedState;
  try {
    const raw = JSON.parse(localStorage.getItem(BIZ_STORAGE_KEY) || 'null');
    cachedState = {
      ...DEFAULT_STATE,
      ...(raw && typeof raw === 'object' ? raw : {}),
      tasks: { ...(raw?.tasks || {}) },
      readiness: { ...(raw?.readiness || {}) },
      approvals: { ...(raw?.approvals || {}) },
      kpiActuals: { ...(raw?.kpiActuals || {}) },
      training: { ...(raw?.training || {}) },
      supplySlots: { ...(raw?.supplySlots || {}) },
      channelProgress: { ...(raw?.channelProgress || {}) },
    };
  } catch {
    cachedState = { ...DEFAULT_STATE };
  }
  return cachedState;
}

export function saveBusinessState() {
  if (!cachedState) return;
  try {
    localStorage.setItem(BIZ_STORAGE_KEY, JSON.stringify(cachedState));
  } catch {
    // Ignore quota limits
  }
}

export function resetBusinessTrackingState() {
  cachedState = {
    ...DEFAULT_STATE,
    tasks: {},
    readiness: {},
    approvals: {},
    kpiActuals: {},
    training: {},
    supplySlots: {},
    channelProgress: {},
  };
  saveBusinessState();
  return cachedState;
}

export function getTaskExec(task) {
  const s = getBusinessState();
  const saved = s.tasks[task.code] || {};
  return {
    status: BIZ_TASK_STATUSES.includes(saved.status) ? saved.status : task.defaultStatus,
    deadline: saved.deadline || '',
    note: saved.note || '',
  };
}

export function getReadinessStatus(id) {
  const s = getBusinessState();
  const v = s.readiness[id];
  return BIZ_READINESS_STATUSES.includes(v) ? v : 'Chưa cập nhật';
}

export function getApprovalExec(item) {
  const s = getBusinessState();
  const saved = s.approvals[item.code] || {};
  const status = BIZ_APPROVAL_STATUSES.includes(saved.status) ? saved.status : item.defaultStatus;
  return {
    status,
    approvedDate: saved.approvedDate || '',
    note: saved.note || '',
  };
}

export function getTrainingExec(item) {
  const s = getBusinessState();
  const saved = s.training[item.id] || {};
  return {
    status: saved.status || item.status || 'Chưa cập nhật',
    result: saved.result || '',
  };
}

export function getChannelKpiActual(channelId) {
  const s = getBusinessState();
  const saved = s.kpiActuals[channelId] || {};
  return {
    staff: saved.staff || '',
    leads: saved.leads ?? '',
    confirmedOrders: saved.confirmedOrders ?? '',
    depositedOrders: saved.depositedOrders ?? '',
    deliveredQty: saved.deliveredQty ?? '',
    revenue: saved.revenue ?? '',
    activeCtv: saved.activeCtv ?? '',
    note: saved.note || '',
  };
}

export function formatNumberVi(val, decimals = 0) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 'Chưa cập nhật';
  return n.toLocaleString('vi-VN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function bizStatusTone(status) {
  const s = String(status || '');
  if (s === 'Hoàn thành' || s === 'Sẵn sàng' || s === 'Đã phê duyệt' || s === 'Đã có bản dự thảo trong hệ thống') return 'tone-done';
  if (s === 'Đang thực hiện' || s === 'Đang xem xét' || s === 'Đang chuẩn bị') return 'tone-active';
  if (s === 'Chờ phê duyệt' || s === 'Chờ trình duyệt' || s === 'Cần bổ sung' || s === 'Trình phê duyệt') return 'tone-warn';
  if (s === 'Bị chặn' || s === 'Không phê duyệt') return 'tone-pause';
  return 'tone-muted';
}
