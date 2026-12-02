'use strict';

import { esc } from '../../shared/utils.js';
import { portal } from '../../shared/data-service.js';

export function renderRelatedBusinessPlanPanel(options = {}) {
  const biz = portal.businessStrategy2027;
  if (!biz) return '';
  const compact = Boolean(options.compact);
  const cross = biz.crossModuleMapping || {};
  const scopeRows = cross.scopeComparisonRows || [];

  return `
    <section class="panel biz-cross-panel" id="comms-related-business">
      <div class="panel-head">
        <div>
          <div class="eyebrow">LIÊN KẾT HAI CHIỀU · PHÒNG KINH DOANH (${esc(biz.meta.id)})</div>
          <h2>Kế hoạch kinh doanh liên quan</h2>
        </div>
        <a href="#departments/kinh-doanh" class="btn primary small">Mở Dashboard Kinh doanh 2027 →</a>
      </div>

      <p>Hệ thống liên kết trực tiếp dữ liệu gốc từ <strong>${esc(biz.meta.documentTitle)}</strong> (Người lập: ${esc(biz.meta.author)} · Trạng thái: <span class="wp-status-tag tone-warn">${esc(biz.meta.statusShort)}</span>) bằng mã tham chiếu, không nhân bản dữ liệu độc lập.</p>

      <div class="biz-ref-grid">
        <a class="biz-ref-card" href="#departments/kinh-doanh/tet-campaign">
          <code>PLAN-TET-2027</code>
          <strong>Chiến dịch kinh doanh Tết Đinh Mùi 2027</strong>
          <small>Chốt đơn đặt trước · Cọc 30% · Giao từ đầu tháng 12 ÂL →</small>
        </a>
        <a class="biz-ref-card" href="#departments/kinh-doanh/products">
          <code>TARGET-TET</code>
          <strong>Mục tiêu 10.000 con gà &amp; 500 con heo</strong>
          <small>Gà Kiến, Cỏ, Mía nguyên con hút chân không · Không bán nửa con →</small>
        </a>
        <a class="biz-ref-card" href="#departments/kinh-doanh/channels">
          <code>K1–K6</code>
          <strong>Phân bổ 6 kênh kinh doanh (100%)</strong>
          <small>Hộ gia đình 30% · Đại lý/Chợ 25% · Cơ quan 20% · Trường học/Hội 10% · Nội bộ 5% →</small>
        </a>
        <a class="biz-ref-card" href="#departments/kinh-doanh/supply-delivery">
          <code>3-WAVES</code>
          <strong>Lịch giao hàng 3 đợt tháng Chạp</strong>
          <small>Đợt 1 đầu T12 ÂL · Đợt 2 giữa T12 ÂL · Đợt 3 cuối T12 ÂL →</small>
        </a>
        <a class="biz-ref-card" href="#departments/kinh-doanh/enablement">
          <code>BIZ-T06</code>
          <strong>Danh mục công cụ cần bàn giao (Mr. Luân)</strong>
          <small>7 công cụ Online &amp; 9 tài liệu Offline (Catalogue, TVC, Website, FAQ...) →</small>
        </a>
        <a class="biz-ref-card" href="#departments/kinh-doanh/post-tet">
          <code>KPI-POST-TET</code>
          <strong>KPI sau Tết: 1.000 con gà/ngày</strong>
          <small>Duy trì 6 kênh · Mở rộng Kỳ Anh → Hà Tĩnh → địa bàn tiếp theo →</small>
        </a>
      </div>

      <div class="biz-warning-box" role="alert">
        <strong>⚠ Cảnh báo khác biệt tài liệu (Quy cách sản phẩm gà):</strong>
        <span>${esc(cross.chickenSpecWarning || '')}</span>
      </div>

      ${
        compact
          ? `<div style="margin-top:12px"><a class="btn small" href="#departments/kinh-doanh/collaboration">Xem bảng đối chiếu 7 hạng mục &amp; 12 điểm phối hợp →</a></div>`
          : `
      <h3 style="margin:18px 0 8px">Phân biệt phạm vi hai tài liệu (Không cộng trùng ngân sách &amp; nhân sự)</h3>
      <div class="table-scroll">
        <table class="tracker-table">
          <thead>
            <tr>
              <th>Nội dung</th>
              <th>Kế hoạch truyền thông đợt 1</th>
              <th>Kế hoạch kinh doanh Tết</th>
            </tr>
          </thead>
          <tbody>
            ${scopeRows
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
      </div>`
      }
    </section>
  `;
}
