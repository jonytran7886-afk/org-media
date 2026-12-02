import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { createContentWorkspaceRouter } from '../server/content/content-routes.js';
import { validateAndNormalizeAnalysis, validateAndNormalizeToolResult } from '../server/content/content-ai-service.js';

async function startServer(router) {
  const app = express();
  app.use('/api/content-workspace', router);
  const srv = await new Promise((res) => {
    const s = app.listen(0, '127.0.0.1', () => res(s));
  });
  return {
    base: `http://127.0.0.1:${srv.address().port}/api/content-workspace`,
    close: () => new Promise((r) => srv.close(r)),
  };
}

test('rejects unauthenticated and locked requests to Content Workspace APIs', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ovn-cw-'));
  const pinStorePath = path.join(tmpDir, 'pin.json');
  const router = createContentWorkspaceRouter({
    verifyToken: async (t) => (t === 'ok' ? { uid: 'u1', email_verified: true, email: 'user@organicvn.com' } : (() => { throw Error('bad'); })()),
    aiConfiguredFn: () => true,
    analyzeFn: async () => ({ analysisType: 'single', items: [{ title: 'T', content: 'C' }] }),
    config: { apiKey: '', model: 'gpt-5.4-mini', projectId: 'p', timeout: 5000, maxOutputTokens: 1000, rpm: 30, domains: [] },
    pinStorePath,
  });
  const s = await startServer(router);
  try {
    // 1. No auth -> 401
    const rUnauth = await fetch(`${s.base}/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawText: 'Hello' }),
    });
    assert.equal(rUnauth.status, 401);

    // 2. Authenticated but PIN not yet unlocked -> 403
    const rLocked = await fetch(`${s.base}/analyze`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ok', 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawText: 'Hello' }),
    });
    assert.equal(rLocked.status, 403);

    const rToolLocked = await fetch(`${s.base}/tool`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ok', 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'suggest_title', item: { title: 'Test' } }),
    });
    assert.equal(rToolLocked.status, 403);
  } finally {
    await s.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('reports consistent /status authentication and domain diagnostics', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ovn-cw-'));
  const pinStorePath = path.join(tmpDir, 'pin.json');
  const router = createContentWorkspaceRouter({
    verifyToken: async (t) => {
      if (t === 'ok-org') return { uid: 'u1', email_verified: true, email: 'jony@organicvn.com' };
      if (t === 'ok-other') return { uid: 'u2', email_verified: true, email: 'user@gmail.com' };
      if (t === 'unverified') return { uid: 'u3', email_verified: false, email: 'u@organicvn.com' };
      throw Error('bad');
    },
    aiConfiguredFn: () => true,
    config: { apiKey: '', model: 'gpt-5.4-mini', projectId: 'fleet-gravity-c5fd2', timeout: 5000, maxOutputTokens: 1000, rpm: 30, domains: ['organicvn.com'] },
    pinStorePath,
  });
  const s = await startServer(router);
  try {
    const dNoAuth = await (await fetch(`${s.base}/status`)).json();
    assert.equal(dNoAuth.authenticated, false);
    assert.equal(dNoAuth.authError, null);

    const dBad = await (await fetch(`${s.base}/status`, { headers: { Authorization: 'Bearer bad' } })).json();
    assert.equal(dBad.authenticated, false);
    assert.equal(dBad.authError, 'token_invalid');

    const dUnverified = await (await fetch(`${s.base}/status`, { headers: { Authorization: 'Bearer unverified' } })).json();
    assert.equal(dUnverified.authenticated, false);
    assert.equal(dUnverified.authError, 'email_unverified');

    const dDomain = await (await fetch(`${s.base}/status`, { headers: { Authorization: 'Bearer ok-other' } })).json();
    assert.equal(dDomain.authenticated, false);
    assert.equal(dDomain.authError, 'domain_forbidden');

    const dOk = await (await fetch(`${s.base}/status`, { headers: { Authorization: 'Bearer ok-org' } })).json();
    assert.equal(dOk.authenticated, true);
    assert.equal(dOk.authError, null);
  } finally {
    await s.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('handles PIN bootstrap setup, wrong PIN lockout (5 tries -> 60s), verify, analyze, tool, and lock', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ovn-cw-'));
  const pinStorePath = path.join(tmpDir, 'pin.json');
  const testPin = '135790';

  const router = createContentWorkspaceRouter({
    verifyToken: async (t) => (t === 'ok' ? { uid: 'u2', email_verified: true, email: 'user@organicvn.com' } : (() => { throw Error('bad'); })()),
    aiConfiguredFn: () => true,
    analyzeFn: async ({ rawText }) => ({
      analysisType: 'single',
      provider: 'gemini',
      model: 'gemini-4-hydrogen',
      items: [
        {
          title: 'Một ngày khác',
          summary: 'Hành trình từ văn phòng ra Farm.',
          contentType: 'Kịch bản video ngắn',
          category: 'Hành trình cá nhân',
          series: 'Những ngày ở Farm',
          episodeNumber: null,
          content: rawText,
          voiceOver: rawText,
          caption: '',
          hook: '',
          cta: '',
          estimatedDuration: 45,
          contentDate: null,
          plannedPublishDate: null,
          channels: [],
          brands: ['Kênh cá nhân'],
          tags: ['Công nghệ', 'Farm'],
          scenes: [],
          complianceNotes: [],
        },
      ],
    }),
    toolFn: async ({ action }) => ({
      action,
      previewTitle: 'Một ngày khác ở vùng đất mới',
      titleOptions: ['Một ngày khác', 'Chuyện rời bàn phím ra Farm'],
      explanation: 'Đã gợi ý tiêu đề.',
    }),
    config: { apiKey: '', model: 'gpt-5.4-mini', projectId: 'p', timeout: 5000, maxOutputTokens: 1000, rpm: 30, domains: [] },
    pinStorePath,
  });

  const s = await startServer(router);
  try {
    // Status before setup
    const st0 = await fetch(`${s.base}/status`, { headers: { Authorization: 'Bearer ok' } });
    const d0 = await st0.json();
    assert.equal(d0.pinConfigured, false);
    assert.equal(d0.pinMode, 'setup');
    assert.equal(d0.unlocked, false);

    // One-time setup stores salted scrypt hash (not plaintext) and unlocks session
    const rSetup = await fetch(`${s.base}/pin/setup`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ok', 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: testPin }),
    });
    assert.equal(rSetup.status, 200);
    const dSetup = await rSetup.json();
    assert.equal(dSetup.unlocked, true);
    assert.match(dSetup.unlockToken, /^[a-f0-9]{64}$/);

    const savedFile = await fs.readFile(pinStorePath, 'utf8');
    assert.equal(savedFile.includes(testPin), false);

    // Re-setup blocked once configured
    const rSetupAgain = await fetch(`${s.base}/pin/setup`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ok', 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '999999' }),
    });
    assert.equal(rSetupAgain.status, 403);

    // Analyze works with X-Content-Token
    const rAnalyze = await fetch(`${s.base}/analyze`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ok',
        'X-Content-Token': dSetup.unlockToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ rawText: 'Trước đây phần lớn thời gian của tôi là trước màn hình máy tính.' }),
    });
    assert.equal(rAnalyze.status, 200);
    const dAnalyze = await rAnalyze.json();
    assert.equal(dAnalyze.analysisType, 'single');
    assert.equal(dAnalyze.items[0].title, 'Một ngày khác');

    // Tool works with X-Content-Token
    const rTool = await fetch(`${s.base}/tool`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ok',
        'X-Content-Token': dSetup.unlockToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action: 'suggest_title', item: { title: 'Nháp' } }),
    });
    assert.equal(rTool.status, 200);
    const dTool = await rTool.json();
    assert.equal(dTool.result.titleOptions.length, 2);

    // Lock clears token session
    await fetch(`${s.base}/lock`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ok', 'X-Content-Token': dSetup.unlockToken },
    });
    const rAfterLock = await fetch(`${s.base}/analyze`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ok',
        'X-Content-Token': dSetup.unlockToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ rawText: 'test' }),
    });
    assert.equal(rAfterLock.status, 403);

    // 5 consecutive wrong attempts -> 429 lockout
    for (let i = 1; i <= 4; i++) {
      const rBad = await fetch(`${s.base}/pin/verify`, {
        method: 'POST',
        headers: { Authorization: 'Bearer ok', 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: '000000' }),
      });
      assert.equal(rBad.status, 401);
    }
    const rFifthBad = await fetch(`${s.base}/pin/verify`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ok', 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '000000' }),
    });
    assert.equal(rFifthBad.status, 429);
    const dLockout = await rFifthBad.json();
    assert.equal(dLockout.lockRemainingSec, 60);
  } finally {
    await s.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('validates AI JSON analysis for multiple scripts and tool results safely', () => {
  const multi = validateAndNormalizeAnalysis({
    analysisType: 'multiple',
    items: [
      {
        title: 'Tập 01: Một ngày khác',
        series: 'Những ngày ở Farm',
        episodeNumber: '1',
        content: 'Nội dung tập 1',
        estimatedDuration: '60',
        plannedPublishDate: 'bad-date',
        brands: ['Kênh cá nhân', 'Kênh cá nhân'],
        tags: ['Farm', 'Công nghệ'],
      },
      {
        title: 'Tập 02: Lần đầu đến vùng đất này',
        series: 'Những ngày ở Farm',
        episodeNumber: 2,
        content: 'Nội dung tập 2',
        scenes: [{ title: 'Cảnh 1', description: 'Đường vào Farm', duration: 8 }],
      },
    ],
  });

  assert.equal(multi.analysisType, 'multiple');
  assert.equal(multi.items.length, 2);
  assert.equal(multi.items[0].episodeNumber, 1);
  assert.equal(multi.items[0].plannedPublishDate, null);
  assert.deepEqual(multi.items[0].brands, ['Kênh cá nhân']);
  assert.equal(multi.items[1].scenes[0].id, 'sc-1');

  const toolOut = validateAndNormalizeToolResult(
    {
      titleOptions: ['Tiêu đề A', 'Tiêu đề B'],
      complianceNotes: ['Tránh dùng cụm từ chưa có căn cứ'],
      explanation: 'Đã kiểm tra quy chuẩn.',
    },
    'compliance_check'
  );
  assert.equal(toolOut.action, 'compliance_check');
  assert.equal(toolOut.titleOptions.length, 2);
  assert.equal(toolOut.complianceNotes.length, 1);
});
