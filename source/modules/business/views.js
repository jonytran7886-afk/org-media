'use strict';

import { $, $$, esc, toast, exportFile, csv } from '../../shared/utils.js';
import { portal } from '../../shared/data-service.js';
import {
  BIZ_TASK_STATUSES,
  BIZ_APPROVAL_STATUSES,
  BIZ_READINESS_STATUSES,
  getBusinessState,
  saveBusinessState,
  getTaskExec,
  getReadinessStatus,
  getApprovalExec,
  getTrainingExec,
  getChannelKpiActual,
  formatNumberVi,
  bizStatusTone,
} from './state.js';
import { openChannelDrawer, openLeadDrawer } from './drawers.js';

function backBar(sectionGoal) {
  return `
    <div class="biz-subview-bar">
      <a class="btn small" href="#departments/kinh-doanh">← Quay lại Dashboard Kinh doanh</a>
      <span class="muted">${esc(sectionGoal)}</span>
    </div>`;
}

// 1. Mục tiêu & Danh mục sản phẩm + Kiến trúc hệ sinh thái
export function renderProductsView(hostEl) {
  const biz = portal.businessStrategy2027;
  const { businessProducts, ecosystem } = biz;
  hostEl.innerHTML = `
    ${backBar('Phần 01 · Mục tiêu, danh mục sản phẩm & định vị trong hệ sinh thái Organic Việt Nam')}
    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="eyebrow">PHẦN 01 · MỤC TIÊU &amp; DANH MỤC SẢN PHẨM</div>
          <h2>Mục tiêu sản lượng &amp; Quy cách sản phẩm giai đoạn đầu</h2>
        </div>
        <span class="wp-status-tag tone-warn">Trình phê duyệt</span>
      </div>
      <p>${esc(businessProducts.overview)}</p>
      <div class="biz-kpi-strip" style="margin:14px 0">
        <div class="biz-kpi-mini"><span class="biz-badge-target">Mục tiêu Tết</span><strong>10.000 con gà</strong><small>Gà Kiến · Gà Cỏ · Gà Mía</small></div>
        <div class="biz-kpi-mini"><span class="biz-badge-target">Mục tiêu Tết</span><strong>500 con heo</strong><small>Thịt heo mô hình thảo dược</small></div>
        <div class="biz-kpi-mini"><span class="biz-badge-target">KPI sau Tết</span><strong>1.000 con gà/ngày</strong><small>Duy trì phân phối song song heo</small></div>
      </div>

      <div class="dashboard-grid" style="margin-bottom:0">
        ${businessProducts.groups
          .map(
            (g) => `
          <div class="biz-inner-card">
            <h3>${esc(g.name)}</h3>
            <p><strong>Chủng loại:</strong> ${esc(g.variants.join(' · '))}</p>
            <p><strong>Quy cách giai đoạn đầu:</strong></p>
            <ul class="wp-clean-list">${g.specsPhase1.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
            <div class="biz-card-meta-line">
              <span>Mục tiêu Tết: <strong>${esc(g.tetTarget)}</strong></span>
              <span>Sau Tết: <strong>${esc(g.postTetTarget)}</strong></span>
            </div>
          </div>`
          )
          .join('')}
      </div>

      <div class="biz-warning-box" style="margin-top:16px">
        <strong>Thông số kỹ thuật &amp; thương mại CHƯA tự thiết lập (Chờ xác nhận chuyên môn):</strong>
        <span>${esc(businessProducts.unconfirmedSpecs.join(' · '))}. ${esc(businessProducts.unconfirmedNote)}</span>
      </div>

      <h3 style="margin:18px 0 8px">5 Nguyên tắc kinh doanh cốt lõi</h3>
      <ul class="wp-clean-list">${businessProducts.principles.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
    </section>

    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="eyebrow">KIẾN TRÚC HỆ SINH THÁI · ORGANIC VIỆT NAM</div>
          <h2>Vai trò Kinh doanh trong chuỗi giá trị</h2>
        </div>
        <code>${esc(ecosystem.formula)}</code>
      </div>
      <div class="cards">
        ${ecosystem.components
          .map(
            (c) => `
          <div class="tile">
            <strong>${esc(c.name)}</strong>
            <div class="muted" style="font-size:11px;margin-top:2px">${esc(c.role)}</div>
            <p>${esc(c.description)}</p>
          </div>`
          )
          .join('')}
      </div>
      <div class="notice" style="margin-top:14px">
        <strong>Ranh giới điều hành:</strong>
        ${ecosystem.governanceBoundaries.map((b) => `<div>• ${esc(b)}</div>`).join('')}
      </div>
    </section>
  `;
}

// 2. Danh mục kế hoạch trọng điểm & Chiến dịch Tết
export function renderPlansCatalogView(hostEl, focus = 'all') {
  const biz = portal.businessStrategy2027;
  const { meta, featuredPlans, businessProducts, salesChannels } = biz;
  hostEl.innerHTML = `
    ${backBar(focus === 'tet' ? 'Kế hoạch trọng điểm 01 · Chiến dịch Tết Đinh Mùi 2027' : 'Danh mục kế hoạch kinh doanh hiện có')}
    ${
      focus === 'tet'
        ? `
      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="eyebrow">CHIẾN DỊCH KINH DOANH TẾT ĐINH MÙI 2027</div>
            <h2>Tổng quan chiến dịch mùa vụ Tết Đinh Mùi 2027</h2>
          </div>
          <span class="wp-status-tag tone-warn">${esc(meta.statusShort)}</span>
        </div>
        <div class="biz-kpi-strip" style="margin-bottom:16px">
          <div class="biz-kpi-mini"><span class="biz-badge-target">Mục tiêu</span><strong>10.000 con gà</strong><small>Nguyên con, làm sạch, hút chân không</small></div>
          <div class="biz-kpi-mini"><span class="biz-badge-target">Mục tiêu</span><strong>500 con heo</strong><small>Theo phương án sản xuất duyệt</small></div>
          <div class="biz-kpi-mini"><span class="biz-badge-target">Đề xuất</span><strong>6 kênh · 6 NVKD</strong><small>+ Mạng lưới CTV hoa hồng</small></div>
          <div class="biz-kpi-mini"><span class="biz-badge-target">Thanh toán</span><strong>Đặt cọc 30%</strong><small>70% còn lại khi nghiệm thu</small></div>
        </div>
        <p><strong>Chuỗi phối hợp bắt buộc:</strong> Lập kế hoạch &amp; tuyển dụng (Tháng 10 ÂL) → Chốt đơn &amp; đặt cọc 30% (Tháng 11 ÂL) → Xác nhận nguồn hàng Trang trại → Giao 3 đợt tháng Chạp (Đầu / Giữa / Cuối tháng 12 ÂL).</p>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px">
          <a class="btn primary small" href="#departments/kinh-doanh/channels">Phân bổ 6 kênh chi tiết →</a>
          <a class="btn small" href="#departments/kinh-doanh/timeline">Lộ trình Âm lịch 5 giai đoạn →</a>
          <a class="btn small" href="#departments/kinh-doanh/supply-delivery">Bảo đảm nguồn hàng &amp; 3 đợt giao →</a>
          <a class="btn small" href="#departments/kinh-doanh/kpis">KPI 6 nhân viên →</a>
        </div>
      </section>`
        : `
      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="eyebrow">DANH MỤC KẾ HOẠCH · ${esc(meta.id)}</div>
            <h2>Cấu trúc 2 cấp độ kế hoạch Phòng Kinh doanh 2027</h2>
          </div>
          <a class="btn primary small" href="#departments/kinh-doanh/full-plan">Đọc toàn văn 11 phần →</a>
        </div>
        <div class="notice">${esc(meta.scopeLevelNote)}</div>
        <div class="biz-featured-grid">
          ${featuredPlans
            .map(
              (fp, idx) => `
            <div class="biz-featured-card">
              <div class="biz-featured-banner ${idx === 0 ? 'banner-tet' : 'banner-post'}">
                <span class="biz-featured-tag">${esc(fp.tag)}</span>
                <h3>${esc(fp.title)}</h3>
                <div class="biz-featured-metric">${esc(fp.metricHighlight)}</div>
              </div>
              <div class="biz-featured-body">
                <ul class="wp-clean-list">${fp.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>
                <a class="btn primary" href="${esc(fp.route)}">${esc(fp.ctaLabel)} →</a>
              </div>
            </div>`
            )
            .join('')}
        </div>
        <div class="biz-inner-card" style="margin-top:16px">
          <h3>Kế hoạch Q2, Q3, Q4/2027 &amp; Chiến lược kinh doanh dài hạn</h3>
          <p class="muted" style="margin:0">Trạng thái: <span class="wp-status-tag tone-muted">Chưa cập nhật</span> – Các kế hoạch kinh doanh quý II, quý III, quý IV và chiến lược dài hạn sẽ được bổ sung sau khi Ban Tổng Giám đốc phê duyệt định hướng tiếp theo.</p>
        </div>
      </section>`
    }

    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="eyebrow">TỔNG HỢP CHỈ TIÊU 6 KÊNH</div>
          <h2>Phân bổ sản lượng mục tiêu Tết &amp; Sau Tết</h2>
        </div>
        <a href="#departments/kinh-doanh/channels" class="textlink">Mở quản trị kênh →</a>
      </div>
      <div class="table-scroll">
        <table class="tracker-table">
          <thead>
            <tr><th>Mã</th><th>Kênh khách hàng</th><th style="text-align:right">Tỷ trọng</th><th style="text-align:right">Gà dịp Tết</th><th style="text-align:right">Heo dịp Tết</th><th style="text-align:right">KPI gà/ngày sau Tết</th></tr>
          </thead>
          <tbody>
            ${salesChannels
              .map(
                (c) => `
              <tr>
                <td><code>${esc(c.id)}</code></td>
                <td><button type="button" class="wp-link-btn" data-open-channel="${esc(c.id)}">${esc(c.name)}</button></td>
                <td style="text-align:right">${c.sharePct}%</td>
                <td style="text-align:right">${c.tetChicken.toLocaleString('vi-VN')}</td>
                <td style="text-align:right">${c.tetPig.toLocaleString('vi-VN')}</td>
                <td style="text-align:right">${c.postTetChickenPerDay.toLocaleString('vi-VN')}</td>
              </tr>`
              )
              .join('')}
            <tr class="biz-total-row">
              <td><strong>Tổng</strong></td><td>6 kênh</td><td style="text-align:right"><strong>100%</strong></td>
              <td style="text-align:right"><strong>10.000</strong></td><td style="text-align:right"><strong>500</strong></td><td style="text-align:right"><strong>1.000</strong></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  `;
  $$('[data-open-channel]', hostEl).forEach((b) => {
    b.onclick = () => openChannelDrawer(b.dataset.openChannel);
  });
}

// 3. 6 Kênh kinh doanh + Kế hoạch tiếp cận thị trường
export function renderChannelsView(hostEl, showApproachFocus = false) {
  const biz = portal.businessStrategy2027;
  const { salesChannels, channelGeneralSteps, channelOwnershipRule } = biz;
  const state = getBusinessState();

  hostEl.innerHTML = `
    ${backBar(showApproachFocus ? 'Phần 03 · Kế hoạch tiếp cận và khai thác 6 tệp khách hàng' : 'Phần 02 · Quản trị 6 kênh kinh doanh (Channel Management)')}
    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="eyebrow">CHANNEL MANAGEMENT · K1 – K6</div>
          <h2>${showApproachFocus ? 'Kế hoạch tiếp cận và khai thác 6 tệp khách hàng' : 'Phân bổ chỉ tiêu & Quản trị 6 kênh kinh doanh'}</h2>
        </div>
        <span class="wp-status-tag tone-warn">Tổng 100% · 10.000 gà · 500 heo</span>
      </div>
      <div class="notice">
        <strong>Nguyên tắc phân công:</strong> Mỗi kênh có 01 nhân viên kinh doanh chính thức phụ trách trực tiếp và tự xây dựng mạng lưới CTV (hiện chưa phân công tên cá nhân và chưa ấn định số CTV bắt buộc). <strong>Quy tắc chống trùng lặp:</strong> ${esc(channelOwnershipRule)}
      </div>

      <div class="biz-channel-grid">
        ${salesChannels
          .map((c) => {
            const prog = state.channelProgress[c.id] || c.executionProgress || 'Chưa cập nhật';
            return `
          <article class="biz-channel-card">
            <div class="biz-channel-head">
              <div>
                <span class="camp-badge">${esc(c.id)} · ${c.sharePct}%</span>
                <h3>${esc(c.name)}</h3>
              </div>
              <span class="wp-status-tag ${bizStatusTone(prog)}">${esc(prog)}</span>
            </div>
            <div class="biz-channel-nums">
              <div><small>Gà Tết</small><strong>${c.tetChicken.toLocaleString('vi-VN')}</strong></div>
              <div><small>Heo Tết</small><strong>${c.tetPig.toLocaleString('vi-VN')}</strong></div>
              <div><small>Sau Tết/ngày</small><strong>${c.postTetChickenPerDay}</strong></div>
            </div>
            <p class="muted" style="font-size:12px;margin:8px 0"><strong>Nhân sự:</strong> ${esc(c.assignedStaff)}</p>
            <h4 style="margin:8px 0 4px">Phương thức tiếp cận</h4>
            <ul class="wp-clean-list">${c.approachMethods.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
            ${c.id === 'K5' ? '<p class="biz-inline-warn">Không mặc định hội, đoàn thể là đơn vị mua hàng hoặc bảo chứng chất lượng.</p>' : ''}
            <div class="biz-channel-foot">
              <button type="button" class="btn small primary" data-open-channel="${esc(c.id)}">Chi tiết 13 chỉ tiêu kênh →</button>
            </div>
          </article>`;
          })
          .join('')}
      </div>
    </section>

    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="eyebrow">NGUYÊN TẮC TRIỂN KHAI CHUNG</div>
          <h2>6 bước tiếp cận khách hàng bắt buộc cho mỗi nhân viên</h2>
        </div>
      </div>
      <div class="steps">
        ${channelGeneralSteps
          .map(
            (s, idx) => `
          <div class="step">
            <span class="stepnum">${String(idx + 1).padStart(2, '0')}</span>
            <div><strong>${esc(s)}</strong></div>
          </div>`
          )
          .join('')}
      </div>
      <div class="notice" style="margin-top:12px"><strong>Quy tắc đầu mối:</strong> ${esc(channelOwnershipRule)}</div>
    </section>
  `;

  $$('[data-open-channel]', hostEl).forEach((b) => {
    b.onclick = () => openChannelDrawer(b.dataset.openChannel, () => renderChannelsView(hostEl, showApproachFocus));
  });
}

// 4. KPI & Sản lượng + Nhân sự & CTV
export function renderKpisAndHrView(hostEl, focus = 'kpis') {
  const biz = portal.businessStrategy2027;
  const { salesChannels, salesKpis } = biz;
  const state = getBusinessState();

  function renderDynamicTable(days) {
    const safeDays = Math.max(1, Math.min(180, Math.round(Number(days) || 30)));
    const totCh = salesChannels.reduce((a, c) => a + c.tetChicken / safeDays, 0);
    const totPg = salesChannels.reduce((a, c) => a + c.tetPig / safeDays, 0);
    return `
      <div class="table-scroll">
        <table class="tracker-table">
          <thead>
            <tr>
              <th>Kênh</th>
              <th>Tệp khách hàng</th>
              <th style="text-align:right">Mục tiêu gà</th>
              <th style="text-align:right">Gà/ngày (PDF 30N)</th>
              <th style="text-align:right">Gà/ngày tính (${safeDays}N)</th>
              <th style="text-align:right">Mục tiêu heo</th>
              <th style="text-align:right">Heo/ngày (PDF 30N)</th>
              <th style="text-align:right">Heo/ngày tính (${safeDays}N)</th>
            </tr>
          </thead>
          <tbody>
            ${salesChannels
              .map(
                (c) => `
              <tr>
                <td><code>${esc(c.id)}</code></td>
                <td>${esc(c.name)}</td>
                <td style="text-align:right">${c.tetChicken.toLocaleString('vi-VN')}</td>
                <td style="text-align:right">${esc(c.refDailyChicken30)}</td>
                <td style="text-align:right"><strong>${formatNumberVi(c.tetChicken / safeDays, 2)}</strong></td>
                <td style="text-align:right">${c.tetPig.toLocaleString('vi-VN')}</td>
                <td style="text-align:right">${esc(c.refDailyPig30)}</td>
                <td style="text-align:right"><strong>${formatNumberVi(c.tetPig / safeDays, 2)}</strong></td>
              </tr>`
              )
              .join('')}
            <tr class="biz-total-row">
              <td><strong>Tổng</strong></td>
              <td>6 kênh</td>
              <td style="text-align:right"><strong>10.000</strong></td>
              <td style="text-align:right"><strong>336</strong></td>
              <td style="text-align:right"><strong>${formatNumberVi(totCh, 2)}</strong></td>
              <td style="text-align:right"><strong>500</strong></td>
              <td style="text-align:right"><strong>17</strong></td>
              <td style="text-align:right"><strong>${formatNumberVi(totPg, 2)}</strong></td>
            </tr>
          </tbody>
        </table>
      </div>`;
  }

  hostEl.innerHTML = `
    ${backBar(focus === 'hr' ? 'Tổ chức nhân sự 6 NVKD chính thức, mạng lưới CTV & chi phí lương tham chiếu' : 'Phần 04 · KPI cho 6 nhân viên kinh doanh & Theo dõi kết quả thực tế')}
    ${
      focus === 'hr'
        ? ''
        : `
      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="eyebrow">KPI THAM CHIẾU CHIẾN DỊCH TẾT &amp; BẢNG TÍNH ĐỘNG</div>
            <h2>Bảng KPI bình quân tham chiếu (Giữ nguyên số liệu PDF + Tính động theo số ngày)</h2>
          </div>
          <label class="field biz-inline-input">
            <span>Số ngày bán dự kiến:</span>
            <input type="number" id="biz-kpi-days" min="1" max="180" value="${esc(state.sellingDays || 30)}">
          </label>
        </div>
        <div class="biz-warning-box" style="margin-bottom:14px">
          <strong>Lưu ý sai khác đơn vị trong tài liệu gốc:</strong>
          <span>${esc(salesKpis.unitDiscrepancyNote)}</span>
        </div>
        <div id="biz-kpi-dynamic-wrap">${renderDynamicTable(state.sellingDays || 30)}</div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="eyebrow">BẢNG THEO DÕI KẾT QUẢ THỰC TẾ THEO KÊNH</div>
            <h2>Bảng KPI điều hành (Mặc định chưa cập nhật · Lưu cục bộ trên trình duyệt)</h2>
          </div>
          <button type="button" class="btn small" id="biz-export-kpi">Xuất CSV KPI</button>
        </div>
        <div class="notice">Các cột kết quả thực tế mặc định để trống / <strong>Chưa cập nhật</strong>, không tự sinh số liệu demo. Chỉ cập nhật khi có báo cáo thực tế từ đội ngũ kinh doanh.</div>
        <div class="table-scroll">
          <table class="tracker-table biz-kpi-actual-table">
            <thead>
              <tr>
                <th>Kênh</th>
                <th>NV phụ trách</th>
                <th style="text-align:right">Chỉ tiêu gà</th>
                <th style="text-align:right">Chỉ tiêu heo</th>
                <th>KH tiềm năng</th>
                <th>Đơn xác nhận</th>
                <th>Đơn đã cọc</th>
                <th>SL giao thành công</th>
                <th>Doanh số thực tế</th>
                <th>Tỷ lệ HT</th>
                <th>CTV hoạt động</th>
                <th>Ghi chú</th>
              </tr>
            </thead>
            <tbody>
              ${salesChannels
                .map((c) => {
                  const act = getChannelKpiActual(c.id);
                  const deliv = Number(act.deliveredQty);
                  const pct = act.deliveredQty !== '' && Number.isFinite(deliv) ? `${formatNumberVi((deliv / c.tetChicken) * 100, 1)}%` : 'Chưa cập nhật';
                  return `
                <tr data-kpi-ch="${esc(c.id)}">
                  <td><code>${esc(c.id)}</code><div class="muted">${esc(c.name)}</div></td>
                  <td><input type="text" data-kpi-field="staff" value="${esc(act.staff)}" placeholder="Chưa phân công"></td>
                  <td style="text-align:right"><strong>${c.tetChicken.toLocaleString('vi-VN')}</strong></td>
                  <td style="text-align:right"><strong>${c.tetPig.toLocaleString('vi-VN')}</strong></td>
                  <td><input type="number" min="0" data-kpi-field="leads" value="${esc(act.leads)}" placeholder="Chưa cập nhật"></td>
                  <td><input type="number" min="0" data-kpi-field="confirmedOrders" value="${esc(act.confirmedOrders)}" placeholder="Chưa cập nhật"></td>
                  <td><input type="number" min="0" data-kpi-field="depositedOrders" value="${esc(act.depositedOrders)}" placeholder="Chưa cập nhật"></td>
                  <td><input type="number" min="0" data-kpi-field="deliveredQty" value="${esc(act.deliveredQty)}" placeholder="Chưa cập nhật"></td>
                  <td><input type="text" data-kpi-field="revenue" value="${esc(act.revenue)}" placeholder="Chưa cập nhật"></td>
                  <td data-kpi-pct>${esc(pct)}</td>
                  <td><input type="number" min="0" data-kpi-field="activeCtv" value="${esc(act.activeCtv)}" placeholder="Chưa cập nhật"></td>
                  <td><input type="text" data-kpi-field="note" value="${esc(act.note)}" placeholder="Ghi chú"></td>
                </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="eyebrow">9 CHỈ TIÊU QUẢN TRỊ ĐỐI VỚI MỖI NHÂN VIÊN</div>
            <h2>Tiêu chuẩn đánh giá thực thi hằng ngày / hằng tuần</h2>
          </div>
        </div>
        <div class="steps">
          ${salesKpis.managementKpis.map((k, i) => `<div class="step"><span class="stepnum">${String(i + 1).padStart(2, '0')}</span><div><strong>${esc(k)}</strong></div></div>`).join('')}
        </div>
        <div class="notice" style="margin-top:12px">${esc(salesKpis.managementKpiConstraint)}</div>
      </section>`
    }

    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="eyebrow">NHÂN SỰ KINH DOANH · CỘNG TÁC VIÊN · CHI PHÍ LƯƠNG THAM CHIẾU</div>
          <h2>Tổ chức bộ máy 06 nhân viên &amp; Mạng lưới CTV</h2>
        </div>
        <span class="wp-status-tag tone-warn">Chờ phê duyệt chính sách</span>
      </div>
      <div class="dashboard-grid" style="margin-bottom:0">
        <div class="biz-inner-card">
          <h3>06 Nhân viên kinh doanh chính thức</h3>
          <ul class="wp-clean-list">${salesKpis.hrPolicy.repTerms.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
          <p class="muted" style="margin-top:8px">Mỗi nhân viên chịu trách nhiệm trực tiếp một kênh từ K1 đến K6 (chưa gán tên cá nhân khi chưa tuyển dụng xong).</p>
        </div>
        <div class="biz-inner-card">
          <h3>Mạng lưới Cộng tác viên (CTV)</h3>
          <ul class="wp-clean-list">${salesKpis.hrPolicy.ctvTerms.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
          <p class="muted" style="margin-top:8px">${esc(salesKpis.hrPolicy.policyNote)}</p>
        </div>
      </div>

      <div class="biz-salary-box">
        <div>
          <div class="eyebrow">CHI PHÍ LƯƠNG CỐ ĐỊNH THAM CHIẾU (KHÔNG PHẢI TỔNG NGÂN SÁCH)</div>
          <div class="biz-salary-formula">6 nhân viên × 8.000.000 đồng = <strong>48.000.000 đồng/tháng</strong></div>
          <p style="margin:6px 0 0">${esc(salesKpis.hrPolicy.budgetWarning)}</p>
        </div>
        <div>
          <strong>8 nhóm chi phí KHÔNG bao gồm trong 48 triệu đồng/tháng:</strong>
          <div class="biz-tag-wrap" style="margin-top:6px">
            ${salesKpis.hrPolicy.salaryExclusions.map((ex) => `<span class="biz-chip">${esc(ex)}</span>`).join('')}
          </div>
        </div>
      </div>
    </section>
  `;

  const daysInput = $('#biz-kpi-days', hostEl);
  if (daysInput) {
    daysInput.oninput = (e) => {
      const val = Math.max(1, Math.min(180, Math.round(Number(e.target.value) || 30)));
      state.sellingDays = val;
      saveBusinessState();
      $('#biz-kpi-dynamic-wrap', hostEl).innerHTML = renderDynamicTable(val);
    };
  }

  $$('[data-kpi-ch]', hostEl).forEach((row) => {
    const cid = row.dataset.kpiCh;
    const ch = salesChannels.find((x) => x.id === cid);
    $$('[data-kpi-field]', row).forEach((inp) => {
      inp.oninput = () => {
        if (!state.kpiActuals[cid]) state.kpiActuals[cid] = {};
        state.kpiActuals[cid][inp.dataset.kpiField] = inp.value;
        saveBusinessState();
        if (inp.dataset.kpiField === 'deliveredQty' && ch) {
          const deliv = Number(inp.value);
          $('[data-kpi-pct]', row).textContent =
            inp.value !== '' && Number.isFinite(deliv) ? `${formatNumberVi((deliv / ch.tetChicken) * 100, 1)}%` : 'Chưa cập nhật';
        }
      };
    });
  });

  $('#biz-export-kpi', hostEl)?.addEventListener('click', () => {
    exportFile(
      'OrganicVN-Kinh-doanh-KPI-2027.csv',
      csv([
        ['Kênh', 'Tên kênh', 'NV phụ trách', 'Chỉ tiêu gà', 'Chỉ tiêu heo', 'KH tiềm năng', 'Đơn xác nhận', 'Đơn đã cọc', 'SL giao thành công', 'Doanh số thực tế', 'Số CTV hoạt động', 'Ghi chú'],
        ...salesChannels.map((c) => {
          const act = getChannelKpiActual(c.id);
          return [
            c.id,
            c.name,
            act.staff || 'Chưa phân công',
            c.tetChicken,
            c.tetPig,
            act.leads || 'Chưa cập nhật',
            act.confirmedOrders || 'Chưa cập nhật',
            act.depositedOrders || 'Chưa cập nhật',
            act.deliveredQty || 'Chưa cập nhật',
            act.revenue || 'Chưa cập nhật',
            act.activeCtv || 'Chưa cập nhật',
            act.note || '',
          ];
        }),
      ]),
      'text/csv;charset=utf-8'
    );
  });
}

// 5. Quy trình bán hàng 6 bước + Payment Calculator + Quy định đổi trả
export function renderSalesProcessView(hostEl) {
  const biz = portal.businessStrategy2027;
  const { salesProcess } = biz;
  const state = getBusinessState();

  function renderCalcOutput(rawVal) {
    const clean = String(rawVal ?? '').replace(/[^\d.]/g, '');
    if (!clean) {
      return `
        <div class="biz-calc-results">
          <div class="biz-calc-box"><small>Tiền đặt cọc (30%)</small><strong>Chưa nhập giá trị đơn</strong></div>
          <div class="biz-calc-box"><small>Thanh toán còn lại (70%)</small><strong>Chưa nhập giá trị đơn</strong></div>
        </div>`;
    }
    const amt = Number(clean);
    if (!Number.isFinite(amt) || amt <= 0) {
      return `
        <div class="biz-calc-results">
          <div class="biz-calc-box"><small>Tiền đặt cọc (30%)</small><strong>0 đ</strong></div>
          <div class="biz-calc-box"><small>Thanh toán còn lại (70%)</small><strong>0 đ</strong></div>
        </div>`;
    }
    const dep = Math.round(amt * 0.3);
    const rem = amt - dep;
    return `
      <div class="biz-calc-results">
        <div class="biz-calc-box"><small>Tiền đặt cọc (30%)</small><strong>${dep.toLocaleString('vi-VN')} đ</strong></div>
        <div class="biz-calc-box"><small>Thanh toán còn lại khi nghiệm thu (70%)</small><strong>${rem.toLocaleString('vi-VN')} đ</strong></div>
      </div>`;
  }

  hostEl.innerHTML = `
    ${backBar('Phần 05 · Quy trình bán hàng 6 bước, đặt cọc 30%, thanh toán 70% & quy định đổi trả')}
    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="eyebrow">QUY TRÌNH BÁN HÀNG 6 BƯỚC</div>
          <h2>Stepper quy trình thương mại &amp; đối soát đơn hàng</h2>
        </div>
        <span class="wp-status-tag tone-warn">Bán theo đơn đặt trước · Cọc 30%</span>
      </div>
      <div class="biz-stepper">
        ${salesProcess.steps
          .map(
            (st) => `
          <div class="biz-step-card">
            <div class="biz-step-num">Bước ${st.step}</div>
            <h3>${esc(st.title)}</h3>
            <ul class="wp-clean-list">${st.details.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
          </div>`
          )
          .join('')}
      </div>
    </section>

    <div class="dashboard-grid">
      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="eyebrow">CÔNG CỤ MINH HỌA THANH TOÁN (30% / 70%)</div>
            <h2>Payment Calculator (Minh họa nội bộ)</h2>
          </div>
        </div>
        <p class="muted">Không tự nhập sẵn giá trị đơn hàng giả định. Đây là công cụ tính toán minh họa theo tỷ lệ đặt cọc 30% + thanh toán 70% = 100%, không thực hiện giao dịch thanh toán thực tế.</p>
        <label class="field" style="margin:12px 0">
          <span>Giá trị đơn hàng minh họa (VNĐ)</span>
          <input type="number" min="0" step="10000" id="biz-pay-input" value="${esc(state.paymentOrderValue || '')}" placeholder="Nhập giá trị đơn hàng (VNĐ) để tính thử...">
        </label>
        <div id="biz-pay-output">${renderCalcOutput(state.paymentOrderValue)}</div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="eyebrow">QUY ĐỊNH ĐỔI TRẢ ĐỀ XUẤT</div>
            <h2>Nguyên tắc tiếp nhận &amp; xử lý khiếu nại sản phẩm</h2>
          </div>
          <span class="wp-status-tag tone-warn">Chờ Pháp chế xác nhận</span>
        </div>
        <ul class="wp-clean-list">${salesProcess.returnPolicy.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
        <div class="biz-warning-box" style="margin-top:12px">
          <strong>Lưu ý pháp lý:</strong>
          <span>${esc(salesProcess.returnPolicy.statusNote)}</span>
        </div>
      </section>
    </div>
  `;

  $('#biz-pay-input', hostEl).oninput = (e) => {
    state.paymentOrderValue = e.target.value;
    saveBusinessState();
    $('#biz-pay-output', hostEl).innerHTML = renderCalcOutput(e.target.value);
  };
}

// 6. Lộ trình kinh doanh theo Âm lịch (5 giai đoạn)
export function renderTimelineView(hostEl) {
  const biz = portal.businessStrategy2027;
  const { businessTimeline } = biz;
  hostEl.innerHTML = `
    ${backBar('Phần 06 · Lộ trình triển khai kinh doanh Tết theo Âm lịch (5 giai đoạn)')}
    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="eyebrow">LỘ TRÌNH ÂM LỊCH · TẾT ĐINH MÙI 2027</div>
          <h2>5 giai đoạn triển khai từ Tháng 10 ÂL đến Sau Tết</h2>
        </div>
      </div>
      <div class="notice">${esc(businessTimeline.calendarWarning)}</div>
      <div class="biz-timeline-list">
        ${businessTimeline.phases
          .map(
            (ph, idx) => `
          <div class="biz-timeline-item">
            <div class="biz-timeline-badge">
              <span>${esc(ph.code)}</span>
              <strong>${esc(ph.lunarPeriod)}</strong>
            </div>
            <div class="biz-timeline-card">
              <h3>${idx + 1}. ${esc(ph.title)}</h3>
              <ul class="wp-clean-list">${ph.tasks.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
            </div>
          </div>`
          )
          .join('')}
      </div>
      <h3 style="margin:18px 0 8px">Nguyên tắc điều phối sản lượng</h3>
      <ul class="wp-clean-list">${businessTimeline.coordinationRules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
    </section>
  `;
}

// 7. Kế hoạch bảo đảm nguồn hàng & Giao hàng đầu tháng Chạp
export function renderSupplyDeliveryView(hostEl) {
  const biz = portal.businessStrategy2027;
  const { supplyReadiness } = biz;
  const state = getBusinessState();

  hostEl.innerHTML = `
    ${backBar('Phần 07 · Kế hoạch bảo đảm nguồn hàng và giao hàng từ đầu tháng 12 âm lịch')}
    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="eyebrow">MODULE TRỌNG ĐIỂM · GIAO HÀNG TỪ ĐẦU THÁNG CHẠP</div>
          <h2>Vì sao cần sẵn sàng nguồn cung từ đầu tháng 12 Âm lịch</h2>
        </div>
        <span class="wp-status-tag tone-warn">Chờ xác nhận Trang trại</span>
      </div>
      <p>${esc(supplyReadiness.earlyDecReasons.keyMessage)}</p>
      <div class="dashboard-grid" style="margin-bottom:0">
        <div class="biz-inner-card">
          <h3>Dịp cao điểm tiêu thụ</h3>
          <div class="biz-tag-wrap">${supplyReadiness.earlyDecReasons.occasions.map((o) => `<span class="biz-chip">${esc(o)}</span>`).join('')}</div>
          <h4 style="margin:12px 0 6px">Nhóm khách hàng ưu tiên tiếp cận từ T10–T11 ÂL</h4>
          <div class="biz-tag-wrap">${supplyReadiness.earlyDecReasons.customerGroups.map((g) => `<span class="biz-chip">${esc(g)}</span>`).join('')}</div>
        </div>
        <div class="biz-inner-card">
          <h3>07 nội dung bắt buộc xác nhận với Sản xuất/Trang trại</h3>
          <ol class="biz-ordered-list">${supplyReadiness.farmConfirmationItems.map((i) => `<li>${esc(i)}</li>`).join('')}</ol>
          <p class="muted" style="margin:8px 0 0">${esc(supplyReadiness.farmConfirmationDisclaimer)}</p>
        </div>
      </div>
      <div class="biz-warning-box" style="margin-top:16px">
        <strong>Yêu cầu Ban Tổng Giám đốc chỉ đạo:</strong>
        <span>${esc(supplyReadiness.bgdDirectiveNote)}</span>
      </div>
    </section>

    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="eyebrow">KẾ HOẠCH GIAO HÀNG THEO 3 ĐỢT THÁNG CHẠP</div>
          <h2>Phân kỳ giao hàng &amp; Phối hợp 5 bộ phận</h2>
        </div>
      </div>
      <div class="table-scroll">
        <table class="tracker-table">
          <thead><tr><th>Đợt</th><th>Thời gian (Âm lịch)</th><th>Đối tượng ưu tiên</th><th>Nguyên tắc phân bổ số lượng</th></tr></thead>
          <tbody>
            ${supplyReadiness.deliveryWaves
              .map(
                (w) => `
              <tr>
                <td><strong>${esc(w.wave)}</strong></td>
                <td>${esc(w.timing)}</td>
                <td>${esc(w.priorityTargets)}</td>
                <td>${esc(w.allocationRule)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
      <p class="muted" style="margin-top:8px">${esc(supplyReadiness.waveDisclaimer)}</p>

      <h3 style="margin:18px 0 10px">Trách nhiệm phối hợp 5 bộ phận</h3>
      <div class="cards">
        ${supplyReadiness.coordinationDepts
          .map(
            (cd) => `
          <div class="tile">
            <strong>${esc(cd.dept)}</strong>
            <ul class="wp-clean-list" style="margin-top:6px">${cd.duties.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
          </div>`
          )
          .join('')}
      </div>
    </section>

    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="eyebrow">SUPPLY READINESS DASHBOARD</div>
          <h2>Bảng theo dõi mức độ sẵn sàng nguồn cung theo đợt / lứa</h2>
        </div>
      </div>
      <div class="notice">Dữ liệu xác nhận nguồn cung chưa có thực tế nên mặc định là <strong>Chờ xác nhận</strong>. Không tự giả lập số lượng xuất đàn hay công suất giao nhận.</div>
      <div class="table-scroll">
        <table class="tracker-table">
          <thead>
            <tr>
              <th>Mã lứa / Đợt</th>
              <th>Loại sản phẩm</th>
              <th>SL mục tiêu</th>
              <th>SL đủ ĐK xác nhận</th>
              <th>Ngày xuất dự kiến</th>
              <th>Ngày xuất xác nhận</th>
              <th>NL xử lý &amp; đóng gói</th>
              <th>NL bảo quản</th>
              <th>NL giao hàng</th>
              <th>SL đã phân bổ</th>
              <th>SL có thể nhận đơn</th>
              <th>Người xác nhận</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            ${supplyReadiness.readinessSlots
              .map((sl) => {
                const sv = state.supplySlots[sl.batchCode] || {};
                const status = sv.status || sl.status;
                return `
              <tr data-supply-code="${esc(sl.batchCode)}">
                <td><code>${esc(sl.batchCode)}</code></td>
                <td>${esc(sl.productType)}</td>
                <td>${esc(sl.targetQty)}</td>
                <td><input type="text" data-sp-field="confirmedQty" value="${esc(sv.confirmedQty || '')}" placeholder="Chờ xác nhận"></td>
                <td>${esc(sl.expectedDate)}</td>
                <td><input type="text" data-sp-field="confirmedDate" value="${esc(sv.confirmedDate || '')}" placeholder="Chờ xác nhận"></td>
                <td><input type="text" data-sp-field="processingCap" value="${esc(sv.processingCap || '')}" placeholder="Chờ xác nhận"></td>
                <td><input type="text" data-sp-field="storageCap" value="${esc(sv.storageCap || '')}" placeholder="Chờ xác nhận"></td>
                <td><input type="text" data-sp-field="deliveryCap" value="${esc(sv.deliveryCap || '')}" placeholder="Chờ xác nhận"></td>
                <td><input type="text" data-sp-field="allocatedQty" value="${esc(sv.allocatedQty || '')}" placeholder="Chờ xác nhận"></td>
                <td><input type="text" data-sp-field="availableForOrder" value="${esc(sv.availableForOrder || '')}" placeholder="Chờ xác nhận"></td>
                <td><input type="text" data-sp-field="confirmedBy" value="${esc(sv.confirmedBy || '')}" placeholder="Chưa xác nhận"></td>
                <td>
                  <select data-sp-field="status">
                    ${['Chờ xác nhận', 'Đang rà soát', 'Đủ điều kiện', 'Thiếu nguồn / Cần dự phòng'].map((opt) => `<option ${opt === status ? 'selected' : ''}>${esc(opt)}</option>`).join('')}
                  </select>
                </td>
              </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;

  $$('[data-supply-code]', hostEl).forEach((row) => {
    const code = row.dataset.supplyCode;
    $$('[data-sp-field]', row).forEach((el) => {
      el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => {
        if (!state.supplySlots[code]) state.supplySlots[code] = {};
        state.supplySlots[code][el.dataset.spField] = el.value;
        saveBusinessState();
      });
    });
  });
}

// 8. 4 Tab hoàn thiện chính sách giá, hồ sơ sản phẩm, truyền thông & đào tạo (Phần 10)
export function renderExecutionPrepTabsView(hostEl, initialTab = 'finance') {
  const biz = portal.businessStrategy2027;
  const { financeRequirements, legalRequirements, commsDeliverables, trainingPrograms, crossModuleMapping } = biz;
  const state = getBusinessState();
  let active = ['finance', 'legal', 'comms', 'training'].includes(initialTab) ? initialTab : 'finance';

  function draw() {
    let tabHtml = '';
    if (active === 'finance') {
      tabHtml = `
        <div class="panel-head">
          <div>
            <div class="eyebrow">TAB A · KẾ TOÁN – TÀI CHÍNH · PHỤ TRÁCH: ${esc(financeRequirements.owner.toUpperCase())}</div>
            <h2>22 hạng mục cấu thành giá &amp; Price &amp; Profit Framework</h2>
          </div>
          <span class="wp-status-tag tone-warn">Chờ dữ liệu giá vốn &amp; duyệt giá</span>
        </div>
        <div class="notice">Không tự tạo giá bán, giá vốn, tỷ lệ chiết khấu, lợi nhuận mục tiêu hoặc ngân sách kinh doanh khi chưa có dữ liệu chính thức từ Kế toán – Tài chính.</div>
        <div class="biz-checklist-cols">${financeRequirements.items.map((it) => `<div class="biz-flat-item">${esc(it)}</div>`).join('')}</div>
        <h3 style="margin:18px 0 8px">Price &amp; Profit Framework (14 trường quản trị)</h3>
        <div class="table-scroll">
          <table class="tracker-table">
            <thead>
              <tr>
                <th>Sản phẩm</th><th>Quy cách</th><th>Kênh KH</th><th>ĐVT</th>
                <th>Giá vốn</th><th>CP trực tiếp</th><th>CP phân bổ</th><th>Giá bán</th>
                <th>Giá sàn</th><th>Chiết khấu</th><th>Hoa hồng</th><th>Lợi nhuận</th>
                <th>Ngày hiệu lực</th><th>Phê duyệt</th>
              </tr>
            </thead>
            <tbody>
              ${financeRequirements.frameworkRows
                .map(
                  (r) => `
                <tr>
                  <td><strong>${esc(r.product)}</strong></td><td>${esc(r.spec)}</td><td>${esc(r.channel)}</td><td>${esc(r.unit)}</td>
                  <td class="muted">${esc(r.costPrice)}</td><td class="muted">${esc(r.directCost)}</td><td class="muted">${esc(r.allocatedCost)}</td>
                  <td class="muted">${esc(r.sellingPrice)}</td><td class="muted">${esc(r.floorPrice)}</td><td class="muted">${esc(r.discount)}</td>
                  <td class="muted">${esc(r.commission)}</td><td class="muted">${esc(r.profit)}</td>
                  <td>${esc(r.effectiveDate)}</td><td><span class="wp-status-tag tone-warn">${esc(r.approvalStatus)}</span></td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>`;
    } else if (active === 'legal') {
      tabHtml = `
        <div class="panel-head">
          <div>
            <div class="eyebrow">TAB B · PHÁP CHẾ &amp; HỒ SƠ SẢN PHẨM · PHỤ TRÁCH: ${esc(legalRequirements.owner.toUpperCase())}</div>
            <h2>20 hạng mục hồ sơ pháp lý &amp; chất lượng cần rà soát</h2>
          </div>
          <span class="wp-status-tag tone-warn">Đang rà soát · Không tự xác nhận</span>
        </div>
        <div class="biz-warning-box" style="margin-bottom:14px">
          <strong>Lưu ý phạm vi pháp lý:</strong>
          <span>${esc(legalRequirements.disclaimer)}</span>
        </div>
        <ol class="biz-checklist-cols biz-ordered-list">
          ${legalRequirements.items.map((it) => `<li>${esc(it)}</li>`).join('')}
        </ol>`;
    } else if (active === 'comms') {
      tabHtml = `
        <div class="panel-head">
          <div>
            <div class="eyebrow">TAB C · TRUYỀN THÔNG &amp; MARKETING · PHỤ TRÁCH: ${esc(commsDeliverables.owner.toUpperCase())}</div>
            <h2>08 hạng mục tài liệu hỗ trợ kinh doanh &amp; Liên kết Truyền thông 2027</h2>
          </div>
          <a class="btn primary small" href="#departments/truyen-thong">Mở Không gian Truyền thông →</a>
        </div>
        <p>${esc(commsDeliverables.alignmentNote)}</p>
        <ol class="biz-checklist-cols biz-ordered-list">
          ${commsDeliverables.items.map((it) => `<li>${esc(it)}</li>`).join('')}
        </ol>
        <div class="biz-warning-box" style="margin:14px 0">
          <strong>Cảnh báo thống nhất quy cách:</strong>
          <span>${esc(crossModuleMapping.chickenSpecWarning)}</span>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px">
          <a class="btn small" href="#all">Đọc Chiến lược Truyền thông V2.1 →</a>
          <a class="btn small" href="#departments/truyen-thong/plans">Xem Kế hoạch Truyền thông Đợt 1 (CAM-02/CAM-03) →</a>
          <a class="btn small" href="#tracker">Xem Master Project Tracker (C01–C08) →</a>
          <a class="btn small" href="#documents/view/DOC-TRN-CHICKEN-01">Hồ sơ kiến thức sản phẩm gà →</a>
        </div>`;
    } else {
      tabHtml = `
        <div class="panel-head">
          <div>
            <div class="eyebrow">TAB D · ĐÀO TẠO KINH DOANH · PHỤ TRÁCH: ${esc(biz.meta.author.toUpperCase())}</div>
            <h2>Training Checklist – 07 nhóm chương trình đào tạo</h2>
          </div>
          <span class="wp-status-tag tone-muted">Triển khai Tháng 10 ÂL</span>
        </div>
        <div class="table-scroll">
          <table class="tracker-table">
            <thead>
              <tr>
                <th>Mã</th><th>Tên chương trình</th><th>Nội dung đào tạo</th><th>Đối tượng</th>
                <th>Phụ trách</th><th>Tài liệu</th><th>Thời gian</th><th>Trạng thái</th><th>Kết quả</th>
              </tr>
            </thead>
            <tbody>
              ${trainingPrograms
                .map((tr) => {
                  const ex = getTrainingExec(tr);
                  return `
                <tr data-trn-id="${esc(tr.id)}">
                  <td><code>${esc(tr.id)}</code></td>
                  <td><strong>${esc(tr.title)}</strong></td>
                  <td>${esc(tr.content)}</td>
                  <td>${esc(tr.audience)}</td>
                  <td>${esc(tr.owner)}</td>
                  <td>${esc(tr.materials)}</td>
                  <td>${esc(tr.timing)}</td>
                  <td>
                    <select data-trn-field="status">
                      ${['Chưa cập nhật', 'Đang chuẩn bị tài liệu', 'Đang đào tạo', 'Hoàn thành'].map((o) => `<option ${o === ex.status ? 'selected' : ''}>${esc(o)}</option>`).join('')}
                    </select>
                  </td>
                  <td><input type="text" data-trn-field="result" value="${esc(ex.result)}" placeholder="Chưa có dữ liệu"></td>
                </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>`;
    }

    hostEl.innerHTML = `
      ${backBar('Phần 10 · Hoàn thiện chính sách giá, hồ sơ sản phẩm, công cụ truyền thông và đào tạo')}
      <nav class="wp-tabs" role="tablist" aria-label="4 nhóm chuẩn bị thực thi">
        <button type="button" class="wp-tab ${active === 'finance' ? 'active' : ''}" data-prep-tab="finance">Tab A · Kế toán – Tài chính</button>
        <button type="button" class="wp-tab ${active === 'legal' ? 'active' : ''}" data-prep-tab="legal">Tab B · Pháp chế &amp; Hồ sơ SP</button>
        <button type="button" class="wp-tab ${active === 'comms' ? 'active' : ''}" data-prep-tab="comms">Tab C · Truyền thông &amp; MKT</button>
        <button type="button" class="wp-tab ${active === 'training' ? 'active' : ''}" data-prep-tab="training">Tab D · Đào tạo kinh doanh</button>
      </nav>
      <section class="panel">${tabHtml}</section>
    `;

    $$('[data-prep-tab]', hostEl).forEach((b) => {
      b.onclick = () => {
        active = b.dataset.prepTab;
        draw();
      };
    });

    $$('[data-trn-id]', hostEl).forEach((row) => {
      const id = row.dataset.trnId;
      $$('[data-trn-field]', row).forEach((el) => {
        el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => {
          if (!state.training[id]) state.training[id] = {};
          state.training[id][el.dataset.trnField] = el.value;
          saveBusinessState();
        });
      });
    });
  }

  draw();
}

// 9. Kế hoạch sau Tết đầu năm 2027 (Phần 11)
export function renderPostTetView(hostEl) {
  const biz = portal.businessStrategy2027;
  const { postTetPlan, salesChannels } = biz;
  const state = getBusinessState();
  const days = Math.max(1, Math.min(90, Math.round(Number(state.postTetDays) || 30)));

  hostEl.innerHTML = `
    ${backBar('Phần 11 · Kế hoạch kinh doanh sau Tết đầu năm 2027 (KPI 1.000 con gà/ngày)')}
    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="eyebrow">KẾ HOẠCH SAU TẾT ĐẦU NĂM 2027</div>
          <h2>Chuyển đổi sang hệ thống kinh doanh thường xuyên · KPI 1.000 con gà/ngày</h2>
        </div>
        <span class="wp-status-tag tone-warn">Trình phê duyệt</span>
      </div>

      <div class="dashboard-grid">
        <div>
          <h3>Phân bổ KPI gà/ngày theo 6 kênh (Tổng 1.000 con/ngày)</h3>
          <div class="bars">
            ${salesChannels
              .map(
                (c) => `
              <div class="baritem">
                <div><span>${esc(c.id)} · ${esc(c.name)} (${c.sharePct}%)</span><strong>${c.postTetChickenPerDay} con/ngày</strong></div>
                <div class="track"><span style="width:${c.sharePct}%"></span></div>
              </div>`
              )
              .join('')}
          </div>
          <p class="muted" style="margin-top:8px">${esc(postTetPlan.pigOrientation)}</p>
        </div>

        <div class="biz-inner-card">
          <h3>Tính thử kịch bản theo số ngày hoạt động</h3>
          <label class="field" style="margin:8px 0">
            <span>Số ngày hoạt động minh họa</span>
            <input type="number" min="1" max="90" id="biz-post-days" value="${days}">
          </label>
          <div class="biz-calc-box" style="margin:10px 0">
            <small>Tổng sản lượng minh họa (${days} ngày × 1.000 con/ngày)</small>
            <strong id="biz-post-total">${(days * 1000).toLocaleString('vi-VN')} con gà</strong>
          </div>
          <div class="notice">${esc(postTetPlan.scenarioNote)}</div>
        </div>
      </div>

      <h3 style="margin:18px 0 10px">Lộ trình mở rộng địa bàn &amp; tệp khách hàng</h3>
      <div class="cards">
        ${postTetPlan.expansionSteps
          .map(
            (st, i) => `
          <div class="tile">
            <strong>Bước ${i + 1} · ${esc(st.area)}</strong>
            <p>${esc(st.desc)}</p>
          </div>`
          )
          .join('')}
      </div>

      <h3 style="margin:18px 0 8px">Định hướng phát triển sau Tết</h3>
      <ul class="wp-clean-list">${postTetPlan.directions.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
    </section>

    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="eyebrow">11 ĐIỀU KIỆN DUY TRÌ KPI 1.000 CON GÀ/NGÀY</div>
          <h2>Checklist điều kiện bền vững sau Tết (Không mặc định hoàn thành)</h2>
        </div>
      </div>
      <div class="table-scroll">
        <table class="tracker-table">
          <thead><tr><th>STT</th><th>Điều kiện duy trì</th><th>Trạng thái kiểm tra</th></tr></thead>
          <tbody>
            ${postTetPlan.sustainabilityConditions
              .map((cond, idx) => {
                const key = `POST-${idx + 1}`;
                const st = getReadinessStatus(key);
                return `
              <tr>
                <td>${idx + 1}</td>
                <td><strong>${esc(cond)}</strong></td>
                <td>
                  <select data-post-cond="${esc(key)}">
                    ${BIZ_READINESS_STATUSES.map((o) => `<option ${o === st ? 'selected' : ''}>${esc(o)}</option>`).join('')}
                  </select>
                </td>
              </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;

  $('#biz-post-days', hostEl).oninput = (e) => {
    const val = Math.max(1, Math.min(90, Math.round(Number(e.target.value) || 30)));
    state.postTetDays = val;
    saveBusinessState();
    $('#biz-post-total', hostEl).textContent = `${(val * 1000).toLocaleString('vi-VN')} con gà`;
  };

  $$('[data-post-cond]', hostEl).forEach((sel) => {
    sel.onchange = () => {
      state.readiness[sel.dataset.postCond] = sel.value;
      saveBusinessState();
    };
  });
}

// 10. Phối hợp phòng ban & Liên kết Truyền thông (Phần 09 & Mục 21)
export function renderCollaborationView(hostEl) {
  const biz = portal.businessStrategy2027;
  const { departmentResponsibilities, crossModuleMapping, meta } = biz;
  const bizLead = departmentResponsibilities.find((d) => d.id === 'LEAD-BIZ');

  hostEl.innerHTML = `
    ${backBar('Phần 09 & Mục 21 · Phân công trách nhiệm 6 đầu mối & Liên kết Truyền thông 2027')}
    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="eyebrow">COLLABORATION MATRIX · 6 ĐẦU MỐI PHỐI HỢP</div>
          <h2>Phân công trách nhiệm các bộ phận</h2>
        </div>
      </div>
      <div class="notice">Không tự bổ nhiệm cá nhân phụ trách cho hai đầu mối chức năng Sản xuất/Trang trại và Vận hành khi chưa có quyết định nhân sự chính thức.</div>
      <div class="table-scroll">
        <table class="tracker-table">
          <thead><tr><th>Bộ phận</th><th>Người phụ trách</th><th>Đơn vị phối hợp</th><th>Nhiệm vụ &amp; sản phẩm bàn giao</th><th>Trạng thái</th><th>Chi tiết</th></tr></thead>
          <tbody>
            ${departmentResponsibilities
              .map(
                (d) => `
              <tr>
                <td><strong>${esc(d.department)}</strong></td>
                <td>${esc(d.lead)}</td>
                <td>${esc(d.coordinatingUnits)}</td>
                <td>${esc(d.summary)}</td>
                <td><span class="wp-status-tag ${bizStatusTone(d.status)}">${esc(d.status)}</span></td>
                <td><button type="button" class="btn small" data-open-lead="${esc(d.id)}">Xem chi tiết</button></td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>

      <h3 style="margin:18px 0 8px">16 trách nhiệm cụ thể của Giám đốc Kinh doanh – ${esc(meta.author)}</h3>
      <div class="biz-checklist-cols">
        ${(bizLead?.detailed16Duties || []).map((dt, i) => `<div class="biz-flat-item">${i + 1}. ${esc(dt)}</div>`).join('')}
      </div>
    </section>

    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="eyebrow">MỤC 21 · LIÊN KẾT HAI CHIỀU KINH DOANH ⇄ TRUYỀN THÔNG</div>
          <h2>Mapping 12 hạng mục phối hợp &amp; Phân biệt phạm vi hai kế hoạch</h2>
        </div>
        <a class="btn primary small" href="#departments/truyen-thong/plans">Xem trang Truyền thông →</a>
      </div>
      <div class="biz-warning-box" style="margin-bottom:14px">
        <strong>⚠ Cảnh báo khác biệt quy cách sản phẩm gà:</strong>
        <span>${esc(crossModuleMapping.chickenSpecWarning)}</span>
      </div>
      <div class="dashboard-grid" style="margin-bottom:0">
        <div>
          <h3>Bảng Mapping 12 nội dung phối hợp</h3>
          <div class="table-scroll">
            <table class="tracker-table">
              <thead><tr><th>Kinh doanh</th><th>Truyền thông liên quan</th><th>Truy cập</th></tr></thead>
              <tbody>
                ${crossModuleMapping.coordinationRows
                  .map(
                    (r) => `
                  <tr>
                    <td><strong>${esc(r.business)}</strong></td>
                    <td>${esc(r.comms)}</td>
                    <td><a class="textlink" href="${esc(r.commsRoute)}">Mở →</a></td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div>
          <h3>Phân biệt phạm vi hai tài liệu (7 tiêu chí)</h3>
          <div class="table-scroll">
            <table class="tracker-table">
              <thead><tr><th>Nội dung</th><th>Kế hoạch TT Đợt 1</th><th>Kế hoạch KD Tết</th></tr></thead>
              <tbody>
                ${crossModuleMapping.scopeComparisonRows
                  .map(
                    (r) => `
                  <tr>
                    <td><strong>${esc(r.aspect)}</strong></td>
                    <td>${esc(r.commsPhase1)}</td>
                    <td>${esc(r.businessTet)}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  `;

  $$('[data-open-lead]', hostEl).forEach((b) => {
    b.onclick = () => openLeadDrawer(b.dataset.openLead);
  });
}

// 11. Công cụ & Tài liệu hỗ trợ bán hàng (Sales Enablement Library - Phần 08)
export function renderEnablementView(hostEl) {
  const biz = portal.businessStrategy2027;
  const { salesEnablement, meta } = biz;
  hostEl.innerHTML = `
    ${backBar('Phần 08 · Sales Enablement Library – 07 Công cụ Online & 09 Tài liệu Offline')}
    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="eyebrow">SALES ENABLEMENT LIBRARY</div>
          <h2>Hệ thống công cụ Online &amp; Tài liệu Offline hỗ trợ 06 NVKD &amp; CTV</h2>
        </div>
        <a class="btn small" href="#documents">Mở Thư viện tài liệu trung tâm →</a>
      </div>
      <div class="notice">Liên kết trực tiếp tới các tài liệu / dự án đã tồn tại trong module Truyền thông thay vì tạo bản sao trùng lặp. Đối với tài liệu chưa được cung cấp file thực tế, hệ thống hiển thị <strong>Chưa có tài liệu</strong> và không tạo đường dẫn tải giả.</div>

      <h3 style="margin:14px 0 8px">07 Công cụ Online</h3>
      <div class="table-scroll">
        <table class="tracker-table">
          <thead><tr><th>Tên công cụ</th><th>Mục đích sử dụng</th><th>Phòng ban</th><th>Phụ trách</th><th>Phiên bản / Mã</th><th>Trạng thái</th><th>Liên kết hệ thống</th></tr></thead>
          <tbody>
            ${salesEnablement.onlineTools
              .map(
                (t) => `
              <tr>
                <td><strong>${esc(t.name)}</strong></td>
                <td>${esc(t.purpose)}</td>
                <td>${esc(t.dept)}</td>
                <td>${esc(t.owner)}</td>
                <td><code>${esc(t.version)}</code></td>
                <td><span class="wp-status-tag ${bizStatusTone(t.status)}">${esc(t.status)}</span></td>
                <td>${t.commsRefRoute ? `<a class="textlink" href="${esc(t.commsRefRoute)}">${esc(t.commsRefLabel)}</a>` : '<span class="muted">Chưa đính kèm</span>'}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>

      <h3 style="margin:20px 0 8px">09 Tài liệu Offline</h3>
      <div class="table-scroll">
        <table class="tracker-table">
          <thead><tr><th>Tên tài liệu</th><th>Mục đích sử dụng</th><th>Phòng ban</th><th>Phụ trách</th><th>Phiên bản / Mã</th><th>Trạng thái</th><th>Liên kết hệ thống</th></tr></thead>
          <tbody>
            ${salesEnablement.offlineMaterials
              .map(
                (m) => `
              <tr>
                <td><strong>${esc(m.name)}</strong></td>
                <td>${esc(m.purpose)}</td>
                <td>${esc(m.dept)}</td>
                <td>${esc(m.owner)}</td>
                <td>${esc(m.version)}</td>
                <td><span class="wp-status-tag ${bizStatusTone(m.status)}">${esc(m.status)}</span></td>
                <td>${m.commsRefRoute ? `<a class="textlink" href="${esc(m.commsRefRoute)}">${esc(m.commsRefLabel)}</a>` : '<span class="muted">Chưa có tài liệu</span>'}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>

      <div class="notice" style="margin-top:14px">
        <strong>Nguyên tắc thống nhất tài liệu:</strong> ${esc(salesEnablement.principles.join(' · '))}
      </div>
    </section>

    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="eyebrow">TÀI LIỆU KẾ HOẠCH GỐC &amp; TRẠNG THÁI PDF</div>
          <h2>${esc(meta.shortDocTitle)}</h2>
        </div>
        <a class="btn primary small" href="#departments/kinh-doanh/full-plan">Đọc toàn văn HTML &amp; In A4 →</a>
      </div>
      <div class="biz-pdf-status-grid">
        <div><small>Mã kỹ thuật hệ thống</small><code>${esc(meta.id)}</code></div>
        <div><small>Số trang nguồn</small><strong>${esc(meta.sourcePages)} trang (11 phần)</strong></div>
        <div><small>File PDF gốc</small><strong>Chưa đính kèm</strong></div>
        <div><small>Đường dẫn dự kiến</small><code>${esc(meta.expectedPdfPath)}</code></div>
      </div>
    </section>
  `;
}

// 12. Business Readiness 20 điều kiện sẵn sàng
export function renderReadinessView(hostEl) {
  const biz = portal.businessStrategy2027;
  const state = getBusinessState();

  function draw() {
    const items = biz.readinessChecklist;
    const readyCount = items.filter((x) => getReadinessStatus(x.id) === 'Sẵn sàng').length;
    hostEl.innerHTML = `
      ${backBar('Mục 4.6 · Business Readiness – 20 điều kiện sẵn sàng kinh doanh')}
      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="eyebrow">BUSINESS READINESS CHECKLIST</div>
            <h2>Kiểm tra 20 điều kiện sẵn sàng triển khai (${readyCount}/${items.length} sẵn sàng)</h2>
          </div>
          <span class="wp-status-tag tone-muted">Không tự đánh dấu hoàn thành</span>
        </div>
        <div class="notice">Mỗi điều kiện mặc định ở trạng thái <strong>Chưa cập nhật</strong> khi chưa có xác nhận chính thức từ đơn vị phụ trách. Thay đổi trạng thái được lưu cục bộ trên trình duyệt để hỗ trợ rà soát điều hành.</div>
        <div class="table-scroll">
          <table class="tracker-table">
            <thead><tr><th>Mã</th><th>Hạng mục điều kiện sẵn sàng</th><th>Nhóm</th><th>Phụ trách xác nhận</th><th>Trạng thái</th></tr></thead>
            <tbody>
              ${items
                .map((it) => {
                  const st = getReadinessStatus(it.id);
                  return `
                <tr>
                  <td><code>${esc(it.id)}</code></td>
                  <td><strong>${esc(it.label)}</strong></td>
                  <td>${esc(it.group)}</td>
                  <td>${esc(it.owner)}</td>
                  <td>
                    <select data-rd-id="${esc(it.id)}">
                      ${BIZ_READINESS_STATUSES.map((o) => `<option ${o === st ? 'selected' : ''}>${esc(o)}</option>`).join('')}
                    </select>
                  </td>
                </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;

    $$('[data-rd-id]', hostEl).forEach((sel) => {
      sel.onchange = () => {
        state.readiness[sel.dataset.rdId] = sel.value;
        saveBusinessState();
        draw();
      };
    });
  }
  draw();
}

// 13. Approval Center (AP-01 đến AP-11)
export function renderApprovalsView(hostEl) {
  const biz = portal.businessStrategy2027;
  const state = getBusinessState();

  hostEl.innerHTML = `
    ${backBar('Mục 16 · Approval Center – 11 nội dung trình Ban Tổng Giám đốc phê duyệt')}
    <section class="panel">
      <div class="panel-head">
        <div>
          <div class="eyebrow">APPROVAL CENTER · DANH MỤC THEO DÕI PHÊ DUYỆT</div>
          <h2>11 nội dung trình Ban Tổng Giám đốc quyết định (AP-01 đến AP-11)</h2>
        </div>
        <a class="btn small" href="#departments/kinh-doanh/full-plan">Mở trang Trình ký A4 →</a>
      </div>
      <div class="biz-warning-box" style="margin-bottom:14px">
        <strong>Lưu ý quản trị:</strong>
        <span>Đây là danh mục theo dõi trạng thái trình duyệt nội bộ, KHÔNG phải chức năng ký duyệt điện tử hay văn bản ban hành pháp lý chính thức. Không tự chuyển trạng thái sang "Đã phê duyệt" khi chưa có quyết định xác nhận và ngày phê duyệt hợp lệ của Ban Tổng Giám đốc.</span>
      </div>
      <div class="table-scroll">
        <table class="tracker-table">
          <thead>
            <tr>
              <th>Mã</th><th>Nội dung trình phê duyệt</th><th>Đơn vị đề xuất</th>
              <th>Hồ sơ liên quan</th><th>Cấp thẩm quyền</th><th>Trạng thái</th>
              <th>Ngày phê duyệt (nếu có)</th><th>Ghi chú / Yêu cầu bổ sung</th>
            </tr>
          </thead>
          <tbody>
            ${biz.approvalItems
              .map((ap) => {
                const ex = getApprovalExec(ap);
                return `
              <tr data-ap-code="${esc(ap.code)}">
                <td><code>${esc(ap.code)}</code></td>
                <td><strong>${esc(ap.content)}</strong></td>
                <td>${esc(ap.proposer)}</td>
                <td>${esc(ap.relatedDocs)}</td>
                <td>${esc(ap.authority)}</td>
                <td>
                  <select data-ap-field="status">
                    ${BIZ_APPROVAL_STATUSES.map((o) => `<option ${o === ex.status ? 'selected' : ''}>${esc(o)}</option>`).join('')}
                  </select>
                </td>
                <td><input type="text" data-ap-field="approvedDate" value="${esc(ex.approvedDate)}" placeholder="Chưa có"></td>
                <td><input type="text" data-ap-field="note" value="${esc(ex.note)}" placeholder="Ghi chú / yêu cầu bổ sung"></td>
              </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;

  $$('[data-ap-code]', hostEl).forEach((row) => {
    const code = row.dataset.apCode;
    $$('[data-ap-field]', row).forEach((el) => {
      el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => {
        if (!state.approvals[code]) state.approvals[code] = {};
        if (el.dataset.apField === 'status' && el.value === 'Đã phê duyệt') {
          const dateVal = $('[data-ap-field="approvedDate"]', row).value.trim();
          const noteVal = $('[data-ap-field="note"]', row).value.trim();
          if (!dateVal && !noteVal) {
            toast('Vui lòng nhập ngày phê duyệt hoặc số văn bản xác nhận hợp lệ trước khi chốt Đã phê duyệt.');
          }
        }
        state.approvals[code][el.dataset.apField] = el.value;
        saveBusinessState();
      });
    });
  });
}

// 14. Action Plan – 9 đầu việc triển khai ngay (BIZ-T01 đến BIZ-T09)
export function renderTasksView(hostEl) {
  const biz = portal.businessStrategy2027;
  const state = getBusinessState();

  function draw() {
    const filter = state.taskFilter || '';
    const list = biz.businessTasks.filter((t) => {
      const ex = getTaskExec(t);
      return !filter || ex.status === filter;
    });

    hostEl.innerHTML = `
      ${backBar('Mục 17 · Action Plan – 09 đầu việc cần triển khai ngay (BIZ-T01 đến BIZ-T09)')}
      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="eyebrow">ACTION PLAN · 9 ĐẦU VIỆC TRIỂN KHAI NGAY</div>
            <h2>Công việc ưu tiên Phòng Kinh doanh &amp; Bộ phận phối hợp</h2>
          </div>
          <label class="field biz-inline-input">
            <span>Lọc trạng thái:</span>
            <select id="biz-task-filter">
              <option value="">Tất cả trạng thái (${biz.businessTasks.length})</option>
              ${BIZ_TASK_STATUSES.map((s) => `<option ${s === filter ? 'selected' : ''}>${esc(s)}</option>`).join('')}
            </select>
          </label>
        </div>
        <div class="notice">Tài liệu gốc sử dụng lộ trình Âm lịch và chưa ấn định ngày cụ thể; hệ thống không tự tạo deadline giả hoặc đánh dấu quá hạn khi chưa có deadline xác nhận.</div>
        <div class="table-scroll">
          <table class="tracker-table">
            <thead>
              <tr>
                <th>Mã</th><th>Đầu việc &amp; Giai đoạn</th><th>Chủ trì</th><th>Phối hợp</th>
                <th>Kết quả cần có</th><th>Điều kiện phụ thuộc</th><th>Deadline (nếu xác nhận)</th>
                <th>Trạng thái</th><th>Ghi chú</th>
              </tr>
            </thead>
            <tbody>
              ${
                list
                  .map((t) => {
                    const ex = getTaskExec(t);
                    return `
                <tr data-task-code="${esc(t.code)}">
                  <td><code>${esc(t.code)}</code></td>
                  <td><strong>${esc(t.title)}</strong><div class="muted">${esc(t.stage)} · ${esc(t.relatedDoc)}</div></td>
                  <td>${esc(t.owner)}</td>
                  <td>${esc(t.coordinating)}</td>
                  <td>${esc(t.deliverable)}</td>
                  <td>${esc(t.dependency)}</td>
                  <td><input type="text" data-tk-field="deadline" value="${esc(ex.deadline)}" placeholder="Chưa xác nhận"></td>
                  <td>
                    <select data-tk-field="status">
                      ${BIZ_TASK_STATUSES.map((s) => `<option ${s === ex.status ? 'selected' : ''}>${esc(s)}</option>`).join('')}
                    </select>
                  </td>
                  <td><input type="text" data-tk-field="note" value="${esc(ex.note)}" placeholder="Ghi chú"></td>
                </tr>`;
                  })
                  .join('') || '<tr><td colspan="9">Không có đầu việc thuộc trạng thái đã chọn.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="eyebrow">LOGIC PHỤ THUỘC ĐIỀU HÀNH</div>
            <h2>5 nguyên tắc khóa điều kiện triển khai</h2>
          </div>
        </div>
        <ul class="wp-clean-list">${biz.dependencyRules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
        <p class="muted" style="margin:10px 0 0">Đây là logic tổ chức dữ liệu phục vụ điều hành, không thay thế quy chế phân quyền được doanh nghiệp phê duyệt.</p>
      </section>
    `;

    $('#biz-task-filter', hostEl).onchange = (e) => {
      state.taskFilter = e.target.value;
      saveBusinessState();
      draw();
    };

    $$('[data-task-code]', hostEl).forEach((row) => {
      const code = row.dataset.taskCode;
      $$('[data-tk-field]', row).forEach((el) => {
        el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => {
          if (!state.tasks[code]) state.tasks[code] = {};
          state.tasks[code][el.dataset.tkField] = el.value;
          saveBusinessState();
        });
      });
    });
  }
  draw();
}
