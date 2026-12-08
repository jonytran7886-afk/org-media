'use strict';

import { $, esc, statusToneClass, toast } from '../../shared/utils.js';
import {
  ADIGO_POLICY_STATUSES,
  getAdigoItems,
  getAdigoPolicies,
  subscribeAdigoStore,
  updateAdigoPolicy,
} from './store.js';

function policyToneClass(status) {
  if (status === 'Đã duyệt') return 'tone-done';
  if (status === 'Đang soạn thảo' || status === 'Chờ rà soát') return 'tone-active';
  if (status === 'Cần cập nhật') return 'tone-warn';
  return 'tone-muted';
}

export function renderAdigoPolicyDocView(hostEl, docId) {
  const policyCode = docId.replace(/^DOC-/, '');

  const draw = () => {
    const policies = getAdigoPolicies();
    const policy = policies.find((p) => p.id === docId || p.code === policyCode);
    if (!policy) {
      hostEl.innerHTML = `
        <div class="pageheader">
          <div>
            <div class="eyebrow">HỒ SƠ PHÁP LÝ &amp; TUÂN THỦ</div>
            <h1>Không tìm thấy tài liệu chính sách</h1>
          </div>
          <a class="btn" href="#documents/view/DOC-ADIGO-LEGAL-001">← Quay lại Checklist ADIGO-LEGAL-001</a>
        </div>`;
      return;
    }

    const allItems = getAdigoItems();
    const linkedWebsite = allItems.filter((it) => policy.linkedWebsiteItems.includes(it.code));
    const linkedDossier = allItems.filter((it) => policy.linkedDossierItems.includes(it.code));

    hostEl.innerHTML = `
      <div class="pageheader">
        <div>
          <div class="eyebrow">NHÓM I · BỘ TÀI LIỆU CHÍNH SÁCH ADIGO · ${esc(policy.code)}</div>
          <h1>${esc(policy.title)}</h1>
          <p>Tài liệu nguồn thuộc nhóm B02 (Hồ sơ pháp lý &amp; Tuân thủ) cho website <code>https://adigo.com.vn</code>. Hệ thống không tự sinh nội dung pháp lý mẫu.</p>
        </div>
        <div class="pageheader-actions">
          <a class="btn" href="#documents/view/DOC-ADIGO-LEGAL-001">← Checklist ADIGO-LEGAL-001</a>
          <a class="btn" href="#documents/category/ho-so-phap-ly-tuan-thu">Danh mục Pháp lý</a>
        </div>
      </div>

      <section class="panel wp-doc-meta-panel">
        <div class="wp-doc-meta-grid">
          <div><small>Mã tài liệu</small><strong><code>${esc(policy.code)}</code></strong></div>
          <div><small>Phiên bản</small><strong>${esc(policy.version || 'Chưa soạn thảo')}</strong></div>
          <div><small>Đơn vị phụ trách</small><strong>${esc(policy.department)}</strong></div>
          <div><small>Mục Website liên kết</small><strong>${esc(policy.linkedWebsiteItems.join(', '))}</strong></div>
          <div><small>Người duyệt</small><strong>${esc(policy.approvedBy || 'Chưa duyệt')}</strong></div>
          <div><small>Trạng thái</small><strong><span class="wp-status-tag ${policyToneClass(policy.status)}">${esc(policy.status)}</span></strong></div>
        </div>
      </section>

      <div class="dashboard-grid">
        <section class="panel">
          <div class="panel-head">
            <div>
              <div class="eyebrow">QUẢN LÝ TRẠNG THÁI &amp; NỘI DUNG TÀI LIỆU</div>
              <h2>Biên tập &amp; Phê duyệt tài liệu nguồn</h2>
            </div>
          </div>

          <div class="notice">
            <strong>Quy tắc liên kết (Mục 12):</strong> Khi bạn đổi <strong>Phiên bản</strong> tài liệu này, các mục website liên kết đang ở trạng thái <em>Đã hoàn thành</em> hoặc <em>Chờ kiểm tra</em> sẽ tự động được gắn cờ <strong>Cần rà soát lại</strong>. Hệ thống không tự động đánh dấu hoàn thành checklist website khi tài liệu nguồn được duyệt.
          </div>

          <form id="adigo-pol-form" class="adigo-form-grid">
            <label class="field">
              Trạng thái tài liệu
              <select id="pol-status">
                ${ADIGO_POLICY_STATUSES.map((s) => `<option value="${esc(s)}" ${policy.status === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
              </select>
            </label>
            <label class="field">
              Phiên bản (VD: V1.0, V1.1)
              <input type="text" id="pol-version" value="${esc(policy.version)}" maxlength="40" placeholder="Chưa soạn thảo">
            </label>
            <label class="field">
              Người phê duyệt
              <input type="text" id="pol-approver" value="${esc(policy.approvedBy)}" maxlength="160" placeholder="VD: Ban Giám đốc / Pháp chế">
            </label>
            <label class="field">
              Ngày phê duyệt (YYYY-MM-DD)
              <input type="date" id="pol-approved-at" value="${esc(policy.approvedAt)}">
            </label>
            <label class="field adigo-span-full">
              Tóm tắt phạm vi tài liệu (do nhân sự phụ trách nhập)
              <textarea id="pol-summary" rows="2" maxlength="1000" placeholder="Chưa có tóm tắt. Nhập tóm tắt nội dung chính khi soạn thảo...">${esc(policy.summary)}</textarea>
            </label>
            <label class="field adigo-span-full">
              Nội dung dự thảo / ban hành (không tự tạo văn bản mẫu)
              <textarea id="pol-content" rows="10" maxlength="50000" placeholder="Hiện chưa soạn thảo nội dung chính thức. Dán hoặc soạn nội dung dự thảo chính sách tại đây khi bộ phận Pháp chế / Vận hành cung cấp...">${esc(policy.content)}</textarea>
            </label>
            <div class="adigo-span-full adigo-form-actions">
              <button type="submit" class="btn primary">Lưu cập nhật tài liệu chính sách</button>
            </div>
          </form>
        </section>

        <section class="panel">
          <div class="panel-head">
            <div>
              <div class="eyebrow">DEPENDENCY MATRIX · MỤC 12</div>
              <h2>Các hạng mục checklist liên kết</h2>
            </div>
            <a class="textlink" href="#documents/view/DOC-ADIGO-LEGAL-001">Mở bảng checklist →</a>
          </div>

          <h3 style="margin-bottom:8px">Mục cập nhật Website (Nhóm A)</h3>
          <div class="wp-list" style="margin-bottom:16px">
            ${linkedWebsite
              .map(
                (it) => `
              <div class="wp-list-row">
                <div class="wp-list-main">
                  <div class="wp-list-meta"><code>${esc(it.code)}</code> · <span>${esc(it.departmentLabel)}</span></div>
                  <h3>${esc(it.title)}</h3>
                  ${it.needsPolicyReview ? `<p class="adigo-warn-text">⚠ Cần rà soát lại vì tài liệu nguồn đã đổi phiên bản.</p>` : ''}
                </div>
                <div class="wp-list-side">
                  <span class="wp-status-tag ${statusToneClass(it.status)}">${esc(it.status)}</span>
                </div>
              </div>`
              )
              .join('')}
          </div>

          <h3 style="margin-bottom:8px">Mục hồ sơ tài liệu (Nhóm B02)</h3>
          <div class="wp-list">
            ${linkedDossier
              .map(
                (it) => `
              <div class="wp-list-row">
                <div class="wp-list-main">
                  <div class="wp-list-meta"><code>${esc(it.code)}</code> · <span>${esc(it.departmentLabel)}</span></div>
                  <h3>${esc(it.title)}</h3>
                </div>
                <div class="wp-list-side">
                  <span class="wp-status-tag ${statusToneClass(it.status)}">${esc(it.status)}</span>
                </div>
              </div>`
              )
              .join('')}
          </div>
        </section>
      </div>
    `;

    $('#adigo-pol-form', hostEl).onsubmit = async (e) => {
      e.preventDefault();
      const res = await updateAdigoPolicy(policy.code, {
        status: $('#pol-status', hostEl).value,
        version: $('#pol-version', hostEl).value,
        approvedBy: $('#pol-approver', hostEl).value,
        approvedAt: $('#pol-approved-at', hostEl).value,
        summary: $('#pol-summary', hostEl).value,
        content: $('#pol-content', hostEl).value,
      });
      if (res.ok) {
        const flaggedMsg = res.flaggedItems?.length
          ? ` Đã gắn cờ rà soát lại cho ${res.flaggedItems.map((x) => x.code).join(', ')}.`
          : '';
        toast(`Đã lưu ${policy.code} (${res.policy.status}).${flaggedMsg}`);
      }
    };
  };

  const unsub = subscribeAdigoStore(draw);
  hostEl._adigoCleanup?.();
  hostEl._adigoCleanup = unsub;
  draw();
}
