import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase-tracker';

export interface AdigoEvidenceRecord {
  id: string;
  kind: 'url' | 'internal_doc' | 'file_ref' | 'screenshot' | 'note';
  label: string;
  value: string;
  addedAt: string;
  addedBy: string;
}

export interface AdigoLegalItemState {
  itemCode: string;
  status: string;
  applicability: string;
  assignee: string;
  reviewer: string;
  priority: string;
  deadlineIso: string;
  completionDate: string;
  naReason: string;
  notes: string;
  needsPolicyReview: boolean;
  policyVersionReviewed: string;
  evidences: AdigoEvidenceRecord[];
  updatedBy: string | null;
  updatedAtMs: number;
}

export interface AdigoLegalPolicyState {
  policyCode: string;
  status: string;
  version: string;
  summary: string;
  content: string;
  approvedBy: string;
  approvedAt: string;
  updatedBy: string | null;
  updatedAtMs: number;
}

export interface AdigoLegalHistoryRecord {
  id: string;
  targetType: 'item' | 'policy';
  targetCode: string;
  action: string;
  summary: string;
  actor: string;
  createdAtMs: number;
}

const VALID_ITEM_STATUSES = [
  'Chưa thực hiện',
  'Đang thực hiện',
  'Chờ kiểm tra',
  'Đã hoàn thành',
  'Đang vướng mắc',
  'Không áp dụng',
] as const;

const VALID_APPLICABILITY = [
  'Chờ xác minh',
  'Bắt buộc',
  'Khuyến nghị',
  'Tùy điều kiện',
  'Không áp dụng',
] as const;

const VALID_PRIORITIES = ['Chưa xác định', 'Cao', 'Trung bình', 'Thấp'] as const;

const VALID_POLICY_STATUSES = [
  'Chưa soạn thảo',
  'Đang soạn thảo',
  'Chờ rà soát',
  'Đã duyệt',
  'Cần cập nhật',
] as const;

const ITEM_CODE_RE = /^[AB]0[1-6]\.[0-9]{2}$/;
const POLICY_CODE_RE = /^ADIGO-POL-0[1-9]$/;

function str(v: unknown, max: number): string {
  return String(v ?? '').slice(0, max);
}

function actorIdentity(user: User): string {
  return String(user.email || user.displayName || user.uid).slice(0, 160);
}

