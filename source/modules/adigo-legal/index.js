'use strict';

import { $, $$, esc, getNow, norm, toast } from '../../shared/utils.js';
import { portal } from '../../shared/data-service.js';
import {
  ADIGO_APPLICABILITY,
  ADIGO_EVIDENCE_KINDS,
  ADIGO_PRIORITIES,
  ADIGO_STATUSES,
  canAccessSensitiveEvidence,
  getAdigoGroups,
  getAdigoHistory,
  getAdigoItems,
  getAdigoMeta,
  getAdigoMetrics,
  getAdigoPolicies,
  getAdigoPoliciesMap,
  getPolicyDependencyWarning,
  getTodayIso,
  isCloudConnected,
  isItemOverdue,
  sanitizeUrlValue,
  subscribeAdigoStore,
  triggerCloudSignIn,
  updateAdigoDocMeta,
  updateAdigoItem,
} from './store.js';
import {
  exportAllChecklistCsv,
  exportDepartmentProgressCsv,
  exportIncompleteItemsCsv,
  exportMissingEvidenceCsv,
  exportOverdueItemsCsv,
  printAdigoComplianceReport,
} from './export.js';

const TABS = [
  { id: 'overview', label: 'Tổng quan' },
  { id: 'website', label: 'A. Cập nhật website' },
  { id: 'dossiers', label: 'B. Hồ sơ & Tài liệu' },
  { id: 'assignments', label: 'Phân công thực hiện' },
  { id: 'evidences', label: 'Hồ sơ minh chứng' },
  { id: 'history', label: 'Lịch sử cập nhật' },
];

function itemStatusTone(status, overdue) {
  if (overdue) return 'tone-pause';
  if (status === 'Đã hoàn thành') return 'tone-done';
  if (status === 'Đang thực hiện' || status === 'Chờ kiểm tra') return 'tone-active';
  if (status === 'Đang vướng mắc') return 'tone-pause';
  if (status === 'Không áp dụng') return 'tone-muted';
  return 'tone-muted';
}

function policyTone(status) {
  if (status === 'Đã duyệt') return 'tone-done';
  if (status === 'Đang soạn thảo' || status === 'Chờ rà soát') return 'tone-active';
  if (status === 'Cần cập nhật') return 'tone-warn';
  return 'tone-muted';
}

