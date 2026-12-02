'use strict';

import { $, $$, esc } from '../../shared/utils.js';
import { portal } from '../../shared/data-service.js';

export function renderBusinessFullPlanView(hostEl) {
  const biz = portal.businessStrategy2027;
  if (!biz) return;

  const {
    meta,
    ecosystem,
    businessProducts,
    salesChannels,
    salesKpis,
    salesProcess,
    businessTimeline,
    supplyReadiness,
    salesEnablement,
    departmentResponsibilities,
    financeRequirements,
    legalRequirements,
    commsDeliverables,
    trainingPrograms,
    postTetPlan,
    approvalItems,
    businessTasks,
    governancePrinciples,
    signOff,
    crossModuleMapping,
  } = biz;

  const tocSections = [
    { id: 'sec-meta', label: 'Thông tin văn bản & Hệ sinh thái' },
    { id: 'sec-01', label: 'Phần 01 · Mục tiêu & Sản phẩm' },
    { id: 'sec-02', label: 'Phần 02 · Phân bổ 6 kênh' },
    { id: 'sec-03', label: 'Phần 03 · Tiếp cận 6 tệp KH' },
    { id: 'sec-04', label: 'Phần 04 · KPI & Nhân sự' },
    { id: 'sec-05', label: 'Phần 05 · Quy trình bán hàng' },
    { id: 'sec-06', label: 'Phần 06 · Lộ trình Âm lịch' },
    { id: 'sec-07', label: 'Phần 07 · Nguồn hàng & Giao hàng' },
    { id: 'sec-08', label: 'Phần 08 · Công cụ & Tài liệu' },
    { id: 'sec-09', label: 'Phần 09 · Phân công bộ phận' },
    { id: 'sec-10', label: 'Phần 10 · Giá, Pháp lý & Đào tạo' },
    { id: 'sec-11', label: 'Phần 11 · Sau Tết & Phê duyệt' },
    { id: 'sec-gov', label: 'Quan điểm điều hành' },
    { id: 'sec-sign', label: 'Trình ký & Phê duyệt' },
  ];

  const docLead = departmentResponsibilities.find((d) => d.id === 'LEAD-BIZ');

  hostEl.innerHTML = `
    <div class="pageheader biz-noprint">
      <div>
        <div class="eyebrow">TOÀN VĂN KẾ HOẠCH KINH DOANH · ${esc(meta.id)} · ${esc(meta.sourcePages)} TRANG NGUỒN</div>
        <h1>${esc(meta.documentTitle)}</h1>
        <p>${esc(meta.company)} · Người lập: <strong>${esc(meta.author)}</strong> (${esc(meta.authorRole)}) · Trạng thái: <span class="wp-status-tag tone-warn">${esc(meta.status)}</span></p>
      </div>
      <div class="pageheader-actions">
        <a class="btn" href="#departments/kinh-doanh">← Quay lại Dashboard Kinh doanh</a>
        <button type="button" class="btn primary" id="biz-fullplan-print">In / Lưu PDF trình ký (A4)</button>
      </div>
    </div>

    <div class="panel biz-pdf-status-panel biz-noprint">
      <div class="biz-pdf-status-grid">
        <div><small>Tên tài liệu</small><strong>${esc(meta.shortDocTitle)}</strong></div>
        <div><small>Số trang nguồn</small><strong>${esc(meta.sourcePages)} trang · 11 phần</strong></div>
        <div><small>Người lập</small><strong>${esc(meta.author)} (${esc(meta.authorRole)})</strong></div>
        <div><small>Loại &amp; Trạng thái</small><strong>Kế hoạch kinh doanh · ${esc(meta.statusShort)}</strong></div>
        <div><small>File PDF gốc</small><strong>Chưa đính kèm</strong></div>
        <div><small>Đường dẫn dự kiến khi bổ sung</small><code>${esc(meta.expectedPdfPath)}</code></div>
      </div>
      <p class="muted" style="margin:10px 0 0">Chế độ hiện tại cung cấp đầy đủ toàn văn HTML và chức năng in / lưu PDF khổ A4 qua trình duyệt (không giả lập file PDF gốc hay tạo liên kết tải 404 khi file chưa được tải lên hệ thống).</p>
    </div>

    <div class="reader-layout biz-fullplan-layout">
      <article class="article biz-article" id="biz-fullplan-article">
        <header class="biz-doc-cover" id="sec-meta">
          <div class="biz-doc-org">${esc(meta.company)}</div>
          <div class="biz-doc-kicker">KẾ HOẠCH KINH DOANH · TÀI LIỆU TRÌNH PHÊ DUYỆT</div>
          <h2>${esc(meta.documentTitle)}</h2>
          <div class="biz-doc-meta-table">
            <div><span>Mã định danh kỹ thuật:</span><strong>${esc(meta.id)}</strong> <small>(đề xuất hệ thống, chưa ban hành số chính thức)</small></div>
            <div><span>Đơn vị chủ trì:</span><strong>Phòng Kinh doanh – ${esc(meta.author)} (${esc(meta.authorRole)})</strong></div>
            <div><span>Cấp trình phê duyệt:</span><strong>${esc(meta.approver)}</strong></div>
            <div><span>Trạng thái hiện tại:</span><strong>${esc(meta.status)}</strong></div>
            <div><span>Phạm vi tài liệu:</span><span>${esc(meta.scopeLevelNote)}</span></div>
          </div>

          <h3>Định vị trong kiến trúc hệ sinh thái Organic Việt Nam</h3>
          <p>Công thức chiến lược: <code>${esc(ecosystem.formula)}</code></p>
          <ul>
            ${ecosystem.components.map((c) => `<li><strong>${esc(c.name)}:</strong> ${esc(c.description)}</li>`).join('')}
          </ul>
          <div class="notice">
            ${ecosystem.governanceBoundaries.map((b) => `<div>• ${esc(b)}</div>`).join('')}
          </div>
        </header>

        <section class="docpart" id="sec-01">
          <h1 class="part-title">PHẦN 01. MỤC TIÊU VÀ DANH MỤC SẢN PHẨM</h1>
          <h2>1.1. Sản phẩm kinh doanh</h2>
          <p>${esc(businessProducts.overview)}</p>
          ${businessProducts.groups
            .map(
              (g) => `
            <h3>${esc(g.name)}</h3>
            <p><strong>Chủng loại / Phạm vi:</strong> ${esc(g.variants.join(' · '))}</p>
            <ul>
              ${g.specsPhase1.map((sp) => `<li>${esc(sp)}</li>`).join('')}
            </ul>`
            )
            .join('')}
          <div class="notice">
            <strong>Thông số chưa tự thiết lập (chờ bộ phận chuyên môn xác nhận):</strong>
            ${esc(businessProducts.unconfirmedSpecs.join(' · '))}. ${esc(businessProducts.unconfirmedNote)}
          </div>

          <h2>1.2. Mục tiêu kinh doanh Tết Đinh Mùi 2027</h2>
          <div class="table-scroll">
            <table>
              <thead><tr><th>Sản phẩm</th><th style="text-align:right">Sản lượng mục tiêu</th></tr></thead>
              <tbody>
                <tr><td>Gà nuôi theo mô hình ứng dụng thảo dược</td><td style="text-align:right"><strong>10.000 con</strong></td></tr>
                <tr><td>Heo nuôi theo mô hình ứng dụng thảo dược</td><td style="text-align:right"><strong>500 con</strong></td></tr>
              </tbody>
            </table>
          </div>

          <h2>1.3. Mục tiêu tiếp nối sau Tết</h2>
          <p>Ngay sau khi kết thúc chiến dịch Tết Đinh Mùi 2027, hệ thống kinh doanh tiếp tục vận hành liên tục với KPI <strong>1.000 con gà/ngày</strong> và duy trì phân phối song song sản phẩm heo (tài liệu chưa quy định KPI số lượng heo/ngày sau Tết).</p>

          <h2>1.4. Nguyên tắc kinh doanh</h2>
          <ul>
            ${businessProducts.principles.map((p) => `<li>${esc(p)}</li>`).join('')}
          </ul>
        </section>

        <section class="docpart" id="sec-02">
          <h1 class="part-title">PHẦN 02. PHÂN BỔ CHỈ TIÊU 6 KÊNH KINH DOANH</h1>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Mã</th>
                  <th>Tệp khách hàng</th>
                  <th style="text-align:right">Tỷ trọng</th>
                  <th style="text-align:right">Gà dịp Tết</th>
                  <th style="text-align:right">Heo dịp Tết</th>
                  <th style="text-align:right">KPI gà/ngày sau Tết</th>
                </tr>
              </thead>
              <tbody>
                ${salesChannels
                  .map(
                    (c) => `
                  <tr>
                    <td><code>${esc(c.id)}</code></td>
                    <td><strong>${esc(c.name)}</strong></td>
                    <td style="text-align:right">${c.sharePct}%</td>
                    <td style="text-align:right">${c.tetChicken.toLocaleString('vi-VN')}</td>
                    <td style="text-align:right">${c.tetPig.toLocaleString('vi-VN')}</td>
                    <td style="text-align:right">${c.postTetChickenPerDay.toLocaleString('vi-VN')}</td>
                  </tr>`
                  )
                  .join('')}
                <tr>
                  <td><strong>Tổng</strong></td>
                  <td><strong>6 kênh</strong></td>
                  <td style="text-align:right"><strong>100%</strong></td>
                  <td style="text-align:right"><strong>10.000</strong></td>
                  <td style="text-align:right"><strong>500</strong></td>
                  <td style="text-align:right"><strong>1.000</strong></td>
                </tr>
              </tbody>
            </table>
          </div>
          <h3>Tổ chức nhân sự 6 kênh</h3>
          <ul>
            <li>06 nhân viên kinh doanh chính thức, hưởng lương cố định và KPI (không tự gán tên nhân viên khi chưa được phân công).</li>
            <li>Mỗi nhân viên phụ trách trực tiếp một kênh khách hàng.</li>
            <li>Mỗi nhân viên chủ động tuyển dụng và phát triển mạng lưới CTV (chưa ấn định số lượng CTV bắt buộc).</li>
            <li>CTV không hưởng lương cố định, được trả hoa hồng theo kết quả bán hàng hoàn thành và đã thu được tiền.</li>
            <li>Trưởng bộ phận Kinh doanh chịu trách nhiệm tổng hợp, điều phối và hoàn thành mục tiêu chung.</li>
          </ul>
        </section>

        <section class="docpart" id="sec-03">
          <h1 class="part-title">PHẦN 03. KẾ HOẠCH TIẾP CẬN VÀ KHAI THÁC 6 TỆP KHÁCH HÀNG</h1>
          ${salesChannels
            .map(
              (c) => `
            <h3>${esc(c.id)} – ${esc(c.name)} (${c.sharePct}% · ${c.tetChicken.toLocaleString('vi-VN')} gà · ${c.tetPig.toLocaleString('vi-VN')} heo)</h3>
            <ul>
              ${c.approachMethods.map((m) => `<li>${esc(m)}</li>`).join('')}
            </ul>
            ${c.id === 'K5' ? '<p class="muted"><em>Lưu ý: Không mặc định các hội, đoàn thể là đơn vị mua hàng trực tiếp hoặc đơn vị bảo chứng chất lượng sản phẩm.</em></p>' : ''}`
            )
            .join('')}
          <h3>Nguyên tắc triển khai chung (6 bước tiếp cận)</h3>
          <ol>
            ${biz.channelGeneralSteps.map((s) => `<li>${esc(s)}</li>`).join('')}
          </ol>
          <p><strong>Quy tắc đầu mối:</strong> ${esc(biz.channelOwnershipRule)}</p>
        </section>

        <section class="docpart" id="sec-04">
          <h1 class="part-title">PHẦN 04. KPI CHO 6 NHÂN VIÊN KINH DOANH &amp; CHÍNH SÁCH NHÂN SỰ</h1>
          <h2>4.1. Bảng KPI tham chiếu trong chiến dịch Tết (giả định 30 ngày bán hàng)</h2>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Kênh</th>
                  <th>Tệp khách hàng</th>
                  <th style="text-align:right">Gà/ngày tham chiếu</th>
                  <th style="text-align:right">Heo/ngày tham chiếu</th>
                </tr>
              </thead>
              <tbody>
                ${salesChannels
                  .map(
                    (c) => `
                  <tr>
                    <td><code>${esc(c.id)}</code></td>
                    <td>${esc(c.name)}</td>
                    <td style="text-align:right">${esc(c.refDailyChicken30)}</td>
                    <td style="text-align:right">${esc(c.refDailyPig30)}</td>
                  </tr>`
                  )
                  .join('')}
                <tr>
                  <td><strong>Tổng theo tài liệu</strong></td>
                  <td>6 kênh</td>
                  <td style="text-align:right"><strong>336 con/ngày</strong></td>
                  <td style="text-align:right"><strong>17 con/ngày</strong></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="notice">${esc(salesKpis.unitDiscrepancyNote)}</div>

          <h2>4.2. KPI quản trị đối với mỗi nhân viên</h2>
          <ul>
            ${salesKpis.managementKpis.map((k) => `<li>${esc(k)}</li>`).join('')}
          </ul>
          <p class="muted">${esc(salesKpis.managementKpiConstraint)}</p>

          <h2>4.3. Chính sách nhân sự và chi phí lương cố định tham chiếu</h2>
          <ul>
            ${salesKpis.hrPolicy.repTerms.map((t) => `<li><strong>NVKD:</strong> ${esc(t)}</li>`).join('')}
            ${salesKpis.hrPolicy.ctvTerms.map((t) => `<li><strong>CTV:</strong> ${esc(t)}</li>`).join('')}
          </ul>
          <p><strong>Chi phí lương cố định tham chiếu:</strong> 6 nhân viên × 8.000.000 đồng = <strong>48.000.000 đồng/tháng</strong>. ${esc(salesKpis.hrPolicy.budgetWarning)}</p>
          <p class="muted"><strong>Các khoản không bao gồm trong mức 48.000.000 đồng/tháng:</strong> ${esc(salesKpis.hrPolicy.salaryExclusions.join(', '))}.</p>
        </section>

        <section class="docpart" id="sec-05">
          <h1 class="part-title">PHẦN 05. QUY TRÌNH BÁN HÀNG, THANH TOÁN VÀ ĐỔI TRẢ</h1>
          <h2>5.1. Quy trình bán hàng 6 bước</h2>
          <ol>
            ${salesProcess.steps
              .map(
                (st) => `
              <li>
                <strong>${esc(st.title)}:</strong>
                <ul>${st.details.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
              </li>`
              )
              .join('')}
          </ol>
          <h2>5.2. Nguyên tắc thanh toán (Đặt cọc 30% / Còn lại 70%)</h2>
          <p>Khách hàng đặt cọc trước <strong>30%</strong> giá trị đơn hàng khi giá, chính sách, nguồn hàng và lịch giao đã được xác nhận; thanh toán <strong>70%</strong> còn lại khi nhận và nghiệm thu hàng hóa.</p>
          <h2>5.3. Quy định đổi trả đề xuất</h2>
          <ul>
            ${salesProcess.returnPolicy.rules.map((r) => `<li>${esc(r)}</li>`).join('')}
          </ul>
          <div class="notice">${esc(salesProcess.returnPolicy.statusNote)}</div>
        </section>

        <section class="docpart" id="sec-06">
          <h1 class="part-title">PHẦN 06. LỘ TRÌNH TRIỂN KHAI KINH DOANH TẾT THEO ÂM LỊCH</h1>
          <div class="notice">${esc(businessTimeline.calendarWarning)}</div>
          ${businessTimeline.phases
            .map(
              (ph) => `
            <h3>${esc(ph.code)} – ${esc(ph.lunarPeriod)}: ${esc(ph.title)}</h3>
            <ul>${ph.tasks.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`
            )
            .join('')}
          <h3>Nguyên tắc điều phối sản lượng</h3>
          <ul>
            ${businessTimeline.coordinationRules.map((r) => `<li>${esc(r)}</li>`).join('')}
          </ul>
        </section>

        <section class="docpart" id="sec-07">
          <h1 class="part-title">PHẦN 07. KẾ HOẠCH BẢO ĐẢM NGUỒN HÀNG VÀ GIAO HÀNG ĐẦU THÁNG CHẠP</h1>
          <h2>7.1. Lý do cần giao hàng từ đầu tháng 12 âm lịch</h2>
          <p>${esc(supplyReadiness.earlyDecReasons.keyMessage)}</p>
          <p><strong>Dịp cao điểm:</strong> ${esc(supplyReadiness.earlyDecReasons.occasions.join(', '))}. <strong>Nhóm khách hàng:</strong> ${esc(supplyReadiness.earlyDecReasons.customerGroups.join(', '))}.</p>
          <h2>7.2. 07 nội dung yêu cầu xác nhận từ Sản xuất/Trang trại</h2>
          <ol>
            ${supplyReadiness.farmConfirmationItems.map((i) => `<li>${esc(i)}</li>`).join('')}
          </ol>
          <p class="muted">${esc(supplyReadiness.farmConfirmationDisclaimer)}</p>
          <h2>7.3. Kế hoạch giao hàng theo 3 đợt</h2>
          <div class="table-scroll">
            <table>
              <thead><tr><th>Đợt</th><th>Thời gian</th><th>Đối tượng ưu tiên</th><th>Nguyên tắc số lượng</th></tr></thead>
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
          <p class="muted">${esc(supplyReadiness.waveDisclaimer)}</p>
          <h2>7.4. Yêu cầu Ban Tổng Giám đốc chỉ đạo</h2>
          <div class="notice">${esc(supplyReadiness.bgdDirectiveNote)}</div>
        </section>

        <section class="docpart" id="sec-08">
          <h1 class="part-title">PHẦN 08. CÔNG CỤ VÀ TÀI LIỆU HỖ TRỢ KINH DOANH</h1>
          <h2>8.1. 07 Công cụ Online</h2>
          <div class="table-scroll">
            <table>
              <thead><tr><th>Công cụ</th><th>Nội dung</th><th>Phụ trách</th><th>Trạng thái</th></tr></thead>
              <tbody>
                ${salesEnablement.onlineTools
                  .map(
                    (t) => `
                  <tr>
                    <td><strong>${esc(t.name)}</strong></td>
                    <td>${esc(t.purpose)}</td>
                    <td>${esc(t.dept)} (${esc(t.owner)})</td>
                    <td>${esc(t.status)}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
          <h2>8.2. 09 Tài liệu Offline</h2>
          <div class="table-scroll">
            <table>
              <thead><tr><th>Tài liệu</th><th>Mục đích</th><th>Phụ trách</th><th>Trạng thái</th></tr></thead>
              <tbody>
                ${salesEnablement.offlineMaterials
                  .map(
                    (m) => `
                  <tr>
                    <td><strong>${esc(m.name)}</strong></td>
                    <td>${esc(m.purpose)}</td>
                    <td>${esc(m.dept)} (${esc(m.owner)})</td>
                    <td>${esc(m.status)}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
          <p><strong>Nguyên tắc thống nhất:</strong> ${esc(salesEnablement.principles.join(' · '))}</p>
        </section>

        <section class="docpart" id="sec-09">
          <h1 class="part-title">PHẦN 09. PHÂN CÔNG TRÁCH NHIỆM CÁC BỘ PHẬN PHỐI HỢP</h1>
          <div class="table-scroll">
            <table>
              <thead><tr><th>Bộ phận</th><th>Người phụ trách</th><th>Nhiệm vụ và sản phẩm bàn giao</th></tr></thead>
              <tbody>
                ${departmentResponsibilities
                  .map(
                    (d) => `
                  <tr>
                    <td><strong>${esc(d.department)}</strong></td>
                    <td>${esc(d.lead)}</td>
                    <td>${esc(d.summary)}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
          <h3>16 đầu việc trách nhiệm cụ thể của Giám đốc Kinh doanh – ${esc(meta.author)}</h3>
          <ul>
            ${(docLead?.detailed16Duties || []).map((dt) => `<li>${esc(dt)}</li>`).join('')}
          </ul>
          <h3>Liên kết với Chiến lược truyền thông tổng thể 2027 (V2.1)</h3>
          <p class="muted">${esc(crossModuleMapping.chickenSpecWarning)}</p>
        </section>

        <section class="docpart" id="sec-10">
          <h1 class="part-title">PHẦN 10. HOÀN THIỆN CHÍNH SÁCH GIÁ, HỒ SƠ SẢN PHẨM VÀ ĐÀO TẠO</h1>
          <h2>10.1. Kế toán – Tài chính (Phụ trách: ${esc(financeRequirements.owner)}) – 22 hạng mục cần hoàn thiện</h2>
          <ul>${financeRequirements.items.map((it) => `<li>${esc(it)}</li>`).join('')}</ul>
          <h2>10.2. Pháp chế và Hồ sơ sản phẩm (Phụ trách: ${esc(legalRequirements.owner)}) – 20 hạng mục rà soát</h2>
          <p class="muted">${esc(legalRequirements.disclaimer)}</p>
          <ol>${legalRequirements.items.map((it) => `<li>${esc(it)}</li>`).join('')}</ol>
          <h2>10.3. Truyền thông &amp; Marketing (Phụ trách: ${esc(commsDeliverables.owner)}) – 08 hạng mục</h2>
          <p>${esc(commsDeliverables.alignmentNote)}</p>
          <ol>${commsDeliverables.items.map((it) => `<li>${esc(it)}</li>`).join('')}</ol>
          <h2>10.4. Đào tạo kinh doanh (Phụ trách: ${esc(meta.author)}) – 07 nhóm chương trình</h2>
          <ol>${trainingPrograms.map((tr) => `<li><strong>${esc(tr.title)}:</strong> ${esc(tr.content)}</li>`).join('')}</ol>
        </section>

        <section class="docpart" id="sec-11">
          <h1 class="part-title">PHẦN 11. KẾ HOẠCH SAU TẾT, 11 NỘI DUNG PHÊ DUYỆT &amp; 09 ĐẦU VIỆC TRIỂN KHAI NGAY</h1>
          <h2>11.1. Kế hoạch kinh doanh sau Tết đầu năm 2027 (KPI: 1.000 con gà/ngày)</h2>
          <div class="table-scroll">
            <table>
              <thead><tr><th>Kênh</th><th>Tệp khách hàng</th><th style="text-align:right">Tỷ trọng</th><th style="text-align:right">KPI gà/ngày</th></tr></thead>
              <tbody>
                ${salesChannels
                  .map(
                    (c) => `
                  <tr>
                    <td><code>${esc(c.id)}</code></td>
                    <td>${esc(c.name)}</td>
                    <td style="text-align:right">${c.sharePct}%</td>
                    <td style="text-align:right">${c.postTetChickenPerDay}</td>
                  </tr>`
                  )
                  .join('')}
                <tr><td><strong>Tổng</strong></td><td>6 kênh</td><td style="text-align:right"><strong>100%</strong></td><td style="text-align:right"><strong>1.000</strong></td></tr>
              </tbody>
            </table>
          </div>
          <p><strong>Định hướng mở rộng:</strong> ${esc(postTetPlan.directions.join(' · '))}</p>
          <p><strong>11 điều kiện duy trì KPI 1.000 con/ngày:</strong> ${esc(postTetPlan.sustainabilityConditions.join(' · '))}</p>

          <h2>11.2. 11 nội dung trình Ban Tổng Giám đốc phê duyệt (AP-01 đến AP-11)</h2>
          <div class="table-scroll">
            <table>
              <thead><tr><th>Mã</th><th>Nội dung trình phê duyệt</th><th>Đơn vị đề xuất</th><th>Cấp thẩm quyền</th><th>Trạng thái gốc</th></tr></thead>
              <tbody>
                ${approvalItems
                  .map(
                    (ap) => `
                  <tr>
                    <td><code>${esc(ap.code)}</code></td>
                    <td>${esc(ap.content)}</td>
                    <td>${esc(ap.proposer)}</td>
                    <td>${esc(ap.authority)}</td>
                    <td>${esc(ap.defaultStatus)}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>

          <h2>11.3. 09 đầu việc cần triển khai ngay (BIZ-T01 đến BIZ-T09)</h2>
          <div class="table-scroll">
            <table>
              <thead><tr><th>Mã</th><th>Đầu việc</th><th>Chủ trì</th><th>Kết quả cần có</th><th>Điều kiện phụ thuộc</th></tr></thead>
              <tbody>
                ${businessTasks
                  .map(
                    (t) => `
                  <tr>
                    <td><code>${esc(t.code)}</code></td>
                    <td><strong>${esc(t.title)}</strong></td>
                    <td>${esc(t.owner)}</td>
                    <td>${esc(t.deliverable)}</td>
                    <td>${esc(t.dependency)}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>

        <section class="docpart" id="sec-gov">
          <h1 class="part-title">QUAN ĐIỂM ĐIỀU HÀNH</h1>
          <div class="biz-gov-box">
            ${governancePrinciples.map((g) => `<p>${esc(g)}</p>`).join('')}
          </div>
        </section>

        <section class="docpart" id="sec-sign">
          <h1 class="part-title">${esc(signOff.title)}</h1>
          <p class="biz-signoff-closing">${esc(signOff.closingSentence)}</p>
          <div class="biz-signoff-grid">
            <div class="biz-signoff-col">
              <div class="biz-signoff-head">${esc(signOff.leftColumn.heading)}</div>
              <div class="biz-signoff-role">${esc(signOff.leftColumn.role)}</div>
              <div class="biz-signoff-space" aria-label="Khu vực ký tên người lập kế hoạch"></div>
              <div class="biz-signoff-name">${esc(signOff.leftColumn.name)}</div>
            </div>
            <div class="biz-signoff-col">
              <div class="biz-signoff-head">${esc(signOff.rightColumn.heading)}</div>
              <div class="biz-signoff-role">${esc(signOff.rightColumn.role)}</div>
              <div class="biz-signoff-space" aria-label="Khu vực ký tên và đóng dấu Tổng Giám đốc"></div>
              <div class="biz-signoff-note">${esc(signOff.rightColumn.note)}</div>
            </div>
          </div>
        </section>
      </article>

      <aside class="toc biz-noprint">
        <h4>Mục lục kế hoạch</h4>
        <div class="toclinks">
          ${tocSections.map((s) => `<a href="#${esc(s.id)}" data-biz-toc="${esc(s.id)}">${esc(s.label)}</a>`).join('')}
        </div>
        <div style="margin-top:12px;display:grid;gap:6px">
          <button type="button" class="btn primary small" id="biz-toc-print">In / Lưu PDF (A4)</button>
          <a class="btn small" href="#departments/kinh-doanh">← Dashboard Kinh doanh</a>
        </div>
      </aside>
    </div>
  `;

  const triggerPrint = () => window.print();
  $('#biz-fullplan-print', hostEl)?.addEventListener('click', triggerPrint);
  $('#biz-toc-print', hostEl)?.addEventListener('click', triggerPrint);

  $$('[data-biz-toc]', hostEl).forEach((a) => {
    a.onclick = (e) => {
      e.preventDefault();
      const target = document.getElementById(a.dataset.bizToc);
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });
}
