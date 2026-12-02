import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase-tracker';

export interface ContentScene {
  id: string;
  order: number;
  title: string;
  description: string;
  cameraAngle: string | null;
  duration: number | null;
  notes: string;
  completed: boolean;
}

export interface ContentItemRecord {
  id: string;
  code: string;
  ownerId: string;
  title: string;
  summary: string;
  originalContent: string;
  content: string;
  voiceOver: string;
  caption: string;
  hook: string;
  cta: string;
  contentType: string;
  category: string;
  seriesId: string | null;
  seriesName: string | null;
  episodeNumber: number | null;
  brands: string[];
  channels: string[];
  tags: string[];
  status: string;
  scenes: ContentScene[];
  estimatedDuration: number | null;
  notes: string;
  complianceNotes: string[];
  contentDate: string | null;
  plannedShootDate: string | null;
  plannedPublishDate: string | null;
  actualPublishDate: string | null;
  videoUrl: string | null;
  editedVideoUrl: string | null;
  publishedLinks: string[];
  sourceId: string | null;
  parentContentId: string | null;
  isPinned: boolean;
  isArchived: boolean;
  isDeleted: boolean;
  aiAnalyzed: boolean;
  aiAnalysisStatus: 'none' | 'pending' | 'completed' | 'failed';
  aiAnalyzedAtMs: number | null;
  createdAtMs: number;
  updatedAtMs: number;
  deletedAtMs: number | null;
  createdBy: string | null;
  updatedBy: string | null;
  schemaVersion: number;
}

export interface ContentSeriesRecord {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  isArchived: boolean;
  createdBy: string | null;
  updatedBy: string | null;
  createdAtMs: number;
  updatedAtMs: number;
  schemaVersion: number;
}

export interface ContentSourceRecord {
  id: string;
  ownerId: string;
  title: string;
  rawText: string;
  itemCount: number;
  linkedItemIds: string[];
  createdBy: string | null;
  createdAtMs: number;
  updatedAtMs: number;
  schemaVersion: number;
}

export interface ContentSettingsRecord {
  id: string;
  ownerId: string;
  customTypes: string[];
  customCategories: string[];
  customBrands: string[];
  customChannels: string[];
  updatedBy: string | null;
}

export interface ContentVersionRecord {
  id: string;
  ownerId: string;
  itemId: string;
  label: string;
  title: string;
  content: string;
  voiceOver: string;
  caption: string;
  scenes: ContentScene[];
  createdBy: string | null;
  createdAtMs: number;
}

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
] as const;

const ANALYSIS_STATUSES = ['none', 'pending', 'completed', 'failed'] as const;

function vnDateStamp(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  return `${y}${m}${d}`;
}

export function generateContentId(prefix = 'cw'): string {
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function generateContentCode(id: string): string {
  const short = id.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase().padStart(4, '0');
  return `ORG-CT-${vnDateStamp()}-${short}`;
}

function actorIdentity(user: User): string | null {
  const id = user.email || user.displayName || user.uid;
  return id ? String(id).slice(0, 160) : null;
}

function str(v: unknown, max: number): string {
  return String(v ?? '').slice(0, max);
}

function optStr(v: unknown, max: number): string | null {
  if (v == null) return null;
  const s = String(v).trim().slice(0, max);
  return s || null;
}

function strArr(v: unknown, maxItems: number, maxLen = 240): string[] {
  if (!Array.isArray(v)) return [];
  const clean: string[] = [];
  const seen = new Set<string>();
  for (const x of v) {
    const s = String(x ?? '').trim().slice(0, maxLen);
    if (s && !seen.has(s)) {
      seen.add(s);
      clean.push(s);
      if (clean.length >= maxItems) break;
    }
  }
  return clean;
}

function sanitizeScenes(v: unknown): ContentScene[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 100).map((sc, idx) => {
    const obj = (sc && typeof sc === 'object' ? sc : {}) as Record<string, unknown>;
    const dur = obj.duration == null || obj.duration === '' ? null : Number(obj.duration);
    return {
      id: str(obj.id || `sc-${idx + 1}`, 40) || `sc-${idx + 1}`,
      order: Number.isFinite(Number(obj.order)) ? Math.max(1, Math.round(Number(obj.order))) : idx + 1,
      title: str(obj.title || `Cảnh ${idx + 1}`, 160),
      description: str(obj.description || '', 1500),
      cameraAngle: optStr(obj.cameraAngle, 120),
      duration: dur !== null && Number.isFinite(dur) && dur >= 0 && dur <= 3600 ? Math.round(dur) : null,
      notes: str(obj.notes || '', 500),
      completed: Boolean(obj.completed),
    };
  });
}

