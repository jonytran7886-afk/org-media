'use strict';

import { esc, toast } from '../../shared/utils.js';
import { fb } from '../../shared/data-service.js';
import {
  CONTENT_STATUSES,
  CW_ICONS,
  KANBAN_COLUMNS,
  cwStatusTone,
  fmtVNDate,
  fmtVNDateTime,
  formatDurationSec,
  getVNDateGroupLabel,
  getVNDateIso,
  msToVNDateIso,
  shiftIsoDate,
} from './constants.js';
import { analyzeContentWithServerAI } from './api.js';
import {
  buildFullCopyText,
  copyWithFeedback,
  downloadItemsCsv,
  downloadItemsListMarkdown,
  printContentItems,
} from './export.js';
import { openDeleteConfirmModal } from './detail.js';
import { cwState, filterAndSortItems, getAllTaxonomy, getStats } from './state.js';

let multiModalEl = null;
let draggingItemId = null;

export function clearViewsModals() {
  multiModalEl?.remove();
  multiModalEl = null;
  draggingItemId = null;
}

export function renderMainWorkspace(hostEl, actions) {
  const stats = getStats(cwState.items);
  const taxonomy = getAllTaxonomy(cwState.items, cwState.series, cwState.settings);
  const trashCount = cwState.items.filter((i) => i.isDeleted).length;
  const ideasCount = cwState.items.filter((i) => !i.isDeleted && !i.isArchived && (i.status === 'Ý tưởng' || i.contentType === 'Ý tưởng')).length;

  const statCards = [
    { key: 'all', label: 'Tổng nội dung', val: stats.total },
    { key: 'Bản nháp', label: 'Bản nháp', val: stats.draftCount },
    { key: 'Sẵn sàng quay', label: 'Sẵn sàng quay', val: stats.readyShootCount },
    { key: 'Đã quay', label: 'Đã quay', val: stats.shotCount },
    { key: 'Đang dựng', label: 'Đang dựng', val: stats.editingCount },
    { key: 'Đã đăng', label: 'Đã đăng', val: stats.publishedCount },
  ];

  const deadlinePills = [
    { key: 'today', label: 'Hôm nay', val: stats.todayCount },
    { key: 'next7', label: '7 ngày tới', val: stats.next7DaysCount },
    { key: 'incomplete', label: 'Chưa hoàn thành', val: stats.incompleteCount },
    { key: 'overdue', label: 'Quá ngày dự kiến', val: stats.overdueCount, warn: stats.overdueCount > 0 },
  ];

  const internalTabs = [
    { id: 'list', label: 'Kịch bản & nhật ký', icon: CW_ICONS.list },
    { id: 'calendar', label: 'Lịch nội dung', icon: CW_ICONS.calendar },
    { id: 'kanban', label: 'Tiến độ sản xuất', icon: CW_ICONS.kanban },
    { id: 'series', label: 'Series', icon: CW_ICONS.layers },
    { id: 'ideas', label: `Kho ý tưởng (${ideasCount})`, icon: CW_ICONS.lightbulb },
    { id: 'trash', label: `Thùng rác (${trashCount})`, icon: CW_ICONS.trash },
  ];

  hostEl.innerHTML = `
    <div class="cw-page">
      <header class="cw-header-banner">
        <div class="cw-header-copy">
          <div class="cw-header-eyebrow">ORGANIC CONTENT WORKSPACE · ORG-COM-CONTENT</div>
          <h1>Kịch bản & Nhật ký nội dung</h1>
          <p>Ghi lại những câu chuyện mỗi ngày. Lưu trữ ý tưởng, quản lý kịch bản và theo dõi hành trình nội dung.</p>
        </div>
        <div class="cw-header-actions">
          <button type="button" class="btn cw-btn-banner-primary" id="cw-btn-focus-composer">${CW_ICONS.plus} <span>Tạo nội dung mới</span></button>
          <button type="button" class="btn cw-btn-banner-ghost" id="cw-btn-goto-calendar">${CW_ICONS.calendar} <span>Lịch nội dung</span></button>
          <button type="button" class="btn cw-btn-banner-ghost" id="cw-btn-lock-module">${CW_ICONS.lock} <span>Khóa phân hệ</span></button>
        </div>
      </header>

      ${
        cwState.dataError
          ? `<div class="cw-compliance-box"><strong>Lỗi đồng bộ Firebase</strong><p>${esc(cwState.dataError)}</p></div>`
          : ''
      }

      <section class="cw-stats-wrap" aria-label="Thống kê nội dung">
        <div class="cw-stats-grid">
          ${statCards
            .map((c) => {
              const active = c.key === 'all' ? cwState.filters.status === 'all' && cwState.filters.deadlinePreset === 'all' : cwState.filters.status === c.key;
              return `
                <button type="button" class="cw-stat-card ${active ? 'active' : ''}" data-stat-status="${esc(c.key)}">
                  <strong class="cw-stat-val">${esc(c.val)}</strong>
                  <span class="cw-stat-label">${esc(c.label)}</span>
                </button>`;
            })
            .join('')}
        </div>
        <div class="cw-deadline-strip">
          ${deadlinePills
            .map((p) => {
              const active = cwState.filters.deadlinePreset === p.key;
              return `
                <button type="button" class="cw-deadline-pill ${active ? 'active' : ''} ${p.warn ? 'warn' : ''}" data-deadline-filter="${esc(
                  p.key
                )}">
                  <span>${esc(p.label)}:</span> <strong>${esc(p.val)}</strong>
                </button>`;
            })
            .join('')}
        </div>
      </section>

      <section class="cw-composer-card" aria-label="Soạn nội dung mới">
        <div class="cw-composer-head">
          <div>
            <h2>Hôm nay bạn muốn ghi lại điều gì?</h2>
            <p class="muted">Không bắt buộc nhập bất kỳ trường phân loại nào — bạn chỉ cần viết hoặc dán nội dung.</p>
          </div>
          <span class="cw-ai-badge">${CW_ICONS.sparkles} <span>AI Content Intelligence</span></span>
        </div>
        <textarea
          id="cw-composer-input"
          class="cw-composer-textarea"
          rows="5"
          placeholder="Nhập ý tưởng, ghi chú công việc, lời thoại, kịch bản video hoặc dán toàn bộ nội dung được soạn từ AI vào đây. Hệ thống sẽ tự động phân tích và sắp xếp giúp bạn."
          ${cwState.composerBusy ? 'disabled' : ''}
        >${esc(cwState.composerDraftText)}</textarea>
        <details class="cw-composer-opt">
          <summary>Tùy chọn nhanh trước khi lưu (không bắt buộc)</summary>
          <div class="cw-composer-opt-grid">
            <label class="cw-field">
              <span>Loại nội dung</span>
              <select id="cw-comp-type">
                <option value="">Tự động nhận diện</option>
                ${taxonomy.contentTypes.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}
              </select>
            </label>
            <label class="cw-field">
              <span>Series</span>
              <select id="cw-comp-series">
                <option value="">Tự động gợi ý</option>
                ${taxonomy.seriesNames.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('')}
              </select>
            </label>
            <label class="cw-field">
              <span>Ngày dự kiến đăng</span>
              <input type="date" id="cw-comp-publishDate" />
            </label>
          </div>
        </details>
        <div class="cw-composer-foot">
          <span class="cw-composer-hint">Mọi nội dung gốc được lưu nguyên vẹn vào Firebase và không bị AI tự động thay thế.</span>
          <div class="cw-composer-btns">
            <button type="button" class="btn" id="cw-save-draft-btn" ${cwState.composerBusy ? 'disabled' : ''}>
              Lưu bản nháp
            </button>
            <button type="button" class="btn primary" id="cw-ai-analyze-btn" ${cwState.composerBusy ? 'disabled' : ''}>
              ${CW_ICONS.sparkles} <span>${cwState.composerBusy ? 'Đang phân tích & lưu...' : 'AI phân tích & lưu'}</span>
            </button>
          </div>
        </div>
      </section>

      <nav class="cw-main-tabs" aria-label="Chế độ xem phân hệ">
        ${internalTabs
          .map(
            (t) => `
          <button type="button" class="cw-tab-btn ${cwState.activeTab === t.id ? 'active' : ''}" data-cw-tab="${esc(t.id)}">
            ${t.icon} <span>${esc(t.label)}</span>
          </button>`
          )
          .join('')}
      </nav>

      <div id="cw-tab-content"></div>
    </div>`;

  // Header action handlers
  hostEl.querySelector('#cw-btn-focus-composer')?.addEventListener('click', () => {
    const ta = hostEl.querySelector('#cw-composer-input');
    if (ta) {
      ta.scrollIntoView({ behavior: 'smooth', block: 'center' });
      ta.focus();
    }
  });
  hostEl.querySelector('#cw-btn-goto-calendar')?.addEventListener('click', () => {
    cwState.activeTab = 'calendar';
    actions.onActivity();
    actions.rerender();
  });
  hostEl.querySelector('#cw-btn-lock-module')?.addEventListener('click', actions.onLock);

  // Stat cards & deadline pill click handlers
  hostEl.querySelectorAll('[data-stat-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.statStatus;
      cwState.filters.deadlinePreset = 'all';
      cwState.filters.status = val === 'all' ? 'all' : cwState.filters.status === val ? 'all' : val;
      cwState.filters.page = 1;
      if (cwState.activeTab !== 'list' && cwState.activeTab !== 'kanban') {
        cwState.activeTab = 'list';
      }
      actions.onActivity();
      actions.rerender();
    });
  });
  hostEl.querySelectorAll('[data-deadline-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.deadlineFilter;
      cwState.filters.deadlinePreset = cwState.filters.deadlinePreset === val ? 'all' : val;
      cwState.filters.status = 'all';
      cwState.filters.page = 1;
      cwState.activeTab = 'list';
      actions.onActivity();
      actions.rerender();
    });
  });

  // Tab switch handlers
  hostEl.querySelectorAll('[data-cw-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      cwState.activeTab = btn.dataset.cwTab;
      cwState.filters.page = 1;
      actions.onActivity();
      actions.rerender();
    });
  });

  // Composer handlers
  const composerInput = hostEl.querySelector('#cw-composer-input');
  composerInput?.addEventListener('input', (e) => {
    cwState.composerDraftText = e.target.value;
    actions.onActivity();
  });

  function readComposerOptionalMeta() {
    const cType = hostEl.querySelector('#cw-comp-type')?.value || '';
    const cSeries = hostEl.querySelector('#cw-comp-series')?.value || '';
    const cPub = hostEl.querySelector('#cw-comp-publishDate')?.value || '';
    const seriesDoc = cSeries ? (cwState.series || []).find((s) => s.name === cSeries) : null;
    return {
      contentType: cType || undefined,
      seriesName: cSeries || null,
      seriesId: seriesDoc ? seriesDoc.id : null,
      plannedPublishDate: cPub || null,
    };
  }

  hostEl.querySelector('#cw-save-draft-btn')?.addEventListener('click', async () => {
    if (cwState.composerBusy || !fb?.contentWorkspace) return;
    const rawText = String(cwState.composerDraftText || '').trim();
    if (!rawText) {
      toast('Vui lòng nhập nội dung trước khi lưu.');
      composerInput?.focus();
      return;
    }
    actions.onActivity();
    cwState.composerBusy = true;
    actions.rerender();
    try {
      const optMeta = readComposerOptionalMeta();
      const firstLine = rawText.split(/\r?\n/).find((l) => l.trim()) || 'Bản nháp mới';
      const title = firstLine.replace(/^#+\s*/, '').trim().slice(0, 140);
      const id = await fb.contentWorkspace.createItem({
        title,
        originalContent: rawText,
        content: rawText,
        contentType: optMeta.contentType || 'Bản nháp',
        seriesId: optMeta.seriesId,
        seriesName: optMeta.seriesName,
        plannedPublishDate: optMeta.plannedPublishDate,
        status: 'Bản nháp',
        aiAnalyzed: false,
        aiAnalysisStatus: 'none',
      });
      cwState.composerDraftText = '';
      toast('Đã lưu bản nháp vào Firebase.');
      actions.openDetail(id);
    } catch (err) {
      toast(err?.message || 'Không thể lưu bản nháp vào Firebase.');
    } finally {
      cwState.composerBusy = false;
      actions.rerender();
    }
  });

  hostEl.querySelector('#cw-ai-analyze-btn')?.addEventListener('click', async () => {
    const rawText = String(cwState.composerDraftText || '').trim();
    if (!rawText) {
      toast('Vui lòng nhập hoặc dán nội dung để AI phân tích.');
      composerInput?.focus();
      return;
    }
    const optMeta = readComposerOptionalMeta();
    await runAnalyzeFlow(rawText, optMeta, actions);
  });

  // Render active tab view
  const tabEl = hostEl.querySelector('#cw-tab-content');
  if (!tabEl) return;

  if (cwState.loadingData && !cwState.items.length) {
    tabEl.innerHTML = '<div class="panel"><p class="muted">Đang tải dữ liệu kịch bản từ Firebase...</p></div>';
    return;
  }

  switch (cwState.activeTab) {
    case 'calendar':
      renderCalendarTab(tabEl, actions);
      break;
    case 'kanban':
      renderKanbanTab(tabEl, actions);
      break;
    case 'series':
      renderSeriesTab(tabEl, actions);
      break;
    case 'ideas':
      renderIdeasTab(tabEl, actions);
      break;
    case 'trash':
      renderTrashTab(tabEl, actions);
      break;
    case 'list':
    default:
      renderListTab(tabEl, taxonomy, actions);
      break;
  }
}

