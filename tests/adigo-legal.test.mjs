import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  applyItemUpdateToState,
  applyPolicyUpdateToState,
  computeAdigoMetrics,
  createInitialAdigoState,
  getAssignedDeadlineItems,
  getPolicyDependencyWarning,
  isItemOverdue,
  mergeAdigoItems,
  mergeAdigoPolicies,
  sanitizeUrlValue,
} from '../source/modules/adigo-legal/logic.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const baseline = JSON.parse(
  await fs.readFile(path.join(rootDir, 'source/data/adigo-legal-checklist.json'), 'utf8')
);
const documents = JSON.parse(
  await fs.readFile(path.join(rootDir, 'source/data/documents.json'), 'utf8')
);
const categories = JSON.parse(
  await fs.readFile(path.join(rootDir, 'source/data/document-categories.json'), 'utf8')
);

test('ADIGO baseline has 83 items (48 A + 35 B), 11 groups, 9 policy docs, and zero fake progress', () => {
  assert.equal(baseline.meta.documentCode, 'ADIGO-LEGAL-001');
  assert.equal(baseline.meta.version, 'V1.0');
  assert.equal(baseline.meta.initialStatus, 'Đang chuẩn bị');
  assert.equal(baseline.groups.length, 11);
  assert.equal(baseline.policyDocuments.length, 9);
  assert.equal(baseline.items.length, 83);

  const itemsA = baseline.items.filter((x) => x.section === 'A');
  const itemsB = baseline.items.filter((x) => x.section === 'B');
  assert.equal(itemsA.length, 48);
  assert.equal(itemsB.length, 35);

  const counts = {};
  for (const it of baseline.items) {
    counts[it.groupCode] = (counts[it.groupCode] || 0) + 1;
    assert.equal(it.applicability, 'Chờ xác minh');
    if (['B01', 'B04', 'B05'].includes(it.groupCode)) {
      assert.equal(it.sensitive, true);
    }
  }
  assert.deepEqual(counts, {
    A01: 7,
    A02: 5,
    A03: 8,
    A04: 12,
    A05: 8,
    A06: 8,
    B01: 5,
    B02: 9,
    B03: 9,
    B04: 10,
    B05: 2,
  });

  // Catalog integration checks
  assert(categories.some((c) => c.id === 'ho-so-phap-ly-tuan-thu'));
  const mainDoc = documents.find((d) => d.id === 'DOC-ADIGO-LEGAL-001');
  assert(mainDoc);
  assert.equal(mainDoc.categoryId, 'ho-so-phap-ly-tuan-thu');
  assert.equal(mainDoc.departmentId, 'san-pham-cong-nghe');
  assert.equal(mainDoc.status, 'Đang chuẩn bị');
  assert.equal(mainDoc.aiEnabled, false);

  const policyDocs = documents.filter((d) => d.readerKind === 'adigo-policy-doc');
  assert.equal(policyDocs.length, 9);
  for (const pd of policyDocs) {
    assert.equal(pd.status, 'Chưa soạn thảo');
    assert.equal(pd.aiEnabled, false);
  }
});

test('Initial metrics start at 0% and Không áp dụng requires reason and shrinks denominator', () => {
  const state = createInitialAdigoState(baseline);
  const initialMerged = mergeAdigoItems(baseline, state.items);
  const m0 = computeAdigoMetrics(initialMerged, baseline.groups, '2026-12-07');

  assert.equal(m0.overall.total, 83);
  assert.equal(m0.overall.notStarted, 83);
  assert.equal(m0.overall.completed, 0);
  assert.equal(m0.overall.applicable, 83);
  assert.equal(m0.overall.progressPct, 0);
  assert.equal(m0.sectionA.progressPct, 0);
  assert.equal(m0.sectionB.progressPct, 0);

  // Reject Không áp dụng without reason
  const invalidNa = applyItemUpdateToState(state, baseline, 'A04.12', {
    status: 'Không áp dụng',
    naReason: ' ',
  });
  assert.equal(invalidNa.ok, false);

  // Accept Không áp dụng with valid reason
  const validNa = applyItemUpdateToState(state, baseline, 'A04.12', {
    status: 'Không áp dụng',
    naReason: 'Website không bán sản phẩm kinh doanh có điều kiện.',
  });
  assert.equal(validNa.ok, true);

  // Complete 2 items in A and 1 item in B
  assert.equal(applyItemUpdateToState(state, baseline, 'A01.01', { status: 'Đã hoàn thành' }).ok, true);
  assert.equal(applyItemUpdateToState(state, baseline, 'A01.02', { status: 'Đã hoàn thành' }).ok, true);
  assert.equal(applyItemUpdateToState(state, baseline, 'B01.01', { status: 'Đã hoàn thành' }).ok, true);

  const m1 = computeAdigoMetrics(mergeAdigoItems(baseline, state.items), baseline.groups, '2026-12-07');
  assert.equal(m1.overall.notApplicable, 1);
  assert.equal(m1.overall.applicable, 82);
  assert.equal(m1.overall.completed, 3);
  assert.equal(m1.overall.progressPct, Math.round((3 / 82) * 1000) / 10);
  assert.equal(m1.sectionA.applicable, 47);
  assert.equal(m1.sectionA.completed, 2);
  assert.equal(m1.sectionA.progressPct, Math.round((2 / 47) * 1000) / 10);
  assert.equal(m1.sectionB.applicable, 35);
  assert.equal(m1.sectionB.completed, 1);
  assert.equal(m1.sectionB.progressPct, Math.round((1 / 35) * 1000) / 10);
});

