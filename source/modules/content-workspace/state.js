'use strict';

import { norm } from '../../shared/utils.js';
import {
  BRANDS,
  CATEGORIES,
  CHANNELS,
  CONTENT_TYPES,
  DEFAULT_SERIES,
  fmtVNDate,
  getVNDateIso,
  isDueWithinDays,
  isItemCompleted,
  isOverdueItem,
  msToVNDateIso,
} from './constants.js';

export function createInitialFilters() {
  return {
    q: '',
    contentType: 'all',
    status: 'all',
    series: 'all',
    category: 'all',
    brand: 'all',
    channel: 'all',
    dateFrom: '',
    dateTo: '',
    deadlinePreset: 'all',
    groupBy: 'createdAt',
    sortBy: 'newest',
    page: 1,
    pageSize: 20,
    showFilters: false,
    includeArchived: false,
  };
}

export const cwState = {
  unlocked: false,
  checkingStatus: false,
  pinMode: 'verify',
  authenticated: false,
  authError: null,
  statusError: null,
  lockRemainingSec: 0,
  aiConfigured: true,
  loadingData: false,
  dataError: null,
  items: [],
  series: [],
  sources: [],
  settings: null,
  activeTab: 'list',
  detailItemId: null,
  detailTab: 'content',
  detailDirty: false,
  saveState: 'idle',
  lastSavedAt: null,
  composerBusy: false,
  composerDraftText: '',
  composerQuickMode: false,
  multiDetection: null,
  calMode: 'month',
  calAnchorIso: getVNDateIso(),
  selectedDayIso: getVNDateIso(),
  selectedSeriesKey: null,
  filters: createInitialFilters(),
};

export function resetUnlockedData() {
  cwState.unlocked = false;
  cwState.loadingData = false;
  cwState.dataError = null;
  cwState.items = [];
  cwState.series = [];
  cwState.sources = [];
  cwState.settings = null;
  cwState.detailItemId = null;
  cwState.detailDirty = false;
  cwState.saveState = 'idle';
  cwState.multiDetection = null;
}

export function getStats(items) {
  const todayIso = getVNDateIso();
  const active = items.filter((it) => !it.isDeleted);
  let draftCount = 0;
  let readyShootCount = 0;
  let shotCount = 0;
  let editingCount = 0;
  let publishedCount = 0;
  let todayCount = 0;
  let next7DaysCount = 0;
  let incompleteCount = 0;
  let overdueCount = 0;

  for (const it of active) {
    if (it.status === 'Bản nháp') draftCount++;
    else if (it.status === 'Sẵn sàng quay') readyShootCount++;
    else if (it.status === 'Đã quay') shotCount++;
    else if (it.status === 'Đang dựng') editingCount++;
    else if (it.status === 'Đã đăng') publishedCount++;

    const createdIso = msToVNDateIso(it.createdAtMs);
    if (createdIso === todayIso || it.plannedPublishDate === todayIso || it.contentDate === todayIso) {
      todayCount++;
    }
    if (isDueWithinDays(it, 7, todayIso)) next7DaysCount++;
    if (!it.isArchived && !isItemCompleted(it)) incompleteCount++;
    if (isOverdueItem(it, todayIso)) overdueCount++;
  }

  return {
    total: active.length,
    draftCount,
    readyShootCount,
    shotCount,
    editingCount,
    publishedCount,
    todayCount,
    next7DaysCount,
    incompleteCount,
    overdueCount,
  };
}

export function getAllTaxonomy(items, seriesDocs, settingsDoc) {
  const merge = (base, extra, itemVals) => {
    const out = [];
    const seen = new Set();
    const push = (val) => {
      const s = String(val || '').trim();
      if (s && !seen.has(s)) {
        seen.add(s);
        out.push(s);
      }
    };
    base.forEach(push);
    (extra || []).forEach(push);
    (itemVals || []).forEach(push);
    return out;
  };

  const contentTypes = merge(
    CONTENT_TYPES,
    settingsDoc?.customTypes,
    items.map((i) => i.contentType)
  );
  const categories = merge(
    CATEGORIES,
    settingsDoc?.customCategories,
    items.map((i) => i.category)
  );
  const brands = merge(
    BRANDS,
    settingsDoc?.customBrands,
    items.flatMap((i) => i.brands || [])
  );
  const channels = merge(
    CHANNELS,
    settingsDoc?.customChannels,
    items.flatMap((i) => i.channels || [])
  );

  const seriesNames = merge(
    DEFAULT_SERIES,
    (seriesDocs || []).filter((s) => !s.isArchived).map((s) => s.name),
    items.map((i) => i.seriesName)
  );

  return { contentTypes, categories, brands, channels, seriesNames };
}

