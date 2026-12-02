'use strict';

import { $, $$, esc } from '../../shared/utils.js';
import { portal } from '../../shared/data-service.js';
import {
  BIZ_TASK_STATUSES,
  BIZ_READINESS_STATUSES,
  getBusinessState,
  saveBusinessState,
  getTaskExec,
  getReadinessStatus,
  getApprovalExec,
  bizStatusTone,
} from './state.js';
import { openChannelDrawer, openLeadDrawer } from './drawers.js';
import { renderBusinessFullPlanView } from './full-plan.js';
import {
  renderProductsView,
  renderPlansCatalogView,
  renderChannelsView,
  renderKpisAndHrView,
  renderSalesProcessView,
  renderTimelineView,
  renderSupplyDeliveryView,
  renderExecutionPrepTabsView,
  renderPostTetView,
  renderCollaborationView,
  renderEnablementView,
  renderReadinessView,
  renderApprovalsView,
  renderTasksView,
} from './views.js';

export const BUSINESS_NAV_GROUPS = [
  {
    id: 'overview',
    label: 'Tổng quan',
    items: [
      { tab: 'dashboard', label: 'Dashboard kinh doanh' },
      { tab: 'products', label: 'Mục tiêu & Sản phẩm' },
      { tab: 'plans', label: 'Kế hoạch trọng điểm' },
    ],
  },
  {
    id: 'plans',
    label: 'Kế hoạch kinh doanh',
    items: [
      { tab: 'tet-campaign', label: 'Chiến dịch Tết Đinh Mùi 2027' },
      { tab: 'channels', label: '6 kênh kinh doanh' },
      { tab: 'kpis', label: 'KPI & Sản lượng' },
      { tab: 'market-approach', label: 'Kế hoạch tiếp cận thị trường' },
      { tab: 'post-tet', label: 'Kế hoạch sau Tết' },
    ],
  },
  {
    id: 'execution',
    label: 'Tổ chức triển khai',
    items: [
      { tab: 'hr-ctv', label: 'Nhân sự & CTV' },
      { tab: 'sales-process', label: 'Quy trình bán hàng' },
      { tab: 'timeline', label: 'Lộ trình kinh doanh' },
      { tab: 'supply-delivery', label: 'Nguồn cung & Giao hàng' },
      { tab: 'pricing-policy', label: 'Giá & Chính sách' },
      { tab: 'legal-dossier', label: 'Hồ sơ sản phẩm' },
      { tab: 'training', label: 'Đào tạo' },
      { tab: 'tasks', label: 'Công việc ưu tiên' },
    ],
  },
  {
    id: 'governance',
    label: 'Phối hợp & Quản trị',
    items: [
      { tab: 'collaboration', label: 'Phân công phòng ban' },
      { tab: 'enablement', label: 'Công cụ hỗ trợ bán hàng' },
      { tab: 'readiness', label: 'Điều kiện sẵn sàng' },
      { tab: 'approvals', label: 'Trình phê duyệt' },
    ],
  },
  {
    id: 'documents',
    label: 'Tài liệu',
    items: [
      { tab: 'full-plan', label: 'Đọc toàn bộ kế hoạch' },
      { tab: 'documents', label: 'Tài liệu kinh doanh' },
      { tab: 'print-plan', label: 'In kế hoạch (A4)', action: 'print' },
      { tab: 'pdf-status', label: 'Tài liệu PDF gốc (Chưa đính kèm)' },
    ],
  },
];

export function getBusinessTabLabel(tab) {
  for (const grp of BUSINESS_NAV_GROUPS) {
    const found = grp.items.find((i) => i.tab === tab);
    if (found) return found.label;
  }
  return 'Dashboard kinh doanh';
}

function normalizeTab(tab) {
  if (!tab || tab === 'overview' || tab === 'strategy') return 'dashboard';
  if (tab === 'budget-kpi') return 'kpis';
  if (tab === 'projects') return 'tasks';
  for (const grp of BUSINESS_NAV_GROUPS) {
    if (grp.items.some((i) => i.tab === tab)) return tab;
  }
  return 'dashboard';
}

