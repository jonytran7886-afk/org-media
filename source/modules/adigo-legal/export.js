'use strict';

import { csv, esc, exportFile, getNow, toast } from '../../shared/utils.js';
import {
  canAccessSensitiveEvidence,
  getAdigoGroups,
  getAdigoItems,
  getAdigoMeta,
  getAdigoMetrics,
  getAdigoPoliciesMap,
  getTodayIso,
  isItemOverdue,
} from './store.js';

function formatChecklistCsvRows(items, todayIso, policiesMap, allowSensitive) {
  const header = [
    'Mã hạng mục',
    'Nhóm lớn',
    'Mã nhóm',
    'Tên nhóm',
    'Nội dung hạng mục',
    'Mức độ áp dụng',
    'Phòng ban phối hợp',
    'Người phụ trách',
    'Người kiểm tra',
    'Ưu tiên',
    'Thời hạn',
    'Ngày hoàn thành',
    'Trạng thái',
    'Quá hạn',
    'Chính sách liên kết',
    'Trạng thái chính sách nguồn',
    'Số minh chứng',
    'Ghi chú / Lý do K.Á.D',
  ];

  const rows = items.map((item) => {
    const overdue = isItemOverdue(item, todayIso) ? 'Quá hạn' : 'Không';
    const pol = item.linkedPolicyCode ? policiesMap[item.linkedPolicyCode] : null;
    const evCount = item.sensitive && !allowSensitive ? 'Đang khóa (cần đăng nhập)' : String((item.evidences || []).length);
    const noteText = item.status === 'Không áp dụng'
      ? `Lý do K.Á.D: ${item.naReason || ''}${item.notes ? ' | ' + item.notes : ''}`
      : (item.sensitive && !allowSensitive ? '[Nội dung nhạy cảm — cần đăng nhập]' : (item.notes || ''));

    return [
      item.code,
      item.section === 'A' ? 'A. Cập nhật website' : 'B. Hồ sơ & Tài liệu',
      item.groupCode,
      item.groupTitle,
      item.title,
      item.applicability,
      item.departmentLabel,
      item.assignee,
      item.reviewer,
      item.priority,
      item.deadlineIso,
      item.completionDate,
      item.status,
      overdue,
      item.linkedPolicyCode || '',
      pol ? `${pol.status} (${pol.version})` : '',
      evCount,
      noteText,
    ];
  });

  return [header, ...rows];
}

export function exportAllChecklistCsv() {
  const todayIso = getTodayIso(getNow());
  const items = getAdigoItems();
  const policiesMap = getAdigoPoliciesMap();
  const allowSensitive = canAccessSensitiveEvidence();
  const content = csv(formatChecklistCsvRows(items, todayIso, policiesMap, allowSensitive));
  exportFile(`ADIGO-LEGAL-001-full-${todayIso}.csv`, content, 'text/csv;charset=utf-8');
  toast(`Đã xuất CSV toàn bộ ${items.length} hạng mục.`);
}

export function exportDepartmentProgressCsv() {
  const todayIso = getTodayIso(getNow());
  const metrics = getAdigoMetrics();
  const header = [
    'Phòng ban phối hợp',
    'Tổng hạng mục',
    'Áp dụng',
    'Chưa thực hiện',
    'Đang thực hiện',
    'Chờ kiểm tra',
    'Đã hoàn thành',
    'Đang vướng mắc',
    'Quá hạn',
    'Không áp dụng',
    'Tỷ lệ hoàn thành (%)',
  ];
  const rows = metrics.byDepartment.map((d) => [
    d.department,
    d.total,
    d.applicable,
    d.notStarted,
    d.inProgress,
    d.pendingReview,
    d.completed,
    d.blocked,
    d.overdue,
    d.notApplicable,
    `${d.progressPct}%`,
  ]);
  exportFile(`ADIGO-LEGAL-001-by-department-${todayIso}.csv`, csv([header, ...rows]), 'text/csv;charset=utf-8');
  toast('Đã xuất báo cáo tiến độ theo phòng ban.');
}

export function exportIncompleteItemsCsv() {
  const todayIso = getTodayIso(getNow());
  const items = getAdigoItems().filter((x) => x.status !== 'Đã hoàn thành' && x.status !== 'Không áp dụng');
  const policiesMap = getAdigoPoliciesMap();
  const allowSensitive = canAccessSensitiveEvidence();
  exportFile(
    `ADIGO-LEGAL-001-incomplete-${todayIso}.csv`,
    csv(formatChecklistCsvRows(items, todayIso, policiesMap, allowSensitive)),
    'text/csv;charset=utf-8'
  );
  toast(`Đã xuất danh sách ${items.length} hạng mục chưa hoàn thành.`);
}

export function exportMissingEvidenceCsv() {
  const todayIso = getTodayIso(getNow());
  const items = getAdigoItems().filter(
    (x) => x.status !== 'Không áp dụng' && (!Array.isArray(x.evidences) || x.evidences.length === 0)
  );
  const policiesMap = getAdigoPoliciesMap();
  const allowSensitive = canAccessSensitiveEvidence();
  exportFile(
    `ADIGO-LEGAL-001-missing-evidence-${todayIso}.csv`,
    csv(formatChecklistCsvRows(items, todayIso, policiesMap, allowSensitive)),
    'text/csv;charset=utf-8'
  );
  toast(`Đã xuất ${items.length} hạng mục chưa có minh chứng.`);
}