export function filterAndSortItems(items, filters, opts = {}) {
  const todayIso = getVNDateIso();
  const qNorm = norm(filters.q || '').trim();
  const terms = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];

  const filtered = items.filter((it) => {
    if (opts.trashOnly) {
      if (!it.isDeleted) return false;
    } else {
      if (it.isDeleted) return false;
      if (!filters.includeArchived && it.isArchived && filters.status !== 'Lưu trữ') return false;
    }

    if (opts.ideasOnly) {
      if (it.status !== 'Ý tưởng' && it.contentType !== 'Ý tưởng') return false;
    }

    if (filters.contentType !== 'all' && it.contentType !== filters.contentType) return false;
    if (filters.status !== 'all' && it.status !== filters.status) return false;
    if (filters.series !== 'all') {
      if (filters.series === '__none__') {
        if (it.seriesName) return false;
      } else if (it.seriesName !== filters.series) {
        return false;
      }
    }
    if (filters.category !== 'all' && it.category !== filters.category) return false;
    if (filters.brand !== 'all' && !(it.brands || []).includes(filters.brand)) return false;
    if (filters.channel !== 'all' && !(it.channels || []).includes(filters.channel)) return false;

    const itemDateIso =
      filters.groupBy === 'plannedPublishDate'
        ? it.plannedPublishDate || ''
        : msToVNDateIso(it.createdAtMs);

    if (filters.dateFrom && (!itemDateIso || itemDateIso < filters.dateFrom)) return false;
    if (filters.dateTo && (!itemDateIso || itemDateIso > filters.dateTo)) return false;

    if (filters.deadlinePreset === 'today') {
      const createdIso = msToVNDateIso(it.createdAtMs);
      if (createdIso !== todayIso && it.plannedPublishDate !== todayIso && it.contentDate !== todayIso) return false;
    } else if (filters.deadlinePreset === 'next7') {
      if (!isDueWithinDays(it, 7, todayIso)) return false;
    } else if (filters.deadlinePreset === 'incomplete') {
      if (it.isArchived || isItemCompleted(it)) return false;
    } else if (filters.deadlinePreset === 'overdue') {
      if (!isOverdueItem(it, todayIso)) return false;
    }

    if (terms.length) {
      const haystack = norm(
        [
          it.code,
          it.title,
          it.summary,
          it.content,
          it.voiceOver,
          it.caption,
          it.seriesName,
          it.category,
          it.contentType,
          it.episodeNumber != null ? `tap ${it.episodeNumber} ${it.episodeNumber}` : '',
          (it.tags || []).join(' '),
          (it.brands || []).join(' '),
          (it.channels || []).join(' '),
          fmtVNDate(msToVNDateIso(it.createdAtMs)),
          msToVNDateIso(it.createdAtMs),
          fmtVNDate(it.contentDate),
          fmtVNDate(it.plannedPublishDate),
        ].join(' ')
      );
      if (!terms.every((t) => haystack.includes(t))) return false;
    }

    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (opts.pinnedFirst && Boolean(b.isPinned) !== Boolean(a.isPinned)) {
      return Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
    }
    switch (filters.sortBy) {
      case 'oldest':
        return (a.createdAtMs || 0) - (b.createdAtMs || 0);
      case 'updated':
        return (b.updatedAtMs || 0) - (a.updatedAtMs || 0);
      case 'planned': {
        const pa = a.plannedPublishDate || '9999-99-99';
        const pb = b.plannedPublishDate || '9999-99-99';
        return pa.localeCompare(pb) || (b.createdAtMs || 0) - (a.createdAtMs || 0);
      }
      case 'title':
        return String(a.title || '').localeCompare(String(b.title || ''), 'vi');
      case 'episode': {
        const ea = a.episodeNumber == null ? 999999 : a.episodeNumber;
        const eb = b.episodeNumber == null ? 999999 : b.episodeNumber;
        return ea - eb || (a.createdAtMs || 0) - (b.createdAtMs || 0);
      }
      case 'newest':
      default:
        return (b.createdAtMs || 0) - (a.createdAtMs || 0);
    }
  });

  return sorted;
}
