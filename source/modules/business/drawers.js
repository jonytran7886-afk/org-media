'use strict';

import { $, esc } from '../../shared/utils.js';
import { portal } from '../../shared/data-service.js';
import { getBusinessState, saveBusinessState, bizStatusTone } from './state.js';

function ensureDrawer(id) {
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('div');
    el.id = id;
    el.className = 'biz-drawer-backdrop';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.innerHTML = `
      <div class="biz-drawer-panel">
        <div class="biz-drawer-head">
          <div>
            <div class="eyebrow" data-drawer-eyebrow></div>
            <h2 data-drawer-title></h2>
          </div>
          <button type="button" class="iconbtn" data-drawer-close aria-label="Đóng">×</button>
        </div>
        <div class="biz-drawer-body" data-drawer-body></div>
      </div>`;
    document.body.appendChild(el);
    $('[data-drawer-close]', el).onclick = () => el.classList.remove('open');
    el.onclick = (e) => {
      if (e.target === el) el.classList.remove('open');
    };
  }
  return el;
}

export function openChannelDrawer(channelId, onUpdate) {
  const biz = portal.businessStrategy2027;
  const ch = (biz?.salesChannels || []).find((c) => c.id === channelId);
  if (!ch) return;

  const drawer = ensureDrawer('biz-channel-drawer');
  const state = getBusinessState();
  const savedProg = state.channelProgress[ch.id] || ch.executionProgress || 'Chưa cập nhật';
  const progressOpts = ['Chưa cập nhật', 'Đang chuẩn bị danh sách', 'Đang tiếp cận', 'Đang chốt đơn', 'Hoàn thành chỉ tiêu'];

  $('[data-drawer-eyebrow]', drawer).textContent = `QUẢN TRỊ KÊNH KINH DOANH · ${ch.id}`;
  $('[data-drawer-title]', drawer).textContent = `${ch.id} – ${ch.name}`;
  $('[data-drawer-body]', drawer).innerHTML = `
    <div class="biz-drawer-kpis">
      <div class="biz-mini-kpi"><small>Tỷ trọng</small><strong>${ch.sharePct}%</strong></div>
      <div class="biz-mini-kpi"><small>Mục tiêu gà Tết</small><strong>${ch.tetChicken.toLocaleString('vi-VN')} con</strong></div>
      <div class="biz-mini-kpi"><small>Mục tiêu heo Tết</small><strong>${ch.tetPig.toLocaleString('vi-VN')} con</strong></div>
      <div class="biz-mini-kpi"><small>KPI gà/ngày sau Tết</small><strong>${ch.postTetChickenPerDay.toLocaleString('vi-VN')} con/ngày</strong></div>
    </div>

    <div class="biz-drawer-block">
      <div class="biz-kv-row"><span>Nhân viên phụ trách:</span><strong>${esc(ch.assignedStaff)}</strong></div>
      <div class="biz-kv-row"><span>Mạng lưới CTV:</span><span>${esc(ch.ctvNetwork)}</span></div>
      <div class="biz-kv-row"><span>Bình quân tham chiếu (30 ngày):</span><span>${esc(ch.refDailyChicken30)} gà/ngày · ${esc(ch.refDailyPig30)} heo/ngày</span></div>
      <div class="biz-kv-row">
        <label for="biz-ch-prog-${esc(ch.id)}">Tiến độ thực hiện (cục bộ):</label>
        <select id="biz-ch-prog-${esc(ch.id)}" data-ch-progress>
          ${progressOpts.map((o) => `<option ${o === savedProg ? 'selected' : ''}>${esc(o)}</option>`).join('')}
        </select>
      </div>
    </div>

    <div class="biz-drawer-block">
      <h4>Phương thức tiếp cận</h4>
      <ul class="wp-clean-list">${ch.approachMethods.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
      ${ch.id === 'K5' ? '<div class="notice" style="margin-top:8px">Lưu ý tuân thủ: Không mặc định các hội, đoàn thể là đơn vị mua hàng hoặc bảo chứng chất lượng sản phẩm.</div>' : ''}
    </div>

    <div class="biz-drawer-block">
      <h4>Kết quả cần đạt</h4>
      <p>${esc(ch.targetDeliverable)}</p>
    </div>

    <div class="biz-drawer-block">
      <h4>Vấn đề cần xử lý</h4>
      <ul class="wp-clean-list">${ch.issuesToResolve.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    </div>

    <div class="biz-drawer-block">
      <h4>Tài liệu &amp; Công cụ hỗ trợ</h4>
      <div class="biz-tag-wrap">${ch.supportingTools.map((t) => `<span class="biz-chip">${esc(t)}</span>`).join('')}</div>
    </div>

    <div class="biz-drawer-actions">
      <a class="btn primary small" href="#departments/kinh-doanh/channels" data-goto-channels>Xem toàn bộ 6 kênh →</a>
      <a class="btn small" href="#departments/kinh-doanh/kpis" data-goto-kpis>Mở bảng KPI thực tế →</a>
    </div>
  `;

  $('[data-ch-progress]', drawer).onchange = (e) => {
    state.channelProgress[ch.id] = e.target.value;
    saveBusinessState();
    if (typeof onUpdate === 'function') onUpdate();
  };
  $('[data-goto-channels]', drawer).onclick = () => drawer.classList.remove('open');
  $('[data-goto-kpis]', drawer).onclick = () => drawer.classList.remove('open');

  drawer.classList.add('open');
}