const SHORTCUT_ICONS = {
  kpi: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 3v18h18"/><path d="m18 9-5 5-3-3-4 4"/></svg>',
  hr: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  timeline: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
  policy: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h4"/></svg>',
  supply: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M10 17h4V5H2v12h3"/><path d="M20 17h2v-3.34a4 4 0 0 0-1.17-2.83L19 9h-5v8h1"/><circle cx="7.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg>',
  finance: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>',
  tools: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/></svg>',
  collab: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M12 7.5V12m0 0-5.5 4.8M12 12l5.5 4.8"/></svg>',
  approve: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="m9 15 2 2 4-4"/></svg>',
};

const KPI_ICONS = [
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/></svg>',
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>',
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M12 7.5V12m0 0-5.5 4.8M12 12l5.5 4.8"/></svg>',
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>',
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 17l6-6 4 4 8-8"/><path d="M17 7h4v4"/></svg>',
];

function renderBusinessDashboard(hostEl) {
  const biz = portal.businessStrategy2027;
  const {
    meta,
    kpiOverviewCards,
    featuredPlans,
    salesChannels,
    businessTimeline,
    businessTasks,
    readinessChecklist,
    departmentResponsibilities,
    approvalItems,
  } = biz;
  const state = getBusinessState();

  const shortcuts = [
    { icon: SHORTCUT_ICONS.kpi, label: 'KPI & Sản lượng', route: '#departments/kinh-doanh/kpis' },
    { icon: SHORTCUT_ICONS.hr, label: 'Nhân sự & CTV', route: '#departments/kinh-doanh/hr-ctv' },
    { icon: SHORTCUT_ICONS.timeline, label: 'Tiến độ triển khai', route: '#departments/kinh-doanh/timeline' },
    { icon: SHORTCUT_ICONS.policy, label: 'Chính sách bán hàng', route: '#departments/kinh-doanh/sales-process' },
    { icon: SHORTCUT_ICONS.supply, label: 'Nguồn cung & Giao hàng', route: '#departments/kinh-doanh/supply-delivery' },
    { icon: SHORTCUT_ICONS.finance, label: 'Tài chính & Giá bán', route: '#departments/kinh-doanh/pricing-policy' },
    { icon: SHORTCUT_ICONS.tools, label: 'Công cụ & Tài liệu', route: '#departments/kinh-doanh/enablement' },
    { icon: SHORTCUT_ICONS.collab, label: 'Phối hợp phòng ban', route: '#departments/kinh-doanh/collaboration' },
    { icon: SHORTCUT_ICONS.approve, label: 'Trình ký & Phê duyệt', route: '#departments/kinh-doanh/approvals' },
  ];

  const metricModes = [
    { key: 'tetChicken', label: 'Gà dịp Tết', unit: 'gà', total: '10.000 con' },
    { key: 'tetPig', label: 'Heo dịp Tết', unit: 'heo', total: '500 con' },
    { key: 'postTetChickenPerDay', label: 'KPI gà/ngày sau Tết', unit: 'gà/ngày', total: '1.000 con/ngày' },
  ];

  function renderChannelWidget() {
    const mode = metricModes.find((m) => m.key === state.channelMetric) || metricModes[0];
    const maxVal = Math.max(...salesChannels.map((c) => Number(c[mode.key]) || 0), 1);

    return `
      <div class="panel-head">
        <div>
          <div class="eyebrow">SALES CHANNEL OVERVIEW · 6 KÊNH KINH DOANH</div>
          <h2>Phân bổ mục tiêu kinh doanh theo 6 kênh</h2>
        </div>
        <div class="biz-seg" role="tablist" aria-label="Chọn chỉ tiêu phân bổ kênh">
          ${metricModes
            .map(
              (m) => `
            <button type="button" class="biz-seg-btn ${m.key === mode.key ? 'active' : ''}" data-seg-metric="${esc(m.key)}" role="tab" aria-selected="${m.key === mode.key ? 'true' : 'false'}">
              ${esc(m.label)}
            </button>`
            )
            .join('')}
        </div>
      </div>

      <div class="biz-channel-split">
        <div class="biz-channel-bars">
          ${salesChannels
            .map((c) => {
              const val = Number(c[mode.key]) || 0;
              const widthPct = Math.round((val / maxVal) * 100);
              return `
            <button type="button" class="biz-bar-btn" data-open-channel="${esc(c.id)}">
              <div class="biz-bar-top">
                <span><strong>${esc(c.id)}</strong> · ${esc(c.name)} (${c.sharePct}%)</span>
                <strong>${val.toLocaleString('vi-VN')} ${esc(mode.unit)}</strong>
              </div>
              <div class="track"><span style="width:${widthPct}%"></span></div>
            </button>`;
            })
            .join('')}
          <p class="muted" style="margin:10px 0 0">Tổng mục tiêu ${esc(mode.label.toLowerCase())}: <strong>${esc(mode.total)}</strong> · Bấm vào từng kênh để mở ngăn chi tiết 13 chỉ tiêu.</p>
        </div>

        <div class="table-scroll">
          <table class="tracker-table biz-compact-table">
            <thead>
              <tr>
                <th>Kênh</th>
                <th style="text-align:right">Tỷ trọng</th>
                <th style="text-align:right">Gà Tết</th>
                <th style="text-align:right">Heo Tết</th>
                <th style="text-align:right">Sau Tết/N</th>
              </tr>
            </thead>
            <tbody>
              ${salesChannels
                .map(
                  (c) => `
                <tr>
                  <td><button type="button" class="wp-link-btn" data-open-channel="${esc(c.id)}"><code>${esc(c.id)}</code> ${esc(c.name)}</button></td>
                  <td style="text-align:right">${c.sharePct}%</td>
                  <td style="text-align:right">${c.tetChicken.toLocaleString('vi-VN')}</td>
                  <td style="text-align:right">${c.tetPig.toLocaleString('vi-VN')}</td>
                  <td style="text-align:right">${c.postTetChickenPerDay}</td>
                </tr>`
                )
                .join('')}
              <tr class="biz-total-row">
                <td><strong>Tổng (6 kênh)</strong></td>
                <td style="text-align:right"><strong>100%</strong></td>
                <td style="text-align:right"><strong>10.000</strong></td>
                <td style="text-align:right"><strong>500</strong></td>
                <td style="text-align:right"><strong>1.000</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function renderUpcomingTasksBlock() {
    const filter = state.taskFilter || '';
    const filtered = businessTasks.filter((t) => {
      const ex = getTaskExec(t);
      return !filter || ex.status === filter;
    });
    return `
      <div class="panel-head">
        <div>
          <div class="eyebrow">UPCOMING BUSINESS PLAN · ${businessTimeline.upcomingStageGroups.length} GIAI ĐOẠN · 9 ĐẦU VIỆC</div>
          <h2>Kế hoạch kinh doanh sắp tới</h2>
        </div>
        <div class="biz-head-controls">
          <select id="biz-dash-task-filter" aria-label="Lọc trạng thái công việc">
            <option value="">Tất cả trạng thái (${businessTasks.length})</option>
            ${BIZ_TASK_STATUSES.map((s) => `<option ${s === filter ? 'selected' : ''}>${esc(s)}</option>`).join('')}
          </select>
          <a href="#departments/kinh-doanh/tasks" class="textlink">Quản lý chi tiết →</a>
        </div>
      </div>
      <div class="biz-stage-pills" aria-label="10 giai đoạn kế hoạch kinh doanh">
        ${businessTimeline.upcomingStageGroups.map((st, idx) => `<span class="biz-stage-item"><b>${String(idx + 1).padStart(2, '0')}</b> ${esc(st)}</span>`).join('')}
      </div>
      <div class="table-scroll" style="margin-top:12px">
        <table class="tracker-table">
          <thead>
            <tr>
              <th>Mã</th>
              <th>Đầu việc</th>
              <th>Phụ trách</th>
              <th>Sản phẩm bàn giao</th>
              <th>Điều kiện thực hiện</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            ${
              filtered
                .map((t) => {
                  const ex = getTaskExec(t);
                  return `
              <tr>
                <td><code>${esc(t.code)}</code></td>
                <td><strong>${esc(t.title)}</strong><div class="muted">${esc(t.stage)}</div></td>
                <td>${esc(t.owner)}</td>
                <td>${esc(t.deliverable)}</td>
                <td>${esc(t.dependency)}</td>
                <td><span class="wp-status-tag ${bizStatusTone(ex.status)}">${esc(ex.status)}</span></td>
              </tr>`;
                })
                .join('') || '<tr><td colspan="6">Không có đầu việc thuộc trạng thái đã chọn.</td></tr>'
            }
          </tbody>
        </table>
      </div>
      <p class="muted" style="margin:8px 0 0">Lộ trình sử dụng mốc Âm lịch, chưa ấn định ngày cụ thể; hệ thống không tự tạo deadline hoặc ngày giao hàng giả.</p>`;
  }

  const readyCount = readinessChecklist.filter((r) => getReadinessStatus(r.id) === 'Sẵn sàng').length;
  const apCounts = {
    pending: approvalItems.filter((a) => getApprovalExec(a).status === 'Chờ trình duyệt').length,
    approved: approvalItems.filter((a) => getApprovalExec(a).status === 'Đã phê duyệt').length,
  };

  hostEl.innerHTML = `
    <div class="notice biz-scope-notice">
      <strong>Phạm vi kế hoạch:</strong> ${esc(meta.scopeLevelNote)} <span class="muted">(${esc(meta.id)} · ${esc(meta.codeNote)})</span>
    </div>

    <section aria-label="Chỉ tiêu trọng tâm kinh doanh">
      <div class="biz-kpi-grid">
        ${kpiOverviewCards
          .map(
            (card, i) => `
          <a class="biz-kpi-card" href="${esc(card.route)}">
            <div class="biz-kpi-top">
              <span class="biz-kpi-icon" aria-hidden="true">${KPI_ICONS[i % KPI_ICONS.length]}</span>
              <span class="biz-kpi-badge">${esc(card.badge)}</span>
            </div>
            <div class="biz-kpi-val">${esc(card.value)}</div>
            <div class="biz-kpi-title">${esc(card.title)}</div>
            <small class="biz-kpi-note">${esc(card.note)}</small>
          </a>`
          )
          .join('')}
      </div>
      <p class="muted biz-kpi-disclaimer">Các số liệu trên là chỉ tiêu <strong>Mục tiêu / Đề xuất</strong> trong kế hoạch trình phê duyệt, không phải kết quả kinh doanh thực tế.</p>
    </section>

    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="eyebrow">01 / KẾ HOẠCH KINH DOANH TRỌNG ĐIỂM</div>
          <h2>Chiến dịch Tết Đinh Mùi 2027 &amp; Kế hoạch sau Tết đầu năm 2027</h2>
        </div>
        <a href="#departments/kinh-doanh/plans" class="textlink">Xem danh mục kế hoạch →</a>
      </div>
      <div class="biz-featured-grid">
        ${featuredPlans
          .map(
            (fp, idx) => `
          <article class="biz-featured-card">
            <div class="biz-featured-banner ${idx === 0 ? 'banner-tet' : 'banner-post'}">
              <div class="biz-featured-banner-top">
                <span class="biz-featured-tag">${esc(fp.tag)}</span>
                <span class="biz-featured-glyph" aria-hidden="true">${idx === 0 ? '◈' : '↗'}</span>
              </div>
              <h3>${esc(fp.title)}</h3>
              <div class="biz-featured-metric">${esc(fp.metricHighlight)}</div>
            </div>
            <div class="biz-featured-body">
              <ul class="wp-clean-list">
                ${fp.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}
              </ul>
              <a class="btn primary biz-featured-cta" href="${esc(fp.route)}">${esc(fp.ctaLabel)} →</a>
            </div>
          </article>`
          )
          .join('')}
      </div>
    </section>

    <section class="panel" id="biz-channel-overview">${renderChannelWidget()}</section>

    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="eyebrow">02 / QUẢN TRỊ KẾ HOẠCH KINH DOANH</div>
          <h2>Truy cập nhanh các phân hệ điều hành</h2>
        </div>
        <a href="#departments/kinh-doanh/full-plan" class="textlink">Đọc toàn bộ kế hoạch →</a>
      </div>
      <div class="biz-shortcut-grid">
        ${shortcuts
          .map(
            (sc) => `
          <a class="biz-shortcut-tile" href="${esc(sc.route)}">
            <span class="biz-shortcut-icon" aria-hidden="true">${sc.icon}</span>
            <strong>${esc(sc.label)}</strong>
          </a>`
          )
          .join('')}
      </div>
    </section>

    <section class="panel" id="biz-upcoming-section">${renderUpcomingTasksBlock()}</section>

    <div class="dashboard-grid">
      <section class="panel" id="biz-readiness-preview">
        <div class="panel-head">
          <div>
            <div class="eyebrow">03 / BUSINESS READINESS</div>
            <h2>20 điều kiện sẵn sàng (${readyCount}/20 sẵn sàng)</h2>
          </div>
          <a href="#departments/kinh-doanh/readiness" class="textlink">Mở chi tiết →</a>
        </div>
        <p class="muted" style="margin-bottom:10px">Không tự đánh dấu hoàn thành khi chưa có xác nhận thực tế từ đơn vị chuyên môn.</p>
        <div class="biz-readiness-list">
          ${readinessChecklist
            .map((it) => {
              const st = getReadinessStatus(it.id);
              return `
            <div class="biz-readiness-row">
              <div>
                <strong>${esc(it.label)}</strong>
                <small>${esc(it.owner)}</small>
              </div>
              <select data-dash-rd="${esc(it.id)}" aria-label="Trạng thái ${esc(it.label)}">
                ${BIZ_READINESS_STATUSES.map((o) => `<option ${o === st ? 'selected' : ''}>${esc(o)}</option>`).join('')}
              </select>
            </div>`;
            })
            .join('')}
        </div>
      </section>

      <div class="biz-dash-sidecol">
        <section class="panel">
          <div class="panel-head">
            <div>
              <div class="eyebrow">04 / PHỐI HỢP PHÒNG BAN</div>
              <h2>6 đầu mối phối hợp chính</h2>
            </div>
            <a href="#departments/kinh-doanh/collaboration" class="textlink">Ma trận đầy đủ →</a>
          </div>
          <div class="biz-lead-grid">
            ${departmentResponsibilities
              .map(
                (ld) => `
              <button type="button" class="biz-lead-card" data-open-lead="${esc(ld.id)}">
                <div class="biz-lead-top">
                  <strong>${esc(ld.department)}</strong>
                  <span class="wp-status-tag ${bizStatusTone(ld.status)}">${esc(ld.status)}</span>
                </div>
                <div class="biz-lead-name">${esc(ld.lead)}</div>
                <small>${esc(ld.summary)}</small>
              </button>`
              )
              .join('')}
          </div>
        </section>

        <section class="panel">
          <div class="panel-head">
            <div>
              <div class="eyebrow">05 / APPROVAL CENTER</div>
              <h2>11 nội dung trình Ban Tổng Giám đốc</h2>
            </div>
            <a href="#departments/kinh-doanh/approvals" class="textlink">Mở Approval Center →</a>
          </div>
          <div class="biz-approval-summary">
            <div><span>Chờ trình duyệt:</span><strong>${apCounts.pending}/${approvalItems.length}</strong></div>
            <div><span>Đã phê duyệt:</span><strong>${apCounts.approved}/${approvalItems.length}</strong></div>
          </div>
          <div class="biz-ap-mini-list">
            ${approvalItems
              .slice(0, 5)
              .map((ap) => {
                const ex = getApprovalExec(ap);
                return `
              <div class="biz-ap-mini-row">
                <code>${esc(ap.code)}</code>
                <span>${esc(ap.content)}</span>
                <span class="wp-status-tag ${bizStatusTone(ex.status)}">${esc(ex.status)}</span>
              </div>`;
              })
              .join('')}
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px">
            <a class="btn small primary" href="#departments/kinh-doanh/approvals">Xem cả 11 nội dung (AP-01..AP-11) →</a>
            <a class="btn small" href="#departments/truyen-thong/plans">Liên kết Truyền thông Đợt 1 →</a>
          </div>
        </section>
      </div>
    </div>
  `;

  function bindChannelWidget() {
    const host = $('#biz-channel-overview', hostEl);
    $$('[data-seg-metric]', host).forEach((btn) => {
      btn.onclick = () => {
        state.channelMetric = btn.dataset.segMetric;
        saveBusinessState();
        host.innerHTML = renderChannelWidget();
        bindChannelWidget();
      };
    });
    $$('[data-open-channel]', host).forEach((btn) => {
      btn.onclick = () => openChannelDrawer(btn.dataset.openChannel);
    });
  }

  function bindUpcomingFilter() {
    const sec = $('#biz-upcoming-section', hostEl);
    const sel = $('#biz-dash-task-filter', sec);
    if (sel) {
      sel.onchange = () => {
        state.taskFilter = sel.value;
        saveBusinessState();
        sec.innerHTML = renderUpcomingTasksBlock();
        bindUpcomingFilter();
      };
    }
  }

  bindChannelWidget();
  bindUpcomingFilter();

  $$('[data-open-lead]', hostEl).forEach((b) => {
    b.onclick = () => openLeadDrawer(b.dataset.openLead);
  });

  $$('[data-dash-rd]', hostEl).forEach((sel) => {
    sel.onchange = () => {
      state.readiness[sel.dataset.dashRd] = sel.value;
      saveBusinessState();
      const readyNow = readinessChecklist.filter((r) => getReadinessStatus(r.id) === 'Sẵn sàng').length;
      const h2 = $('#biz-readiness-preview h2', hostEl);
      if (h2) h2.textContent = `20 điều kiện sẵn sàng (${readyNow}/20 sẵn sàng)`;
    };
  });
}

export function renderBusinessWorkspace(hostEl, rawTab = 'dashboard') {
  const biz = portal.businessStrategy2027;
  if (!biz) {
    hostEl.innerHTML = '<div class="notice">Chưa tìm thấy dữ liệu Chiến lược &amp; Kế hoạch kinh doanh 2027.</div>';
    return;
  }

  const shouldPrint = rawTab === 'print-plan';
  const activeTab = normalizeTab(shouldPrint ? 'full-plan' : rawTab);

  if (activeTab === 'full-plan') {
    renderBusinessFullPlanView(hostEl);
    if (shouldPrint) {
      setTimeout(() => window.print(), 120);
    }
    return;
  }

  const activeGroup =
    BUSINESS_NAV_GROUPS.find((g) => g.items.some((it) => it.tab === activeTab)) || BUSINESS_NAV_GROUPS[0];
  const { meta } = biz;

  hostEl.innerHTML = `
    <header class="biz-header-card has-banner">
      <img class="biz-header-banner-img" src="assets/images/banners/organicvn-business-banner-2027.jpg" alt="Organic Việt Nam – Chiến lược & Kế hoạch kinh doanh 2027" referrerpolicy="no-referrer" decoding="async" fetchpriority="high" onerror="this.hidden=true;this.closest('.biz-header-card').classList.remove('has-banner')">
      <div class="biz-header-scrim" aria-hidden="true"></div>
      <div class="biz-header-main">
        <div class="biz-breadcrumb" aria-label="Đường dẫn">
          <a href="#home">Trang chủ</a>
          <span aria-hidden="true">/</span>
          <a href="#departments">Chiến lược các phòng ban</a>
          <span aria-hidden="true">/</span>
          <span>Kinh doanh</span>
        </div>
        <div class="biz-header-eyebrow">${esc(meta.company)} · ${esc(meta.englishTag.toUpperCase())}</div>
        <h1>${esc(meta.pageTitle)}</h1>
        <p class="biz-header-sub">${esc(meta.pageSubtitle)}</p>
        <div class="biz-header-meta">
          <span class="wp-status-tag tone-warn">${esc(meta.status)}</span>
          <span>Giám đốc Kinh doanh: <strong>${esc(meta.author)}</strong></span>
          <span>Cấp duyệt: <strong>${esc(meta.approver)}</strong></span>
          <span>Mã đề xuất: <code>${esc(meta.id)}</code></span>
        </div>
        <div class="biz-header-actions">
          <a class="btn primary" href="#departments/kinh-doanh/full-plan">Đọc toàn bộ kế hoạch</a>
          <a class="btn" href="#departments/kinh-doanh/plans">Danh mục kế hoạch</a>
          <a class="btn" href="#home">Quay lại trang chủ</a>
        </div>
      </div>
    </header>

    <nav class="biz-nav-shell" aria-label="Điều hướng module Kinh doanh 2027">
      <div class="biz-nav-groups" role="tablist">
        ${BUSINESS_NAV_GROUPS.map((grp) => {
          const isGrp = grp.id === activeGroup.id;
          const firstTab = grp.items[0].tab;
          const href = firstTab === 'dashboard' ? '#departments/kinh-doanh' : `#departments/kinh-doanh/${firstTab}`;
          return `<a class="biz-nav-grp-btn ${isGrp ? 'active' : ''}" href="${esc(href)}" role="tab" aria-selected="${isGrp ? 'true' : 'false'}">${esc(grp.label)}</a>`;
        }).join('')}
      </div>
      <div class="biz-nav-subitems">
        ${activeGroup.items
          .map((it) => {
            const isActive = it.tab === activeTab;
            const href = it.tab === 'dashboard' ? '#departments/kinh-doanh' : `#departments/kinh-doanh/${it.tab}`;
            return `<a class="biz-nav-sub-btn ${isActive ? 'active' : ''}" href="${esc(href)}">${esc(it.label)}</a>`;
          })
          .join('')}
      </div>
    </nav>

    <div id="biz-view-body"></div>
  `;

  const body = $('#biz-view-body', hostEl);

  if (activeTab === 'dashboard') renderBusinessDashboard(body);
  else if (activeTab === 'products') renderProductsView(body);
  else if (activeTab === 'plans') renderPlansCatalogView(body, 'all');
  else if (activeTab === 'tet-campaign') renderPlansCatalogView(body, 'tet');
  else if (activeTab === 'channels') renderChannelsView(body, false);
  else if (activeTab === 'market-approach') renderChannelsView(body, true);
  else if (activeTab === 'kpis') renderKpisAndHrView(body, 'kpis');
  else if (activeTab === 'hr-ctv') renderKpisAndHrView(body, 'hr');
  else if (activeTab === 'post-tet') renderPostTetView(body);
  else if (activeTab === 'sales-process') renderSalesProcessView(body);
  else if (activeTab === 'timeline') renderTimelineView(body);
  else if (activeTab === 'supply-delivery') renderSupplyDeliveryView(body);
  else if (activeTab === 'pricing-policy') renderExecutionPrepTabsView(body, 'finance');
  else if (activeTab === 'legal-dossier') renderExecutionPrepTabsView(body, 'legal');
  else if (activeTab === 'training') renderExecutionPrepTabsView(body, 'training');
  else if (activeTab === 'tasks') renderTasksView(body);
  else if (activeTab === 'collaboration') renderCollaborationView(body);
  else if (activeTab === 'enablement' || activeTab === 'documents' || activeTab === 'pdf-status') renderEnablementView(body);
  else if (activeTab === 'readiness') renderReadinessView(body);
  else if (activeTab === 'approvals') renderApprovalsView(body);
  else renderBusinessDashboard(body);
}