export function exportOverdueItemsCsv() {
  const todayIso = getTodayIso(getNow());
  const items = getAdigoItems().filter((x) => isItemOverdue(x, todayIso));
  const policiesMap = getAdigoPoliciesMap();
  const allowSensitive = canAccessSensitiveEvidence();
  exportFile(
    `ADIGO-LEGAL-001-overdue-${todayIso}.csv`,
    csv(formatChecklistCsvRows(items, todayIso, policiesMap, allowSensitive)),
    'text/csv;charset=utf-8'
  );
  toast(`Đã xuất ${items.length} hạng mục quá hạn.`);
}

export function printAdigoComplianceReport() {
  const meta = getAdigoMeta();
  const metrics = getAdigoMetrics();
  const groups = getAdigoGroups();
  const items = getAdigoItems();
  const todayIso = getTodayIso(getNow());

  let sheet = document.getElementById('adigo-print-sheet');
  if (!sheet) {
    sheet = document.createElement('div');
    sheet.id = 'adigo-print-sheet';
    sheet.className = 'adigo-print-sheet';
    document.body.appendChild(sheet);
  }

  sheet.innerHTML = `
    <div class="adigo-print-head">
      <small>${esc(meta.ownerEntity || 'CÔNG TY CỔ PHẦN TẬP ĐOÀN ORGANIC VIỆT NAM')} · ${esc(meta.documentCode)} · ${esc(meta.version)}</small>
      <h1>${esc(meta.title)}</h1>
      <p>Website: ${esc(meta.website)} · Mô hình: ${esc(meta.businessModel)} · Điều phối: ${esc(meta.coordinatingDeptName)} · Ngày xuất báo cáo: ${esc(todayIso)}</p>
    </div>

    <div class="adigo-print-kpi">
      <div><strong>${metrics.overall.total}</strong><span>Tổng hạng mục</span></div>
      <div><strong>${metrics.overall.completed}/${metrics.overall.applicable}</strong><span>Đã hoàn thành / Áp dụng</span></div>
      <div><strong>${metrics.overall.progressPct}%</strong><span>Tỷ lệ hoàn thành</span></div>
      <div><strong>${metrics.sectionA.progressPct}%</strong><span>A · Website (${metrics.sectionA.completed}/${metrics.sectionA.applicable})</span></div>
      <div><strong>${metrics.sectionB.progressPct}%</strong><span>B · Hồ sơ (${metrics.sectionB.completed}/${metrics.sectionB.applicable})</span></div>
      <div><strong>${metrics.overall.overdue}</strong><span>Quá hạn</span></div>
    </div>

    <h2>1. Tổng hợp tiến độ theo nhóm (A01–A06 &amp; B01–B05)</h2>
    <table class="adigo-print-table">
      <thead>
        <tr><th>Mã</th><th>Nhóm hạng mục</th><th>Phụ trách</th><th>Tổng</th><th>Hoàn thành</th><th>Đang làm</th><th>Vướng mắc</th><th>Quá hạn</th><th>K.Á.D</th><th>Tiến độ</th></tr>
      </thead>
      <tbody>
        ${groups
          .map((g) => {
            const st = metrics.byGroup[g.code] || {};
            return `<tr><td>${esc(g.code)}</td><td>${esc(g.title)}</td><td>${esc(g.department)}</td><td>${st.total || 0}</td><td>${st.completed || 0}</td><td>${st.inProgress || 0}</td><td>${st.blocked || 0}</td><td>${st.overdue || 0}</td><td>${st.notApplicable || 0}</td><td><strong>${st.progressPct || 0}%</strong></td></tr>`;
          })
          .join('')}
      </tbody>
    </table>

    <h2>2. Chi tiết 83 hạng mục kiểm tra tuân thủ</h2>
    <table class="adigo-print-table">
      <thead>
        <tr><th>Mã</th><th>Nhóm</th><th>Hạng mục</th><th>Áp dụng</th><th>Phối hợp</th><th>Phụ trách</th><th>Hạn</th><th>Trạng thái</th><th>Minh chứng</th></tr>
      </thead>
      <tbody>
        ${items
          .map((it) => {
            const ov = isItemOverdue(it, todayIso) ? ' (Quá hạn)' : '';
            const evTxt = it.sensitive && !canAccessSensitiveEvidence() ? 'Khóa' : String((it.evidences || []).length);
            return `<tr><td>${esc(it.code)}</td><td>${esc(it.groupCode)}</td><td>${esc(it.title)}</td><td>${esc(it.applicability)}</td><td>${esc(it.departmentLabel)}</td><td>${esc(it.assignee || '—')}</td><td>${esc(it.deadlineIso || '—')}</td><td>${esc(it.status)}${esc(ov)}</td><td>${esc(evTxt)}</td></tr>`;
          })
          .join('')}
      </tbody>
    </table>
  `;

  document.body.classList.add('adigo-printing');
  const cleanup = () => {
    document.body.classList.remove('adigo-printing');
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  setTimeout(() => {
    window.print();
    setTimeout(cleanup, 1500);
  }, 60);
}
