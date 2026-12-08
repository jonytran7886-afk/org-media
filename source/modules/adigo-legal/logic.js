'use strict';

export const ADIGO_STATUSES = [
  'Chưa thực hiện',
  'Đang thực hiện',
  'Chờ kiểm tra',
  'Đã hoàn thành',
  'Đang vướng mắc',
  'Không áp dụng',
];

export const ADIGO_APPLICABILITY = [
  'Chờ xác minh',
  'Bắt buộc',
  'Khuyến nghị',
  'Tùy điều kiện',
  'Không áp dụng',
];

export const ADIGO_PRIORITIES = [
  'Chưa xác định',
  'Cao',
  'Trung bình',
  'Thấp',
];

export const ADIGO_POLICY_STATUSES = [
  'Chưa soạn thảo',
  'Đang soạn thảo',
  'Chờ rà soát',
  'Đã duyệt',
  'Cần cập nhật',
];

export const ADIGO_EVIDENCE_KINDS = [
  { id: 'url', label: 'Liên kết URL' },
  { id: 'internal_doc', label: 'Tài liệu nội bộ' },
  { id: 'file_ref', label: 'Tệp / Hồ sơ lưu trữ' },
  { id: 'screenshot', label: 'Ảnh chụp màn hình' },
  { id: 'note', label: 'Ghi chú xác minh' },
];

