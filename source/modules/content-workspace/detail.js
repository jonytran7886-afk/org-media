'use strict';

import { esc, fmtTime, toast } from '../../shared/utils.js';
import { fb } from '../../shared/data-service.js';
import {
  AI_TOOL_ITEMS,
  CONTENT_STATUSES,
  CW_ICONS,
  cwStatusTone,
  fmtVNDateTime,
  safeExternalUrl,
} from './constants.js';
import {
  buildCaptionText,
  buildFullCopyText,
  buildScenesText,
  buildVoiceOverText,
  copyWithFeedback,
  downloadItemMarkdown,
  downloadItemTxt,
  printContentItems,
} from './export.js';
import { runContentToolWithServerAI } from './api.js';
import { cwState, getAllTaxonomy } from './state.js';

let autosaveTimer = null;
let detailWorkingCopy = null;
let versionsCache = { itemId: null, list: [], loading: false };
let activePreviewModal = null;
let deleteConfirmModal = null;

export function clearDetailTimers() {
  if (autosaveTimer) {
    clearTimeout(autosaveTimer);
    autosaveTimer = null;
  }
}

export function resetDetailState() {
  clearDetailTimers();
  detailWorkingCopy = null;
  versionsCache = { itemId: null, list: [], loading: false };
  activePreviewModal?.remove();
  activePreviewModal = null;
  deleteConfirmModal?.remove();
  deleteConfirmModal = null;
}

function cloneItem(item) {
  return {
    ...item,
    brands: [...(item.brands || [])],
    channels: [...(item.channels || [])],
    tags: [...(item.tags || [])],
    complianceNotes: [...(item.complianceNotes || [])],
    publishedLinks: [...(item.publishedLinks || [])],
    scenes: (item.scenes || []).map((sc, i) => ({
      id: sc.id || `sc-${i + 1}`,
      order: sc.order || i + 1,
      title: sc.title || `Cảnh ${i + 1}`,
      description: sc.description || '',
      cameraAngle: sc.cameraAngle || '',
      duration: sc.duration ?? null,
      notes: sc.notes || '',
      completed: Boolean(sc.completed),
    })),
  };
}

function getSaveStatusHtml() {
  if (cwState.saveState === 'saving') {
    return '<span class="cw-save-pill saving">Đang lưu lên Firebase…</span>';
  }
  if (cwState.saveState === 'error') {
    return '<span class="cw-save-pill error">Lưu thất bại <button type="button" class="cw-link-inline" id="cw-retry-save">Thử lại</button></span>';
  }
  if (cwState.detailDirty) {
    return '<span class="cw-save-pill dirty">Chưa lưu</span>';
  }
  if (cwState.lastSavedAt) {
    return `<span class="cw-save-pill saved">Đã lưu lúc ${esc(fmtTime(cwState.lastSavedAt))}</span>`;
  }
  return '<span class="cw-save-pill saved">Đã đồng bộ Firebase</span>';
}