function toMillis(ts: unknown, fallback = Date.now()): number {
  if (ts && typeof (ts as { toMillis?: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

function toOptMillis(ts: unknown): number | null {
  if (ts && typeof (ts as { toMillis?: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return null;
}

function sanitizeStatus(s: unknown): string {
  const v = String(s ?? '');
  return (CONTENT_STATUSES as readonly string[]).includes(v) ? v : 'Bản nháp';
}

function sanitizeAnalysisStatus(s: unknown): 'none' | 'pending' | 'completed' | 'failed' {
  const v = String(s ?? '');
  return (ANALYSIS_STATUSES as readonly string[]).includes(v)
    ? (v as 'none' | 'pending' | 'completed' | 'failed')
    : 'none';
}

export interface ContentSubscriptionCallbacks {
  onItems: (items: ContentItemRecord[]) => void;
  onSeries: (series: ContentSeriesRecord[]) => void;
  onSettings: (settings: ContentSettingsRecord | null) => void;
  onSources: (sources: ContentSourceRecord[]) => void;
  onError: (msg: string) => void;
}

export class ContentWorkspaceFirestoreService {
  private unsubItems: Unsubscribe | null = null;
  private unsubSeries: Unsubscribe | null = null;
  private unsubSettings: Unsubscribe | null = null;
  private unsubSources: Unsubscribe | null = null;

  unsubscribeAll() {
    this.unsubItems?.();
    this.unsubItems = null;
    this.unsubSeries?.();
    this.unsubSeries = null;
    this.unsubSettings?.();
    this.unsubSettings = null;
    this.unsubSources?.();
    this.unsubSources = null;
  }

  subscribe(callbacks: ContentSubscriptionCallbacks) {
    this.unsubscribeAll();
    const user = auth.currentUser;
    if (!user) return;

    const itemsQuery = query(collection(db, 'org_content_items'), where('ownerId', '==', user.uid));
    this.unsubItems = onSnapshot(
      itemsQuery,
      (snap) => {
        const list: ContentItemRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            code: str(d.code, 40),
            ownerId: str(d.ownerId, 128),
            title: str(d.title, 240),
            summary: str(d.summary, 1000),
            originalContent: str(d.originalContent, 100000),
            content: str(d.content, 100000),
            voiceOver: str(d.voiceOver, 60000),
            caption: str(d.caption, 10000),
            hook: str(d.hook, 2000),
            cta: str(d.cta, 1000),
            contentType: str(d.contentType, 80),
            category: str(d.category, 100),
            seriesId: optStr(d.seriesId, 128),
            seriesName: optStr(d.seriesName, 160),
            episodeNumber: d.episodeNumber == null ? null : Number(d.episodeNumber),
            brands: strArr(d.brands, 10),
            channels: strArr(d.channels, 15),
            tags: strArr(d.tags, 25),
            status: sanitizeStatus(d.status),
            scenes: sanitizeScenes(d.scenes),
            estimatedDuration: d.estimatedDuration == null ? null : Number(d.estimatedDuration),
            notes: str(d.notes, 20000),
            complianceNotes: strArr(d.complianceNotes, 20, 240),
            contentDate: optStr(d.contentDate, 20),
            plannedShootDate: optStr(d.plannedShootDate, 20),
            plannedPublishDate: optStr(d.plannedPublishDate, 20),
            actualPublishDate: optStr(d.actualPublishDate, 20),
            videoUrl: optStr(d.videoUrl, 1000),
            editedVideoUrl: optStr(d.editedVideoUrl, 1000),
            publishedLinks: strArr(d.publishedLinks, 20),
            sourceId: optStr(d.sourceId, 128),
            parentContentId: optStr(d.parentContentId, 128),
            isPinned: Boolean(d.isPinned),
            isArchived: Boolean(d.isArchived),
            isDeleted: Boolean(d.isDeleted),
            aiAnalyzed: Boolean(d.aiAnalyzed),
            aiAnalysisStatus: sanitizeAnalysisStatus(d.aiAnalysisStatus),
            aiAnalyzedAtMs: toOptMillis(d.aiAnalyzedAt),
            createdAtMs: toMillis(d.createdAt),
            updatedAtMs: toMillis(d.updatedAt),
            deletedAtMs: toOptMillis(d.deletedAt),
            createdBy: optStr(d.createdBy, 160),
            updatedBy: optStr(d.updatedBy, 160),
            schemaVersion: Number(d.schemaVersion || 1),
          });
        });
        callbacks.onItems(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'org_content_items');
        } catch {
          callbacks.onError('Không thể tải danh sách kịch bản từ Firebase.');
        }
      }
    );

    const seriesQuery = query(collection(db, 'org_content_series'), where('ownerId', '==', user.uid));
    this.unsubSeries = onSnapshot(
      seriesQuery,
      (snap) => {
        const list: ContentSeriesRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            ownerId: str(d.ownerId, 128),
            name: str(d.name, 160),
            description: str(d.description, 1000),
            isArchived: Boolean(d.isArchived),
            createdBy: optStr(d.createdBy, 160),
            updatedBy: optStr(d.updatedBy, 160),
            createdAtMs: toMillis(d.createdAt),
            updatedAtMs: toMillis(d.updatedAt),
            schemaVersion: Number(d.schemaVersion || 1),
          });
        });
        callbacks.onSeries(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'org_content_series');
        } catch {
          callbacks.onError('Không thể tải danh sách Series từ Firebase.');
        }
      }
    );

    const settingsQuery = query(collection(db, 'org_content_settings'), where('ownerId', '==', user.uid));
    this.unsubSettings = onSnapshot(
      settingsQuery,
      (snap) => {
        const docSnap = snap.docs[0];
        if (!docSnap) {
          callbacks.onSettings(null);
          return;
        }
        const d = docSnap.data();
        callbacks.onSettings({
          id: docSnap.id,
          ownerId: str(d.ownerId, 128),
          customTypes: strArr(d.customTypes, 30),
          customCategories: strArr(d.customCategories, 50),
          customBrands: strArr(d.customBrands, 20),
          customChannels: strArr(d.customChannels, 20),
          updatedBy: optStr(d.updatedBy, 160),
        });
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'org_content_settings');
        } catch {
          // Ignore secondary listener error
        }
      }
    );

    const sourcesQuery = query(collection(db, 'org_content_sources'), where('ownerId', '==', user.uid));
    this.unsubSources = onSnapshot(
      sourcesQuery,
      (snap) => {
        const list: ContentSourceRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            ownerId: str(d.ownerId, 128),
            title: str(d.title, 240),
            rawText: str(d.rawText, 250000),
            itemCount: Number(d.itemCount || 1),
            linkedItemIds: strArr(d.linkedItemIds, 100),
            createdBy: optStr(d.createdBy, 160),
            createdAtMs: toMillis(d.createdAt),
            updatedAtMs: toMillis(d.updatedAt),
            schemaVersion: Number(d.schemaVersion || 1),
          });
        });
        callbacks.onSources(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'org_content_sources');
        } catch {
          // Ignore secondary listener error
        }
      }
    );
  }

  private buildCreateItemPayload(input: Partial<ContentItemRecord>, user: User) {
    const id = input.id && /^[a-zA-Z0-9_\-]+$/.test(input.id) ? input.id.slice(0, 128) : generateContentId('cw');
    const code =
      input.code && /^ORG-CT-[0-9]{8}-[A-Z0-9]{4,8}$/.test(input.code) ? input.code : generateContentCode(id);
    const actor = actorIdentity(user);
    const ep = input.episodeNumber == null ? null : Number(input.episodeNumber);
    const dur = input.estimatedDuration == null ? null : Number(input.estimatedDuration);

    return {
      id,
      code,
      ownerId: user.uid,
      title: str(input.title || 'Nội dung chưa đặt tên', 240),
      summary: str(input.summary || '', 1000),
      originalContent: str(input.originalContent ?? '', 100000),
      content: str(input.content ?? input.originalContent ?? '', 100000),
      voiceOver: str(input.voiceOver ?? '', 60000),
      caption: str(input.caption ?? '', 10000),
      hook: str(input.hook ?? '', 2000),
      cta: str(input.cta ?? '', 1000),
      contentType: str(input.contentType || 'Bản nháp', 80),
      category: str(input.category || 'Hành trình cá nhân', 100),
      seriesId: optStr(input.seriesId, 128),
      seriesName: optStr(input.seriesName, 160),
      episodeNumber: ep !== null && Number.isFinite(ep) && ep >= 0 && ep <= 99999 ? Math.round(ep) : null,
      brands: strArr(input.brands, 10),
      channels: strArr(input.channels, 15),
      tags: strArr(input.tags, 25),
      status: sanitizeStatus(input.status || 'Bản nháp'),
      scenes: sanitizeScenes(input.scenes),
      estimatedDuration: dur !== null && Number.isFinite(dur) && dur >= 0 && dur <= 86400 ? Math.round(dur) : null,
      notes: str(input.notes ?? '', 20000),
      complianceNotes: strArr(input.complianceNotes, 20, 240),
      contentDate: optStr(input.contentDate, 20),
      plannedShootDate: optStr(input.plannedShootDate, 20),
      plannedPublishDate: optStr(input.plannedPublishDate, 20),
      actualPublishDate: optStr(input.actualPublishDate, 20),
      videoUrl: optStr(input.videoUrl, 1000),
      editedVideoUrl: optStr(input.editedVideoUrl, 1000),
      publishedLinks: strArr(input.publishedLinks, 20),
      sourceId: optStr(input.sourceId, 128),
      parentContentId: optStr(input.parentContentId, 128),
      isPinned: Boolean(input.isPinned),
      isArchived: Boolean(input.isArchived),
      isDeleted: Boolean(input.isDeleted),
      aiAnalyzed: Boolean(input.aiAnalyzed),
      aiAnalysisStatus: sanitizeAnalysisStatus(input.aiAnalysisStatus || 'none'),
      aiAnalyzedAt: input.aiAnalyzed ? serverTimestamp() : null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      deletedAt: null,
      createdBy: actor,
      updatedBy: actor,
      schemaVersion: 1,
    };
  }

  async createItem(input: Partial<ContentItemRecord>): Promise<string> {
    const user = auth.currentUser;
    if (!user) throw Error('Vui lòng đăng nhập Google để lưu vào Firebase.');
    const payload = this.buildCreateItemPayload(input, user);
    const path = `org_content_items/${payload.id}`;
    try {
      await setDoc(doc(db, 'org_content_items', payload.id), payload);
      return payload.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }

  async createItemsBatch(inputs: Array<Partial<ContentItemRecord>>): Promise<string[]> {
    const user = auth.currentUser;
    if (!user) throw Error('Vui lòng đăng nhập Google để lưu vào Firebase.');
    if (!inputs.length) return [];
    const batch = writeBatch(db);
    const ids: string[] = [];
    for (const input of inputs.slice(0, 50)) {
      const payload = this.buildCreateItemPayload(input, user);
      batch.set(doc(db, 'org_content_items', payload.id), payload);
      ids.push(payload.id);
    }
    try {
      await batch.commit();
      return ids;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'org_content_items');
    }
  }

  async updateItem(itemId: string, patch: Partial<ContentItemRecord>): Promise<void> {
    const user = auth.currentUser;
    if (!user) throw Error('Vui lòng đăng nhập Google để cập nhật.');
    const path = `org_content_items/${itemId}`;
    const updatePayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
      updatedBy: actorIdentity(user),
    };

    if ('title' in patch) updatePayload.title = str(patch.title || 'Nội dung chưa đặt tên', 240);
    if ('summary' in patch) updatePayload.summary = str(patch.summary, 1000);
    if ('originalContent' in patch) updatePayload.originalContent = str(patch.originalContent, 100000);
    if ('content' in patch) updatePayload.content = str(patch.content, 100000);
    if ('voiceOver' in patch) updatePayload.voiceOver = str(patch.voiceOver, 60000);
    if ('caption' in patch) updatePayload.caption = str(patch.caption, 10000);
    if ('hook' in patch) updatePayload.hook = str(patch.hook, 2000);
    if ('cta' in patch) updatePayload.cta = str(patch.cta, 1000);
    if ('contentType' in patch) updatePayload.contentType = str(patch.contentType, 80);
    if ('category' in patch) updatePayload.category = str(patch.category, 100);
    if ('seriesId' in patch) updatePayload.seriesId = optStr(patch.seriesId, 128);
    if ('seriesName' in patch) updatePayload.seriesName = optStr(patch.seriesName, 160);
    if ('episodeNumber' in patch) {
      const ep = patch.episodeNumber == null ? null : Number(patch.episodeNumber);
      updatePayload.episodeNumber = ep !== null && Number.isFinite(ep) && ep >= 0 && ep <= 99999 ? Math.round(ep) : null;
    }
    if ('brands' in patch) updatePayload.brands = strArr(patch.brands, 10);
    if ('channels' in patch) updatePayload.channels = strArr(patch.channels, 15);
    if ('tags' in patch) updatePayload.tags = strArr(patch.tags, 25);
    if ('status' in patch) updatePayload.status = sanitizeStatus(patch.status);
    if ('scenes' in patch) updatePayload.scenes = sanitizeScenes(patch.scenes);
    if ('estimatedDuration' in patch) {
      const dur = patch.estimatedDuration == null ? null : Number(patch.estimatedDuration);
      updatePayload.estimatedDuration =
        dur !== null && Number.isFinite(dur) && dur >= 0 && dur <= 86400 ? Math.round(dur) : null;
    }
    if ('notes' in patch) updatePayload.notes = str(patch.notes, 20000);
    if ('complianceNotes' in patch) updatePayload.complianceNotes = strArr(patch.complianceNotes, 20, 240);
    if ('contentDate' in patch) updatePayload.contentDate = optStr(patch.contentDate, 20);
    if ('plannedShootDate' in patch) updatePayload.plannedShootDate = optStr(patch.plannedShootDate, 20);
    if ('plannedPublishDate' in patch) updatePayload.plannedPublishDate = optStr(patch.plannedPublishDate, 20);
    if ('actualPublishDate' in patch) updatePayload.actualPublishDate = optStr(patch.actualPublishDate, 20);
    if ('videoUrl' in patch) updatePayload.videoUrl = optStr(patch.videoUrl, 1000);
    if ('editedVideoUrl' in patch) updatePayload.editedVideoUrl = optStr(patch.editedVideoUrl, 1000);
    if ('publishedLinks' in patch) updatePayload.publishedLinks = strArr(patch.publishedLinks, 20);
    if ('sourceId' in patch) updatePayload.sourceId = optStr(patch.sourceId, 128);
    if ('parentContentId' in patch) updatePayload.parentContentId = optStr(patch.parentContentId, 128);
    if ('isPinned' in patch) updatePayload.isPinned = Boolean(patch.isPinned);
    if ('isArchived' in patch) updatePayload.isArchived = Boolean(patch.isArchived);
    if ('isDeleted' in patch) {
      updatePayload.isDeleted = Boolean(patch.isDeleted);
      updatePayload.deletedAt = patch.isDeleted ? serverTimestamp() : null;
    }
    if ('aiAnalyzed' in patch) {
      updatePayload.aiAnalyzed = Boolean(patch.aiAnalyzed);
      if (patch.aiAnalyzed) updatePayload.aiAnalyzedAt = serverTimestamp();
    }
    if ('aiAnalysisStatus' in patch) updatePayload.aiAnalysisStatus = sanitizeAnalysisStatus(patch.aiAnalysisStatus);

    try {
      await updateDoc(doc(db, 'org_content_items', itemId), updatePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  async deleteItemPermanently(itemId: string): Promise<void> {
    const user = auth.currentUser;
    if (!user) throw Error('Vui lòng đăng nhập Google để xóa.');
    const path = `org_content_items/${itemId}`;
    try {
      await deleteDoc(doc(db, 'org_content_items', itemId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  async listVersions(itemId: string): Promise<ContentVersionRecord[]> {
    const user = auth.currentUser;
    if (!user) return [];
    const path = `org_content_items/${itemId}/versions`;
    try {
      const q = query(collection(db, 'org_content_items', itemId, 'versions'), where('ownerId', '==', user.uid));
      const snap = await getDocs(q);
      const list: ContentVersionRecord[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        list.push({
          id: docSnap.id,
          ownerId: str(d.ownerId, 128),
          itemId: str(d.itemId, 128),
          label: str(d.label, 120),
          title: str(d.title, 240),
          content: str(d.content, 100000),
          voiceOver: str(d.voiceOver, 60000),
          caption: str(d.caption, 10000),
          scenes: sanitizeScenes(d.scenes),
          createdBy: optStr(d.createdBy, 160),
          createdAtMs: toMillis(d.createdAt),
        });
      });
      return list.sort((a, b) => b.createdAtMs - a.createdAtMs);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  async saveVersion(item: ContentItemRecord, label: string): Promise<string> {
    const user = auth.currentUser;
    if (!user) throw Error('Vui lòng đăng nhập Google để lưu phiên bản.');
    const versionId = generateContentId('ver');
    const path = `org_content_items/${item.id}/versions/${versionId}`;
    try {
      await setDoc(doc(db, 'org_content_items', item.id, 'versions', versionId), {
        id: versionId,
        ownerId: user.uid,
        itemId: item.id,
        label: str(label || 'Phiên bản lưu thủ công', 120),
        title: str(item.title, 240),
        content: str(item.content, 100000),
        voiceOver: str(item.voiceOver, 60000),
        caption: str(item.caption, 10000),
        scenes: sanitizeScenes(item.scenes),
        createdBy: actorIdentity(user),
        createdAt: serverTimestamp(),
      });
      return versionId;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }

  async createSource(input: { id?: string; title: string; rawText: string; itemCount: number; linkedItemIds: string[] }): Promise<string> {
    const user = auth.currentUser;
    if (!user) throw Error('Vui lòng đăng nhập Google để lưu tài liệu nguồn.');
    const id = input.id && /^[a-zA-Z0-9_\-]+$/.test(input.id) ? input.id : generateContentId('src');
    const path = `org_content_sources/${id}`;
    try {
      await setDoc(doc(db, 'org_content_sources', id), {
        id,
        ownerId: user.uid,
        title: str(input.title || 'Tài liệu nguồn tổng hợp', 240),
        rawText: str(input.rawText, 250000),
        itemCount: Math.max(1, Math.min(100, Math.round(input.itemCount))),
        linkedItemIds: strArr(input.linkedItemIds, 100),
        createdBy: actorIdentity(user),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        schemaVersion: 1,
      });
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }

  async createSeries(input: { name: string; description?: string }): Promise<ContentSeriesRecord> {
    const user = auth.currentUser;
    if (!user) throw Error('Vui lòng đăng nhập Google để tạo Series.');
    const id = generateContentId('ser');
    const path = `org_content_series/${id}`;
    const actor = actorIdentity(user);
    const cleanName = str(input.name, 160).trim();
    if (!cleanName) throw Error('Tên Series không được để trống.');
    try {
      await setDoc(doc(db, 'org_content_series', id), {
        id,
        ownerId: user.uid,
        name: cleanName,
        description: str(input.description || '', 1000),
        isArchived: false,
        createdBy: actor,
        updatedBy: actor,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        schemaVersion: 1,
      });
      return {
        id,
        ownerId: user.uid,
        name: cleanName,
        description: str(input.description || '', 1000),
        isArchived: false,
        createdBy: actor,
        updatedBy: actor,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
        schemaVersion: 1,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }

  async updateSeries(
    seriesId: string,
    patch: { name?: string; description?: string; isArchived?: boolean },
    linkedItemIds: string[] = []
  ): Promise<void> {
    const user = auth.currentUser;
    if (!user) throw Error('Vui lòng đăng nhập Google để cập nhật Series.');
    const path = `org_content_series/${seriesId}`;
    const actor = actorIdentity(user);
    const updatePayload: Record<string, unknown> = {
      updatedBy: actor,
      updatedAt: serverTimestamp(),
    };
    if (patch.name !== undefined) {
      const cleanName = str(patch.name, 160).trim();
      if (!cleanName) throw Error('Tên Series không được để trống.');
      updatePayload.name = cleanName;
    }
    if (patch.description !== undefined) updatePayload.description = str(patch.description, 1000);
    if (patch.isArchived !== undefined) updatePayload.isArchived = Boolean(patch.isArchived);

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'org_content_series', seriesId), updatePayload);
      if (patch.name !== undefined && linkedItemIds.length > 0) {
        const cleanName = str(patch.name, 160).trim();
        for (const itemId of linkedItemIds.slice(0, 400)) {
          batch.update(doc(db, 'org_content_items', itemId), {
            seriesId,
            seriesName: cleanName,
            updatedBy: actor,
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  async saveSettings(settings: {
    customTypes: string[];
    customCategories: string[];
    customBrands: string[];
    customChannels: string[];
    exists: boolean;
  }): Promise<void> {
    const user = auth.currentUser;
    if (!user) throw Error('Vui lòng đăng nhập Google để lưu cấu hình.');
    const path = `org_content_settings/${user.uid}`;
    const ref = doc(db, 'org_content_settings', user.uid);
    const payload = {
      customTypes: strArr(settings.customTypes, 30),
      customCategories: strArr(settings.customCategories, 50),
      customBrands: strArr(settings.customBrands, 20),
      customChannels: strArr(settings.customChannels, 20),
      updatedBy: actorIdentity(user),
      updatedAt: serverTimestamp(),
    };
    try {
      if (settings.exists) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, {
          id: user.uid,
          ownerId: user.uid,
          ...payload,
          createdAt: serverTimestamp(),
          schemaVersion: 1,
        });
      }
    } catch (err) {
      handleFirestoreError(err, settings.exists ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  }
}
