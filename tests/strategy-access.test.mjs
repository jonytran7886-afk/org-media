import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { createStrategyAccessRouter } from '../server/strategy/strategy-routes.js';

async function startServer(router) {
  const app = express();
  app.use('/api/strategy-access', router);
  const srv = await new Promise((res) => {
    const s = app.listen(0, '127.0.0.1', () => res(s));
  });
  return {
    base: `http://127.0.0.1:${srv.address().port}/api/strategy-access`,
    close: () => new Promise((r) => srv.close(r)),
  };
}

test('Strategy PIN setup, salted scrypt persistence, verify, ping, lock, and 5-attempt lockout', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ovn-str-'));
  const pinStorePath = path.join(tmpDir, 'strategy-pin.json');
  const testPin = '246810';

  const router = createStrategyAccessRouter({
    pinStorePath,
    envPinGetter: () => '',
  });
  const s = await startServer(router);
  try {
    // 1. Before setup
    const st0 = await (await fetch(`${s.base}/status`)).json();
    assert.equal(st0.pinConfigured, false);
    assert.equal(st0.pinMode, 'setup');
    assert.equal(st0.unlocked, false);

    // 2. Reject invalid setup PIN
    const rBadSetup = await fetch(`${s.base}/pin/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '12ab' }),
    });
    assert.equal(rBadSetup.status, 400);

    // 3. One-time setup persists salted scrypt hash (no plaintext) and unlocks
    const rSetup = await fetch(`${s.base}/pin/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: testPin }),
    });
    assert.equal(rSetup.status, 200);
    const dSetup = await rSetup.json();
    assert.equal(dSetup.unlocked, true);
    assert.match(dSetup.unlockToken, /^[a-f0-9]{64}$/);

    const savedFile = await fs.readFile(pinStorePath, 'utf8');
    assert.equal(savedFile.includes(testPin), false);

    // 4. Subsequent setup rejected (403)
    const rSetupAgain = await fetch(`${s.base}/pin/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '999999' }),
    });
    assert.equal(rSetupAgain.status, 403);

    // 5. Status & ping with Bearer token
    const stUnlocked = await (
      await fetch(`${s.base}/status`, {
        headers: { Authorization: `Bearer ${dSetup.unlockToken}` },
      })
    ).json();
    assert.equal(stUnlocked.pinConfigured, true);
    assert.equal(stUnlocked.pinMode, 'verify');
    assert.equal(stUnlocked.unlocked, true);

    const rPing = await fetch(`${s.base}/ping`, {
      method: 'POST',
      headers: { 'X-Strategy-Token': dSetup.unlockToken },
    });
    assert.equal(rPing.status, 200);

    // 6. Lock invalidates token
    const rLock = await fetch(`${s.base}/lock`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${dSetup.unlockToken}` },
    });
    assert.equal(rLock.status, 200);

    const rPingAfterLock = await fetch(`${s.base}/ping`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${dSetup.unlockToken}` },
    });
    assert.equal(rPingAfterLock.status, 403);

    // 7. Re-verify with valid PIN unlocks new token
    const rVerifyOk = await fetch(`${s.base}/pin/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: testPin }),
    });
    assert.equal(rVerifyOk.status, 200);
    const dVerifyOk = await rVerifyOk.json();
    assert.equal(dVerifyOk.unlocked, true);
    assert.notEqual(dVerifyOk.unlockToken, dSetup.unlockToken);

    // 8. 5 consecutive wrong PINs trigger 60s lockout (429)
    for (let i = 1; i <= 4; i++) {
      const rWrong = await fetch(`${s.base}/pin/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: '000000' }),
      });
      assert.equal(rWrong.status, 401);
    }
    const rFifth = await fetch(`${s.base}/pin/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '000000' }),
    });
    assert.equal(rFifth.status, 429);
    const dFifth = await rFifth.json();
    assert.equal(dFifth.lockRemainingSec, 60);
  } finally {
    await s.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('Strategy PIN supports env override and rejects cross-origin mutations', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ovn-str-env-'));
  const pinStorePath = path.join(tmpDir, 'strategy-pin.json');
  const envPin = '357913';

  const router = createStrategyAccessRouter({
    pinStorePath,
    envPinGetter: () => envPin,
  });
  const s = await startServer(router);
  try {
    const st = await (await fetch(`${s.base}/status`)).json();
    assert.equal(st.pinConfigured, true);
    assert.equal(st.pinMode, 'verify');

    const rCrossOrigin = await fetch(`${s.base}/pin/verify`, {
      method: 'POST',
      headers: {
        Origin: 'https://evil.example',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ pin: envPin }),
    });
    assert.equal(rCrossOrigin.status, 403);

    const rOk = await fetch(`${s.base}/pin/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: envPin }),
    });
    assert.equal(rOk.status, 200);
    const dOk = await rOk.json();
    assert.equal(dOk.unlocked, true);
  } finally {
    await s.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