export function openLeadDrawer(leadId) {
  const biz = portal.businessStrategy2027;
  const lead = (biz?.departmentResponsibilities || []).find((d) => d.id === leadId);
  if (!lead) return;

  const drawer = ensureDrawer('biz-lead-drawer');
  $('[data-drawer-eyebrow]', drawer).textContent = `PHỐI HỢP PHÒNG BAN · ${lead.department.toUpperCase()}`;
  $('[data-drawer-title]', drawer).textContent = `${lead.department} – ${lead.lead}`;
  $('[data-drawer-body]', drawer).innerHTML = `
    <div class="biz-drawer-block">
      <div class="biz-kv-row"><span>Người chủ trì:</span><strong>${esc(lead.lead)}</strong></div>
      <div class="biz-kv-row"><span>Vai trò:</span><span>${esc(lead.roleTitle)}</span></div>
      <div class="biz-kv-row"><span>Đơn vị phối hợp:</span><span>${esc(lead.coordinatingUnits)}</span></div>
      <div class="biz-kv-row"><span>Thời hạn xác nhận:</span><span>Chưa xác nhận ngày cụ thể (theo mốc Âm lịch)</span></div>
      <div class="biz-kv-row"><span>Trạng thái:</span><span class="wp-status-tag ${bizStatusTone(lead.status)}">${esc(lead.status)}</span></div>
    </div>

    <div class="biz-drawer-block">
      <h4>Nhiệm vụ trọng tâm</h4>
      <p>${esc(lead.summary)}</p>
    </div>

    <div class="biz-drawer-block">
      <h4>Sản phẩm cần bàn giao</h4>
      <ul class="wp-clean-list">${lead.deliverables.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
    </div>

    ${
      lead.detailed16Duties?.length
        ? `
      <div class="biz-drawer-block">
        <h4>16 nhiệm vụ cụ thể của Giám đốc Kinh doanh</h4>
        <ol class="biz-ordered-list">${lead.detailed16Duties.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
      </div>`
        : ''
    }

    <div class="biz-drawer-block">
      <h4>Điều kiện hoàn thành</h4>
      <p>${esc(lead.completionCondition)}</p>
    </div>

    <div class="biz-drawer-actions">
      <a class="btn primary small" href="#departments/kinh-doanh/collaboration" data-goto-collab>Mở Ma trận phối hợp →</a>
      <a class="btn small" href="#departments/kinh-doanh/tasks" data-goto-tasks>Xem đầu việc BIZ-T01..T09 →</a>
    </div>
  `;

  $('[data-goto-collab]', drawer).onclick = () => drawer.classList.remove('open');
  $('[data-goto-tasks]', drawer).onclick = () => drawer.classList.remove('open');

  drawer.classList.add('open');
}
