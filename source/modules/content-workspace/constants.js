'use strict';

export const CONTENT_TYPES = [
  'Ý tưởng',
  'Nhật ký công việc',
  'Kịch bản video ngắn',
  'Kịch bản vlog',
  'Lời thoại',
  'Bài viết truyền thông',
  'Caption mạng xã hội',
  'Kịch bản livestream',
  'Kế hoạch nội dung',
  'Tài liệu tổng hợp',
  'Nội dung khác',
];

export const CATEGORIES = [
  'Hành trình cá nhân',
  'Những ngày đầu xây dựng Farm',
  'Công việc hằng ngày',
  'Xây dựng cơ sở hạ tầng',
  'Vùng nuôi',
  'Vùng trồng',
  'Thảo dược',
  'Cây ăn quả',
  'Con người và đời sống',
  'Thiên nhiên',
  'Khó khăn và trải nghiệm',
  'Thành quả',
  'Công nghệ',
  'Organic Việt Nam',
  'ADIGO',
  'ADIGO Mart',
  'Sản phẩm',
  'Khách hàng',
  'Bán hàng',
];

export const DEFAULT_SERIES = [
  'Một ngày khác',
  'Những ngày ở Farm',
  'Từ bàn phím đến ruộng vườn',
  'Nhật ký xây Farm',
  'Chuyện nhỏ mỗi ngày',
  'Chuyện làm nông',
  'Từ Farm đến bàn ăn',
  'Xây dựng ADIGO',
  'Những người ở Farm',
];

export const BRANDS = [
  'Kênh cá nhân',
  'Organic Việt Nam',
  'ADIGO',
  'ADIGO Mart',
  'Khác',
];

export const CHANNELS = [
  'Facebook cá nhân',
  'Facebook Reels',
  'Facebook Fanpage',
  'TikTok',
  'YouTube Shorts',
  'YouTube',
  'Website Organic',
  'Website ADIGO',
  'Khác',
];

export const CONTENT_STATUSES = [
  'Ý tưởng',
  'Bản nháp',
  'Đang soạn',
  'Sẵn sàng quay',
  'Đã quay',
  'Đang dựng',
  'Sẵn sàng đăng',
  'Đã đăng',
  'Tạm dừng',
  'Lưu trữ',
];

export const KANBAN_COLUMNS = [
  { id: 'Ý tưởng', label: 'Ý tưởng', statuses: ['Ý tưởng'] },
  { id: 'Đang soạn', label: 'Đang soạn', statuses: ['Bản nháp', 'Đang soạn'] },
  { id: 'Sẵn sàng quay', label: 'Sẵn sàng quay', statuses: ['Sẵn sàng quay'] },
  { id: 'Đã quay', label: 'Đã quay', statuses: ['Đã quay'] },
  { id: 'Đang dựng', label: 'Đang dựng', statuses: ['Đang dựng'] },
  { id: 'Sẵn sàng đăng', label: 'Sẵn sàng đăng', statuses: ['Sẵn sàng đăng'] },
  { id: 'Đã đăng', label: 'Đã đăng', statuses: ['Đã đăng'] },
];

export const AI_TOOL_ITEMS = [
  { action: 'reanalyze', label: 'Phân tích lại nội dung' },
  { action: 'suggest_title', label: 'Đề xuất tiêu đề' },
  { action: 'natural_rewrite', label: 'Viết lại theo phong cách tự nhiên' },
  { action: 'shorten_vo', label: 'Rút gọn lời thoại' },
  { action: 'expand_vo', label: 'Mở rộng lời thoại' },
  { action: 'script_15s', label: 'Tạo kịch bản video 15 giây' },
  { action: 'script_30s', label: 'Tạo kịch bản video 30 giây' },
  { action: 'script_60s', label: 'Tạo kịch bản video 60 giây' },
  { action: 'suggest_scenes', label: 'Đề xuất cảnh quay' },
  { action: 'facebook_caption', label: 'Tạo caption Facebook' },
  { action: 'tiktok_caption', label: 'Tạo caption TikTok' },
  { action: 'suggest_hashtags', label: 'Đề xuất hashtag' },
  { action: 'compliance_check', label: 'Kiểm tra quy chuẩn truyền thông' },
];