export async function runAnalyzeFlow(rawText, optMeta, actions, existingDraftId = null, parentContentId = null) {
  if (cwState.composerBusy || !fb?.contentWorkspace) return;
  actions.onActivity();
  cwState.composerBusy = true;
  actions.rerender();

  let draftId = existingDraftId;
  try {
    // Step 1: Save original content safely in Firestore BEFORE calling AI
    if (!draftId) {
      const firstLine = rawText.split(/\r?\n/).find((l) => l.trim()) || 'Bản nháp đang phân tích';
      draftId = await fb.contentWorkspace.createItem({
        title: firstLine.replace(/^#+\s*/, '').trim().slice(0, 140),
        originalContent: rawText,
        content: rawText,
        contentType: optMeta?.contentType || 'Bản nháp',
        seriesId: optMeta?.seriesId || null,
        seriesName: optMeta?.seriesName || null,
        plannedPublishDate: optMeta?.plannedPublishDate || null,
        parentContentId: parentContentId || null,
        status: 'Bản nháp',
        aiAnalyzed: false,
        aiAnalysisStatus: 'pending',
      });
    } else {
      await fb.contentWorkspace.updateItem(draftId, { aiAnalysisStatus: 'pending' });
    }

    // Step 2: Analyze via server AI endpoint
    const analysis = await analyzeContentWithServerAI(rawText);
    const items = analysis?.items || [];

    if (analysis?.analysisType === 'multiple' && items.length > 1) {
      cwState.composerBusy = false;
      openMultiScriptModal({
        draftId,
        rawText,
        items,
        optMeta,
        actions,
      });
      return;
    }

    const aiItem = items[0];
    if (!aiItem) throw new Error('AI không trả về dữ liệu hợp lệ.');

    const resolvedSeriesName = optMeta?.seriesName || aiItem.series || null;
    const matchedSeries = resolvedSeriesName ? (cwState.series || []).find((s) => s.name === resolvedSeriesName) : null;

    await fb.contentWorkspace.updateItem(draftId, {
      title: aiItem.title,
      summary: aiItem.summary,
      content: aiItem.content || rawText,
      voiceOver: aiItem.voiceOver || '',
      caption: aiItem.caption || '',
      hook: aiItem.hook || '',
      cta: aiItem.cta || '',
      contentType: optMeta?.contentType || aiItem.contentType || 'Nội dung khác',
      category: aiItem.category || 'Hành trình cá nhân',
      seriesId: optMeta?.seriesId || matchedSeries?.id || null,
      seriesName: resolvedSeriesName,
      episodeNumber: aiItem.episodeNumber,
      brands: aiItem.brands || [],
      channels: aiItem.channels || [],
      tags: aiItem.tags || [],
      scenes: aiItem.scenes || [],
      estimatedDuration: aiItem.estimatedDuration,
      contentDate: aiItem.contentDate,
      plannedPublishDate: optMeta?.plannedPublishDate || aiItem.plannedPublishDate || null,
      complianceNotes: aiItem.complianceNotes || [],
      status: 'Bản nháp',
      aiAnalyzed: true,
      aiAnalysisStatus: 'completed',
    });

    if (!existingDraftId) cwState.composerDraftText = '';
    toast('AI đã phân tích và lưu kịch bản thành công.');
    actions.openDetail(draftId);
  } catch (err) {
    if (draftId) {
      try {
        await fb.contentWorkspace.updateItem(draftId, { aiAnalysisStatus: 'failed' });
      } catch {
        // ignore secondary status mark failure
      }
      if (!existingDraftId) cwState.composerDraftText = '';
    }
    toast(err?.message || 'AI phân tích thất bại. Nội dung gốc vẫn được lưu an toàn dưới dạng bản nháp.');
  } finally {
    cwState.composerBusy = false;
    actions.rerender();
  }
}

function openMultiScriptModal({ draftId, rawText, items, optMeta, actions }) {
  clearViewsModals();
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop open cw-modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal-card cw-modal-card cw-multi-card" role="dialog" aria-modal="true" aria-label="AI phát hiện nhiều nội dung">
      <div class="modal-head">
        <div>
          <small class="eyebrow">PHÁT HIỆN NHIỀU KỊCH BẢN ĐỘC LẬP</small>
          <h2>AI phát hiện ${items.length} nội dung trong tài liệu của bạn.</h2>
        </div>
        <button type="button" class="iconbtn" id="cw-multi-close" aria-label="Đóng">×</button>
      </div>
      <p class="muted">
        Tài liệu gốc đã được lưu tạm thành bản nháp. Bạn có thể chọn tách thành từng kịch bản riêng (giữ liên kết tới tài liệu nguồn) hoặc giữ thành một tài liệu tổng hợp duy nhất.
      </p>
      <div class="cw-multi-select-bar">
        <button type="button" class="btn small" id="cw-multi-check-all">Chọn tất cả</button>
        <button type="button" class="btn small" id="cw-multi-uncheck-all">Bỏ chọn tất cả</button>
        <span class="muted" id="cw-multi-count">Đã chọn ${items.length}/${items.length} nội dung</span>
      </div>
      <div class="cw-multi-list">
        ${items
          .map(
            (it, idx) => `
          <label class="cw-multi-item">
            <input type="checkbox" class="cw-multi-chk" data-idx="${idx}" checked />
            <div class="cw-multi-item-body">
              <div class="cw-multi-item-head">
                <strong>${esc(it.title)}</strong>
                ${it.series ? `<span class="cw-series-chip">${esc(it.series)}${it.episodeNumber != null ? ` · Tập ${esc(it.episodeNumber)}` : ''}</span>` : ''}
                <span class="cw-type-pill">${esc(it.contentType)}</span>
              </div>
              ${it.summary ? `<p>${esc(it.summary)}</p>` : ''}
            </div>
          </label>`
          )
          .join('')}
      </div>
      <div class="cw-modal-foot cw-multi-foot">
        <button type="button" class="btn" id="cw-multi-back">Quay lại chỉnh sửa</button>
        <button type="button" class="btn" id="cw-multi-composite">Lưu thành 1 tài liệu tổng hợp</button>
        <button type="button" class="btn primary" id="cw-multi-save-selected">Lưu các nội dung đã chọn thành kịch bản riêng</button>
      </div>
    </div>`;
  document.body.appendChild(backdrop);
  multiModalEl = backdrop;

  const chks = () => Array.from(backdrop.querySelectorAll('.cw-multi-chk'));
  const updateCount = () => {
    const selected = chks().filter((c) => c.checked).length;
    const countEl = backdrop.querySelector('#cw-multi-count');
    if (countEl) countEl.textContent = `Đã chọn ${selected}/${items.length} nội dung`;
  };
  chks().forEach((c) => c.addEventListener('change', updateCount));
  backdrop.querySelector('#cw-multi-check-all')?.addEventListener('click', () => {
    chks().forEach((c) => (c.checked = true));
    updateCount();
  });
  backdrop.querySelector('#cw-multi-uncheck-all')?.addEventListener('click', () => {
    chks().forEach((c) => (c.checked = false));
    updateCount();
  });

  const closeModal = () => {
    clearViewsModals();
  };

  backdrop.querySelector('#cw-multi-close')?.addEventListener('click', closeModal);
  backdrop.querySelector('#cw-multi-back')?.addEventListener('click', () => {
    cwState.composerDraftText = rawText;
    closeModal();
    actions.rerender();
  });

  backdrop.querySelector('#cw-multi-composite')?.addEventListener('click', async () => {
    try {
      await fb.contentWorkspace.updateItem(draftId, {
        title: items[0]?.series ? `${items[0].series} (Tài liệu tổng hợp ${items.length} phần)` : `Tài liệu tổng hợp (${items.length} nội dung)`,
        summary: items.map((x, i) => `${i + 1}. ${x.title}`).join(' · ').slice(0, 950),
        contentType: 'Tài liệu tổng hợp',
        seriesName: optMeta?.seriesName || items[0]?.series || null,
        status: 'Bản nháp',
        aiAnalyzed: true,
        aiAnalysisStatus: 'completed',
      });
      cwState.composerDraftText = '';
      closeModal();
      toast('Đã lưu dưới dạng một tài liệu tổng hợp.');
      actions.openDetail(draftId);
    } catch (err) {
      toast(err?.message || 'Không thể lưu tài liệu tổng hợp.');
    }
  });

  backdrop.querySelector('#cw-multi-save-selected')?.addEventListener('click', async () => {
    const selectedIndices = chks()
      .filter((c) => c.checked)
      .map((c) => Number(c.dataset.idx));
    if (!selectedIndices.length) {
      toast('Vui lòng chọn ít nhất 1 nội dung để lưu.');
      return;
    }

    const saveBtn = backdrop.querySelector('#cw-multi-save-selected');
    if (saveBtn) saveBtn.disabled = true;

    try {
      const sourceId = `src-${Date.now().toString(36)}`;
      const payloads = selectedIndices.map((idx) => {
        const it = items[idx];
        const resolvedSeries = optMeta?.seriesName || it.series || null;
        const matchedSeries = resolvedSeries ? (cwState.series || []).find((s) => s.name === resolvedSeries) : null;
        return {
          title: it.title,
          summary: it.summary,
          originalContent: it.content || it.voiceOver || rawText,
          content: it.content || '',
          voiceOver: it.voiceOver || '',
          caption: it.caption || '',
          hook: it.hook || '',
          cta: it.cta || '',
          contentType: optMeta?.contentType || it.contentType || 'Kịch bản video ngắn',
          category: it.category || 'Hành trình cá nhân',
          seriesId: optMeta?.seriesId || matchedSeries?.id || null,
          seriesName: resolvedSeries,
          episodeNumber: it.episodeNumber,
          brands: it.brands || [],
          channels: it.channels || [],
          tags: it.tags || [],
          scenes: it.scenes || [],
          estimatedDuration: it.estimatedDuration,
          contentDate: it.contentDate,
          plannedPublishDate: optMeta?.plannedPublishDate || it.plannedPublishDate || null,
          complianceNotes: it.complianceNotes || [],
          status: 'Bản nháp',
          sourceId,
          aiAnalyzed: true,
          aiAnalysisStatus: 'completed',
        };
      });

      const createdIds = await fb.contentWorkspace.createItemsBatch(payloads);
      await fb.contentWorkspace.createSource({
        id: sourceId,
        title: items[0]?.series ? `Tài liệu nguồn: ${items[0].series}` : `Tài liệu nguồn (${createdIds.length} kịch bản)`,
        rawText,
        itemCount: createdIds.length,
        linkedItemIds: createdIds,
      });

      // Remove temporary single draft wrapper now that source & split items are saved cleanly
      if (draftId) {
        try {
          await fb.contentWorkspace.deleteItemPermanently(draftId);
        } catch {
          // ignore cleanup failure
        }
      }

      cwState.composerDraftText = '';
      closeModal();
      toast(`Đã tách và lưu ${createdIds.length} kịch bản riêng vào Firebase.`);
      cwState.activeTab = 'list';
      actions.rerender();
    } catch (err) {
      if (saveBtn) saveBtn.disabled = false;
      toast(err?.message || 'Không thể lưu hàng loạt kịch bản.');
    }
  });
}

function renderListTab(tabEl, taxonomy, actions) {
  const f = cwState.filters;
  const allMatching = filterAndSortItems(cwState.items, f, { pinnedFirst: true });
  const totalPages = Math.max(1, Math.ceil(allMatching.length / f.pageSize));
  if (f.page > totalPages) f.page = totalPages;
  const startIdx = (f.page - 1) * f.pageSize;
  const pageItems = allMatching.slice(startIdx, startIdx + f.pageSize);

  const hasActiveFilter =
    f.q ||
    f.contentType !== 'all' ||
    f.status !== 'all' ||
    f.series !== 'all' ||
    f.category !== 'all' ||
    f.brand !== 'all' ||
    f.channel !== 'all' ||
    f.dateFrom ||
    f.dateTo ||
    f.deadlinePreset !== 'all' ||
    f.includeArchived;

  // Group pageItems by VN date when using date sorts, otherwise display flat compact rows inside one section
  const useDateGrouping = ['newest', 'oldest', 'updated', 'planned'].includes(f.sortBy);
  const groups = [];
  if (useDateGrouping) {
    const map = new Map();
    for (const it of pageItems) {
      const iso =
        f.groupBy === 'plannedPublishDate'
          ? it.plannedPublishDate || ''
          : msToVNDateIso(it.createdAtMs);
      const label = f.groupBy === 'plannedPublishDate' && !iso ? 'Chưa đặt ngày dự kiến đăng' : getVNDateGroupLabel(iso);
      if (!map.has(label)) map.set(label, []);
      map.get(label).push(it);
    }
    for (const [label, list] of map) groups.push({ label, list });
  } else {
    groups.push({ label: `Danh sách (${pageItems.length})`, list: pageItems });
  }

  tabEl.innerHTML = `
    <div class="cw-toolbar-card">
      <div class="cw-search-row">
        <div class="cw-search-box">
          <input type="search" id="cw-search-input" value="${esc(f.q)}" placeholder="Tìm theo tiêu đề, nội dung, lời thoại, series, tags, ngày (hỗ trợ không dấu)..." />
        </div>
        <button type="button" class="btn small ${f.showFilters ? 'primary' : ''}" id="cw-toggle-filters">Bộ lọc</button>
        <div class="cw-group-switch" role="group" aria-label="Nhóm theo ngày">
          <button type="button" class="cw-seg-btn ${f.groupBy === 'createdAt' ? 'active' : ''}" data-groupby="createdAt">Theo ngày tạo</button>
          <button type="button" class="cw-seg-btn ${f.groupBy === 'plannedPublishDate' ? 'active' : ''}" data-groupby="plannedPublishDate">Theo ngày dự kiến đăng</button>
        </div>
        <select id="cw-sort-select" class="cw-sort-select" aria-label="Sắp xếp">
          <option value="newest" ${f.sortBy === 'newest' ? 'selected' : ''}>Mới nhất</option>
          <option value="oldest" ${f.sortBy === 'oldest' ? 'selected' : ''}>Cũ nhất</option>
          <option value="updated" ${f.sortBy === 'updated' ? 'selected' : ''}>Cập nhật gần nhất</option>
          <option value="planned" ${f.sortBy === 'planned' ? 'selected' : ''}>Ngày dự kiến đăng</option>
          <option value="title" ${f.sortBy === 'title' ? 'selected' : ''}>Tiêu đề A–Z</option>
          <option value="episode" ${f.sortBy === 'episode' ? 'selected' : ''}>Thứ tự tập</option>
        </select>
      </div>

      ${
        f.showFilters
          ? `<div class="cw-filters-panel">
              <label class="cw-field">
                <span>Loại nội dung</span>
                <select id="cw-f-type">
                  <option value="all">Tất cả loại</option>
                  ${taxonomy.contentTypes.map((c) => `<option value="${esc(c)}" ${f.contentType === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
                </select>
              </label>
              <label class="cw-field">
                <span>Trạng thái</span>
                <select id="cw-f-status">
                  <option value="all">Tất cả trạng thái</option>
                  ${CONTENT_STATUSES.map((s) => `<option value="${esc(s)}" ${f.status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
                </select>
              </label>
              <label class="cw-field">
                <span>Series</span>
                <select id="cw-f-series">
                  <option value="all">Tất cả Series</option>
                  <option value="__none__" ${f.series === '__none__' ? 'selected' : ''}>Chưa gắn Series</option>
                  ${taxonomy.seriesNames.map((s) => `<option value="${esc(s)}" ${f.series === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
                </select>
              </label>
              <label class="cw-field">
                <span>Chủ đề</span>
                <select id="cw-f-cat">
                  <option value="all">Tất cả chủ đề</option>
                  ${taxonomy.categories.map((c) => `<option value="${esc(c)}" ${f.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
                </select>
              </label>
              <label class="cw-field">
                <span>Thương hiệu</span>
                <select id="cw-f-brand">
                  <option value="all">Tất cả thương hiệu</option>
                  ${taxonomy.brands.map((b) => `<option value="${esc(b)}" ${f.brand === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}
                </select>
              </label>
              <label class="cw-field">
                <span>Kênh đăng tải</span>
                <select id="cw-f-channel">
                  <option value="all">Tất cả kênh</option>
                  ${taxonomy.channels.map((c) => `<option value="${esc(c)}" ${f.channel === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
                </select>
              </label>
              <label class="cw-field">
                <span>Từ ngày</span>
                <input type="date" id="cw-f-from" value="${esc(f.dateFrom)}" />
              </label>
              <label class="cw-field">
                <span>Đến ngày</span>
                <input type="date" id="cw-f-to" value="${esc(f.dateTo)}" />
              </label>
              <label class="cw-inline-chk">
                <input type="checkbox" id="cw-f-archived" ${f.includeArchived ? 'checked' : ''} />
                <span>Hiển thị cả nội dung đã lưu trữ</span>
              </label>
            </div>`
          : ''
      }

      <div class="cw-results-strip">
        <span>Hiển thị <strong>${pageItems.length}</strong> / <strong>${allMatching.length}</strong> nội dung</span>
        ${hasActiveFilter ? '<button type="button" class="cw-link-inline" id="cw-reset-filters">Xóa bộ lọc</button>' : ''}
        <div class="cw-export-strip">
          <button type="button" class="btn small" id="cw-exp-csv">${CW_ICONS.download} <span>CSV</span></button>
          <button type="button" class="btn small" id="cw-exp-md">${CW_ICONS.download} <span>Markdown</span></button>
          <button type="button" class="btn small" id="cw-exp-print">${CW_ICONS.print} <span>In</span></button>
        </div>
      </div>
    </div>

    ${
      !allMatching.length
        ? `<div class="panel cw-empty-box">
            <h3>${hasActiveFilter ? 'Không tìm thấy nội dung phù hợp' : 'Chưa có kịch bản hay nhật ký nào được lưu'}</h3>
            <p class="muted">${
              hasActiveFilter
                ? 'Hãy thử thay đổi từ khóa tìm kiếm hoặc bỏ bớt bộ lọc.'
                : 'Hãy nhập ý tưởng, nhật ký hoặc dán kịch bản vào ô phía trên rồi bấm Lưu bản nháp hoặc AI phân tích & lưu.'
            }</p>
          </div>`
        : `<div class="cw-groups-list">
            ${groups
              .map(
                (g) => `
              <div class="cw-date-group">
                <div class="cw-date-group-head">${esc(g.label)}</div>
                <div class="cw-items-stack">
                  ${g.list
                    .map(
                      (it) => `
                    <article class="cw-item-row ${it.isPinned ? 'pinned' : ''}" data-item-id="${esc(it.id)}">
                      <div class="cw-item-main" data-open-id="${esc(it.id)}" role="button" tabindex="0">
                        <div class="cw-item-topline">
                          ${it.isPinned ? `<span class="cw-pin-flag" title="Đã ghim">${CW_ICONS.pin}</span>` : ''}
                          <code class="cw-code-sm">${esc(it.code || it.id)}</code>
                          <h3>${esc(it.title)}</h3>
                          ${it.aiAnalysisStatus === 'failed' ? '<span class="cw-fail-badge">AI lỗi – bản gốc đã lưu</span>' : ''}
                        </div>
                        ${it.summary ? `<p class="cw-item-summary">${esc(it.summary)}</p>` : ''}
                        <div class="cw-item-meta">
                          ${it.seriesName ? `<span class="cw-series-chip">${esc(it.seriesName)}${it.episodeNumber != null ? ` · Tập ${esc(it.episodeNumber)}` : ''}</span>` : ''}
                          <span class="cw-type-pill">${esc(it.contentType || 'Nội dung')}</span>
                          <span>${esc(it.category || '')}</span>
                          <span>Tạo: ${esc(fmtVNDate(msToVNDateIso(it.createdAtMs)))}</span>
                          ${it.plannedPublishDate ? `<span>Dự kiến đăng: <strong>${esc(fmtVNDate(it.plannedPublishDate))}</strong></span>` : ''}
                          ${(it.brands || []).length ? `<span>${esc(it.brands.join(', '))}</span>` : ''}
                        </div>
                      </div>
                      <div class="cw-item-side">
                        <select class="cw-row-status ${cwStatusTone(it.status)}" data-quick-status="${esc(it.id)}" aria-label="Đổi trạng thái ${esc(it.title)}">
                          ${CONTENT_STATUSES.map((s) => `<option value="${esc(s)}" ${it.status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
                        </select>
                        <div class="cw-row-actions">
                          ${
                            it.aiAnalysisStatus === 'failed'
                              ? `<button type="button" class="btn small" data-retry-ai="${esc(it.id)}" title="Thử phân tích AI lại">${CW_ICONS.refresh}</button>`
                              : ''
                          }
                          <button type="button" class="btn small" data-toggle-pin="${esc(it.id)}" title="${it.isPinned ? 'Bỏ ghim' : 'Ghim'}">${CW_ICONS.pin}</button>
                          <button type="button" class="btn small" data-copy-item="${esc(it.id)}" title="Sao chép">${CW_ICONS.copy}</button>
                          <button type="button" class="btn small" data-soft-del="${esc(it.id)}" title="Xóa">${CW_ICONS.trash}</button>
                        </div>
                      </div>
                    </article>`
                    )
                    .join('')}
                </div>
              </div>`
              )
              .join('')}
          </div>
          ${
            totalPages > 1
              ? `<div class="cw-pagination">
                  <button type="button" class="btn small" id="cw-page-prev" ${f.page <= 1 ? 'disabled' : ''}>← Trước</button>
                  <span>Trang ${f.page} / ${totalPages}</span>
                  <button type="button" class="btn small" id="cw-page-next" ${f.page >= totalPages ? 'disabled' : ''}>Sau →</button>
                </div>`
              : ''
          }`
    }`;

  // Bind search & filter controls
  tabEl.querySelector('#cw-search-input')?.addEventListener('input', (e) => {
    cwState.filters.q = e.target.value;
    cwState.filters.page = 1;
    actions.onActivity();
    const selStart = e.target.selectionStart;
    renderListTab(tabEl, taxonomy, actions);
    const nextInput = tabEl.querySelector('#cw-search-input');
    if (nextInput) {
      nextInput.focus();
      if (typeof selStart === 'number') nextInput.setSelectionRange(selStart, selStart);
    }
  });
  tabEl.querySelector('#cw-toggle-filters')?.addEventListener('click', () => {
    cwState.filters.showFilters = !cwState.filters.showFilters;
    actions.rerender();
  });
  tabEl.querySelectorAll('[data-groupby]').forEach((btn) => {
    btn.addEventListener('click', () => {
      cwState.filters.groupBy = btn.dataset.groupby;
      actions.rerender();
    });
  });
  tabEl.querySelector('#cw-sort-select')?.addEventListener('change', (e) => {
    cwState.filters.sortBy = e.target.value;
    actions.rerender();
  });

  const bindFilter = (id, key) => {
    tabEl.querySelector(id)?.addEventListener('change', (e) => {
      cwState.filters[key] = e.target.value;
      cwState.filters.page = 1;
      actions.rerender();
    });
  };
  bindFilter('#cw-f-type', 'contentType');
  bindFilter('#cw-f-status', 'status');
  bindFilter('#cw-f-series', 'series');
  bindFilter('#cw-f-cat', 'category');
  bindFilter('#cw-f-brand', 'brand');
  bindFilter('#cw-f-channel', 'channel');
  bindFilter('#cw-f-from', 'dateFrom');
  bindFilter('#cw-f-to', 'dateTo');
  tabEl.querySelector('#cw-f-archived')?.addEventListener('change', (e) => {
    cwState.filters.includeArchived = e.target.checked;
    cwState.filters.page = 1;
    actions.rerender();
  });

  tabEl.querySelector('#cw-reset-filters')?.addEventListener('click', () => {
    const keepShow = cwState.filters.showFilters;
    cwState.filters.q = '';
    cwState.filters.contentType = 'all';
    cwState.filters.status = 'all';
    cwState.filters.series = 'all';
    cwState.filters.category = 'all';
    cwState.filters.brand = 'all';
    cwState.filters.channel = 'all';
    cwState.filters.dateFrom = '';
    cwState.filters.dateTo = '';
    cwState.filters.deadlinePreset = 'all';
    cwState.filters.includeArchived = false;
    cwState.filters.page = 1;
    cwState.filters.showFilters = keepShow;
    actions.rerender();
  });

  tabEl.querySelector('#cw-exp-csv')?.addEventListener('click', () => downloadItemsCsv(allMatching));
  tabEl.querySelector('#cw-exp-md')?.addEventListener('click', () => downloadItemsListMarkdown(allMatching));
  tabEl.querySelector('#cw-exp-print')?.addEventListener('click', () => printContentItems(allMatching));

  tabEl.querySelector('#cw-page-prev')?.addEventListener('click', () => {
    if (f.page > 1) {
      f.page -= 1;
      actions.rerender();
    }
  });
  tabEl.querySelector('#cw-page-next')?.addEventListener('click', () => {
    if (f.page < totalPages) {
      f.page += 1;
      actions.rerender();
    }
  });

  // Row interaction handlers
  tabEl.querySelectorAll('[data-open-id]').forEach((el) => {
    el.addEventListener('click', () => actions.openDetail(el.dataset.openId));
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        actions.openDetail(el.dataset.openId);
      }
    });
  });

  tabEl.querySelectorAll('[data-quick-status]').forEach((sel) => {
    sel.addEventListener('change', async (e) => {
      const id = sel.dataset.quickStatus;
      const newStatus = e.target.value;
      const prev = cwState.items.find((x) => x.id === id)?.status;
      try {
        await fb.contentWorkspace.updateItem(id, {
          status: newStatus,
          isArchived: newStatus === 'Lưu trữ',
        });
        toast(`Đã chuyển trạng thái sang "${newStatus}".`);
      } catch (err) {
        if (prev) sel.value = prev;
        toast(err?.message || 'Không thể cập nhật trạng thái.');
      }
    });
  });

  tabEl.querySelectorAll('[data-toggle-pin]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const item = cwState.items.find((x) => x.id === btn.dataset.togglePin);
      if (!item) return;
      try {
        await fb.contentWorkspace.updateItem(item.id, { isPinned: !item.isPinned });
      } catch (err) {
        toast(err?.message || 'Không thể ghim nội dung.');
      }
    });
  });

  tabEl.querySelectorAll('[data-copy-item]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = cwState.items.find((x) => x.id === btn.dataset.copyItem);
      if (item) copyWithFeedback(buildFullCopyText(item));
    });
  });

  tabEl.querySelectorAll('[data-retry-ai]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const item = cwState.items.find((x) => x.id === btn.dataset.retryAi);
      if (item) await runAnalyzeFlow(item.originalContent || item.content, {}, actions, item.id);
    });
  });

  tabEl.querySelectorAll('[data-soft-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = cwState.items.find((x) => x.id === btn.dataset.softDel);
      if (!item) return;
      openDeleteConfirmModal(item.title, async () => {
        await fb.contentWorkspace.updateItem(item.id, { isDeleted: true });
        toast('Đã chuyển vào Thùng rác.');
      });
    });
  });
}

