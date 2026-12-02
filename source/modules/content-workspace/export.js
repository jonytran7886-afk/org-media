'use strict';

import { copyText, csv, esc, exportFile, toast } from '../../shared/utils.js';
import { fmtVNDate, fmtVNDateTime, formatDurationSec, msToVNDateIso } from './constants.js';

export function buildFullCopyText(item) {
  const parts = [];
  parts.push(`${item.title || 'Nội dung chưa đặt tên'} [${item.code || ''}]`);
  const meta = [];
  if (item.contentType) meta.push(`Loại: ${item.contentType}`);
  if (item.category) meta.push(`Chủ đề: ${item.category}`);
  if (item.seriesName) meta.push(`Series: ${item.seriesName}${item.episodeNumber != null ? ` · Tập ${item.episodeNumber}` : ''}`);
  if (item.status) meta.push(`Trạng thái: ${item.status}`);
  if (item.plannedPublishDate) meta.push(`Dự kiến đăng: ${fmtVNDate(item.plannedPublishDate)}`);
  if (item.estimatedDuration) meta.push(`Thời lượng dự kiến: ${formatDurationSec(item.estimatedDuration)}`);
  if (meta.length) parts.push(meta.join(' | '));
  if (item.summary) parts.push(`\nTóm tắt:\n${item.summary}`);
  if (item.content) parts.push(`\nNội dung chính:\n${item.content}`);
  if (item.voiceOver) parts.push(`\nLời thoại (Voice-over):\n${item.voiceOver}`);
  if (Array.isArray(item.scenes) && item.scenes.length) {
    parts.push(`\nCảnh quay:\n${buildScenesText(item)}`);
  }
  const cap = buildCaptionText(item);
  if (cap) parts.push(`\nCaption & CTA:\n${cap}`);
  if (item.notes) parts.push(`\nGhi chú:\n${item.notes}`);
  return parts.join('\n');
}

export function buildVoiceOverText(item) {
  return String(item.voiceOver || '').trim();
}

export function buildScenesText(item) {
  const scenes = Array.isArray(item.scenes) ? item.scenes : [];
  if (!scenes.length) return '';
  return scenes
    .map((sc, i) => {
      const cols = [
        `${sc.order || i + 1}. ${sc.title || `Cảnh ${i + 1}`}`,
        sc.cameraAngle ? `Góc quay: ${sc.cameraAngle}` : '',
        sc.duration ? `Thời lượng: ${sc.duration}s` : '',
        sc.description ? `Mô tả: ${sc.description}` : '',
        sc.notes ? `Ghi chú: ${sc.notes}` : '',
        sc.completed ? '[Đã hoàn thành]' : '',
      ].filter(Boolean);
      return cols.join(' · ');
    })
    .join('\n');
}

export function buildCaptionText(item) {
  const lines = [];
  if (item.hook) lines.push(`Hook: ${item.hook}`);
  if (item.caption) lines.push(item.caption);
  if (item.cta) lines.push(`CTA: ${item.cta}`);
  if (Array.isArray(item.tags) && item.tags.length) {
    lines.push(item.tags.map((t) => (t.startsWith('#') ? t : `#${t.replace(/\s+/g, '')}`)).join(' '));
  }
  return lines.join('\n\n').trim();
}