export function renderDetailWorkspace(hostEl, item, { onBack, onDuplicate, onActivity }) {
  if (!item) {
    hostEl.innerHTML = `
      <div class="panel">
        <p>Không tìm thấy nội dung hoặc nội dung đã bị xóa.</p>
        <button type="button" class="btn" id="cw-detail-back">← Quay lại danh sách</button>
      </div>`;
    hostEl.querySelector('#cw-detail-back')?.addEventListener('click', onBack);
    return;
  }

  if (!detailWorkingCopy || detailWorkingCopy.id !== item.id || !cwState.detailDirty) {
    detailWorkingCopy = cloneItem(item);
  }
  const draft = detailWorkingCopy;
  const taxonomy = getAllTaxonomy(cwState.items, cwState.series, cwState.settings);

  async function persistNow(immediatePatch = null) {
    if (!fb?.contentWorkspace) return;
    clearDetailTimers();
    const payload = immediatePatch || {
      title: draft.title,
      summary: draft.summary,
      content: draft.content,
      voiceOver: draft.voiceOver,
      caption: draft.caption,
      hook: draft.hook,
      cta: draft.cta,
      contentType: draft.contentType,
      category: draft.category,
      seriesId: draft.seriesId,
      seriesName: draft.seriesName,
      episodeNumber: draft.episodeNumber,
      brands: draft.brands,
      channels: draft.channels,
      tags: draft.tags,
      status: draft.status,
      scenes: draft.scenes,
      estimatedDuration: draft.estimatedDuration,
      notes: draft.notes,
      complianceNotes: draft.complianceNotes,
      contentDate: draft.contentDate,
      plannedShootDate: draft.plannedShootDate,
      plannedPublishDate: draft.plannedPublishDate,
      actualPublishDate: draft.actualPublishDate,
      videoUrl: draft.videoUrl,
      editedVideoUrl: draft.editedVideoUrl,
      publishedLinks: draft.publishedLinks,
      isPinned: draft.isPinned,
      isArchived: draft.isArchived,
    };

    cwState.saveState = 'saving';
    const statusEl = hostEl.querySelector('#cw-save-indicator');
    if (statusEl) statusEl.innerHTML = getSaveStatusHtml();

    try {
      await fb.contentWorkspace.updateItem(draft.id, payload);
      cwState.detailDirty = false;
      cwState.saveState = 'saved';
      cwState.lastSavedAt = Date.now();
      const afterEl = hostEl.querySelector('#cw-save-indicator');
      if (afterEl) afterEl.innerHTML = getSaveStatusHtml();
    } catch {
      cwState.saveState = 'error';
      const errEl = hostEl.querySelector('#cw-save-indicator');
      if (errEl) {
        errEl.innerHTML = getSaveStatusHtml();
        errEl.querySelector('#cw-retry-save')?.addEventListener('click', () => persistNow());
      }
      toast('Lưu thất bại. Nội dung đang soạn vẫn được giữ trong phiên để thử lưu lại.');
    }
  }

  function scheduleAutosave() {
    onActivity();
    cwState.detailDirty = true;
    cwState.saveState = 'dirty';
    const statusEl = hostEl.querySelector('#cw-save-indicator');
    if (statusEl) statusEl.innerHTML = getSaveStatusHtml();
    clearDetailTimers();
    autosaveTimer = setTimeout(() => {
      persistNow();
    }, 2000);
  }

  async function loadVersions(force = false) {
    if (!fb?.contentWorkspace) return;
    if (!force && versionsCache.itemId === draft.id && !versionsCache.loading) return;
    versionsCache = { itemId: draft.id, list: versionsCache.list, loading: true };
    try {
      const list = await fb.contentWorkspace.listVersions(draft.id);
      versionsCache = { itemId: draft.id, list, loading: false };
    } catch {
      versionsCache = { itemId: draft.id, list: [], loading: false };
    }
    if (cwState.detailTab === 'versions' && cwState.detailItemId === draft.id) {
      renderLeftTabBody();
    }
  }

  const tabs = [
    { id: 'content', label: 'Nội dung chính' },
    { id: 'original', label: 'Nội dung gốc' },
    { id: 'voiceOver', label: 'Lời thoại' },
    { id: 'scenes', label: `Cảnh quay (${draft.scenes.length})` },
    { id: 'caption', label: 'Caption' },
    { id: 'notes', label: 'Ghi chú' },
    { id: 'versions', label: 'Phiên bản' },
  ];

  hostEl.innerHTML = `
    <div class="cw-detail-wrap">
      <div class="cw-detail-topbar">
        <div class="cw-detail-top-left">
          <button type="button" class="btn small" id="cw-back-list">← Danh sách</button>
          <code class="cw-code">${esc(draft.code || draft.id)}</code>
          <span class="cw-status-badge ${cwStatusTone(draft.status)}">${esc(draft.status)}</span>
          ${draft.seriesName ? `<span class="cw-series-chip">${esc(draft.seriesName)}${draft.episodeNumber != null ? ` · Tập ${esc(draft.episodeNumber)}` : ''}</span>` : ''}
        </div>
        <div class="cw-detail-top-right">
          <span id="cw-save-indicator">${getSaveStatusHtml()}</span>
          <button type="button" class="btn small primary" id="cw-save-now">Lưu ngay</button>
          <div class="cw-dropdown-wrap">
            <button type="button" class="btn small cw-ai-btn" id="cw-ai-menu-btn">${CW_ICONS.sparkles} <span>AI hỗ trợ ▾</span></button>
            <div class="cw-dropdown-menu" id="cw-ai-menu" hidden>
              ${AI_TOOL_ITEMS.map((t) => `<button type="button" data-ai-action="${esc(t.action)}">${esc(t.label)}</button>`).join('')}
            </div>
          </div>
        </div>
      </div>

      <div class="cw-detail-titlecard">
        <input type="text" class="cw-title-input" id="cw-title-input" value="${esc(draft.title)}" placeholder="Tiêu đề kịch bản / nhật ký..." aria-label="Tiêu đề" />
        <div class="cw-detail-dates-row">
          <span>Tạo: <strong>${esc(fmtVNDateTime(draft.createdAtMs))}</strong></span>
          <span>Cập nhật: <strong>${esc(fmtVNDateTime(draft.updatedAtMs))}</strong></span>
          ${draft.sourceId ? `<span>Tách từ tài liệu nguồn <code>${esc(draft.sourceId)}</code></span>` : ''}
          ${draft.parentContentId ? `<span>Từ ý tưởng <code>${esc(draft.parentContentId)}</code></span>` : ''}
        </div>
        <div class="cw-detail-actionbar">
          <button type="button" class="btn small" id="cw-act-pin">${CW_ICONS.pin} <span>${draft.isPinned ? 'Bỏ ghim' : 'Ghim'}</span></button>
          <button type="button" class="btn small" id="cw-act-copy-all">${CW_ICONS.copy} <span>Sao chép tất cả</span></button>
          <button type="button" class="btn small" id="cw-act-copy-vo">Sao chép lời thoại</button>
          <button type="button" class="btn small" id="cw-act-save-ver">Lưu phiên bản mới</button>
          <button type="button" class="btn small" id="cw-act-dup">Nhân bản</button>
          <button type="button" class="btn small" id="cw-act-txt">${CW_ICONS.download} <span>TXT</span></button>
          <button type="button" class="btn small" id="cw-act-md">${CW_ICONS.download} <span>Markdown</span></button>
          <button type="button" class="btn small" id="cw-act-print">${CW_ICONS.print} <span>In / PDF</span></button>
          <button type="button" class="btn small" id="cw-act-archive">${draft.isArchived ? 'Bỏ lưu trữ' : 'Lưu trữ'}</button>
          <button type="button" class="btn small cw-btn-danger" id="cw-act-delete">${CW_ICONS.trash} <span>Xóa</span></button>
        </div>
      </div>

      <div class="cw-detail-grid">
        <div class="cw-detail-left">
          <div class="cw-subtabs" role="tablist" aria-label="Khu vực nội dung">
            ${tabs
              .map(
                (t) =>
                  `<button type="button" role="tab" class="cw-subtab ${cwState.detailTab === t.id ? 'active' : ''}" data-detail-tab="${esc(
                    t.id
                  )}" aria-selected="${cwState.detailTab === t.id}">${esc(t.label)}</button>`
              )
              .join('')}
          </div>
          <div class="cw-detail-editor-card" id="cw-left-tab-body"></div>
        </div>

        <aside class="cw-detail-right" aria-label="Thông tin quản lý">
          ${
            draft.complianceNotes.length
              ? `<div class="cw-compliance-box">
                  <strong>${CW_ICONS.alert} Lưu ý quy chuẩn truyền thông</strong>
                  <ul>${draft.complianceNotes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
                </div>`
              : ''
          }

          <div class="cw-meta-card">
            <h3>Thông tin phân loại & tiến độ</h3>
            <label class="cw-field">
              <span>Trạng thái</span>
              <select id="cw-m-status">
                ${CONTENT_STATUSES.map((s) => `<option value="${esc(s)}" ${draft.status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
              </select>
            </label>

            <label class="cw-field">
              <span>Loại nội dung</span>
              <select id="cw-m-type">
                ${taxonomy.contentTypes.map((c) => `<option value="${esc(c)}" ${draft.contentType === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
              </select>
            </label>

            <label class="cw-field">
              <span>Chủ đề</span>
              <select id="cw-m-category">
                ${taxonomy.categories.map((c) => `<option value="${esc(c)}" ${draft.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
              </select>
            </label>

            <div class="cw-field-row">
              <label class="cw-field">
                <span>Series</span>
                <select id="cw-m-series">
                  <option value="">— Không thuộc series —</option>
                  ${taxonomy.seriesNames
                    .map((s) => `<option value="${esc(s)}" ${draft.seriesName === s ? 'selected' : ''}>${esc(s)}</option>`)
                    .join('')}
                </select>
              </label>
              <label class="cw-field cw-field-ep">
                <span>Số tập</span>
                <input type="number" min="0" id="cw-m-ep" value="${draft.episodeNumber != null ? esc(draft.episodeNumber) : ''}" placeholder="VD: 1" />
              </label>
            </div>
            <div class="cw-inline-add-row">
              <input type="text" id="cw-new-series-inp" placeholder="Hoặc tạo tên series mới..." />
              <button type="button" class="btn small" id="cw-new-series-btn">Thêm</button>
            </div>

            <div class="cw-field">
              <span>Thương hiệu</span>
              <div class="cw-check-chips" id="cw-m-brands">
                ${taxonomy.brands
                  .map(
                    (b) => `
                  <label class="cw-check-chip ${draft.brands.includes(b) ? 'checked' : ''}">
                    <input type="checkbox" value="${esc(b)}" ${draft.brands.includes(b) ? 'checked' : ''} />
                    <span>${esc(b)}</span>
                  </label>`
                  )
                  .join('')}
              </div>
            </div>

            <div class="cw-field">
              <span>Kênh đăng tải</span>
              <div class="cw-check-chips" id="cw-m-channels">
                ${taxonomy.channels
                  .map(
                    (ch) => `
                  <label class="cw-check-chip ${draft.channels.includes(ch) ? 'checked' : ''}">
                    <input type="checkbox" value="${esc(ch)}" ${draft.channels.includes(ch) ? 'checked' : ''} />
                    <span>${esc(ch)}</span>
                  </label>`
                  )
                  .join('')}
              </div>
            </div>

            <label class="cw-field">
              <span>Thời lượng video dự kiến (giây)</span>
              <input type="number" min="0" id="cw-m-duration" value="${draft.estimatedDuration != null ? esc(draft.estimatedDuration) : ''}" placeholder="VD: 45" />
            </label>

            <div class="cw-field">
              <span>Tags</span>
              <div class="cw-tags-list" id="cw-m-tags">
                ${draft.tags
                  .map(
                    (t, idx) =>
                      `<span class="cw-tag-chip">${esc(t)} <button type="button" data-del-tag="${idx}" aria-label="Xóa thẻ ${esc(t)}">×</button></span>`
                  )
                  .join('')}
              </div>
              <div class="cw-inline-add-row">
                <input type="text" id="cw-new-tag-inp" placeholder="Nhập tag và bấm Enter..." />
                <button type="button" class="btn small" id="cw-new-tag-btn">Thêm</button>
              </div>
            </div>
          </div>

          <div class="cw-meta-card">
            <h3>Lịch & mốc thời gian</h3>
            <label class="cw-field">
              <span>Ngày nội dung diễn ra</span>
              <input type="date" id="cw-m-contentDate" value="${esc(draft.contentDate || '')}" />
            </label>
            <label class="cw-field">
              <span>Ngày dự kiến quay</span>
              <input type="date" id="cw-m-shootDate" value="${esc(draft.plannedShootDate || '')}" />
            </label>
            <label class="cw-field">
              <span>Ngày dự kiến đăng</span>
              <input type="date" id="cw-m-publishDate" value="${esc(draft.plannedPublishDate || '')}" />
            </label>
            <label class="cw-field">
              <span>Ngày đăng thực tế</span>
              <input type="date" id="cw-m-actualDate" value="${esc(draft.actualPublishDate || '')}" />
            </label>
          </div>

          <details class="cw-meta-card cw-advanced-box">
            <summary>Trường nâng cao (Link video & bài đăng)</summary>
            <div class="cw-advanced-body">
              <label class="cw-field">
                <span>Link video đã quay</span>
                <input type="url" id="cw-m-videoUrl" value="${esc(draft.videoUrl || '')}" placeholder="https://..." />
                ${safeExternalUrl(draft.videoUrl) ? `<a href="${esc(safeExternalUrl(draft.videoUrl))}" target="_blank" rel="noopener noreferrer" class="cw-ext-link">Mở link video →</a>` : ''}
              </label>
              <label class="cw-field">
                <span>Link video đã dựng</span>
                <input type="url" id="cw-m-editedUrl" value="${esc(draft.editedVideoUrl || '')}" placeholder="https://..." />
                ${safeExternalUrl(draft.editedVideoUrl) ? `<a href="${esc(safeExternalUrl(draft.editedVideoUrl))}" target="_blank" rel="noopener noreferrer" class="cw-ext-link">Mở link video đã dựng →</a>` : ''}
              </label>
              <label class="cw-field">
                <span>Link bài đăng thực tế (mỗi dòng một link)</span>
                <textarea rows="3" id="cw-m-pubLinks" placeholder="https://facebook.com/...">${esc(draft.publishedLinks.join('\n'))}</textarea>
              </label>
            </div>
          </details>
        </aside>
      </div>
    </div>`;

  function renderLeftTabBody() {
    const body = hostEl.querySelector('#cw-left-tab-body');
    if (!body) return;
    const tab = cwState.detailTab;

    if (tab === 'content') {
      body.innerHTML = `
        <label class="cw-field">
          <span>Tóm tắt ngắn</span>
          <textarea rows="2" id="cw-e-summary" placeholder="Tóm tắt ý chính của nội dung...">${esc(draft.summary)}</textarea>
        </label>
        <label class="cw-field">
          <span>Nội dung chính (hỗ trợ văn bản dài & Markdown)</span>
          <textarea rows="18" class="cw-main-textarea" id="cw-e-content" placeholder="Soạn nội dung chi tiết tại đây...">${esc(draft.content)}</textarea>
        </label>`;
      body.querySelector('#cw-e-summary')?.addEventListener('input', (e) => {
        draft.summary = e.target.value;
        scheduleAutosave();
      });
      body.querySelector('#cw-e-content')?.addEventListener('input', (e) => {
        draft.content = e.target.value;
        scheduleAutosave();
      });
      return;
    }

    if (tab === 'original') {
      body.innerHTML = `
        <div class="cw-orig-head">
          <p class="muted">Nội dung gốc được bảo toàn nguyên vẹn khi bạn nhập lần đầu và không bị AI tự động ghi đè.</p>
          <button type="button" class="btn small" id="cw-copy-orig">${CW_ICONS.copy} <span>Sao chép bản gốc</span></button>
        </div>
        <pre class="cw-orig-pre">${esc(draft.originalContent || '(Chưa có nội dung gốc)')}</pre>`;
      body.querySelector('#cw-copy-orig')?.addEventListener('click', () => copyWithFeedback(draft.originalContent, 'Chưa có nội dung gốc.'));
      return;
    }

    if (tab === 'voiceOver') {
      body.innerHTML = `
        <div class="cw-orig-head">
          <p class="muted">Lời thoại dùng cho quay video, thu âm hoặc đọc nháp.</p>
          <button type="button" class="btn small" id="cw-copy-vo-tab">${CW_ICONS.copy} <span>Sao chép lời thoại</span></button>
        </div>
        <textarea rows="16" class="cw-main-textarea" id="cw-e-vo" placeholder="Nhập lời thoại hoặc dùng AI hỗ trợ để tách / viết lời thoại...">${esc(draft.voiceOver)}</textarea>`;
      body.querySelector('#cw-copy-vo-tab')?.addEventListener('click', () => copyWithFeedback(draft.voiceOver, 'Chưa có lời thoại.'));
      body.querySelector('#cw-e-vo')?.addEventListener('input', (e) => {
        draft.voiceOver = e.target.value;
        scheduleAutosave();
      });
      return;
    }

    if (tab === 'scenes') {
      body.innerHTML = `
        <div class="cw-orig-head">
          <p class="muted">Bảng phân cảnh quay chi tiết. Có thể thêm, chỉnh sửa hoặc đánh dấu cảnh đã quay xong.</p>
          <div class="cw-inline-btns">
            <button type="button" class="btn small" id="cw-copy-scenes">${CW_ICONS.copy} <span>Sao chép cảnh quay</span></button>
            <button type="button" class="btn small primary" id="cw-add-scene">${CW_ICONS.plus} <span>Thêm cảnh</span></button>
          </div>
        </div>
        ${
          draft.scenes.length
            ? `<div class="cw-table-wrap">
                <table class="cw-scenes-table">
                  <thead>
                    <tr>
                      <th>STT</th>
                      <th>Tên cảnh</th>
                      <th>Mô tả cảnh</th>
                      <th>Góc quay</th>
                      <th>Giây</th>
                      <th>Ghi chú</th>
                      <th>Xong</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    ${draft.scenes
                      .map(
                        (sc, i) => `
                      <tr data-scene-idx="${i}">
                        <td><input type="number" min="1" class="cw-sc-order" value="${esc(sc.order || i + 1)}" /></td>
                        <td><input type="text" class="cw-sc-title" value="${esc(sc.title)}" placeholder="Tên cảnh" /></td>
                        <td><textarea rows="2" class="cw-sc-desc" placeholder="Mô tả">${esc(sc.description)}</textarea></td>
                        <td><input type="text" class="cw-sc-angle" value="${esc(sc.cameraAngle || '')}" placeholder="Toàn / Cận" /></td>
                        <td><input type="number" min="0" class="cw-sc-dur" value="${sc.duration != null ? esc(sc.duration) : ''}" placeholder="5" /></td>
                        <td><input type="text" class="cw-sc-notes" value="${esc(sc.notes)}" placeholder="Ghi chú" /></td>
                        <td class="cw-sc-chk-cell"><input type="checkbox" class="cw-sc-done" ${sc.completed ? 'checked' : ''} aria-label="Hoàn thành cảnh ${i + 1}" /></td>
                        <td><button type="button" class="cw-icon-del" data-del-scene="${i}" title="Xóa cảnh">×</button></td>
                      </tr>`
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : '<div class="cw-empty-inline">Chưa có cảnh quay nào. Bấm <strong>Thêm cảnh</strong> hoặc dùng <strong>AI hỗ trợ → Đề xuất cảnh quay</strong>.</div>'
        }`;

      body.querySelector('#cw-copy-scenes')?.addEventListener('click', () => copyWithFeedback(buildScenesText(draft), 'Chưa có danh sách cảnh quay.'));
      body.querySelector('#cw-add-scene')?.addEventListener('click', () => {
        draft.scenes.push({
          id: `sc-${Date.now().toString(36)}`,
          order: draft.scenes.length + 1,
          title: `Cảnh ${draft.scenes.length + 1}`,
          description: '',
          cameraAngle: '',
          duration: null,
          notes: '',
          completed: false,
        });
        scheduleAutosave();
        renderLeftTabBody();
      });
      body.querySelectorAll('[data-del-scene]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const i = Number(btn.dataset.delScene);
          draft.scenes.splice(i, 1);
          draft.scenes.forEach((sc, idx) => (sc.order = idx + 1));
          scheduleAutosave();
          renderLeftTabBody();
        });
      });
      body.querySelectorAll('tr[data-scene-idx]').forEach((row) => {
        const i = Number(row.dataset.sceneIdx);
        const sc = draft.scenes[i];
        if (!sc) return;
        row.querySelector('.cw-sc-order')?.addEventListener('input', (e) => {
          sc.order = Number(e.target.value) || i + 1;
          scheduleAutosave();
        });
        row.querySelector('.cw-sc-title')?.addEventListener('input', (e) => {
          sc.title = e.target.value;
          scheduleAutosave();
        });
        row.querySelector('.cw-sc-desc')?.addEventListener('input', (e) => {
          sc.description = e.target.value;
          scheduleAutosave();
        });
        row.querySelector('.cw-sc-angle')?.addEventListener('input', (e) => {
          sc.cameraAngle = e.target.value;
          scheduleAutosave();
        });
        row.querySelector('.cw-sc-dur')?.addEventListener('input', (e) => {
          const v = e.target.value.trim();
          sc.duration = v === '' ? null : Number(v);
          scheduleAutosave();
        });
        row.querySelector('.cw-sc-notes')?.addEventListener('input', (e) => {
          sc.notes = e.target.value;
          scheduleAutosave();
        });
        row.querySelector('.cw-sc-done')?.addEventListener('change', (e) => {
          sc.completed = e.target.checked;
          scheduleAutosave();
        });
      });
      return;
    }

    if (tab === 'caption') {
      body.innerHTML = `
        <div class="cw-orig-head">
          <p class="muted">Hook mở đầu, caption đăng mạng xã hội và lời kêu gọi hành động (CTA).</p>
          <button type="button" class="btn small" id="cw-copy-cap-tab">${CW_ICONS.copy} <span>Sao chép caption</span></button>
        </div>
        <label class="cw-field">
          <span>Hook (3 giây / câu mở đầu)</span>
          <input type="text" id="cw-e-hook" value="${esc(draft.hook)}" placeholder="Câu mở đầu giữ chân người xem..." />
        </label>
        <label class="cw-field">
          <span>Caption đăng tải</span>
          <textarea rows="10" id="cw-e-caption" placeholder="Caption Facebook / TikTok / YouTube...">${esc(draft.caption)}</textarea>
        </label>
        <label class="cw-field">
          <span>CTA (Lời kêu gọi cuối bài)</span>
          <input type="text" id="cw-e-cta" value="${esc(draft.cta)}" placeholder="VD: Theo dõi hành trình tại Farm mỗi ngày..." />
        </label>`;
      body.querySelector('#cw-copy-cap-tab')?.addEventListener('click', () => copyWithFeedback(buildCaptionText(draft), 'Chưa có caption.'));
      body.querySelector('#cw-e-hook')?.addEventListener('input', (e) => {
        draft.hook = e.target.value;
        scheduleAutosave();
      });
      body.querySelector('#cw-e-caption')?.addEventListener('input', (e) => {
        draft.caption = e.target.value;
        scheduleAutosave();
      });
      body.querySelector('#cw-e-cta')?.addEventListener('input', (e) => {
        draft.cta = e.target.value;
        scheduleAutosave();
      });
      return;
    }

    if (tab === 'notes') {
      body.innerHTML = `
        <label class="cw-field">
          <span>Ghi chú sản xuất, bối cảnh quay, lưu ý cá nhân</span>
          <textarea rows="16" class="cw-main-textarea" id="cw-e-notes" placeholder="Nhập các lưu ý bổ sung cho kịch bản này...">${esc(draft.notes)}</textarea>
        </label>`;
      body.querySelector('#cw-e-notes')?.addEventListener('input', (e) => {
        draft.notes = e.target.value;
        scheduleAutosave();
      });
      return;
    }

    if (tab === 'versions') {
      loadVersions(false);
      body.innerHTML = `
        <div class="cw-orig-head">
          <p class="muted">Lịch sử các phiên bản đã lưu (lưu trữ an toàn trong subcollection riêng).</p>
          <button type="button" class="btn small" id="cw-ver-refresh">${CW_ICONS.refresh} <span>Tải lại</span></button>
        </div>
        ${
          versionsCache.loading
            ? '<p class="muted">Đang tải lịch sử phiên bản...</p>'
            : !versionsCache.list.length
            ? '<div class="cw-empty-inline">Chưa có phiên bản nào được lưu. Bấm <strong>Lưu phiên bản mới</strong> để tạo mốc khôi phục.</div>'
            : `<div class="cw-ver-list">
                ${versionsCache.list
                  .map(
                    (v, i) => `
                  <div class="cw-ver-item">
                    <div class="cw-ver-head">
                      <div>
                        <strong>${esc(v.label)}</strong>
                        <small>${esc(fmtVNDateTime(v.createdAtMs))} · ${esc(v.title)}</small>
                      </div>
                      <button type="button" class="btn small" data-restore-ver="${i}">Khôi phục bản này</button>
                    </div>
                    <p class="cw-ver-excerpt">${esc((v.content || v.voiceOver || v.caption || '').slice(0, 220))}${(v.content || '').length > 220 ? '…' : ''}</p>
                  </div>`
                  )
                  .join('')}
              </div>`
        }`;
      body.querySelector('#cw-ver-refresh')?.addEventListener('click', () => loadVersions(true));
      body.querySelectorAll('[data-restore-ver]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const v = versionsCache.list[Number(btn.dataset.restoreVer)];
          if (!v) return;
          draft.title = v.title || draft.title;
          draft.content = v.content ?? draft.content;
          draft.voiceOver = v.voiceOver ?? draft.voiceOver;
          draft.caption = v.caption ?? draft.caption;
          if (Array.isArray(v.scenes)) draft.scenes = cloneItem({ scenes: v.scenes }).scenes;
          await persistNow();
          toast('Đã khôi phục nội dung từ phiên bản đã chọn (nội dung gốc vẫn giữ nguyên).');
          renderDetailWorkspace(hostEl, draft, { onBack, onDuplicate, onActivity });
        });
      });
    }
  }

  renderLeftTabBody();

  hostEl.querySelectorAll('[data-detail-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      cwState.detailTab = btn.dataset.detailTab;
      hostEl.querySelectorAll('[data-detail-tab]').forEach((b) => {
        const active = b.dataset.detailTab === cwState.detailTab;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      renderLeftTabBody();
    });
  });

  // Top & action bar handlers
  hostEl.querySelector('#cw-back-list')?.addEventListener('click', async () => {
    if (cwState.detailDirty) {
      await persistNow();
    }
    onBack();
  });

  hostEl.querySelector('#cw-save-now')?.addEventListener('click', () => persistNow());
  hostEl.querySelector('#cw-retry-save')?.addEventListener('click', () => persistNow());

  hostEl.querySelector('#cw-title-input')?.addEventListener('input', (e) => {
    draft.title = e.target.value;
    scheduleAutosave();
  });

  hostEl.querySelector('#cw-act-pin')?.addEventListener('click', async () => {
    draft.isPinned = !draft.isPinned;
    await persistNow({ isPinned: draft.isPinned });
    toast(draft.isPinned ? 'Đã ghim nội dung.' : 'Đã bỏ ghim.');
  });

  hostEl.querySelector('#cw-act-copy-all')?.addEventListener('click', () => copyWithFeedback(buildFullCopyText(draft)));
  hostEl.querySelector('#cw-act-copy-vo')?.addEventListener('click', () => copyWithFeedback(buildVoiceOverText(draft), 'Chưa có lời thoại.'));
  hostEl.querySelector('#cw-act-txt')?.addEventListener('click', () => downloadItemTxt(draft));
  hostEl.querySelector('#cw-act-md')?.addEventListener('click', () => downloadItemMarkdown(draft));
  hostEl.querySelector('#cw-act-print')?.addEventListener('click', () => printContentItems([draft], draft.title));

  hostEl.querySelector('#cw-act-save-ver')?.addEventListener('click', async () => {
    if (!fb?.contentWorkspace) return;
    if (cwState.detailDirty) await persistNow();
    try {
      await fb.contentWorkspace.saveVersion(draft, `Phiên bản lưu lúc ${fmtVNDateTime(Date.now())}`);
      toast('Đã lưu thành một phiên bản lịch sử mới.');
      versionsCache = { itemId: null, list: [], loading: false };
      if (cwState.detailTab === 'versions') loadVersions(true);
    } catch (err) {
      toast(err?.message || 'Không thể lưu phiên bản.');
    }
  });

  hostEl.querySelector('#cw-act-dup')?.addEventListener('click', async () => {
    if (cwState.detailDirty) await persistNow();
    onDuplicate(draft);
  });

  hostEl.querySelector('#cw-act-archive')?.addEventListener('click', async () => {
    draft.isArchived = !draft.isArchived;
    if (draft.isArchived) draft.status = 'Lưu trữ';
    else if (draft.status === 'Lưu trữ') draft.status = 'Bản nháp';
    await persistNow({ isArchived: draft.isArchived, status: draft.status });
    toast(draft.isArchived ? 'Đã chuyển vào Lưu trữ.' : 'Đã khôi phục từ Lưu trữ.');
  });

  hostEl.querySelector('#cw-act-delete')?.addEventListener('click', () => {
    openDeleteConfirmModal(draft.title, async () => {
      await fb.contentWorkspace.updateItem(draft.id, { isDeleted: true });
      cwState.detailDirty = false;
      toast('Đã chuyển nội dung vào Thùng rác (có thể khôi phục).');
      onBack();
    });
  });

  // Right column metadata bindings
  hostEl.querySelector('#cw-m-status')?.addEventListener('change', (e) => {
    draft.status = e.target.value;
    draft.isArchived = draft.status === 'Lưu trữ';
    persistNow({ status: draft.status, isArchived: draft.isArchived });
  });
  hostEl.querySelector('#cw-m-type')?.addEventListener('change', (e) => {
    draft.contentType = e.target.value;
    scheduleAutosave();
  });
  hostEl.querySelector('#cw-m-category')?.addEventListener('change', (e) => {
    draft.category = e.target.value;
    scheduleAutosave();
  });
  hostEl.querySelector('#cw-m-series')?.addEventListener('change', (e) => {
    const val = e.target.value || null;
    draft.seriesName = val;
    const match = (cwState.series || []).find((s) => s.name === val);
    draft.seriesId = match ? match.id : null;
    scheduleAutosave();
  });
  hostEl.querySelector('#cw-m-ep')?.addEventListener('input', (e) => {
    const v = e.target.value.trim();
    draft.episodeNumber = v === '' ? null : Number(v);
    scheduleAutosave();
  });

  hostEl.querySelector('#cw-new-series-btn')?.addEventListener('click', async () => {
    const inp = hostEl.querySelector('#cw-new-series-inp');
    const name = String(inp?.value || '').trim();
    if (!name || !fb?.contentWorkspace) return;
    try {
      const created = await fb.contentWorkspace.createSeries({ name });
      draft.seriesId = created.id;
      draft.seriesName = created.name;
      await persistNow({ seriesId: created.id, seriesName: created.name });
      toast(`Đã tạo series "${created.name}".`);
    } catch (err) {
      toast(err?.message || 'Không thể tạo series.');
    }
  });

  hostEl.querySelector('#cw-m-brands')?.addEventListener('change', (e) => {
    if (e.target.type !== 'checkbox') return;
    const val = e.target.value;
    if (e.target.checked) {
      if (!draft.brands.includes(val)) draft.brands.push(val);
    } else {
      draft.brands = draft.brands.filter((x) => x !== val);
    }
    e.target.closest('.cw-check-chip')?.classList.toggle('checked', e.target.checked);
    scheduleAutosave();
  });

  hostEl.querySelector('#cw-m-channels')?.addEventListener('change', (e) => {
    if (e.target.type !== 'checkbox') return;
    const val = e.target.value;
    if (e.target.checked) {
      if (!draft.channels.includes(val)) draft.channels.push(val);
    } else {
      draft.channels = draft.channels.filter((x) => x !== val);
    }
    e.target.closest('.cw-check-chip')?.classList.toggle('checked', e.target.checked);
    scheduleAutosave();
  });

  hostEl.querySelector('#cw-m-duration')?.addEventListener('input', (e) => {
    const v = e.target.value.trim();
    draft.estimatedDuration = v === '' ? null : Number(v);
    scheduleAutosave();
  });

  const addTag = () => {
    const inp = hostEl.querySelector('#cw-new-tag-inp');
    const val = String(inp?.value || '').trim();
    if (!val) return;
    val
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((t) => {
        if (!draft.tags.includes(t) && draft.tags.length < 25) draft.tags.push(t);
      });
    inp.value = '';
    scheduleAutosave();
    renderDetailWorkspace(hostEl, draft, { onBack, onDuplicate, onActivity });
  };
  hostEl.querySelector('#cw-new-tag-btn')?.addEventListener('click', addTag);
  hostEl.querySelector('#cw-new-tag-inp')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag();
    }
  });
  hostEl.querySelectorAll('[data-del-tag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      draft.tags.splice(Number(btn.dataset.delTag), 1);
      scheduleAutosave();
      renderDetailWorkspace(hostEl, draft, { onBack, onDuplicate, onActivity });
    });
  });

  const bindDate = (selector, field) => {
    hostEl.querySelector(selector)?.addEventListener('change', (e) => {
      draft[field] = e.target.value || null;
      scheduleAutosave();
    });
  };
  bindDate('#cw-m-contentDate', 'contentDate');
  bindDate('#cw-m-shootDate', 'plannedShootDate');
  bindDate('#cw-m-publishDate', 'plannedPublishDate');
  bindDate('#cw-m-actualDate', 'actualPublishDate');

  hostEl.querySelector('#cw-m-videoUrl')?.addEventListener('input', (e) => {
    draft.videoUrl = e.target.value.trim() || null;
    scheduleAutosave();
  });
  hostEl.querySelector('#cw-m-editedUrl')?.addEventListener('input', (e) => {
    draft.editedVideoUrl = e.target.value.trim() || null;
    scheduleAutosave();
  });
  hostEl.querySelector('#cw-m-pubLinks')?.addEventListener('input', (e) => {
    draft.publishedLinks = e.target.value
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    scheduleAutosave();
  });

  // AI Tool Dropdown
  const aiMenuBtn = hostEl.querySelector('#cw-ai-menu-btn');
  const aiMenu = hostEl.querySelector('#cw-ai-menu');
  aiMenuBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (aiMenu) aiMenu.hidden = !aiMenu.hidden;
  });
  const closeMenuOnOutside = (e) => {
    if (aiMenu && !aiMenu.hidden && !aiMenu.contains(e.target) && e.target !== aiMenuBtn) {
      aiMenu.hidden = true;
    }
  };
  document.addEventListener('click', closeMenuOnOutside, { once: true });

  aiMenu?.querySelectorAll('[data-ai-action]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      aiMenu.hidden = true;
      const action = btn.dataset.aiAction;
      const actionLabel = AI_TOOL_ITEMS.find((t) => t.action === action)?.label || 'AI hỗ trợ';
      onActivity();
      await openAIToolModal({
        action,
        actionLabel,
        draft,
        onApply: async (res) => {
          if (res.previewTitle && !res.titleOptions?.length) draft.title = res.previewTitle;
          if (typeof res.content === 'string') draft.content = res.content;
          if (typeof res.voiceOver === 'string') draft.voiceOver = res.voiceOver;
          if (typeof res.caption === 'string') draft.caption = res.caption;
          if (typeof res.hook === 'string') draft.hook = res.hook;
          if (typeof res.cta === 'string') draft.cta = res.cta;
          if (Array.isArray(res.tags) && res.tags.length) draft.tags = res.tags;
          if (Array.isArray(res.scenes) && res.scenes.length) draft.scenes = res.scenes;
          if (Array.isArray(res.complianceNotes)) draft.complianceNotes = res.complianceNotes;
          if (res.estimatedDuration != null) draft.estimatedDuration = res.estimatedDuration;
          await persistNow();
          toast('Đã áp dụng kết quả AI (nội dung gốc được giữ nguyên).');
          renderDetailWorkspace(hostEl, draft, { onBack, onDuplicate, onActivity });
        },
        onSaveNewVersion: async (res) => {
          if (!fb?.contentWorkspace) return;
          const verItem = {
            ...draft,
            title: res.previewTitle || draft.title,
            content: typeof res.content === 'string' ? res.content : draft.content,
            voiceOver: typeof res.voiceOver === 'string' ? res.voiceOver : draft.voiceOver,
            caption: typeof res.caption === 'string' ? res.caption : draft.caption,
            scenes: Array.isArray(res.scenes) && res.scenes.length ? res.scenes : draft.scenes,
          };
          await fb.contentWorkspace.saveVersion(verItem, `AI: ${actionLabel}`);
          toast('Đã lưu đề xuất AI thành phiên bản mới.');
          versionsCache = { itemId: null, list: [], loading: false };
          if (cwState.detailTab === 'versions') loadVersions(true);
        },
      });
    });
  });
}

function buildToolPreviewCopyText(res) {
  const parts = [];
  if (res.previewTitle) parts.push(`Tiêu đề gợi ý: ${res.previewTitle}`);
  if (Array.isArray(res.titleOptions) && res.titleOptions.length) {
    parts.push(`Các phương án tiêu đề:\n${res.titleOptions.map((t, i) => `${i + 1}. ${t}`).join('\n')}`);
  }
  if (res.content) parts.push(`Nội dung:\n${res.content}`);
  if (res.voiceOver) parts.push(`Lời thoại:\n${res.voiceOver}`);
  if (res.hook) parts.push(`Hook:\n${res.hook}`);
  if (res.caption) parts.push(`Caption:\n${res.caption}`);
  if (res.cta) parts.push(`CTA:\n${res.cta}`);
  if (Array.isArray(res.tags) && res.tags.length) parts.push(`Tags: ${res.tags.join(', ')}`);
  if (Array.isArray(res.scenes) && res.scenes.length) {
    parts.push(`Cảnh quay:\n${buildScenesText({ scenes: res.scenes })}`);
  }
  if (Array.isArray(res.complianceNotes) && res.complianceNotes.length) {
    parts.push(`Lưu ý quy chuẩn:\n${res.complianceNotes.map((n) => `- ${n}`).join('\n')}`);
  }
  return parts.join('\n\n');
}

async function openAIToolModal({ action, actionLabel, draft, onApply, onSaveNewVersion }) {
  activePreviewModal?.remove();
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop open cw-modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal-card cw-modal-card" role="dialog" aria-modal="true" aria-label="${esc(actionLabel)}">
      <div class="modal-head">
        <div>
          <small class="eyebrow">AI HỖ TRỢ NỘI DUNG</small>
          <h2>${esc(actionLabel)}</h2>
        </div>
        <button type="button" class="iconbtn" id="cw-ai-close" aria-label="Đóng">×</button>
      </div>
      <div class="cw-ai-modal-body" id="cw-ai-modal-body">
        <div class="cw-ai-loading">Đang phân tích bằng AI (giữ nguyên kịch bản đã lưu cho tới khi bạn xác nhận)...</div>
      </div>
      <div class="cw-modal-foot" id="cw-ai-modal-foot">
        <button type="button" class="btn" id="cw-ai-cancel">Hủy bỏ</button>
      </div>
    </div>`;
  document.body.appendChild(backdrop);
  activePreviewModal = backdrop;

  const close = () => {
    backdrop.remove();
    activePreviewModal = null;
  };
  backdrop.querySelector('#cw-ai-close')?.addEventListener('click', close);
  backdrop.querySelector('#cw-ai-cancel')?.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  const bodyEl = backdrop.querySelector('#cw-ai-modal-body');
  const footEl = backdrop.querySelector('#cw-ai-modal-foot');

  try {
    const resp = await runContentToolWithServerAI(action, draft);
    const res = resp.result;
    let selectedTitle = res.previewTitle || res.titleOptions?.[0] || '';

    bodyEl.innerHTML = `
      ${res.explanation ? `<div class="notice">${esc(res.explanation)}</div>` : ''}
      ${
        res.titleOptions?.length
          ? `<div class="cw-ai-preview-block">
              <h4>Chọn một phương án tiêu đề</h4>
              <div class="cw-title-options">
                ${res.titleOptions
                  .map(
                    (t, idx) => `
                  <label class="cw-radio-row">
                    <input type="radio" name="cw-title-opt" value="${esc(t)}" ${idx === 0 ? 'checked' : ''} />
                    <span>${esc(t)}</span>
                  </label>`
                  )
                  .join('')}
              </div>
            </div>`
          : res.previewTitle
          ? `<div class="cw-ai-preview-block"><h4>Tiêu đề gợi ý</h4><p>${esc(res.previewTitle)}</p></div>`
          : ''
      }
      ${res.content ? `<div class="cw-ai-preview-block"><h4>Nội dung đề xuất</h4><pre>${esc(res.content)}</pre></div>` : ''}
      ${res.voiceOver ? `<div class="cw-ai-preview-block"><h4>Lời thoại (Voice-over)</h4><pre>${esc(res.voiceOver)}</pre></div>` : ''}
      ${res.hook ? `<div class="cw-ai-preview-block"><h4>Hook</h4><p>${esc(res.hook)}</p></div>` : ''}
      ${res.caption ? `<div class="cw-ai-preview-block"><h4>Caption</h4><pre>${esc(res.caption)}</pre></div>` : ''}
      ${res.cta ? `<div class="cw-ai-preview-block"><h4>CTA</h4><p>${esc(res.cta)}</p></div>` : ''}
      ${res.tags?.length ? `<div class="cw-ai-preview-block"><h4>Tags</h4><p>${esc(res.tags.join(', '))}</p></div>` : ''}
      ${
        res.scenes?.length
          ? `<div class="cw-ai-preview-block"><h4>Cảnh quay gợi ý (${res.scenes.length} cảnh)</h4><pre>${esc(
              buildScenesText({ scenes: res.scenes })
            )}</pre></div>`
          : ''
      }
      ${
        res.complianceNotes?.length
          ? `<div class="cw-compliance-box"><strong>Lưu ý quy chuẩn</strong><ul>${res.complianceNotes
              .map((n) => `<li>${esc(n)}</li>`)
              .join('')}</ul></div>`
          : ''
      }
    `;

    bodyEl.querySelectorAll('input[name="cw-title-opt"]').forEach((r) => {
      r.addEventListener('change', (e) => {
        selectedTitle = e.target.value;
      });
    });

    footEl.innerHTML = `
      <button type="button" class="btn" id="cw-ai-cancel">Hủy bỏ</button>
      <button type="button" class="btn" id="cw-ai-copy">${CW_ICONS.copy} <span>Sao chép</span></button>
      <button type="button" class="btn" id="cw-ai-save-ver">Lưu thành phiên bản mới</button>
      <button type="button" class="btn primary" id="cw-ai-apply">Áp dụng</button>`;

    footEl.querySelector('#cw-ai-cancel')?.addEventListener('click', close);
    footEl.querySelector('#cw-ai-copy')?.addEventListener('click', () => {
      copyWithFeedback(buildToolPreviewCopyText(res));
    });
    footEl.querySelector('#cw-ai-save-ver')?.addEventListener('click', async () => {
      await onSaveNewVersion({ ...res, previewTitle: selectedTitle || res.previewTitle });
      close();
    });
    footEl.querySelector('#cw-ai-apply')?.addEventListener('click', async () => {
      const merged = { ...res };
      if (selectedTitle && res.titleOptions?.length) {
        merged.previewTitle = selectedTitle;
        merged.titleOptions = [];
      }
      await onApply(merged);
      close();
    });
  } catch (err) {
    bodyEl.innerHTML = `<div class="cw-compliance-box"><strong>Không thể xử lý AI</strong><p>${esc(
      err?.message || 'Dịch vụ AI tạm thời không khả dụng.'
    )}</p></div>`;
  }
}

export function openDeleteConfirmModal(title, onConfirm, permanent = false) {
  deleteConfirmModal?.remove();
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop open cw-modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal-card cw-confirm-card" role="dialog" aria-modal="true" aria-label="Xác nhận xóa">
      <h2>${permanent ? 'Xóa vĩnh viễn nội dung?' : 'Chuyển vào Thùng rác?'}</h2>
      <p>
        ${
          permanent
            ? `Bạn sắp xóa vĩnh viễn "<strong>${esc(title)}</strong>". Thao tác này không thể khôi phục.`
            : `Nội dung "<strong>${esc(title)}</strong>" sẽ được chuyển vào Thùng rác và có thể khôi phục lại khi cần.`
        }
      </p>
      <div class="cw-modal-foot">
        <button type="button" class="btn" id="cw-del-cancel">Hủy</button>
        <button type="button" class="btn cw-btn-danger-solid" id="cw-del-ok">${permanent ? 'Xóa vĩnh viễn' : 'Xác nhận xóa'}</button>
      </div>
    </div>`;
  document.body.appendChild(backdrop);
  deleteConfirmModal = backdrop;

  const close = () => {
    backdrop.remove();
    deleteConfirmModal = null;
  };
  backdrop.querySelector('#cw-del-cancel')?.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  backdrop.querySelector('#cw-del-ok')?.addEventListener('click', async () => {
    close();
    await onConfirm();
  });
}