function renderCalendarTab(tabEl, actions) {
  const active = cwState.items.filter((i) => !i.isDeleted && !i.isArchived);
  const scheduled = new Map();
  const unscheduled = [];
  for (const it of active) {
    if (it.plannedPublishDate) {
      if (!scheduled.has(it.plannedPublishDate)) scheduled.set(it.plannedPublishDate, []);
      scheduled.get(it.plannedPublishDate).push(it);
    } else {
      unscheduled.push(it);
    }
  }

  const todayIso = getVNDateIso();
  const anchor = cwState.calAnchorIso || todayIso;
  const [ay, am, ad] = anchor.split('-').map(Number);

  let daysGrid = [];
  let headerLabel = '';
  if (cwState.calMode === 'week') {
    const dt = new Date(Date.UTC(ay, am - 1, ad));
    const dayOfWeek = (dt.getUTCDay() + 6) % 7; // Mon=0..Sun=6
    const monIso = shiftIsoDate(anchor, -dayOfWeek);
    for (let i = 0; i < 7; i++) {
      const iso = shiftIsoDate(monIso, i);
      daysGrid.push({ iso, inMonth: true });
    }
    headerLabel = `Tuần ${fmtVNDate(daysGrid[0].iso)} – ${fmtVNDate(daysGrid[6].iso)}`;
  } else {
    const firstIso = `${String(ay).padStart(4, '0')}-${String(am).padStart(2, '0')}-01`;
    const firstDt = new Date(Date.UTC(ay, am - 1, 1));
    const startOffset = (firstDt.getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(ay, am, 0)).getUTCDate();
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;
    for (let i = 0; i < totalCells; i++) {
      const iso = shiftIsoDate(firstIso, i - startOffset);
      const cellMonth = Number(iso.slice(5, 7));
      daysGrid.push({ iso, inMonth: cellMonth === am });
    }
    headerLabel = `Tháng ${String(am).padStart(2, '0')}/${ay}`;
  }

  const selectedDay = cwState.selectedDayIso || todayIso;
  const selectedDayItems = scheduled.get(selectedDay) || [];

  tabEl.innerHTML = `
    <div class="cw-calendar-layout">
      <div class="cw-calendar-main panel">
        <div class="cw-cal-toolbar">
          <div class="cw-cal-nav">
            <button type="button" class="btn small" id="cw-cal-prev" aria-label="Kỳ trước">${CW_ICONS.chevronLeft}</button>
            <button type="button" class="btn small" id="cw-cal-today">Hôm nay</button>
            <button type="button" class="btn small" id="cw-cal-next" aria-label="Kỳ sau">${CW_ICONS.chevronRight}</button>
            <h3>${esc(headerLabel)}</h3>
          </div>
          <div class="cw-group-switch">
            <button type="button" class="cw-seg-btn ${cwState.calMode === 'month' ? 'active' : ''}" data-cal-mode="month">Tháng</button>
            <button type="button" class="cw-seg-btn ${cwState.calMode === 'week' ? 'active' : ''}" data-cal-mode="week">Tuần</button>
          </div>
        </div>

        <div class="cw-cal-weekdays">
          <span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span>CN</span>
        </div>
        <div class="cw-cal-grid ${cwState.calMode === 'week' ? 'week' : ''}">
          ${daysGrid
            .map((cell) => {
              const dayItems = scheduled.get(cell.iso) || [];
              const isToday = cell.iso === todayIso;
              const isSelected = cell.iso === selectedDay;
              return `
                <div class="cw-cal-cell ${cell.inMonth ? '' : 'out'} ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}" data-cal-day="${esc(
                cell.iso
              )}">
                  <div class="cw-cal-daynum">
                    <span>${Number(cell.iso.slice(8, 10))}</span>
                    ${dayItems.length ? `<small>${dayItems.length}</small>` : ''}
                  </div>
                  <div class="cw-cal-events">
                    ${dayItems
                      .slice(0, cwState.calMode === 'week' ? 8 : 3)
                      .map(
                        (it) =>
                          `<button type="button" class="cw-cal-chip ${cwStatusTone(it.status)}" data-open-id="${esc(it.id)}" title="${esc(
                            it.title
                          )}">${esc(it.title)}</button>`
                      )
                      .join('')}
                    ${
                      cwState.calMode === 'month' && dayItems.length > 3
                        ? `<span class="cw-cal-more">+${dayItems.length - 3} mục</span>`
                        : ''
                    }
                  </div>
                </div>`;
            })
            .join('')}
        </div>
      </div>

      <aside class="cw-calendar-side">
        <div class="panel cw-cal-sidecard">
          <div class="cw-cal-sidehead">
            <div>
              <small class="eyebrow">NGÀY ĐANG CHỌN</small>
              <h3>${esc(fmtVNDate(selectedDay))}</h3>
            </div>
            <button type="button" class="btn small primary" id="cw-cal-create-day">${CW_ICONS.plus} <span>Tạo tại ngày này</span></button>
          </div>
          ${
            selectedDayItems.length
              ? `<div class="cw-cal-daylist">
                  ${selectedDayItems
                    .map(
                      (it) => `
                    <div class="cw-cal-dayitem">
                      <div class="cw-cal-dayitem-top">
                        <button type="button" class="cw-link-title" data-open-id="${esc(it.id)}">${esc(it.title)}</button>
                        <span class="cw-status-badge ${cwStatusTone(it.status)}">${esc(it.status)}</span>
                      </div>
                      <div class="cw-cal-reschedule">
                        <label>Đổi ngày đăng: <input type="date" value="${esc(it.plannedPublishDate || '')}" data-resched-id="${esc(it.id)}" /></label>
                      </div>
                    </div>`
                    )
                    .join('')}
                </div>`
              : '<p class="muted">Chưa có kịch bản nào dự kiến đăng vào ngày này.</p>'
          }
        </div>

        <div class="panel cw-cal-sidecard">
          <div class="cw-cal-sidehead">
            <div>
              <small class="eyebrow">CHƯA XẾP LỊCH</small>
              <h3>Chưa có ngày đăng (${unscheduled.length})</h3>
            </div>
          </div>
          ${
            unscheduled.length
              ? `<div class="cw-cal-daylist">
                  ${unscheduled
                    .slice(0, 15)
                    .map(
                      (it) => `
                    <div class="cw-cal-dayitem">
                      <div class="cw-cal-dayitem-top">
                        <button type="button" class="cw-link-title" data-open-id="${esc(it.id)}">${esc(it.title)}</button>
                        <button type="button" class="btn small" data-assign-day="${esc(it.id)}" title="Gán vào ngày ${esc(fmtVNDate(selectedDay))}">→ ${esc(
                          fmtVNDate(selectedDay)
                        )}</button>
                      </div>
                    </div>`
                    )
                    .join('')}
                </div>`
              : '<p class="muted">Tất cả nội dung đang hoạt động đều đã được xếp lịch.</p>'
          }
        </div>
      </aside>
    </div>`;

  tabEl.querySelectorAll('[data-cal-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      cwState.calMode = btn.dataset.calMode;
      actions.rerender();
    });
  });

  tabEl.querySelector('#cw-cal-today')?.addEventListener('click', () => {
    cwState.calAnchorIso = todayIso;
    cwState.selectedDayIso = todayIso;
    actions.rerender();
  });
  tabEl.querySelector('#cw-cal-prev')?.addEventListener('click', () => {
    if (cwState.calMode === 'week') {
      cwState.calAnchorIso = shiftIsoDate(anchor, -7);
    } else {
      const prevMonth = am === 1 ? `${ay - 1}-12-01` : `${ay}-${String(am - 1).padStart(2, '0')}-01`;
      cwState.calAnchorIso = prevMonth;
    }
    actions.rerender();
  });
  tabEl.querySelector('#cw-cal-next')?.addEventListener('click', () => {
    if (cwState.calMode === 'week') {
      cwState.calAnchorIso = shiftIsoDate(anchor, 7);
    } else {
      const nextMonth = am === 12 ? `${ay + 1}-01-01` : `${ay}-${String(am + 1).padStart(2, '0')}-01`;
      cwState.calAnchorIso = nextMonth;
    }
    actions.rerender();
  });

  tabEl.querySelectorAll('[data-cal-day]').forEach((cell) => {
    cell.addEventListener('click', (e) => {
      if (e.target.closest('[data-open-id]')) return;
      cwState.selectedDayIso = cell.dataset.calDay;
      actions.rerender();
    });
  });

  tabEl.querySelectorAll('[data-open-id]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      actions.openDetail(el.dataset.openId);
    });
  });

  tabEl.querySelectorAll('[data-resched-id]').forEach((inp) => {
    inp.addEventListener('change', async (e) => {
      const id = inp.dataset.reschedId;
      const newDate = e.target.value || null;
      try {
        await fb.contentWorkspace.updateItem(id, { plannedPublishDate: newDate });
        toast(newDate ? `Đã đổi ngày dự kiến đăng sang ${fmtVNDate(newDate)}.` : 'Đã bỏ ngày dự kiến đăng.');
      } catch (err) {
        toast(err?.message || 'Không thể đổi ngày dự kiến đăng.');
      }
    });
  });

  tabEl.querySelectorAll('[data-assign-day]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.assignDay;
      try {
        await fb.contentWorkspace.updateItem(id, { plannedPublishDate: selectedDay });
        toast(`Đã xếp lịch vào ${fmtVNDate(selectedDay)}.`);
      } catch (err) {
        toast(err?.message || 'Không thể xếp lịch.');
      }
    });
  });

  tabEl.querySelector('#cw-cal-create-day')?.addEventListener('click', async () => {
    if (!fb?.contentWorkspace) return;
    try {
      const id = await fb.contentWorkspace.createItem({
        title: `Kịch bản ngày ${fmtVNDate(selectedDay)}`,
        originalContent: '',
        content: '',
        contentType: 'Kịch bản video ngắn',
        plannedPublishDate: selectedDay,
        status: 'Bản nháp',
      });
      toast(`Đã tạo nội dung mới cho ngày ${fmtVNDate(selectedDay)}.`);
      actions.openDetail(id);
    } catch (err) {
      toast(err?.message || 'Không thể tạo nội dung.');
    }
  });
}