test('Overdue calculation and single-source Projects/Deadlines sync work accurately', () => {
  const state = createInitialAdigoState(baseline);
  applyItemUpdateToState(state, baseline, 'A01.03', {
    assignee: 'Nguyễn Văn A',
    deadlineIso: '2026-12-01',
    status: 'Đang thực hiện',
  });
  applyItemUpdateToState(state, baseline, 'B02.01', {
    assignee: 'Trần Thị B',
    deadlineIso: '2026-12-20',
    status: 'Chưa thực hiện',
  });

  const merged = mergeAdigoItems(baseline, state.items);
  assert.equal(isItemOverdue(merged.find((x) => x.code === 'A01.03'), '2026-12-07'), true);
  assert.equal(isItemOverdue(merged.find((x) => x.code === 'B02.01'), '2026-12-07'), false);

  const tasks = getAssignedDeadlineItems(merged, '2026-12-07');
  assert.equal(tasks.length, 2);
  assert.equal(tasks[0].code, 'A01.03');
  assert.equal(tasks[0].isOverdue, true);
  assert.equal(tasks[1].code, 'B02.01');
  assert.equal(tasks[1].isOverdue, false);

  // Completing A01.03 clears overdue
  applyItemUpdateToState(state, baseline, 'A01.03', { status: 'Đã hoàn thành' });
  const m2 = computeAdigoMetrics(mergeAdigoItems(baseline, state.items), baseline.groups, '2026-12-07');
  assert.equal(m2.overall.overdue, 0);
});

test('Section 12 Dependency Matrix never auto-completes website items and flags version changes', () => {
  const state = createInitialAdigoState(baseline);

  // Unapproved policy warns website item
  let policiesMap = Object.fromEntries(mergeAdigoPolicies(baseline, state.policies).map((p) => [p.code, p]));
  let a0301 = mergeAdigoItems(baseline, state.items).find((x) => x.code === 'A03.01');
  let warn = getPolicyDependencyWarning(a0301, policiesMap);
  assert.equal(warn.isUnapproved, true);
  assert.equal(warn.needsReview, false);

  // Approving ADIGO-POL-01 does NOT auto-complete A03.01
  const polApprove = applyPolicyUpdateToState(state, baseline, 'ADIGO-POL-01', {
    status: 'Đã duyệt',
    version: 'V1.0',
    approvedBy: 'Ban Giám đốc',
  });
  assert.equal(polApprove.ok, true);
  a0301 = mergeAdigoItems(baseline, state.items).find((x) => x.code === 'A03.01');
  assert.equal(a0301.status, 'Chưa thực hiện');

  // Complete A03.01, then change ADIGO-POL-01 version -> A03.01 flagged needsPolicyReview
  applyItemUpdateToState(state, baseline, 'A03.01', { status: 'Đã hoàn thành' });
  const polRevise = applyPolicyUpdateToState(state, baseline, 'ADIGO-POL-01', {
    status: 'Đã duyệt',
    version: 'V1.1',
  });
  assert.equal(polRevise.flaggedItems.length, 1);
  assert.equal(polRevise.flaggedItems[0].itemCode, 'A03.01');

  policiesMap = Object.fromEntries(mergeAdigoPolicies(baseline, state.policies).map((p) => [p.code, p]));
  a0301 = mergeAdigoItems(baseline, state.items).find((x) => x.code === 'A03.01');
  assert.equal(a0301.status, 'Đã hoàn thành');
  assert.equal(a0301.needsPolicyReview, true);
  assert.equal(getPolicyDependencyWarning(a0301, policiesMap).needsReview, true);
});

test('URL evidence sanitizer rejects unsafe javascript/data schemes', () => {
  assert.equal(sanitizeUrlValue('url', 'https://adigo.com.vn/chinh-sach'), 'https://adigo.com.vn/chinh-sach');
  assert.equal(sanitizeUrlValue('url', 'javascript:alert(1)'), '');
  assert.equal(sanitizeUrlValue('url', 'data:text/html,<script>'), '');
});