export const CW_ICONS = {
  notebookPen:
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"/><path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z"/></svg>',
  lock:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  sparkles:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/></svg>',
  list:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>',
  calendar:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  kanban:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 7v7"/><path d="M12 7v4"/><path d="M16 7v10"/></svg>',
  layers:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
  lightbulb:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>',
  trash:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
  plus:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
  pin:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>',
  copy:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
  download:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  print:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect width="12" height="8" x="6" y="14"/></svg>',
  chevronLeft:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
  chevronRight:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>',
  refresh:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>',
  alert:
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
};

export const VN_TZ = 'Asia/Ho_Chi_Minh';

export function getVNDateIso(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: VN_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  return y && m && day ? `${y}-${m}-${day}` : '';
}

export function msToVNDateIso(ms) {
  if (!ms || !Number.isFinite(Number(ms))) return '';
  return getVNDateIso(new Date(Number(ms)));
}

export function shiftIsoDate(iso, deltaDays) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays));
  const y = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${mo}-${d}`;
}

export function fmtVNDate(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function fmtVNDateTime(ms) {
  if (!ms || !Number.isFinite(Number(ms))) return '—';
  const d = new Date(Number(ms));
  const datePart = fmtVNDate(getVNDateIso(d));
  const timePart = new Intl.DateTimeFormat('vi-VN', {
    timeZone: VN_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
  return `${datePart} ${timePart}`;
}

export function getVNDateGroupLabel(iso) {
  if (!iso) return 'Chưa có ngày';
  const todayIso = getVNDateIso(new Date());
  const yesterdayIso = shiftIsoDate(todayIso, -1);
  const tomorrowIso = shiftIsoDate(todayIso, 1);
  const vi = fmtVNDate(iso);
  if (iso === todayIso) return `Hôm nay – ${vi}`;
  if (iso === yesterdayIso) return `Hôm qua – ${vi}`;
  if (iso === tomorrowIso) return `Ngày mai – ${vi}`;
  return vi;
}

export function isItemCompleted(item) {
  return item.status === 'Đã đăng' || item.status === 'Lưu trữ';
}

export function isOverdueItem(item, todayIso = getVNDateIso()) {
  if (!item || item.isDeleted || item.isArchived || isItemCompleted(item)) return false;
  return Boolean(item.plannedPublishDate && item.plannedPublishDate < todayIso);
}

export function isDueWithinDays(item, days = 7, todayIso = getVNDateIso()) {
  if (!item || item.isDeleted || item.isArchived || isItemCompleted(item)) return false;
  if (!item.plannedPublishDate) return false;
  const maxIso = shiftIsoDate(todayIso, days);
  return item.plannedPublishDate >= todayIso && item.plannedPublishDate <= maxIso;
}

export function formatDurationSec(sec) {
  if (sec == null || !Number.isFinite(Number(sec)) || Number(sec) <= 0) return 'Chưa xác định';
  const n = Math.round(Number(sec));
  if (n < 60) return `${n} giây`;
  const m = Math.floor(n / 60);
  const r = n % 60;
  return r ? `${m} phút ${r} giây` : `${m} phút`;
}

export function cwStatusTone(status) {
  switch (status) {
    case 'Đã đăng':
      return 'cw-tone-done';
    case 'Sẵn sàng đăng':
    case 'Sẵn sàng quay':
      return 'cw-tone-ready';
    case 'Đã quay':
    case 'Đang dựng':
    case 'Đang soạn':
      return 'cw-tone-active';
    case 'Tạm dừng':
      return 'cw-tone-pause';
    case 'Lưu trữ':
      return 'cw-tone-archived';
    case 'Ý tưởng':
      return 'cw-tone-idea';
    default:
      return 'cw-tone-draft';
  }
}

export function safeExternalUrl(raw) {
  if (!raw || typeof raw !== 'string') return '';
  try {
    const u = new URL(raw.trim());
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.toString();
    return '';
  } catch {
    return '';
  }
}