export function itemToMarkdown(item) {
  const lines = [];
  lines.push(`# ${item.title || 'Nội dung chưa đặt tên'}`);
  lines.push('');
  lines.push(`- **Mã nội dung:** \`${item.code || item.id}\``);
  lines.push(`- **Loại nội dung:** ${item.contentType || '—'}`);
  lines.push(`- **Chủ đề:** ${item.category || '—'}`);
  lines.push(`- **Series:** ${item.seriesName || '—'}${item.episodeNumber != null ? ` (Tập ${item.episodeNumber})` : ''}`);
  lines.push(`- **Trạng thái:** ${item.status || 'Bản nháp'}`);
  lines.push(`- **Thương hiệu:** ${(item.brands || []).join(', ') || '—'}`);
  lines.push(`- **Kênh đăng tải:** ${(item.channels || []).join(', ') || '—'}`);
  lines.push(`- **Ngày tạo:** ${fmtVNDateTime(item.createdAtMs)}`);
  if (item.contentDate) lines.push(`- **Ngày nội dung:** ${fmtVNDate(item.contentDate)}`);
  if (item.plannedShootDate) lines.push(`- **Dự kiến quay:** ${fmtVNDate(item.plannedShootDate)}`);
  if (item.plannedPublishDate) lines.push(`- **Dự kiến đăng:** ${fmtVNDate(item.plannedPublishDate)}`);
  if (item.estimatedDuration) lines.push(`- **Thời lượng dự kiến:** ${formatDurationSec(item.estimatedDuration)}`);
  if (Array.isArray(item.tags) && item.tags.length) lines.push(`- **Tags:** ${item.tags.join(', ')}`);
  lines.push('');
  if (item.summary) {
    lines.push('## Tóm tắt');
    lines.push(item.summary);
    lines.push('');
  }
  if (item.content) {
    lines.push('## Nội dung chính');
    lines.push(item.content);
    lines.push('');
  }
  if (item.voiceOver) {
    lines.push('## Lời thoại (Voice-over)');
    lines.push(item.voiceOver);
    lines.push('');
  }
  if (Array.isArray(item.scenes) && item.scenes.length) {
    lines.push('## Danh sách cảnh quay');
    lines.push('| STT | Tên cảnh | Mô tả cảnh | Góc quay | Thời lượng | Ghi chú | Hoàn thành |');
    lines.push('| --- | --- | --- | --- | --- | --- | --- |');
    item.scenes.forEach((sc, idx) => {
      const clean = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\n+/g, ' ');
      lines.push(
        `| ${sc.order || idx + 1} | ${clean(sc.title)} | ${clean(sc.description)} | ${clean(sc.cameraAngle || '—')} | ${
          sc.duration ? `${sc.duration}s` : '—'
        } | ${clean(sc.notes || '')} | ${sc.completed ? 'Đã xong' : 'Chưa xong'} |`
      );
    });
    lines.push('');
  }
  if (item.hook || item.caption || item.cta) {
    lines.push('## Caption & CTA');
    if (item.hook) lines.push(`**Hook:** ${item.hook}\n`);
    if (item.caption) lines.push(`${item.caption}\n`);
    if (item.cta) lines.push(`**CTA:** ${item.cta}\n`);
  }
  if (item.notes) {
    lines.push('## Ghi chú');
    lines.push(item.notes);
    lines.push('');
  }
  if (Array.isArray(item.complianceNotes) && item.complianceNotes.length) {
    lines.push('## Lưu ý quy chuẩn truyền thông');
    item.complianceNotes.forEach((n) => lines.push(`- ${n}`));
    lines.push('');
  }
  if (item.originalContent) {
    lines.push('## Nội dung gốc đã lưu');
    lines.push(item.originalContent);
    lines.push('');
  }
  return lines.join('\n');
}

export function downloadItemTxt(item) {
  const name = `${item.code || 'noi-dung'}.txt`;
  exportFile(name, buildFullCopyText(item), 'text/plain;charset=utf-8');
  toast(`Đã tải xuống ${name}`);
}

export function downloadItemMarkdown(item) {
  const name = `${item.code || 'noi-dung'}.md`;
  exportFile(name, itemToMarkdown(item), 'text/markdown;charset=utf-8');
  toast(`Đã tải xuống ${name}`);
}

export function downloadItemsListMarkdown(items, heading = 'Danh sách kịch bản & nhật ký Organic') {
  if (!items.length) {
    toast('Không có nội dung nào để xuất.');
    return;
  }
  const md = [
    `# ${heading}`,
    '',
    `Tổng số mục: ${items.length}`,
    '',
    ...items.map((it) => `${itemToMarkdown(it)}\n---\n`),
  ].join('\n');
  const stamp = new Date().toISOString().slice(0, 10);
  const name = `organic-content-workspace-${stamp}.md`;
  exportFile(name, md, 'text/markdown;charset=utf-8');
  toast(`Đã xuất ${items.length} nội dung ra ${name}`);
}

export function downloadItemsCsv(items) {
  if (!items.length) {
    toast('Không có nội dung nào để xuất CSV.');
    return;
  }
  const header = [
    'Mã nội dung',
    'Tiêu đề',
    'Loại nội dung',
    'Chủ đề',
    'Series',
    'Số tập',
    'Trạng thái',
    'Thương hiệu',
    'Kênh đăng tải',
    'Ngày tạo',
    'Ngày nội dung',
    'Ngày dự kiến quay',
    'Ngày dự kiến đăng',
    'Ngày đăng thực tế',
    'Thời lượng (giây)',
    'Tags',
    'Tóm tắt',
  ];
  const rows = items.map((it) => [
    it.code || it.id,
    it.title || '',
    it.contentType || '',
    it.category || '',
    it.seriesName || '',
    it.episodeNumber ?? '',
    it.status || '',
    (it.brands || []).join('; '),
    (it.channels || []).join('; '),
    fmtVNDate(msToVNDateIso(it.createdAtMs)),
    fmtVNDate(it.contentDate),
    fmtVNDate(it.plannedShootDate),
    fmtVNDate(it.plannedPublishDate),
    fmtVNDate(it.actualPublishDate),
    it.estimatedDuration ?? '',
    (it.tags || []).join(', '),
    it.summary || '',
  ]);
  const stamp = new Date().toISOString().slice(0, 10);
  const name = `organic-content-workspace-${stamp}.csv`;
  exportFile(name, csv([header, ...rows]), 'text/csv;charset=utf-8');
  toast(`Đã xuất ${items.length} dòng ra ${name}`);
}