function formatTs(ms) {
  if (!ms) return '—';
  return new Date(ms).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function renderAdigoDepartmentSummaryCard() {
  const meta = getAdigoMeta();
  const metrics = getAdigoMetrics();
  return `
    <section class="panel adigo-dept-card">
      <div class="panel-head">
        <div>
          <div class="eyebrow">HỒ SƠ PHÁP LÝ &amp; TUÂN THỦ · ${esc(meta.documentCode)} (${esc(meta.version)})</div>
          <h2>${esc(meta.title)}</h2>
          <p class="muted" style="margin-top:4px">Website: <code>${esc(meta.website)}</code> · Trạng thái: <strong>${esc(meta.docStatus)}</strong> · Nguồn dữ liệu đồng bộ trực tiếp với Thư viện tài liệu &amp; Công việc.</p>
        </div>
        <a class="btn primary" href="#documents/view/DOC-ADIGO-LEGAL-001">Mở checklist chi tiết →</a>
      </div>

      <div class="statusbar" style="margin-bottom:14px">
        <div class="tile"><strong>${metrics.overall.progressPct}%</strong><small>Tiến độ tổng thể (${metrics.overall.completed}/${metrics.overall.applicable})</small></div>
        <div class="tile"><strong>${metrics.sectionA.progressPct}%</strong><small>A · Website (${metrics.sectionA.completed}/${metrics.sectionA.applicable})</small></div>
        <div class="tile"><strong>${metrics.sectionB.progressPct}%</strong><small>B · Hồ sơ (${metrics.sectionB.completed}/${metrics.sectionB.applicable})</small></div>
        <div class="tile"><strong>${metrics.overall.blocked}</strong><small>Đang vướng mắc</small></div>
        <div class="tile"><strong>${metrics.overall.overdue}</strong><small>Quá hạn</small></div>
      </div>

      <div class="adigo-dual-bars">
        <div class="baritem">
          <div><span><strong>A – Cập nhật website ADIGO</strong> (${metrics.sectionA.completed}/${metrics.sectionA.applicable} mục áp dụng)</span><strong>${metrics.sectionA.progressPct}%</strong></div>
          <div class="track"><span style="width:${metrics.sectionA.progressPct}%"></span></div>
        </div>
        <div class="baritem">
          <div><span><strong>B – Chuẩn bị hồ sơ, tài liệu</strong> (${metrics.sectionB.completed}/${metrics.sectionB.applicable} mục áp dụng)</span><strong>${metrics.sectionB.progressPct}%</strong></div>
          <div class="track"><span style="width:${metrics.sectionB.progressPct}%"></span></div>
        </div>
      </div>
    </section>
  `;
}

export function renderAdigoLegalDocumentPage(hostEl, initialOptions = {}) {
  const ui = {
    tab: initialOptions.tab || 'overview',
    editMode: false,
    drawerCode: initialOptions.focusCode || null,
    filters: {
      q: '',
      group: '',
      status: '',
      dept: '',
      priority: '',
      onlyIssues: false,
    },
    evidenceFilter: {
      section: '',
      onlyMissing: false,
    },
    historyQ: '',
  };

  const renderDrawerHtml = (items, policiesMap) => {
    if (!ui.drawerCode) return '';
    const item = items.find((x) => x.code === ui.drawerCode);
    if (!item) return '';
    const todayIso = getTodayIso(getNow());
    const overdue = isItemOverdue(item, todayIso);
    const depWarn = getPolicyDependencyWarning(item, policiesMap);
    const allowSensitive = canAccessSensitiveEvidence();
    const lockedSensitive = Boolean(item.sensitive && !allowSensitive);
    const internalDocs = portal.documents || [];

    return `
      <div class="adigo-drawer-backdrop" id="adigo-drawer-backdrop">
        <aside class="adigo-drawer" role="dialog" aria-modal="true" aria-label="Chi tiết hạng mục ${esc(item.code)}">
          <div class="adigo-drawer-head">
            <div>
              <div class="eyebrow">${esc(item.section === 'A' ? 'NHÓM A · WEBSITE' : 'NHÓM B · HỒ SƠ')} · ${esc(item.groupCode)} · ${esc(item.groupTitle)}</div>
              <h2><code>${esc(item.code)}</code> · ${esc(item.title)}</h2>
            </div>
            <button type="button" class="iconbtn" id="adigo-drawer-close" aria-label="Đóng">×</button>
          </div>

          <div class="adigo-drawer-body">
            ${item.sensitive ? `<div class="notice adigo-sensitive-note"><strong>Hồ sơ nhạy cảm (Pháp nhân / Nhân thân / Cơ quan quản lý):</strong> ${lockedSensitive ? 'Đang khóa xem và sửa minh chứng do chưa đăng nhập tài khoản Google nội bộ đã xác minh.' : 'Đã mở quyền truy cập cho phiên đăng nhập hiện tại.'}</div>` : ''}

            ${depWarn ? `
              <div class="adigo-dep-box ${depWarn.needsReview ? 'is-review' : depWarn.isUnapproved ? 'is-warn' : 'is-ok'}">
                <div>
                  <strong>Tài liệu chính sách liên kết: <a href="#documents/view/${esc(depWarn.policy.id)}"><code>${esc(depWarn.policy.code)}</code> · ${esc(depWarn.policy.title)}</a></strong>
                  <div class="muted">Trạng thái: <strong>${esc(depWarn.policy.status)}</strong> · Phiên bản: <strong>${esc(depWarn.policy.version)}</strong></div>
                  ${depWarn.message ? `<p style="margin:6px 0 0">${esc(depWarn.message)}</p>` : ''}
                </div>
                ${depWarn.needsReview ? `<button type="button" class="btn small" id="adigo-clear-review">Xác nhận đã rà soát phiên bản mới</button>` : ''}
              </div>` : ''}

            ${overdue ? `<div class="notice adigo-overdue-note"><strong>Cảnh báo quá hạn:</strong> Hạng mục có thời hạn ${esc(item.deadlineIso)} và chưa hoàn thành.</div>` : ''}

            <form id="adigo-drawer-form" class="adigo-form-grid">
              <label class="field">
                Trạng thái thực hiện
                <select id="dr-status">
                  ${ADIGO_STATUSES.map((s) => `<option value="${esc(s)}" ${item.status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
                </select>
              </label>
              <label class="field">
                Phân loại áp dụng
                <select id="dr-app">
                  ${ADIGO_APPLICABILITY.map((a) => `<option value="${esc(a)}" ${item.applicability === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}
                </select>
              </label>
              <label class="field">
                Người phụ trách
                <input type="text" id="dr-assignee" value="${esc(item.assignee)}" maxlength="120" placeholder="Họ tên người phụ trách">
              </label>
              <label class="field">
                Người kiểm tra / Rà soát
                <input type="text" id="dr-reviewer" value="${esc(item.reviewer)}" maxlength="120" placeholder="Họ tên người kiểm tra">
              </label>
              <label class="field">
                Mức độ ưu tiên
                <select id="dr-prio">
                  ${ADIGO_PRIORITIES.map((p) => `<option value="${esc(p)}" ${item.priority === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
                </select>
              </label>
              <label class="field">
                Thời hạn (YYYY-MM-DD)
                <input type="date" id="dr-deadline" value="${esc(item.deadlineIso)}">
              </label>
              <label class="field">
                Ngày hoàn thành (YYYY-MM-DD)
                <input type="date" id="dr-completed" value="${esc(item.completionDate)}">
              </label>
              <div class="field">
                Phòng ban phối hợp
                <input type="text" value="${esc(item.departmentLabel)}" disabled>
              </div>
              <label class="field adigo-span-full" id="dr-na-wrap">
                Lý do Không áp dụng (Bắt buộc nếu chọn trạng thái "Không áp dụng")
                <input type="text" id="dr-na-reason" value="${esc(item.naReason)}" maxlength="500" placeholder="Nhập lý do pháp lý hoặc phạm vi kinh doanh vì sao không áp dụng...">
              </label>
              <label class="field adigo-span-full">
                Ghi chú triển khai / Vướng mắc
                <textarea id="dr-notes" rows="3" maxlength="2000" placeholder="Ghi chú tiến độ, vướng mắc, yêu cầu phối hợp...">${esc(item.notes)}</textarea>
              </label>
              <div class="adigo-span-full adigo-form-actions">
                <button type="submit" class="btn primary">Lưu cập nhật hạng mục</button>
              </div>
            </form>

            <section class="adigo-evidence-box">
              <div class="panel-head" style="margin-bottom:10px">
                <div>
                  <div class="eyebrow">HỒ SƠ MINH CHỨNG (${lockedSensitive ? 'Đang khóa' : item.evidences.length})</div>
                  <h3>Danh sách minh chứng đính kèm</h3>
                </div>
              </div>

              ${lockedSensitive ? `
                <div class="adigo-lock-box">
                  <p>Minh chứng của hạng mục nhạy cảm (<code>${esc(item.code)}</code>) chỉ hiển thị khi đăng nhập tài khoản Google nội bộ đã xác minh.</p>
                  <button type="button" class="btn primary small" id="adigo-drawer-signin">Đăng nhập Google để xem minh chứng</button>
                </div>
              ` : `
                <div class="adigo-ev-list">
                  ${(item.evidences || []).length ? item.evidences.map((ev, idx) => `
                    <div class="adigo-ev-row">
                      <div class="adigo-ev-main">
                        <span class="wp-status-tag tone-active">${esc(ADIGO_EVIDENCE_KINDS.find((k) => k.id === ev.kind)?.label || ev.kind)}</span>
                        <strong>${esc(ev.label)}</strong>
                        ${ev.kind === 'url' && ev.value ? `<a href="${esc(ev.value)}" target="_blank" rel="noopener noreferrer" class="textlink">${esc(ev.value)} ↗</a>`
                          : ev.kind === 'internal_doc' && ev.value ? `<a href="#documents/view/${esc(ev.value)}" class="textlink">${esc(ev.value)} →</a>`
                          : ev.value ? `<span class="muted">${esc(ev.value)}</span>` : ''}
                        <small class="muted">Thêm lúc ${esc(ev.addedAt || '—')} · ${esc(ev.addedBy || '')}</small>
                      </div>
                      <button type="button" class="btn small cw-btn-danger" data-del-ev="${idx}">Xóa</button>
                    </div>
                  `).join('') : '<p class="muted">Chưa có minh chứng đính kèm cho hạng mục này.</p>'}
                </div>

                <form id="adigo-ev-add-form" class="adigo-ev-add">
                  <select id="ev-kind" aria-label="Loại minh chứng">
                    ${ADIGO_EVIDENCE_KINDS.map((k) => `<option value="${esc(k.id)}">${esc(k.label)}</option>`).join('')}
                  </select>
                  <input type="text" id="ev-label" maxlength="160" placeholder="Tên / mô tả minh chứng (VD: Link trang chính sách trên adigo.com.vn)" required>
                  <input type="text" id="ev-value" maxlength="1000" placeholder="URL (https://...), mã tài liệu (DOC-...), tên file hoặc ghi chú">
                  <select id="ev-doc-pick" hidden aria-label="Chọn tài liệu nội bộ">
                    <option value="">-- Chọn tài liệu nội bộ --</option>
                    ${internalDocs.map((d) => `<option value="${esc(d.id)}">${esc(d.documentCode)} · ${esc(d.title)}</option>`).join('')}
                  </select>
                  <button type="submit" class="btn small primary">+ Thêm minh chứng</button>
                </form>
              `}
            </section>
          </div>
        </aside>
      </div>
    `;
  };

  const renderChecklistSection = (sectionKey, items, groups, policiesMap) => {
    const todayIso = getTodayIso(getNow());
    const sectionItems = items.filter((x) => x.section === sectionKey);
    const sectionGroups = groups.filter((g) => g.section === sectionKey);
    const depts = [...new Set(sectionItems.map((x) => x.departmentLabel))];

    const f = ui.filters;
    const qNorm = norm(f.q);
    const filtered = sectionItems.filter((item) => {
      const overdue = isItemOverdue(item, todayIso);
      const hay = norm([item.code, item.groupCode, item.groupTitle, item.title, item.departmentLabel, item.assignee, item.reviewer, item.linkedPolicyCode, item.notes].join(' '));
      if (qNorm && !hay.includes(qNorm)) return false;
      if (f.group && item.groupCode !== f.group) return false;
      if (f.status === '__overdue__') {
        if (!overdue) return false;
      } else if (f.status && item.status !== f.status) {
        return false;
      }
      if (f.dept && item.departmentLabel !== f.dept) return false;
      if (f.priority && item.priority !== f.priority) return false;
      if (f.onlyIssues && !overdue && item.status !== 'Đang vướng mắc' && !item.needsPolicyReview) return false;
      return true;
    });

    const allowSensitive = canAccessSensitiveEvidence();
    const groupsWithRows = sectionGroups
      .map((grp) => ({
        grp,
        rows: filtered.filter((it) => it.groupCode === grp.code),
      }))
      .filter((bucket) => bucket.rows.length > 0);

    return `
      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="eyebrow">${sectionKey === 'A' ? 'NHÓM A · CẬP NHẬT WEBSITE HTTPS://ADIGO.COM.VN' : 'NHÓM B · CHUẨN BỊ HỒ SƠ, TÀI LIỆU'}</div>
            <h2>${sectionKey === 'A' ? `Checklist cập nhật website ADIGO (${sectionItems.length} hạng mục)` : `Checklist hồ sơ & tài liệu (${sectionItems.length} hạng mục)`}</h2>
          </div>
          <div class="pageheader-actions">
            <span class="muted">${ui.editMode ? 'Đang bật chế độ chỉnh sửa nhanh trên bảng' : 'Đang ở chế độ xem · Nhấn "Chỉnh sửa" hoặc "Chi tiết" để cập nhật'}</span>
          </div>
        </div>

        <nav class="adigo-group-pills" aria-label="Lọc nhanh theo nhóm">
          <button type="button" class="wp-cat-pill ${!f.group ? 'active' : ''}" data-quick-group="">Tất cả (${sectionItems.length})</button>
          ${sectionGroups.map((g) => {
            const totalInGrp = sectionItems.filter((x) => x.groupCode === g.code).length;
            return `<button type="button" class="wp-cat-pill ${f.group === g.code ? 'active' : ''}" data-quick-group="${esc(g.code)}" title="${esc(g.title)}">${esc(g.code)} · ${esc(g.title)} (${totalInGrp})</button>`;
          }).join('')}
        </nav>

        <div class="filters adigo-filters">
          <label class="field searchfield">
            Tìm kiếm
            <input type="search" id="ad-q" value="${esc(f.q)}" placeholder="Tìm mã (A03.01), nội dung, người phụ trách, mã chính sách...">
          </label>
          <label class="field">
            Nhóm
            <select id="ad-group">
              <option value="">Tất cả nhóm (${sectionGroups.length})</option>
              ${sectionGroups.map((g) => `<option value="${esc(g.code)}" ${f.group === g.code ? 'selected' : ''}>${esc(g.code)} · ${esc(g.title)}</option>`).join('')}
            </select>
          </label>
          <label class="field">
            Trạng thái
            <select id="ad-status">
              <option value="">Tất cả trạng thái</option>
              ${ADIGO_STATUSES.map((s) => `<option value="${esc(s)}" ${f.status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
              <option value="__overdue__" ${f.status === '__overdue__' ? 'selected' : ''}>Quá hạn (Tự tính)</option>
            </select>
          </label>
          <label class="field">
            Phòng ban phối hợp
            <select id="ad-dept">
              <option value="">Tất cả phòng ban</option>
              ${depts.map((d) => `<option value="${esc(d)}" ${f.dept === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}
            </select>
          </label>
          <label class="field">
            Ưu tiên
            <select id="ad-prio">
              <option value="">Tất cả</option>
              ${ADIGO_PRIORITIES.map((p) => `<option value="${esc(p)}" ${f.priority === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
            </select>
          </label>
          <label class="wp-inline-check" style="padding-bottom:6px">
            <input type="checkbox" id="ad-issues" ${f.onlyIssues ? 'checked' : ''}>
            Vướng mắc / Quá hạn / Rà soát
          </label>
        </div>

        <div class="panel-head" style="margin:6px 0 10px">
          <span class="muted">Hiển thị <strong>${filtered.length}</strong> / ${sectionItems.length} hạng mục</span>
          ${(f.q || f.group || f.status || f.dept || f.priority || f.onlyIssues) ? '<button type="button" class="btn small" id="ad-reset-filters">Xóa bộ lọc</button>' : ''}
        </div>

        <div class="table-scroll">
          <table class="tracker-table adigo-table">
            <thead>
              <tr>
                <th class="adigo-col-code">Mã</th>
                <th class="adigo-col-title">Nội dung hạng mục &amp; Liên kết</th>
                <th class="adigo-col-people">Phối hợp &amp; Phụ trách</th>
                <th class="adigo-col-time">Ưu tiên &amp; Thời hạn</th>
                <th class="adigo-col-status">Áp dụng &amp; Trạng thái</th>
                <th class="adigo-col-actions">Minh chứng &amp; Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${groupsWithRows.length ? groupsWithRows.map(({ grp, rows }) => {
                const doneCnt = rows.filter((r) => r.status === 'Đã hoàn thành').length;
                const grpHead = `
                  <tr class="adigo-group-banner">
                    <td colspan="6">
                      <div class="adigo-group-banner-inner">
                        <div class="adigo-group-banner-title">
                          <span class="adigo-grp-code">${esc(grp.code)}</span>
                          <strong>${esc(grp.title)}</strong>
                          <span class="muted">· Chủ trì: ${esc(grp.department)}</span>
                        </div>
                        <span class="adigo-group-banner-stat">${doneCnt}/${rows.length} hoàn thành</span>
                      </div>
                    </td>
                  </tr>
                `;
                const rowHtml = rows.map((item) => {
                  const overdue = isItemOverdue(item, todayIso);
                  const depWarn = getPolicyDependencyWarning(item, policiesMap);
                  const evCount = item.sensitive && !allowSensitive ? 'Khóa' : `${(item.evidences || []).length} tệp`;
                  const policyBadge = item.linkedPolicyCode && depWarn
                    ? `<a class="adigo-pol-inline" href="#documents/view/${esc(depWarn.policy.id)}"><code>${esc(item.linkedPolicyCode)}</code> <span class="wp-status-tag ${policyTone(depWarn.policy.status)}">${esc(depWarn.policy.status)}</span></a>`
                    : item.linkedDocId
                    ? `<a class="adigo-pol-inline" href="#documents/view/${esc(item.linkedDocId)}"><code>${esc(item.linkedDocId)}</code></a>`
                    : '';

                  return `
                    <tr class="${overdue ? 'adigo-row-overdue' : ''} ${item.needsPolicyReview ? 'adigo-row-review' : ''}" data-item-row="${esc(item.code)}">
                      <td class="adigo-col-code">
                        <span class="adigo-code-badge">${esc(item.code)}</span>
                      </td>
                      <td class="adigo-col-title">
                        <div class="adigo-item-title">${esc(item.title)}</div>
                        ${(policyBadge || item.sensitive || overdue || depWarn?.needsReview || (depWarn?.isUnapproved && item.section === 'A')) ? `
                          <div class="adigo-cell-badges">
                            ${policyBadge}
                            ${item.sensitive ? '<span class="wp-status-tag tone-warn">Nhạy cảm</span>' : ''}
                            ${overdue ? '<span class="wp-status-tag tone-pause">Quá hạn</span>' : ''}
                            ${depWarn?.needsReview ? '<span class="wp-status-tag tone-warn">Cần rà soát lại</span>' : ''}
                            ${!depWarn?.needsReview && depWarn?.isUnapproved && item.section === 'A' ? '<span class="adigo-warn-inline">⚠ Chính sách nguồn chưa duyệt</span>' : ''}
                          </div>
                        ` : ''}
                        ${item.status === 'Không áp dụng' && item.naReason ? `<div class="adigo-subline"><strong>Lý do K.Á.D:</strong> ${esc(item.naReason)}</div>` : ''}
                        ${item.notes ? `<div class="adigo-subline">${esc(item.notes.slice(0, 110))}${item.notes.length > 110 ? '…' : ''}</div>` : ''}
                      </td>
                      <td class="adigo-col-people">
                        <div class="adigo-stack-cell">
                          <div class="adigo-meta-line"><span class="adigo-meta-lbl">Phối hợp:</span> <strong>${esc(item.departmentLabel)}</strong></div>
                          ${ui.editMode ? `
                            <div class="adigo-inline-pair">
                              <input type="text" data-inline-assignee="${esc(item.code)}" value="${esc(item.assignee)}" placeholder="Người phụ trách">
                              <input type="text" data-inline-reviewer="${esc(item.code)}" value="${esc(item.reviewer)}" placeholder="Người kiểm tra">
                            </div>
                          ` : `
                            <div class="adigo-meta-line">
                              <span class="adigo-meta-lbl">Phụ trách:</span> ${item.assignee ? `<span>${esc(item.assignee)}</span>` : '<span class="muted">Chưa gán</span>'}
                            </div>
                            ${item.reviewer ? `<div class="adigo-meta-line"><span class="adigo-meta-lbl">Kiểm tra:</span> <span>${esc(item.reviewer)}</span></div>` : ''}
                          `}
                        </div>
                      </td>
                      <td class="adigo-col-time">
                        ${ui.editMode ? `
                          <div class="adigo-inline-pair">
                            <select data-inline-prio="${esc(item.code)}" aria-label="Ưu tiên ${esc(item.code)}">
                              ${ADIGO_PRIORITIES.map((p) => `<option value="${esc(p)}" ${item.priority === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
                            </select>
                            <input type="date" data-inline-deadline="${esc(item.code)}" value="${esc(item.deadlineIso)}">
                          </div>
                        ` : `
                          <div class="adigo-stack-cell">
                            <span class="wp-status-tag ${item.priority === 'Cao' ? 'tone-warn' : 'tone-muted'}">${esc(item.priority)}</span>
                            <div class="adigo-meta-line"><span class="adigo-meta-lbl">Hạn:</span> ${item.deadlineIso ? `<strong>${esc(item.deadlineIso)}</strong>` : '<span class="muted">—</span>'}</div>
                            ${item.completionDate ? `<div class="adigo-meta-line"><span class="adigo-meta-lbl">Xong:</span> ${esc(item.completionDate)}</div>` : ''}
                          </div>
                        `}
                      </td>
                      <td class="adigo-col-status">
                        ${ui.editMode ? `
                          <div class="adigo-inline-pair">
                            <select data-inline-status="${esc(item.code)}" aria-label="Trạng thái ${esc(item.code)}">
                              ${ADIGO_STATUSES.map((s) => `<option value="${esc(s)}" ${item.status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
                            </select>
                            <select data-inline-app="${esc(item.code)}" aria-label="Áp dụng ${esc(item.code)}">
                              ${ADIGO_APPLICABILITY.map((a) => `<option value="${esc(a)}" ${item.applicability === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}
                            </select>
                          </div>
                        ` : `
                          <div class="adigo-stack-cell">
                            <span class="wp-status-tag ${itemStatusTone(item.status, overdue)}">${esc(item.status)}</span>
                            <span class="adigo-app-sub">Áp dụng: ${esc(item.applicability)}</span>
                          </div>
                        `}
                      </td>
                      <td class="adigo-col-actions">
                        <div class="adigo-row-actions">
                          <button type="button" class="btn small" data-open-drawer="${esc(item.code)}">${esc(evCount)}</button>
                          <button type="button" class="btn small primary" data-open-drawer="${esc(item.code)}">Chi tiết</button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('');
                return grpHead + rowHtml;
              }).join('') : '<tr><td colspan="6">Không có hạng mục nào khớp bộ lọc.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `;
  };

  const renderOverviewTab = (metrics, groups, items, policies, policiesMap) => {
    const todayIso = getTodayIso(getNow());
    const alertItems = items.filter((it) => isItemOverdue(it, todayIso) || it.status === 'Đang vướng mắc' || it.needsPolicyReview);

    return `
      <div class="dashboard-grid">
        <section class="panel">
          <div class="panel-head">
            <div>
              <div class="eyebrow">TIẾN ĐỘ THEO 11 NHÓM CHỨC NĂNG</div>
              <h2>Nhóm A (Website) &amp; Nhóm B (Hồ sơ)</h2>
            </div>
          </div>
          <div class="bars">
            ${groups.map((g) => {
              const st = metrics.byGroup[g.code] || {};
              return `
                <div class="baritem">
                  <div>
                    <span><strong>${esc(g.code)}</strong> · ${esc(g.title)} <small class="muted">(${esc(g.department)} · ${st.completed || 0}/${st.applicable || 0})</small></span>
                    <strong>${st.progressPct || 0}%</strong>
                  </div>
                  <div class="track"><span style="width:${st.progressPct || 0}%"></span></div>
                </div>
              `;
            }).join('')}
          </div>
        </section>

        <section class="panel">
          <div class="panel-head">
            <div>
              <div class="eyebrow">PHÂN BỔ THEO PHÒNG BAN PHỐI HỢP</div>
              <h2>Tiến độ chuẩn bị theo đơn vị</h2>
            </div>
          </div>
          <div class="table-scroll" style="margin-top:0">
            <table class="tracker-table">
              <thead>
                <tr><th>Đơn vị phối hợp</th><th>Tổng</th><th>Hoàn thành</th><th>Vướng mắc</th><th>Quá hạn</th><th>Tiến độ</th></tr>
              </thead>
              <tbody>
                ${metrics.byDepartment.map((d) => `
                  <tr>
                    <td><strong>${esc(d.department)}</strong></td>
                    <td>${d.total}</td>
                    <td>${d.completed}/${d.applicable}</td>
                    <td>${d.blocked}</td>
                    <td>${d.overdue}</td>
                    <td><strong>${d.progressPct}%</strong></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="eyebrow">MỤC 12 · DEPENDENCY MATRIX (CHÍNH SÁCH NGUỒN ↔ WEBSITE)</div>
            <h2>Liên kết Bộ tài liệu chính sách ADIGO (${policies.length} văn bản)</h2>
          </div>
          <button type="button" class="btn small" data-jump-tab="dossiers">Mở tab B. Hồ sơ &amp; Tài liệu →</button>
        </div>
        <div class="table-scroll" style="margin-top:0">
          <table class="tracker-table">
            <thead>
              <tr><th>Mã tài liệu</th><th>Tên tài liệu chính sách</th><th>Trạng thái nguồn</th><th>Phiên bản</th><th>Mục Website liên kết</th><th>Trạng thái Website</th><th>Mục B02</th></tr>
            </thead>
            <tbody>
              ${policies.map((pol) => {
                const wItem = items.find((i) => pol.linkedWebsiteItems.includes(i.code));
                const bItem = items.find((i) => pol.linkedDossierItems.includes(i.code));
                const wWarn = wItem ? getPolicyDependencyWarning(wItem, policiesMap) : null;
                return `
                  <tr>
                    <td><a href="#documents/view/${esc(pol.id)}" class="textlink"><code>${esc(pol.code)}</code></a></td>
                    <td><a href="#documents/view/${esc(pol.id)}">${esc(pol.title)}</a></td>
                    <td><span class="wp-status-tag ${policyTone(pol.status)}">${esc(pol.status)}</span></td>
                    <td>${esc(pol.version)}</td>
                    <td>${wItem ? `<button type="button" class="wp-link-inline" data-open-drawer="${esc(wItem.code)}">${esc(wItem.code)}</button>` : '—'}</td>
                    <td>
                      ${wItem ? `<span class="wp-status-tag ${itemStatusTone(wItem.status, false)}">${esc(wItem.status)}</span>` : '—'}
                      ${wWarn?.needsReview ? '<div class="adigo-warn-inline">⚠ Cần rà soát lại</div>' : ''}
                    </td>
                    <td>${bItem ? `<button type="button" class="wp-link-inline" data-open-drawer="${esc(bItem.code)}">${esc(bItem.code)} (${esc(bItem.status)})</button>` : '—'}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="eyebrow">CẢNH BÁO VƯỚNG MẮC, QUÁ HẠN &amp; RÀ SOÁT PHIÊN BẢN</div>
            <h2>Hạng mục cần ưu tiên xử lý (${alertItems.length})</h2>
          </div>
        </div>
        ${alertItems.length ? `
          <div class="wp-list">
            ${alertItems.map((it) => `
              <div class="wp-list-row">
                <div class="wp-list-main">
                  <div class="wp-list-meta"><code>${esc(it.code)}</code> · <span>${esc(it.departmentLabel)}</span> · <span>Hạn: ${esc(it.deadlineIso || 'Chưa đặt')}</span></div>
                  <h3>${esc(it.title)}</h3>
                  <p>${it.needsPolicyReview ? 'Tài liệu chính sách nguồn vừa thay đổi phiên bản — cần rà soát lại website.' : isItemOverdue(it, todayIso) ? 'Hạng mục đã quá hạn thực hiện.' : `Đang vướng mắc: ${it.notes || 'Chưa ghi nhận chi tiết.'}`}</p>
                </div>
                <div class="wp-list-side">
                  <button type="button" class="btn small primary" data-open-drawer="${esc(it.code)}">Xử lý</button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : '<div class="notice">Hiện chưa ghi nhận hạng mục nào quá hạn, vướng mắc hoặc cần rà soát lại phiên bản.</div>'}
      </section>
    `;
  };

  const renderAssignmentsTab = (items, metrics) => {
    const todayIso = getTodayIso(getNow());
    const assigneeMap = new Map();
    for (const it of items) {
      const key = it.assignee.trim() || 'Chưa phân công cá nhân';
      if (!assigneeMap.has(key)) assigneeMap.set(key, []);
      assigneeMap.get(key).push(it);
    }

    return `
      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="eyebrow">ĐIỀU PHỐI THỰC THI</div>
            <h2>Phân bổ theo phòng ban &amp; cá nhân phụ trách</h2>
          </div>
          <span class="muted">Các hạng mục đã có người phụ trách và thời hạn được đồng bộ trực tiếp sang module Công việc &amp; Deadline.</span>
        </div>

        <div class="table-scroll" style="margin-top:0">
          <table class="tracker-table">
            <thead>
              <tr><th>Cá nhân phụ trách</th><th>Số hạng mục</th><th>Đã hoàn thành</th><th>Đang làm / Chờ KT</th><th>Quá hạn</th><th>Danh sách mã</th></tr>
            </thead>
            <tbody>
              ${[...assigneeMap.entries()].map(([name, list]) => {
                const done = list.filter((x) => x.status === 'Đã hoàn thành').length;
                const active = list.filter((x) => x.status === 'Đang thực hiện' || x.status === 'Chờ kiểm tra').length;
                const overdue = list.filter((x) => isItemOverdue(x, todayIso)).length;
                return `
                  <tr>
                    <td><strong>${esc(name)}</strong></td>
                    <td>${list.length}</td>
                    <td>${done}</td>
                    <td>${active}</td>
                    <td>${overdue}</td>
                    <td>
                      <div class="adigo-code-pills">
                        ${list.slice(0, 14).map((x) => `<button type="button" class="adigo-mini-code" data-open-drawer="${esc(x.code)}">${esc(x.code)}</button>`).join('')}
                        ${list.length > 14 ? `<span class="muted">+${list.length - 14} mục khác</span>` : ''}
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="eyebrow">BẢNG PHÂN CÔNG ĐƠN VỊ (MỤC 11)</div>
            <h2>Phân công theo phòng ban phối hợp</h2>
          </div>
        </div>
        <div class="table-scroll" style="margin-top:0">
          <table class="tracker-table">
            <thead>
              <tr><th>Phòng ban phối hợp</th><th>Tổng mục</th><th>Áp dụng</th><th>Chưa làm</th><th>Đang làm</th><th>Hoàn thành</th><th>Tiến độ</th></tr>
            </thead>
            <tbody>
              ${metrics.byDepartment.map((d) => `
                <tr>
                  <td><strong>${esc(d.department)}</strong></td>
                  <td>${d.total}</td>
                  <td>${d.applicable}</td>
                  <td>${d.notStarted}</td>
                  <td>${d.inProgress}</td>
                  <td>${d.completed}</td>
                  <td><strong>${d.progressPct}%</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  };

  const renderEvidencesTab = (items, policies) => {
    const allowSensitive = canAccessSensitiveEvidence();
    const ef = ui.evidenceFilter;
    const filtered = items.filter((it) => {
      if (ef.section && it.section !== ef.section) return false;
      if (ef.onlyMissing && (it.status === 'Không áp dụng' || (it.evidences || []).length > 0)) return false;
      return true;
    });

    return `
      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="eyebrow">KHO LƯU TRỮ MINH CHỨNG TUÂN THỦ</div>
            <h2>Hồ sơ minh chứng theo từng hạng mục (${filtered.length})</h2>
          </div>
          ${!allowSensitive ? `<button type="button" class="btn small primary" id="adigo-ev-signin">Đăng nhập Google để mở khóa minh chứng nhạy cảm</button>` : ''}
        </div>

        <div class="filters" style="margin-top:0">
          <label class="field">
            Nhóm lớn
            <select id="ad-ev-section">
              <option value="">Tất cả (Nhóm A &amp; Nhóm B)</option>
              <option value="A" ${ef.section === 'A' ? 'selected' : ''}>Nhóm A · Website ADIGO</option>
              <option value="B" ${ef.section === 'B' ? 'selected' : ''}>Nhóm B · Hồ sơ &amp; Tài liệu</option>
            </select>
          </label>
          <label class="wp-inline-check" style="padding-bottom:8px">
            <input type="checkbox" id="ad-ev-missing" ${ef.onlyMissing ? 'checked' : ''}>
            Chỉ hiện hạng mục chưa có minh chứng
          </label>
        </div>

        <div class="table-scroll" style="margin-top:0">
          <table class="tracker-table">
            <thead>
              <tr><th>Mã</th><th>Hạng mục</th><th>Trạng thái</th><th>Minh chứng đã gắn</th><th>Thao tác</th></tr>
            </thead>
            <tbody>
              ${filtered.map((it) => {
                const locked = Boolean(it.sensitive && !allowSensitive);
                const evs = it.evidences || [];
                return `
                  <tr>
                    <td><code>${esc(it.code)}</code></td>
                    <td><strong>${esc(it.title)}</strong>${it.sensitive ? ' <span class="wp-status-tag tone-warn">Nhạy cảm</span>' : ''}</td>
                    <td><span class="wp-status-tag ${itemStatusTone(it.status, false)}">${esc(it.status)}</span></td>
                    <td>
                      ${locked
                        ? '<span class="muted">Đang khóa — cần đăng nhập tài khoản Google nội bộ đã xác minh</span>'
                        : evs.length
                        ? evs.map((ev) => `<div style="margin-bottom:4px"><strong>${esc(ev.label)}</strong>${ev.value ? ` · <span class="muted">${esc(ev.value)}</span>` : ''}</div>`).join('')
                        : '<span class="muted">Chưa có minh chứng</span>'}
                    </td>
                    <td><button type="button" class="btn small" data-open-drawer="${esc(it.code)}">Quản lý minh chứng</button></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="eyebrow">BỘ TÀI LIỆU CHÍNH SÁCH NGUỒN (B02)</div>
            <h2>9 tài liệu chính sách ADIGO trong Thư viện tài liệu</h2>
          </div>
        </div>
        <div class="chaptergrid">
          ${policies.map((pol) => `
            <a class="chapter-card" href="#documents/view/${esc(pol.id)}">
              <span>${esc(pol.code)} · ${esc(pol.version)}</span>
              <strong>${esc(pol.title)}</strong>
              <small>${esc(pol.status)} · Liên kết ${esc(pol.linkedWebsiteItems.join(', '))} →</small>
            </a>
          `).join('')}
        </div>
      </section>
    `;
  };

  const renderHistoryTab = (history) => {
    const qNorm = norm(ui.historyQ);
    const list = history.filter((h) => !qNorm || norm(`${h.targetCode} ${h.action} ${h.summary} ${h.actor}`).includes(qNorm));

    return `
      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="eyebrow">AUDIT LOG · LỊCH SỬ CẬP NHẬT</div>
            <h2>Nhật ký thay đổi trạng thái, phân công &amp; minh chứng (${list.length})</h2>
          </div>
        </div>
        <div class="filters" style="margin-top:0">
          <label class="field searchfield">
            Lọc nhật ký
            <input type="search" id="ad-hist-q" value="${esc(ui.historyQ)}" placeholder="Tìm theo mã (A03.01, ADIGO-POL-01), người thực hiện, nội dung...">
          </label>
        </div>
        <div class="table-scroll" style="margin-top:0">
          <table class="tracker-table">
            <thead>
              <tr><th>Thời gian</th><th>Đối tượng</th><th>Hành động</th><th>Chi tiết thay đổi</th><th>Người cập nhật</th></tr>
            </thead>
            <tbody>
              ${list.map((h) => `
                <tr>
                  <td>${esc(formatTs(h.createdAtMs))}</td>
                  <td><code>${esc(h.targetCode)}</code></td>
                  <td><strong>${esc(h.action)}</strong></td>
                  <td>${esc(h.summary)}</td>
                  <td>${esc(h.actor || '—')}</td>
                </tr>
              `).join('') || '<tr><td colspan="5">Chưa có lịch sử thay đổi nào được ghi nhận.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `;
  };

  const draw = () => {
    const meta = getAdigoMeta();
    const groups = getAdigoGroups();
    const items = getAdigoItems();
    const policies = getAdigoPolicies();
    const policiesMap = getAdigoPoliciesMap();
    const metrics = getAdigoMetrics();
    const history = getAdigoHistory();
    const o = metrics.overall;

    let tabBody = '';
    if (ui.tab === 'overview') tabBody = renderOverviewTab(metrics, groups, items, policies, policiesMap);
    else if (ui.tab === 'website') tabBody = renderChecklistSection('A', items, groups, policiesMap);
    else if (ui.tab === 'dossiers') tabBody = renderChecklistSection('B', items, groups, policiesMap);
    else if (ui.tab === 'assignments') tabBody = renderAssignmentsTab(items, metrics);
    else if (ui.tab === 'evidences') tabBody = renderEvidencesTab(items, policies);
    else if (ui.tab === 'history') tabBody = renderHistoryTab(history);

    hostEl.innerHTML = `
      <div class="adigo-workspace">
        <div class="pageheader">
          <div>
            <div class="eyebrow">HỒ SƠ PHÁP LÝ &amp; TUÂN THỦ · ${esc(meta.documentCode)} · ${esc(meta.version)}</div>
            <h1>${esc(meta.title)}</h1>
            <p>${esc(meta.ownerEntity)} · Website: <code>${esc(meta.website)}</code> · Mô hình: ${esc(meta.businessModel)}</p>
          </div>
          <div class="pageheader-actions">
            <a class="btn" href="#documents/category/ho-so-phap-ly-tuan-thu">← Thư viện Pháp lý</a>
            <button type="button" class="btn ${ui.editMode ? 'primary' : ''}" id="adigo-toggle-edit">${ui.editMode ? '✓ Đang chỉnh sửa' : '✎ Chỉnh sửa'}</button>
            <div class="cw-dropdown-wrap">
              <button type="button" class="btn" id="adigo-export-toggle" aria-expanded="false">Xuất tài liệu ▾</button>
              <div class="cw-dropdown-menu" id="adigo-export-menu" hidden>
                <button type="button" data-exp="pdf">In / Xuất PDF báo cáo (A4)</button>
                <button type="button" data-exp="all">Xuất CSV toàn bộ (83 hạng mục)</button>
                <button type="button" data-exp="dept">Xuất tiến độ theo phòng ban (CSV)</button>
                <button type="button" data-exp="incomplete">Xuất hạng mục chưa hoàn thành (CSV)</button>
                <button type="button" data-exp="missing">Xuất hồ sơ thiếu minh chứng (CSV)</button>
                <button type="button" data-exp="overdue">Xuất hạng mục quá hạn (CSV)</button>
              </div>
            </div>
            <button type="button" class="btn" id="adigo-open-history">Lịch sử cập nhật (${history.length})</button>
          </div>
        </div>

        <section class="panel wp-doc-meta-panel">
          <div class="wp-doc-meta-grid">
            <div><small>Mã tài liệu</small><strong><code>${esc(meta.documentCode)}</code></strong></div>
            <div><small>Phiên bản</small><strong>${esc(meta.version)}</strong></div>
            <div><small>Trạng thái tài liệu</small>
              ${ui.editMode ? `
                <select id="adigo-meta-status" style="width:100%;margin-top:2px">
                  ${['Đang chuẩn bị', 'Đang triển khai', 'Chờ thẩm định', 'Đã nộp hồ sơ', 'Hoàn thành'].map((s) => `<option value="${esc(s)}" ${meta.docStatus === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
                </select>
              ` : `<strong><span class="wp-status-tag tone-warn">${esc(meta.docStatus)}</span></strong>`}
            </div>
            <div><small>Ngày cập nhật gần nhất</small><strong>${esc(meta.lastUpdatedAt || '07/12/2026')}</strong></div>
            <div><small>Đơn vị / Người phụ trách</small>
              ${ui.editMode ? `<input type="text" id="adigo-meta-assignee" value="${esc(meta.leadAssignee)}" style="width:100%;margin-top:2px">` : `<strong>${esc(meta.leadAssignee)}</strong>`}
            </div>
            <div><small>Đồng bộ lưu trữ</small>
              <strong>${isCloudConnected() ? '<span class="wp-status-tag tone-done">Cloud Firestore</span>' : '<button type="button" class="wp-link-inline" id="adigo-header-signin">Cục bộ · Đăng nhập Cloud</button>'}</strong>
            </div>
          </div>
        </section>

        <div class="notice">${esc(meta.disclaimer)}</div>

        <section class="panel">
          <div class="panel-head">
            <div>
              <div class="eyebrow">DASHBOARD TỔNG QUAN · TỰ ĐỘNG TÍNH TOÁN</div>
              <h2>Chỉ số tuân thủ &amp; Tiến độ chuẩn bị hồ sơ</h2>
            </div>
            <span class="muted">Mẫu số tính tỷ lệ hoàn thành = ${o.applicable} hạng mục áp dụng (đã trừ ${o.notApplicable} mục Không áp dụng)</span>
          </div>

          <div class="adigo-kpi-grid">
            <div class="adigo-kpi-card"><strong>${o.total}</strong><small>Tổng số hạng mục</small></div>
            <div class="adigo-kpi-card"><strong>${o.notStarted}</strong><small>Chưa thực hiện</small></div>
            <div class="adigo-kpi-card"><strong>${o.inProgress}</strong><small>Đang thực hiện</small></div>
            <div class="adigo-kpi-card"><strong>${o.pendingReview}</strong><small>Chờ kiểm tra</small></div>
            <div class="adigo-kpi-card is-done"><strong>${o.completed}</strong><small>Đã hoàn thành</small></div>
            <div class="adigo-kpi-card is-warn"><strong>${o.blocked}</strong><small>Đang vướng mắc</small></div>
            <div class="adigo-kpi-card is-overdue"><strong>${o.overdue}</strong><small>Quá hạn</small></div>
            <div class="adigo-kpi-card"><strong>${o.notApplicable}</strong><small>Không áp dụng</small></div>
            <div class="adigo-kpi-card is-rate"><strong>${o.progressPct}%</strong><small>Tỷ lệ hoàn thành</small></div>
          </div>

          <div class="adigo-dual-bars" style="margin-top:16px">
            <div class="baritem">
              <div><span><strong>A – Cập nhật website ADIGO</strong> (${metrics.sectionA.completed}/${metrics.sectionA.applicable} mục áp dụng · ${metrics.sectionA.total} tổng)</span><strong>${metrics.sectionA.progressPct}%</strong></div>
              <div class="track"><span style="width:${metrics.sectionA.progressPct}%"></span></div>
            </div>
            <div class="baritem">
              <div><span><strong>B – Chuẩn bị hồ sơ, tài liệu</strong> (${metrics.sectionB.completed}/${metrics.sectionB.applicable} mục áp dụng · ${metrics.sectionB.total} tổng)</span><strong>${metrics.sectionB.progressPct}%</strong></div>
              <div class="track"><span style="width:${metrics.sectionB.progressPct}%"></span></div>
            </div>
          </div>
        </section>

        <nav class="wp-tabs" role="tablist" aria-label="Phân khu tài liệu ADIGO-LEGAL-001">
          ${TABS.map((t) => `<button type="button" class="wp-tab ${ui.tab === t.id ? 'active' : ''}" data-adigo-tab="${esc(t.id)}">${esc(t.label)}</button>`).join('')}
        </nav>

        <div id="adigo-tab-panel">${tabBody}</div>
        ${renderDrawerHtml(items, policiesMap)}
      </div>
    `;

    // Bind header & tab actions
    $('#adigo-toggle-edit', hostEl).onclick = () => {
      ui.editMode = !ui.editMode;
      draw();
    };
    $('#adigo-open-history', hostEl).onclick = () => {
      ui.tab = 'history';
      draw();
    };
    $('#adigo-header-signin', hostEl)?.addEventListener('click', () => triggerCloudSignIn());
    $('#adigo-ev-signin', hostEl)?.addEventListener('click', () => triggerCloudSignIn());
    $('#adigo-meta-status', hostEl)?.addEventListener('change', (e) => updateAdigoDocMeta({ docStatus: e.target.value }));
    $('#adigo-meta-assignee', hostEl)?.addEventListener('change', (e) => updateAdigoDocMeta({ leadAssignee: e.target.value.trim() || 'Phòng Sản phẩm & Công nghệ' }));

    const expToggle = $('#adigo-export-toggle', hostEl);
    const expMenu = $('#adigo-export-menu', hostEl);
    expToggle.onclick = (e) => {
      e.stopPropagation();
      const willShow = expMenu.hidden;
      expMenu.hidden = !willShow;
      expToggle.setAttribute('aria-expanded', String(willShow));
    };
    $$('[data-exp]', expMenu).forEach((btn) => {
      btn.onclick = () => {
        expMenu.hidden = true;
        const kind = btn.dataset.exp;
        if (kind === 'pdf') printAdigoComplianceReport();
        else if (kind === 'all') exportAllChecklistCsv();
        else if (kind === 'dept') exportDepartmentProgressCsv();
        else if (kind === 'incomplete') exportIncompleteItemsCsv();
        else if (kind === 'missing') exportMissingEvidenceCsv();
        else if (kind === 'overdue') exportOverdueItemsCsv();
      };
    });

    $$('[data-adigo-tab]', hostEl).forEach((btn) => {
      btn.onclick = () => {
        ui.tab = btn.dataset.adigoTab;
        ui.filters.group = '';
        draw();
      };
    });
    $$('[data-jump-tab]', hostEl).forEach((btn) => {
      btn.onclick = () => {
        ui.tab = btn.dataset.jumpTab;
        draw();
      };
    });

    // Filters in section A/B tables
    $('#ad-q', hostEl)?.addEventListener('input', (e) => {
      ui.filters.q = e.target.value;
      const pos = e.target.selectionStart;
      draw();
      const next = $('#ad-q', hostEl);
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    });
    $$('[data-quick-group]', hostEl).forEach((btn) => {
      btn.onclick = () => {
        ui.filters.group = btn.dataset.quickGroup;
        draw();
      };
    });
    $('#ad-group', hostEl)?.addEventListener('change', (e) => { ui.filters.group = e.target.value; draw(); });
    $('#ad-status', hostEl)?.addEventListener('change', (e) => { ui.filters.status = e.target.value; draw(); });
    $('#ad-dept', hostEl)?.addEventListener('change', (e) => { ui.filters.dept = e.target.value; draw(); });
    $('#ad-prio', hostEl)?.addEventListener('change', (e) => { ui.filters.priority = e.target.value; draw(); });
    $('#ad-issues', hostEl)?.addEventListener('change', (e) => { ui.filters.onlyIssues = e.target.checked; draw(); });
    $('#ad-reset-filters', hostEl)?.addEventListener('click', () => {
      ui.filters = { q: '', group: '', status: '', dept: '', priority: '', onlyIssues: false };
      draw();
    });

    // Evidence & History filters
    $('#ad-ev-section', hostEl)?.addEventListener('change', (e) => { ui.evidenceFilter.section = e.target.value; draw(); });
    $('#ad-ev-missing', hostEl)?.addEventListener('change', (e) => { ui.evidenceFilter.onlyMissing = e.target.checked; draw(); });
    $('#ad-hist-q', hostEl)?.addEventListener('input', (e) => {
      ui.historyQ = e.target.value;
      const pos = e.target.selectionStart;
      draw();
      const next = $('#ad-hist-q', hostEl);
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    });

    // Inline table mutations (when editMode is on)
    $$('[data-inline-status]', hostEl).forEach((sel) => {
      sel.onchange = async () => {
        const code = sel.dataset.inlineStatus;
        if (sel.value === 'Không áp dụng') {
          ui.drawerCode = code;
          toast('Vui lòng nhập lý do "Không áp dụng" trong cửa sổ chi tiết.');
          draw();
          return;
        }
        await updateAdigoItem(code, { status: sel.value });
      };
    });
    $$('[data-inline-app]', hostEl).forEach((sel) => {
      sel.onchange = () => updateAdigoItem(sel.dataset.inlineApp, { applicability: sel.value });
    });
    $$('[data-inline-prio]', hostEl).forEach((sel) => {
      sel.onchange = () => updateAdigoItem(sel.dataset.inlinePrio, { priority: sel.value });
    });
    $$('[data-inline-assignee]', hostEl).forEach((inp) => {
      inp.onchange = () => updateAdigoItem(inp.dataset.inlineAssignee, { assignee: inp.value });
    });
    $$('[data-inline-reviewer]', hostEl).forEach((inp) => {
      inp.onchange = () => updateAdigoItem(inp.dataset.inlineReviewer, { reviewer: inp.value });
    });
    $$('[data-inline-deadline]', hostEl).forEach((inp) => {
      inp.onchange = () => updateAdigoItem(inp.dataset.inlineDeadline, { deadlineIso: inp.value });
    });

    // Open / Close drawer
    $$('[data-open-drawer]', hostEl).forEach((btn) => {
      btn.onclick = () => {
        ui.drawerCode = btn.dataset.openDrawer;
        draw();
      };
    });

    const closeDrawer = () => {
      ui.drawerCode = null;
      draw();
    };
    $('#adigo-drawer-close', hostEl)?.addEventListener('click', closeDrawer);
    $('#adigo-drawer-backdrop', hostEl)?.addEventListener('click', (e) => {
      if (e.target.id === 'adigo-drawer-backdrop') closeDrawer();
    });
    $('#adigo-drawer-signin', hostEl)?.addEventListener('click', () => triggerCloudSignIn());
    $('#adigo-clear-review', hostEl)?.addEventListener('click', async () => {
      if (!ui.drawerCode) return;
      const pol = policiesMap[items.find((i) => i.code === ui.drawerCode)?.linkedPolicyCode];
      await updateAdigoItem(ui.drawerCode, {
        needsPolicyReview: false,
        policyVersionReviewed: pol?.version || '',
      });
      toast('Đã xác nhận rà soát theo phiên bản tài liệu chính sách mới.');
    });

    // Drawer form save
    $('#adigo-drawer-form', hostEl)?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!ui.drawerCode) return;
      const res = await updateAdigoItem(ui.drawerCode, {
        status: $('#dr-status', hostEl).value,
        applicability: $('#dr-app', hostEl).value,
        assignee: $('#dr-assignee', hostEl).value,
        reviewer: $('#dr-reviewer', hostEl).value,
        priority: $('#dr-prio', hostEl).value,
        deadlineIso: $('#dr-deadline', hostEl).value,
        completionDate: $('#dr-completed', hostEl).value,
        naReason: $('#dr-na-reason', hostEl).value,
        notes: $('#dr-notes', hostEl).value,
      });
      if (res.ok) toast(`Đã cập nhật hạng mục ${ui.drawerCode}.`);
    });

    // Evidence add/remove in drawer
    const evKindSel = $('#ev-kind', hostEl);
    const evValueInp = $('#ev-value', hostEl);
    const evDocPick = $('#ev-doc-pick', hostEl);
    if (evKindSel && evValueInp && evDocPick) {
      evKindSel.onchange = () => {
        const isInternal = evKindSel.value === 'internal_doc';
        evDocPick.hidden = !isInternal;
        evValueInp.hidden = isInternal;
      };
      evDocPick.onchange = () => {
        evValueInp.value = evDocPick.value;
      };
    }

    $('#adigo-ev-add-form', hostEl)?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!ui.drawerCode) return;
      const current = items.find((i) => i.code === ui.drawerCode);
      if (!current) return;
      const kind = $('#ev-kind', hostEl).value;
      const label = $('#ev-label', hostEl).value.trim();
      const rawVal = kind === 'internal_doc' ? $('#ev-doc-pick', hostEl).value : $('#ev-value', hostEl).value.trim();
      const cleanVal = sanitizeUrlValue(kind, rawVal);
      if (kind === 'url' && rawVal && !cleanVal) {
        toast('Liên kết URL phải bắt đầu bằng https:// hoặc http://.');
        return;
      }
      const nextEvs = [
        ...(current.evidences || []),
        {
          id: `ev-${Date.now().toString(36)}`,
          kind,
          label,
          value: cleanVal,
          addedAt: getTodayIso(getNow()),
          addedBy: isCloudConnected() ? 'Tài khoản Google' : 'Lưu cục bộ',
        },
      ];
      const res = await updateAdigoItem(ui.drawerCode, { evidences: nextEvs });
      if (res.ok) toast(`Đã thêm minh chứng cho ${ui.drawerCode}.`);
    });

    $$('[data-del-ev]', hostEl).forEach((btn) => {
      btn.onclick = async () => {
        if (!ui.drawerCode) return;
        const current = items.find((i) => i.code === ui.drawerCode);
        if (!current) return;
        const idx = Number(btn.dataset.delEv);
        const nextEvs = (current.evidences || []).filter((_, i) => i !== idx);
        const res = await updateAdigoItem(ui.drawerCode, { evidences: nextEvs });
        if (res.ok) toast('Đã xóa minh chứng.');
      };
    });
  };

  const unsub = subscribeAdigoStore(draw);
  hostEl._adigoCleanup?.();
  hostEl._adigoCleanup = unsub;
  draw();
}