function renderKanbanTab(tabEl, actions) {
  const active = filterAndSortItems(cwState.items, { ...cwState.filters, status: 'all' });

  tabEl.innerHTML = `
    <div class="cw-kanban-hint muted">
      Kéo thả thẻ giữa các cột trên máy tính hoặc dùng menu trạng thái trên từng thẻ. Thay đổi được đồng bộ trực tiếp lên Firebase.
    </div>
    <div class="cw-kanban-board">
      ${KANBAN_COLUMNS.map((col) => {
        const colItems = active.filter((it) => col.statuses.includes(it.status));
        return `
          <div class="cw-kanban-col" data-kanban-col="${esc(col.id)}">
            <div class="cw-kanban-col-head">
              <strong>${esc(col.label)}</strong>
              <span>${colItems.length}</span>
            </div>
            <div class="cw-kanban-cards">
              ${
                colItems.length
                  ? colItems
                      .map(
                        (it) => `
                      <div class="cw-kanban-card" draggable="true" data-kanban-id="${esc(it.id)}">
                        <div class="cw-kanban-card-top">
                          <code>${esc(it.code || it.id)}</code>
                          ${it.status === 'Bản nháp' ? '<span class="cw-type-pill">Bản nháp</span>' : ''}
                        </div>
                        <button type="button" class="cw-link-title" data-open-id="${esc(it.id)}">${esc(it.title)}</button>
                        <div class="cw-kanban-meta">
                          ${it.seriesName ? `<span>${esc(it.seriesName)}${it.episodeNumber != null ? ` · T${esc(it.episodeNumber)}` : ''}</span>` : ''}
                          ${it.plannedPublishDate ? `<span>Đăng: ${esc(fmtVNDate(it.plannedPublishDate))}</span>` : ''}
                        </div>
                        <select class="cw-kanban-move" data-kanban-move="${esc(it.id)}" aria-label="Chuyển cột cho ${esc(it.title)}">
                          ${CONTENT_STATUSES.map((s) => `<option value="${esc(s)}" ${it.status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
                        </select>
                      </div>`
                      )
                      .join('')
                  : '<div class="cw-kanban-empty">Trống</div>'
              }
            </div>
          </div>`;
      }).join('')}
    </div>`;

  async function moveCardStatus(itemId, nextStatus, selectEl = null) {
    const item = cwState.items.find((x) => x.id === itemId);
    if (!item || item.status === nextStatus) return;
    const prevStatus = item.status;
    item.status = nextStatus; // Optimistic update
    actions.rerender();
    try {
      await fb.contentWorkspace.updateItem(itemId, {
        status: nextStatus,
        isArchived: nextStatus === 'Lưu trữ',
      });
    } catch (err) {
      item.status = prevStatus; // Rollback on failure
      if (selectEl) selectEl.value = prevStatus;
      actions.rerender();
      toast(err?.message || 'Cập nhật trạng thái thất bại, đã khôi phục trạng thái trước đó.');
    }
  }

  tabEl.querySelectorAll('[data-open-id]').forEach((btn) => {
    btn.addEventListener('click', () => actions.openDetail(btn.dataset.openId));
  });

  tabEl.querySelectorAll('[data-kanban-move]').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      moveCardStatus(sel.dataset.kanbanMove, e.target.value, sel);
    });
  });

  // Desktop drag-and-drop
  tabEl.querySelectorAll('[data-kanban-id]').forEach((card) => {
    card.addEventListener('dragstart', () => {
      draggingItemId = card.dataset.kanbanId;
      card.classList.add('dragging');
    });
    card.addEventListener('dragend', () => {
      draggingItemId = null;
      card.classList.remove('dragging');
      tabEl.querySelectorAll('.cw-kanban-col').forEach((c) => c.classList.remove('drag-over'));
    });
  });

  tabEl.querySelectorAll('[data-kanban-col]').forEach((colEl) => {
    colEl.addEventListener('dragover', (e) => {
      if (!draggingItemId) return;
      e.preventDefault();
      colEl.classList.add('drag-over');
    });
    colEl.addEventListener('dragleave', () => {
      colEl.classList.remove('drag-over');
    });
    colEl.addEventListener('drop', (e) => {
      e.preventDefault();
      colEl.classList.remove('drag-over');
      if (draggingItemId) {
        const targetStatus = colEl.dataset.kanbanCol;
        const id = draggingItemId;
        draggingItemId = null;
        moveCardStatus(id, targetStatus);
      }
    });
  });
}

function renderSeriesTab(tabEl, actions) {
  const activeItems = cwState.items.filter((i) => !i.isDeleted);
  const seriesMap = new Map();

  for (const s of cwState.series || []) {
    seriesMap.set(s.name, {
      doc: s,
      name: s.name,
      description: s.description || '',
      isArchived: s.isArchived,
      items: [],
    });
  }

  for (const it of activeItems) {
    const key = it.seriesName || '__unassigned__';
    if (!seriesMap.has(key)) {
      seriesMap.set(key, {
        doc: null,
        name: key === '__unassigned__' ? 'Chưa gắn Series' : key,
        description: key === '__unassigned__' ? 'Các nội dung độc lập hoặc chưa phân loại Series.' : '',
        isArchived: false,
        items: [],
      });
    }
    seriesMap.get(key).items.push(it);
  }

  const allSeries = [...seriesMap.values()].filter((s) => !s.isArchived || s.items.length > 0);

  if (cwState.selectedSeriesKey) {
    const picked = seriesMap.get(cwState.selectedSeriesKey);
    const episodes = (picked?.items || []).slice().sort((a, b) => {
      if (a.episodeNumber != null && b.episodeNumber != null) return a.episodeNumber - b.episodeNumber;
      if (a.episodeNumber != null) return -1;
      if (b.episodeNumber != null) return 1;
      return (a.createdAtMs || 0) - (b.createdAtMs || 0);
    });

    tabEl.innerHTML = `
      <div class="panel cw-series-detail">
        <div class="cw-series-detail-head">
          <div>
            <button type="button" class="btn small" id="cw-series-back">← Tất cả Series</button>
            <h2>${esc(picked?.name || cwState.selectedSeriesKey)}</h2>
            ${picked?.description ? `<p class="muted">${esc(picked.description)}</p>` : ''}
          </div>
          <div class="cw-export-strip">
            <button type="button" class="btn small" id="cw-ser-exp-md">${CW_ICONS.download} <span>Xuất Markdown</span></button>
            <button type="button" class="btn small" id="cw-ser-exp-csv">${CW_ICONS.download} <span>Xuất CSV</span></button>
            ${
              picked?.doc
                ? `<button type="button" class="btn small" id="cw-ser-rename">Đổi tên Series</button>
                   <button type="button" class="btn small" id="cw-ser-archive">${picked.doc.isArchived ? 'Bỏ lưu trữ' : 'Lưu trữ Series'}</button>`
                : ''
            }
          </div>
        </div>
        <div id="cw-ser-rename-box" class="cw-ser-rename-box" hidden>
          <input type="text" id="cw-ser-rename-inp" value="${esc(picked?.name || '')}" />
          <input type="text" id="cw-ser-desc-inp" value="${esc(picked?.description || '')}" placeholder="Mô tả series..." />
          <button type="button" class="btn small primary" id="cw-ser-rename-save">Lưu thay đổi</button>
        </div>
        ${
          episodes.length
            ? `<div class="cw-items-stack">
                ${episodes
                  .map(
                    (it) => `
                  <article class="cw-item-row">
                    <div class="cw-item-main" data-open-id="${esc(it.id)}" role="button" tabindex="0">
                      <div class="cw-item-topline">
                        <span class="cw-ep-pill">${it.episodeNumber != null ? `Tập ${esc(it.episodeNumber)}` : 'Chưa đánh số tập'}</span>
                        <h3>${esc(it.title)}</h3>
                      </div>
                      ${it.summary ? `<p class="cw-item-summary">${esc(it.summary)}</p>` : ''}
                      <div class="cw-item-meta">
                        <span>${esc(it.contentType)}</span>
                        <span>Tạo: ${esc(fmtVNDate(msToVNDateIso(it.createdAtMs)))}</span>
                        ${it.estimatedDuration ? `<span>${esc(formatDurationSec(it.estimatedDuration))}</span>` : ''}
                      </div>
                    </div>
                    <div class="cw-item-side">
                      <span class="cw-status-badge ${cwStatusTone(it.status)}">${esc(it.status)}</span>
                    </div>
                  </article>`
                  )
                  .join('')}
              </div>`
            : '<p class="muted">Chưa có tập nội dung nào trong series này.</p>'
        }
      </div>`;

    tabEl.querySelector('#cw-series-back')?.addEventListener('click', () => {
      cwState.selectedSeriesKey = null;
      actions.rerender();
    });
    tabEl.querySelector('#cw-ser-exp-md')?.addEventListener('click', () =>
      downloadItemsListMarkdown(episodes, `Series: ${picked?.name || ''}`)
    );
    tabEl.querySelector('#cw-ser-exp-csv')?.addEventListener('click', () => downloadItemsCsv(episodes));
    tabEl.querySelectorAll('[data-open-id]').forEach((el) => {
      el.addEventListener('click', () => actions.openDetail(el.dataset.openId));
    });
    tabEl.querySelector('#cw-ser-rename')?.addEventListener('click', () => {
      const box = tabEl.querySelector('#cw-ser-rename-box');
      if (box) box.hidden = !box.hidden;
    });
    tabEl.querySelector('#cw-ser-rename-save')?.addEventListener('click', async () => {
      if (!picked?.doc) return;
      const nextName = String(tabEl.querySelector('#cw-ser-rename-inp')?.value || '').trim();
      const nextDesc = String(tabEl.querySelector('#cw-ser-desc-inp')?.value || '').trim();
      if (!nextName) return;
      const linkedIds = episodes.map((e) => e.id);
      try {
        await fb.contentWorkspace.updateSeries(picked.doc.id, { name: nextName, description: nextDesc }, linkedIds);
        cwState.selectedSeriesKey = nextName;
        toast('Đã cập nhật tên series và giữ nguyên liên kết các tập.');
      } catch (err) {
        toast(err?.message || 'Không thể cập nhật series.');
      }
    });
    tabEl.querySelector('#cw-ser-archive')?.addEventListener('click', async () => {
      if (!picked?.doc) return;
      try {
        await fb.contentWorkspace.updateSeries(picked.doc.id, { isArchived: !picked.doc.isArchived }, []);
        toast(picked.doc.isArchived ? 'Đã bỏ lưu trữ series.' : 'Đã lưu trữ series.');
      } catch (err) {
        toast(err?.message || 'Không thể cập nhật series.');
      }
    });
    return;
  }

  tabEl.innerHTML = `
    <div class="panel cw-series-create-bar">
      <div class="cw-series-create-inputs">
        <input type="text" id="cw-create-ser-name" placeholder="Tên series mới (VD: Một ngày khác)..." />
        <input type="text" id="cw-create-ser-desc" placeholder="Mô tả ngắn về series (không bắt buộc)..." />
        <button type="button" class="btn primary" id="cw-create-ser-btn">${CW_ICONS.plus} <span>Tạo Series mới</span></button>
      </div>
    </div>
    ${
      allSeries.length
        ? `<div class="cw-series-grid">
            ${allSeries
              .map((s) => {
                const total = s.items.length;
                const published = s.items.filter((i) => i.status === 'Đã đăng').length;
                const latestMs = s.items.reduce((mx, i) => Math.max(mx, i.updatedAtMs || i.createdAtMs || 0), 0);
                const pct = total ? Math.round((published / total) * 100) : 0;
                const key = s.name === 'Chưa gắn Series' ? '__unassigned__' : s.name;
                return `
                  <button type="button" class="cw-series-card" data-open-series="${esc(key)}">
                    <div class="cw-series-card-head">
                      <h3>${esc(s.name)}</h3>
                      <span class="cw-type-pill">${total} tập</span>
                    </div>
                    <p class="cw-series-desc">${esc(s.description || 'Chuỗi nội dung & kịch bản theo chủ đề.')}</p>
                    <div class="cw-progress-bar"><span style="width:${pct}%"></span></div>
                    <div class="cw-series-foot">
                      <span>Đã đăng: <strong>${published}/${total}</strong> (${pct}%)</span>
                      <span>Cập nhật: ${latestMs ? esc(fmtVNDate(msToVNDateIso(latestMs))) : '—'}</span>
                    </div>
                  </button>`;
              })
              .join('')}
          </div>`
        : '<div class="panel"><p class="muted">Chưa có series nào có nội dung. Hãy tạo series mới hoặc gán series cho kịch bản.</p></div>'
    }`;

  tabEl.querySelector('#cw-create-ser-btn')?.addEventListener('click', async () => {
    const name = String(tabEl.querySelector('#cw-create-ser-name')?.value || '').trim();
    const description = String(tabEl.querySelector('#cw-create-ser-desc')?.value || '').trim();
    if (!name) {
      toast('Vui lòng nhập tên Series.');
      return;
    }
    try {
      await fb.contentWorkspace.createSeries({ name, description });
      toast(`Đã tạo series "${name}".`);
    } catch (err) {
      toast(err?.message || 'Không thể tạo series.');
    }
  });

  tabEl.querySelectorAll('[data-open-series]').forEach((card) => {
    card.addEventListener('click', () => {
      cwState.selectedSeriesKey = card.dataset.openSeries;
      actions.rerender();
    });
  });
}

function renderIdeasTab(tabEl, actions) {
  const ideas = filterAndSortItems(cwState.items, cwState.filters, { ideasOnly: true, pinnedFirst: true });

  tabEl.innerHTML = `
    <div class="panel cw-ideas-quickbox">
      <h3>Ghi nhanh ý tưởng mới (lưu ngay không cần AI)</h3>
      <div class="cw-ideas-input-row">
        <input type="text" id="cw-quick-idea-inp" placeholder="VD: Hôm nay trời mưa, quay đường vào Farm / Quay cảnh mang laptop lên vùng nuôi..." />
        <button type="button" class="btn primary" id="cw-quick-idea-save">${CW_ICONS.plus} <span>Lưu ý tưởng</span></button>
      </div>
    </div>

    <div class="cw-toolbar-card">
      <div class="cw-search-row">
        <div class="cw-search-box">
          <input type="search" id="cw-ideas-search" value="${esc(cwState.filters.q)}" placeholder="Tìm trong kho ý tưởng..." />
        </div>
      </div>
    </div>

    ${
      ideas.length
        ? `<div class="cw-ideas-grid">
            ${ideas
              .map(
                (it) => `
              <article class="cw-idea-card ${it.isPinned ? 'pinned' : ''}">
                <div class="cw-idea-top">
                  <code>${esc(it.code || it.id)}</code>
                  <span>${esc(fmtVNDateTime(it.createdAtMs))}</span>
                </div>
                <h4 class="cw-link-title" data-open-id="${esc(it.id)}">${esc(it.title)}</h4>
                ${it.content && it.content !== it.title ? `<p class="cw-idea-body">${esc(it.content)}</p>` : ''}
                <div class="cw-idea-actions">
                  <button type="button" class="btn small" data-pin-idea="${esc(it.id)}">${CW_ICONS.pin} <span>${it.isPinned ? 'Bỏ ghim' : 'Ghim'}</span></button>
                  <button type="button" class="btn small primary" data-convert-ai="${esc(it.id)}">${CW_ICONS.sparkles} <span>Chuyển thành kịch bản bằng AI</span></button>
                  <button type="button" class="btn small" data-open-id="${esc(it.id)}">Sửa</button>
                  <button type="button" class="btn small" data-arch-idea="${esc(it.id)}">Lưu trữ</button>
                </div>
              </article>`
              )
              .join('')}
          </div>`
        : '<div class="panel"><p class="muted">Kho ý tưởng đang trống. Hãy ghi lại bất kỳ khoảnh khắc hoặc câu chuyện nào phía trên.</p></div>'
    }`;

  const saveQuickIdea = async () => {
    const inp = tabEl.querySelector('#cw-quick-idea-inp');
    const text = String(inp?.value || '').trim();
    if (!text) return;
    try {
      await fb.contentWorkspace.createItem({
        title: text.slice(0, 140),
        originalContent: text,
        content: text,
        contentType: 'Ý tưởng',
        category: 'Hành trình cá nhân',
        status: 'Ý tưởng',
        aiAnalyzed: false,
        aiAnalysisStatus: 'none',
      });
      inp.value = '';
      toast('Đã lưu ý tưởng nhanh.');
    } catch (err) {
      toast(err?.message || 'Không thể lưu ý tưởng.');
    }
  };

  tabEl.querySelector('#cw-quick-idea-save')?.addEventListener('click', saveQuickIdea);
  tabEl.querySelector('#cw-quick-idea-inp')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveQuickIdea();
    }
  });

  tabEl.querySelector('#cw-ideas-search')?.addEventListener('input', (e) => {
    cwState.filters.q = e.target.value;
    const pos = e.target.selectionStart;
    renderIdeasTab(tabEl, actions);
    const next = tabEl.querySelector('#cw-ideas-search');
    if (next) {
      next.focus();
      if (typeof pos === 'number') next.setSelectionRange(pos, pos);
    }
  });

  tabEl.querySelectorAll('[data-open-id]').forEach((el) => {
    el.addEventListener('click', () => actions.openDetail(el.dataset.openId));
  });

  tabEl.querySelectorAll('[data-pin-idea]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const it = cwState.items.find((x) => x.id === btn.dataset.pinIdea);
      if (it) await fb.contentWorkspace.updateItem(it.id, { isPinned: !it.isPinned });
    });
  });

  tabEl.querySelectorAll('[data-arch-idea]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await fb.contentWorkspace.updateItem(btn.dataset.archIdea, { isArchived: true, status: 'Lưu trữ' });
      toast('Đã chuyển ý tưởng vào Lưu trữ.');
    });
  });

  tabEl.querySelectorAll('[data-convert-ai]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idea = cwState.items.find((x) => x.id === btn.dataset.convertAi);
      if (!idea) return;
      const sourceText = idea.originalContent || idea.content || idea.title;
      await runAnalyzeFlow(sourceText, {}, actions, null, idea.id);
    });
  });
}

function renderTrashTab(tabEl, actions) {
  const deletedItems = filterAndSortItems(cwState.items, { ...cwState.filters, status: 'all', contentType: 'all', series: 'all', category: 'all', brand: 'all', channel: 'all', deadlinePreset: 'all' }, { trashOnly: true });

  tabEl.innerHTML = `
    <div class="panel">
      <div class="cw-orig-head">
        <div>
          <h3>Thùng rác (${deletedItems.length})</h3>
          <p class="muted">Các kịch bản đã xóa mềm có thể khôi phục nguyên vẹn hoặc xóa vĩnh viễn.</p>
        </div>
      </div>
      ${
        deletedItems.length
          ? `<div class="cw-items-stack">
              ${deletedItems
                .map(
                  (it) => `
                <article class="cw-item-row">
                  <div class="cw-item-main">
                    <div class="cw-item-topline">
                      <code class="cw-code-sm">${esc(it.code || it.id)}</code>
                      <h3>${esc(it.title)}</h3>
                    </div>
                    <div class="cw-item-meta">
                      <span>${esc(it.contentType)}</span>
                      <span>Xóa lúc: ${esc(fmtVNDateTime(it.deletedAtMs || it.updatedAtMs))}</span>
                    </div>
                  </div>
                  <div class="cw-row-actions">
                    <button type="button" class="btn small primary" data-restore-id="${esc(it.id)}">Khôi phục</button>
                    <button type="button" class="btn small cw-btn-danger" data-perm-del="${esc(it.id)}">Xóa vĩnh viễn</button>
                  </div>
                </article>`
                )
                .join('')}
            </div>`
          : '<p class="muted">Thùng rác đang trống.</p>'
      }
    </div>`;

  tabEl.querySelectorAll('[data-restore-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await fb.contentWorkspace.updateItem(btn.dataset.restoreId, { isDeleted: false });
      toast('Đã khôi phục nội dung.');
    });
  });

  tabEl.querySelectorAll('[data-perm-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const it = cwState.items.find((x) => x.id === btn.dataset.permDel);
      if (!it) return;
      openDeleteConfirmModal(
        it.title,
        async () => {
          await fb.contentWorkspace.deleteItemPermanently(it.id);
          toast('Đã xóa vĩnh viễn khỏi Firebase.');
        },
        true
      );
    });
  });
}