export function getTodayIso(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isItemOverdue(item, todayIso) {
  if (!item || !item.deadlineIso || !/^\d{4}-\d{2}-\d{2}$/.test(item.deadlineIso)) return false;
  if (item.status === 'Đã hoàn thành' || item.status === 'Không áp dụng') return false;
  return item.deadlineIso < todayIso;
}

export function sanitizeUrlValue(kind, val) {
  const s = String(val ?? '').trim().slice(0, 1000);
  if (kind === 'url') {
    if (!s) return '';
    return /^https?:\/\//i.test(s) ? s : '';
  }
  return s;
}

export function createInitialAdigoState(baseline) {
  const baseItems = Array.isArray(baseline?.items) ? baseline.items : [];
  const basePolicies = Array.isArray(baseline?.policyDocuments) ? baseline.policyDocuments : [];

  const itemStates = {};
  for (const base of baseItems) {
    itemStates[base.code] = {
      itemCode: base.code,
      status: 'Chưa thực hiện',
      applicability: base.applicability || 'Chờ xác minh',
      assignee: '',
      reviewer: '',
      priority: 'Chưa xác định',
      deadlineIso: '',
      completionDate: '',
      naReason: '',
      notes: '',
      needsPolicyReview: false,
      policyVersionReviewed: '',
      evidences: [],
      updatedBy: '',
      updatedAtMs: 0,
    };
  }

  const policyStates = {};
  for (const pol of basePolicies) {
    policyStates[pol.code] = {
      policyCode: pol.code,
      status: 'Chưa soạn thảo',
      version: 'Chưa soạn thảo',
      summary: '',
      content: '',
      approvedBy: '',
      approvedAt: '',
      updatedBy: '',
      updatedAtMs: 0,
    };
  }

  return {
    meta: {
      docStatus: baseline?.meta?.initialStatus || 'Đang chuẩn bị',
      leadAssignee: baseline?.meta?.coordinatingDeptName || 'Phòng Sản phẩm & Công nghệ',
      lastUpdatedAt: '',
    },
    items: itemStates,
    policies: policyStates,
    history: [],
  };
}

export function mergeAdigoItems(baseline, itemStates) {
  const baseItems = Array.isArray(baseline?.items) ? baseline.items : [];
  const groupsMap = Object.fromEntries((baseline?.groups || []).map((g) => [g.code, g]));
  return baseItems.map((base) => {
    const st = (itemStates && itemStates[base.code]) || {};
    const group = groupsMap[base.groupCode] || {};
    return {
      ...base,
      groupTitle: group.title || base.groupCode,
      groupDepartment: group.department || base.departmentLabel,
      leadDeptId: group.leadDeptId || 'san-pham-cong-nghe',
      status: ADIGO_STATUSES.includes(st.status) ? st.status : 'Chưa thực hiện',
      applicability: ADIGO_APPLICABILITY.includes(st.applicability) ? st.applicability : (base.applicability || 'Chờ xác minh'),
      assignee: String(st.assignee || ''),
      reviewer: String(st.reviewer || ''),
      priority: ADIGO_PRIORITIES.includes(st.priority) ? st.priority : 'Chưa xác định',
      deadlineIso: String(st.deadlineIso || ''),
      completionDate: String(st.completionDate || ''),
      naReason: String(st.naReason || ''),
      notes: String(st.notes || ''),
      needsPolicyReview: Boolean(st.needsPolicyReview),
      policyVersionReviewed: String(st.policyVersionReviewed || ''),
      evidences: Array.isArray(st.evidences) ? st.evidences : [],
      updatedBy: String(st.updatedBy || ''),
      updatedAtMs: Number(st.updatedAtMs || 0),
    };
  });
}

export function mergeAdigoPolicies(baseline, policyStates) {
  const basePolicies = Array.isArray(baseline?.policyDocuments) ? baseline.policyDocuments : [];
  return basePolicies.map((pol) => {
    const st = (policyStates && policyStates[pol.code]) || {};
    return {
      ...pol,
      status: ADIGO_POLICY_STATUSES.includes(st.status) ? st.status : 'Chưa soạn thảo',
      version: String(st.version || 'Chưa soạn thảo'),
      summary: String(st.summary || ''),
      content: String(st.content || ''),
      approvedBy: String(st.approvedBy || ''),
      approvedAt: String(st.approvedAt || ''),
      updatedBy: String(st.updatedBy || ''),
      updatedAtMs: Number(st.updatedAtMs || 0),
    };
  });
}

function summarizeSet(list, todayIso) {
  const total = list.length;
  let notStarted = 0;
  let inProgress = 0;
  let pendingReview = 0;
  let completed = 0;
  let blocked = 0;
  let notApplicable = 0;
  let overdue = 0;
  let withEvidence = 0;

  for (const item of list) {
    if (item.status === 'Chưa thực hiện') notStarted++;
    else if (item.status === 'Đang thực hiện') inProgress++;
    else if (item.status === 'Chờ kiểm tra') pendingReview++;
    else if (item.status === 'Đã hoàn thành') completed++;
    else if (item.status === 'Đang vướng mắc') blocked++;
    else if (item.status === 'Không áp dụng') notApplicable++;

    if (isItemOverdue(item, todayIso)) overdue++;
    if (Array.isArray(item.evidences) && item.evidences.length > 0) withEvidence++;
  }

  const applicable = total - notApplicable;
  const progressPct = applicable > 0 ? Math.round((completed / applicable) * 1000) / 10 : 0;

  return {
    total,
    applicable,
    notStarted,
    inProgress,
    pendingReview,
    completed,
    blocked,
    overdue,
    notApplicable,
    withEvidence,
    progressPct,
  };
}

export function computeAdigoMetrics(mergedItems, baselineGroups = [], todayIso = getTodayIso()) {
  const overall = summarizeSet(mergedItems, todayIso);
  const sectionA = summarizeSet(mergedItems.filter((x) => x.section === 'A'), todayIso);
  const sectionB = summarizeSet(mergedItems.filter((x) => x.section === 'B'), todayIso);

  const byGroup = {};
  for (const grp of baselineGroups) {
    const sub = mergedItems.filter((x) => x.groupCode === grp.code);
    byGroup[grp.code] = {
      ...grp,
      ...summarizeSet(sub, todayIso),
    };
  }

  const deptBuckets = new Map();
  for (const item of mergedItems) {
    const key = item.departmentLabel || 'Chưa phân công';
    if (!deptBuckets.has(key)) deptBuckets.set(key, []);
    deptBuckets.get(key).push(item);
  }
  const byDepartment = [...deptBuckets.entries()].map(([department, list]) => ({
    department,
    ...summarizeSet(list, todayIso),
  }));

  return {
    overall,
    sectionA,
    sectionB,
    byGroup,
    byDepartment,
  };
}

export function getPolicyDependencyWarning(item, policiesByCode) {
  if (!item || !item.linkedPolicyCode) return null;
  const pol = policiesByCode[item.linkedPolicyCode];
  if (!pol) return null;
  const isUnapproved = pol.status !== 'Đã duyệt';
  const needsReview = Boolean(item.needsPolicyReview);

  let message = '';
  if (needsReview) {
    message = `Tài liệu nguồn ${pol.code} đã cập nhật phiên bản (${pol.version}) — cần rà soát lại nội dung trên website.`;
  } else if (isUnapproved && item.section === 'A') {
    message = `Tài liệu nguồn ${pol.code} đang ở trạng thái "${pol.status}" — chưa nên nghiệm thu hoàn tất trên website.`;
  }

  return {
    policy: pol,
    isUnapproved,
    needsReview,
    message,
  };
}

export function validateItemPatch(currentItem, patch) {
  const nextStatus = patch.status !== undefined ? patch.status : currentItem.status;
  const nextReason = patch.naReason !== undefined ? String(patch.naReason) : String(currentItem.naReason || '');

  if (!ADIGO_STATUSES.includes(nextStatus)) {
    return { ok: false, error: 'Trạng thái hạng mục không hợp lệ.' };
  }
  if (nextStatus === 'Không áp dụng' && nextReason.trim().length < 3) {
    return { ok: false, error: 'Vui lòng nhập lý do rõ ràng (tối thiểu 3 ký tự) khi chọn "Không áp dụng".' };
  }
  if (patch.applicability !== undefined && !ADIGO_APPLICABILITY.includes(patch.applicability)) {
    return { ok: false, error: 'Phân loại mức độ áp dụng không hợp lệ.' };
  }
  if (patch.priority !== undefined && !ADIGO_PRIORITIES.includes(patch.priority)) {
    return { ok: false, error: 'Mức độ ưu tiên không hợp lệ.' };
  }
  if (patch.deadlineIso !== undefined && patch.deadlineIso !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(patch.deadlineIso)) {
    return { ok: false, error: 'Thời hạn phải theo định dạng YYYY-MM-DD.' };
  }
  if (patch.completionDate !== undefined && patch.completionDate !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(patch.completionDate)) {
    return { ok: false, error: 'Ngày hoàn thành phải theo định dạng YYYY-MM-DD.' };
  }
  return { ok: true };
}

export function applyItemUpdateToState(state, baseline, itemCode, patch, actor = 'Người dùng', now = new Date()) {
  const merged = mergeAdigoItems(baseline, state.items);
  const current = merged.find((x) => x.code === itemCode);
  if (!current) return { ok: false, error: `Không tìm thấy hạng mục ${itemCode}.` };

  const validation = validateItemPatch(current, patch);
  if (!validation.ok) return validation;

  const prev = state.items[itemCode] || {};
  const nextStatus = patch.status !== undefined ? patch.status : current.status;
  let nextCompletion = patch.completionDate !== undefined ? patch.completionDate : current.completionDate;
  if (nextStatus === 'Đã hoàn thành' && !nextCompletion) {
    nextCompletion = getTodayIso(now);
  } else if (patch.status !== undefined && nextStatus !== 'Đã hoàn thành' && patch.completionDate === undefined) {
    nextCompletion = '';
  }

  let nextNeedsReview = patch.needsPolicyReview !== undefined ? Boolean(patch.needsPolicyReview) : Boolean(current.needsPolicyReview);
  let nextReviewedVer = patch.policyVersionReviewed !== undefined ? patch.policyVersionReviewed : current.policyVersionReviewed;
  if (current.linkedPolicyCode && nextStatus === 'Đã hoàn thành') {
    const pol = (state.policies && state.policies[current.linkedPolicyCode]) || {};
    if (pol.version) nextReviewedVer = pol.version;
    nextNeedsReview = false;
  }

  const nextRec = {
    itemCode,
    status: nextStatus,
    applicability: patch.applicability !== undefined ? patch.applicability : current.applicability,
    assignee: patch.assignee !== undefined ? String(patch.assignee).trim().slice(0, 120) : current.assignee,
    reviewer: patch.reviewer !== undefined ? String(patch.reviewer).trim().slice(0, 120) : current.reviewer,
    priority: patch.priority !== undefined ? patch.priority : current.priority,
    deadlineIso: patch.deadlineIso !== undefined ? patch.deadlineIso : current.deadlineIso,
    completionDate: nextCompletion,
    naReason: patch.naReason !== undefined ? String(patch.naReason).trim().slice(0, 500) : current.naReason,
    notes: patch.notes !== undefined ? String(patch.notes).slice(0, 2000) : current.notes,
    needsPolicyReview: nextNeedsReview,
    policyVersionReviewed: nextReviewedVer,
    evidences: Array.isArray(patch.evidences) ? patch.evidences.slice(0, 20) : current.evidences,
    updatedBy: actor,
    updatedAtMs: now.getTime(),
  };

  const changes = [];
  if (nextRec.status !== (prev.status || 'Chưa thực hiện')) changes.push(`Trạng thái: ${prev.status || 'Chưa thực hiện'} → ${nextRec.status}`);
  if (nextRec.assignee !== (prev.assignee || '')) changes.push(`Phụ trách: ${nextRec.assignee || '(trống)'}`);
  if (nextRec.deadlineIso !== (prev.deadlineIso || '')) changes.push(`Hạn: ${nextRec.deadlineIso || '(trống)'}`);
  if (nextRec.applicability !== (prev.applicability || current.applicability)) changes.push(`Áp dụng: ${nextRec.applicability}`);
  if (Array.isArray(patch.evidences)) changes.push(`Minh chứng: ${nextRec.evidences.length} mục`);
  if (patch.notes !== undefined && patch.notes !== prev.notes) changes.push('Cập nhật ghi chú');
  if (patch.needsPolicyReview === false && prev.needsPolicyReview) changes.push('Đã xác nhận rà soát theo phiên bản chính sách mới');
  const summary = changes.length ? changes.join(' · ') : 'Cập nhật thông tin hạng mục';

  const historyEntry = {
    id: `hist-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    targetType: 'item',
    targetCode: itemCode,
    action: nextRec.status !== (prev.status || 'Chưa thực hiện') ? 'Đổi trạng thái' : 'Cập nhật hạng mục',
    summary,
    actor,
    createdAtMs: now.getTime(),
  };

  state.items[itemCode] = nextRec;
  state.meta.lastUpdatedAt = getTodayIso(now);
  state.history = [historyEntry, ...(state.history || [])].slice(0, 250);

  return { ok: true, item: nextRec, historyEntry };
}

export function applyPolicyUpdateToState(state, baseline, policyCode, patch, actor = 'Người dùng', now = new Date()) {
  const mergedPolicies = mergeAdigoPolicies(baseline, state.policies);
  const current = mergedPolicies.find((p) => p.code === policyCode);
  if (!current) return { ok: false, error: `Không tìm thấy tài liệu chính sách ${policyCode}.` };

  const nextStatus = patch.status !== undefined ? patch.status : current.status;
  if (!ADIGO_POLICY_STATUSES.includes(nextStatus)) {
    return { ok: false, error: 'Trạng thái tài liệu chính sách không hợp lệ.' };
  }

  const nextVersion = patch.version !== undefined ? String(patch.version).trim().slice(0, 40) || 'Chưa soạn thảo' : current.version;
  const versionChanged = nextVersion !== current.version;

  const nextRec = {
    policyCode,
    status: nextStatus,
    version: nextVersion,
    summary: patch.summary !== undefined ? String(patch.summary).slice(0, 1000) : current.summary,
    content: patch.content !== undefined ? String(patch.content).slice(0, 50000) : current.content,
    approvedBy: nextStatus === 'Đã duyệt'
      ? (patch.approvedBy !== undefined ? String(patch.approvedBy).slice(0, 160) : (current.approvedBy || actor))
      : String(patch.approvedBy ?? current.approvedBy ?? ''),
    approvedAt: nextStatus === 'Đã duyệt'
      ? (patch.approvedAt !== undefined ? String(patch.approvedAt).slice(0, 30) : (current.approvedAt || getTodayIso(now)))
      : String(patch.approvedAt ?? current.approvedAt ?? ''),
    updatedBy: actor,
    updatedAtMs: now.getTime(),
  };

  state.policies[policyCode] = nextRec;
  state.meta.lastUpdatedAt = getTodayIso(now);

  // IMPORTANT Section 12 Rule:
  // 1) Never auto-complete website checklist items when policy is approved.
  // 2) If policy version changed, flag linked website checklist items for review if they were already completed or in review.
  const flaggedItems = [];
  if (versionChanged) {
    const mergedItems = mergeAdigoItems(baseline, state.items);
    for (const item of mergedItems) {
      if (item.section === 'A' && item.linkedPolicyCode === policyCode) {
        if (item.status === 'Đã hoàn thành' || item.status === 'Chờ kiểm tra') {
          const prevItem = state.items[item.code] || {};
          state.items[item.code] = {
            ...prevItem,
            itemCode: item.code,
            status: item.status,
            applicability: item.applicability,
            assignee: item.assignee,
            reviewer: item.reviewer,
            priority: item.priority,
            deadlineIso: item.deadlineIso,
            completionDate: item.completionDate,
            naReason: item.naReason,
            notes: item.notes,
            evidences: item.evidences,
            policyVersionReviewed: item.policyVersionReviewed,
            needsPolicyReview: true,
            updatedBy: actor,
            updatedAtMs: now.getTime(),
          };
          flaggedItems.push(state.items[item.code]);
        }
      }
    }
  }

  const changes = [];
  if (nextRec.status !== current.status) changes.push(`Trạng thái: ${current.status} → ${nextRec.status}`);
  if (versionChanged) changes.push(`Phiên bản: ${current.version} → ${nextRec.version}`);
  if (flaggedItems.length) changes.push(`Đánh dấu cần rà soát lại: ${flaggedItems.map((x) => x.itemCode).join(', ')}`);

  const historyEntry = {
    id: `hist-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    targetType: 'policy',
    targetCode: policyCode,
    action: nextRec.status !== current.status ? 'Cập nhật trạng thái chính sách' : 'Cập nhật tài liệu chính sách',
    summary: changes.length ? changes.join(' · ') : 'Cập nhật nội dung tài liệu chính sách',
    actor,
    createdAtMs: now.getTime(),
  };

  state.history = [historyEntry, ...(state.history || [])].slice(0, 250);

  return { ok: true, policy: nextRec, flaggedItems, historyEntry };
}

export function getAssignedDeadlineItems(mergedItems, todayIso = getTodayIso()) {
  return mergedItems
    .filter((item) => Boolean(item.assignee && item.assignee.trim()) && Boolean(item.deadlineIso))
    .map((item) => ({
      ...item,
      isOverdue: isItemOverdue(item, todayIso),
    }))
    .sort((a, b) => a.deadlineIso.localeCompare(b.deadlineIso) || a.code.localeCompare(b.code));
}