function toMillis(ts: unknown, fallback = Date.now()): number {
  if (ts && typeof (ts as { toMillis?: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

function sanitizeEvidences(list: unknown): AdigoEvidenceRecord[] {
  if (!Array.isArray(list)) return [];
  const validKinds = new Set(['url', 'internal_doc', 'file_ref', 'screenshot', 'note']);
  return list.slice(0, 20).map((raw, i) => {
    const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const kind = validKinds.has(String(obj.kind)) ? (String(obj.kind) as AdigoEvidenceRecord['kind']) : 'note';
    let value = str(obj.value || '', 1000).trim();
    if (kind === 'url' && value && !/^https?:\/\//i.test(value)) {
      value = '';
    }
    return {
      id: str(obj.id || `ev-${i + 1}`, 60) || `ev-${i + 1}`,
      kind,
      label: str(obj.label || 'Minh chứng', 160),
      value,
      addedAt: str(obj.addedAt || '', 32),
      addedBy: str(obj.addedBy || '', 160),
    };
  });
}

function itemDocId(uid: string, itemCode: string): string {
  return `${uid}_${itemCode.replace(/\./g, '_')}`.slice(0, 128);
}

function policyDocId(uid: string, policyCode: string): string {
  return `${uid}_${policyCode}`.slice(0, 128);
}

export interface AdigoLegalSubscriptionCallbacks {
  onItems: (items: Record<string, AdigoLegalItemState>) => void;
  onPolicies: (policies: Record<string, AdigoLegalPolicyState>) => void;
  onHistory: (logs: AdigoLegalHistoryRecord[]) => void;
  onError?: (msg: string) => void;
}

export class AdigoLegalFirestoreService {
  private unsubItems: Unsubscribe | null = null;
  private unsubPolicies: Unsubscribe | null = null;
  private unsubHistory: Unsubscribe | null = null;
  private knownItemDocIds = new Set<string>();
  private knownPolicyDocIds = new Set<string>();

  unsubscribeAll(): void {
    this.unsubItems?.();
    this.unsubItems = null;
    this.unsubPolicies?.();
    this.unsubPolicies = null;
    this.unsubHistory?.();
    this.unsubHistory = null;
    this.knownItemDocIds.clear();
    this.knownPolicyDocIds.clear();
  }

  subscribeAll(callbacks: AdigoLegalSubscriptionCallbacks): void {
    this.unsubscribeAll();
    const user = auth.currentUser;
    if (!user || !user.emailVerified) return;

    const itemsQuery = query(
      collection(db, 'adigo_legal_items'),
      where('ownerId', '==', user.uid),
      limit(150)
    );
    this.unsubItems = onSnapshot(
      itemsQuery,
      (snap) => {
        const out: Record<string, AdigoLegalItemState> = {};
        const nextKnown = new Set<string>();
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          const code = str(d.itemCode, 16);
          if (!ITEM_CODE_RE.test(code)) return;
          nextKnown.add(docSnap.id);
          out[code] = {
            itemCode: code,
            status: (VALID_ITEM_STATUSES as readonly string[]).includes(String(d.status))
              ? String(d.status)
              : 'Chưa thực hiện',
            applicability: (VALID_APPLICABILITY as readonly string[]).includes(String(d.applicability))
              ? String(d.applicability)
              : 'Chờ xác minh',
            assignee: str(d.assignee, 120),
            reviewer: str(d.reviewer, 120),
            priority: (VALID_PRIORITIES as readonly string[]).includes(String(d.priority))
              ? String(d.priority)
              : 'Chưa xác định',
            deadlineIso: str(d.deadlineIso, 20),
            completionDate: str(d.completionDate, 20),
            naReason: str(d.naReason, 500),
            notes: str(d.notes, 2000),
            needsPolicyReview: Boolean(d.needsPolicyReview),
            policyVersionReviewed: str(d.policyVersionReviewed, 40),
            evidences: sanitizeEvidences(d.evidences),
            updatedBy: d.updatedBy ? str(d.updatedBy, 160) : null,
            updatedAtMs: toMillis(d.updatedAt),
          };
        });
        this.knownItemDocIds = nextKnown;
        callbacks.onItems(out);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'adigo_legal_items');
        } catch (wrapped) {
          callbacks.onError?.(wrapped instanceof Error ? wrapped.message : String(wrapped));
        }
      }
    );

    const policiesQuery = query(
      collection(db, 'adigo_legal_policies'),
      where('ownerId', '==', user.uid),
      limit(30)
    );
    this.unsubPolicies = onSnapshot(
      policiesQuery,
      (snap) => {
        const out: Record<string, AdigoLegalPolicyState> = {};
        const nextKnown = new Set<string>();
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          const code = str(d.policyCode, 20);
          if (!POLICY_CODE_RE.test(code)) return;
          nextKnown.add(docSnap.id);
          out[code] = {
            policyCode: code,
            status: (VALID_POLICY_STATUSES as readonly string[]).includes(String(d.status))
              ? String(d.status)
              : 'Chưa soạn thảo',
            version: str(d.version || 'Chưa soạn thảo', 40),
            summary: str(d.summary, 1000),
            content: str(d.content, 50000),
            approvedBy: str(d.approvedBy, 160),
            approvedAt: str(d.approvedAt, 30),
            updatedBy: d.updatedBy ? str(d.updatedBy, 160) : null,
            updatedAtMs: toMillis(d.updatedAt),
          };
        });
        this.knownPolicyDocIds = nextKnown;
        callbacks.onPolicies(out);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'adigo_legal_policies');
        } catch (wrapped) {
          callbacks.onError?.(wrapped instanceof Error ? wrapped.message : String(wrapped));
        }
      }
    );

    const historyQuery = query(
      collection(db, 'adigo_legal_history'),
      where('ownerId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(200)
    );
    this.unsubHistory = onSnapshot(
      historyQuery,
      (snap) => {
        const logs: AdigoLegalHistoryRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          logs.push({
            id: docSnap.id,
            targetType: d.targetType === 'policy' ? 'policy' : 'item',
            targetCode: str(d.targetCode, 30),
            action: str(d.action, 80),
            summary: str(d.summary, 600),
            actor: str(d.actor, 160),
            createdAtMs: toMillis(d.createdAt),
          });
        });
        callbacks.onHistory(logs);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'adigo_legal_history');
        } catch (wrapped) {
          callbacks.onError?.(wrapped instanceof Error ? wrapped.message : String(wrapped));
        }
      }
    );
  }

  async saveItem(item: Partial<AdigoLegalItemState> & { itemCode: string }): Promise<boolean> {
    const user = auth.currentUser;
    if (!user || !user.emailVerified || !ITEM_CODE_RE.test(item.itemCode)) return false;

    const id = itemDocId(user.uid, item.itemCode);
    const path = `adigo_legal_items/${id}`;
    const ref = doc(db, 'adigo_legal_items', id);
    const status = (VALID_ITEM_STATUSES as readonly string[]).includes(String(item.status))
      ? String(item.status)
      : 'Chưa thực hiện';
    const applicability = (VALID_APPLICABILITY as readonly string[]).includes(String(item.applicability))
      ? String(item.applicability)
      : 'Chờ xác minh';
    const naReason = str(item.naReason, 500);
    if (status === 'Không áp dụng' && naReason.trim().length < 3) {
      return false;
    }

    const mutableFields = {
      status,
      applicability,
      assignee: str(item.assignee, 120),
      reviewer: str(item.reviewer, 120),
      priority: (VALID_PRIORITIES as readonly string[]).includes(String(item.priority))
        ? String(item.priority)
        : 'Chưa xác định',
      deadlineIso: str(item.deadlineIso, 20),
      completionDate: str(item.completionDate, 20),
      naReason,
      notes: str(item.notes, 2000),
      needsPolicyReview: Boolean(item.needsPolicyReview),
      policyVersionReviewed: str(item.policyVersionReviewed, 40),
      evidences: sanitizeEvidences(item.evidences),
      updatedBy: actorIdentity(user),
      updatedAt: serverTimestamp(),
    };

    try {
      let exists = this.knownItemDocIds.has(id);
      if (!exists) {
        const snap = await getDoc(ref);
        exists = snap.exists();
      }
      if (!exists) {
        await setDoc(ref, {
          id,
          ownerId: user.uid,
          itemCode: item.itemCode,
          ...mutableFields,
          createdAt: serverTimestamp(),
          schemaVersion: 1,
        });
        this.knownItemDocIds.add(id);
      } else {
        await updateDoc(ref, mutableFields);
      }
      return true;
    } catch (error) {
      handleFirestoreError(error, this.knownItemDocIds.has(id) ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  }

  async savePolicy(policy: Partial<AdigoLegalPolicyState> & { policyCode: string }): Promise<boolean> {
    const user = auth.currentUser;
    if (!user || !user.emailVerified || !POLICY_CODE_RE.test(policy.policyCode)) return false;

    const id = policyDocId(user.uid, policy.policyCode);
    const path = `adigo_legal_policies/${id}`;
    const ref = doc(db, 'adigo_legal_policies', id);

    const mutableFields = {
      status: (VALID_POLICY_STATUSES as readonly string[]).includes(String(policy.status))
        ? String(policy.status)
        : 'Chưa soạn thảo',
      version: str(policy.version || 'Chưa soạn thảo', 40),
      summary: str(policy.summary, 1000),
      content: str(policy.content, 50000),
      approvedBy: str(policy.approvedBy, 160),
      approvedAt: str(policy.approvedAt, 30),
      updatedBy: actorIdentity(user),
      updatedAt: serverTimestamp(),
    };

    try {
      let exists = this.knownPolicyDocIds.has(id);
      if (!exists) {
        const snap = await getDoc(ref);
        exists = snap.exists();
      }
      if (!exists) {
        await setDoc(ref, {
          id,
          ownerId: user.uid,
          policyCode: policy.policyCode,
          ...mutableFields,
          createdAt: serverTimestamp(),
          schemaVersion: 1,
        });
        this.knownPolicyDocIds.add(id);
      } else {
        await updateDoc(ref, mutableFields);
      }
      return true;
    } catch (error) {
      handleFirestoreError(error, this.knownPolicyDocIds.has(id) ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  }

  async addHistoryLog(entry: {
    targetType: 'item' | 'policy';
    targetCode: string;
    action: string;
    summary: string;
  }): Promise<boolean> {
    const user = auth.currentUser;
    if (!user || !user.emailVerified) return false;
    const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 10);
    const id = `alog-${Date.now().toString(36)}-${rand}`;
    const path = `adigo_legal_history/${id}`;
    try {
      await setDoc(doc(db, 'adigo_legal_history', id), {
        id,
        ownerId: user.uid,
        targetType: entry.targetType === 'policy' ? 'policy' : 'item',
        targetCode: str(entry.targetCode || 'ADIGO-LEGAL-001', 30),
        action: str(entry.action || 'Cập nhật', 80),
        summary: str(entry.summary || 'Cập nhật hồ sơ', 600),
        actor: actorIdentity(user),
        createdAt: serverTimestamp(),
        schemaVersion: 1,
      });
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}