export function copyWithFeedback(text, emptyMessage = 'Chưa có dữ liệu để sao chép.') {
  if (!text || !String(text).trim()) {
    toast(emptyMessage);
    return;
  }
  copyText(String(text));
}

export function printContentItems(items, title = 'Kịch bản & Nhật ký nội dung') {
  const list = Array.isArray(items) ? items : [items];
  if (!list.length) {
    toast('Không có nội dung để in.');
    return;
  }

  let sheet = document.getElementById('cw-print-sheet');
  if (sheet) sheet.remove();

  sheet = document.createElement('section');
  sheet.id = 'cw-print-sheet';
  sheet.className = 'cw-print-sheet';
  sheet.innerHTML = `
    <div class="cw-print-head">
      <small>ORGANIC CONTENT WORKSPACE · ORGANIC VIỆT NAM</small>
      <h1>${esc(title)}</h1>
    </div>
    ${list
      .map(
        (it) => `
      <article class="cw-print-item">
        <h2>${esc(it.title || 'Nội dung chưa đặt tên')}</h2>
        <div class="cw-print-meta">
          <span><strong>Mã:</strong> ${esc(it.code || it.id)}</span>
          <span><strong>Loại:</strong> ${esc(it.contentType || '—')}</span>
          <span><strong>Chủ đề:</strong> ${esc(it.category || '—')}</span>
          ${it.seriesName ? `<span><strong>Series:</strong> ${esc(it.seriesName)}${it.episodeNumber != null ? ` (Tập ${it.episodeNumber})` : ''}</span>` : ''}
          <span><strong>Trạng thái:</strong> ${esc(it.status || 'Bản nháp')}</span>
          ${it.plannedPublishDate ? `<span><strong>Dự kiến đăng:</strong> ${esc(fmtVNDate(it.plannedPublishDate))}</span>` : ''}
        </div>
        ${it.summary ? `<p class="cw-print-summary"><strong>Tóm tắt:</strong> ${esc(it.summary)}</p>` : ''}
        ${it.content ? `<div class="cw-print-block"><h3>Nội dung chính</h3><pre>${esc(it.content)}</pre></div>` : ''}
        ${it.voiceOver ? `<div class="cw-print-block"><h3>Lời thoại</h3><pre>${esc(it.voiceOver)}</pre></div>` : ''}
        ${
          Array.isArray(it.scenes) && it.scenes.length
            ? `<div class="cw-print-block"><h3>Cảnh quay</h3>
                <table>
                  <thead><tr><th>STT</th><th>Tên cảnh</th><th>Mô tả</th><th>Góc quay</th><th>Thời lượng</th><th>Ghi chú</th></tr></thead>
                  <tbody>
                    ${it.scenes
                      .map(
                        (sc, i) => `<tr><td>${sc.order || i + 1}</td><td>${esc(sc.title)}</td><td>${esc(sc.description)}</td><td>${esc(
                          sc.cameraAngle || ''
                        )}</td><td>${sc.duration ? `${sc.duration}s` : ''}</td><td>${esc(sc.notes || '')}</td></tr>`
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : ''
        }
        ${it.caption || it.hook || it.cta ? `<div class="cw-print-block"><h3>Caption</h3><pre>${esc(buildCaptionText(it))}</pre></div>` : ''}
        ${it.notes ? `<div class="cw-print-block"><h3>Ghi chú</h3><pre>${esc(it.notes)}</pre></div>` : ''}
      </article>`
      )
      .join('')}
  `;

  document.body.appendChild(sheet);
  document.body.classList.add('cw-printing');

  const cleanup = () => {
    document.body.classList.remove('cw-printing');
    document.getElementById('cw-print-sheet')?.remove();
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  setTimeout(() => {
    window.print();
    setTimeout(cleanup, 1000);
  }, 60);
}
