import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:3483';
const accounts = [];
async function call(path, { method = 'GET', body, cookie, origin } = {}) {
  const response = await fetch(base + path, { method, headers: {
    ...(body ? { 'Content-Type': 'application/json' } : {}),
    ...(cookie ? { Cookie: cookie } : {}), ...(origin ? { Origin: origin } : {}),
  }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const text = await response.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: response.status, data, headers: response.headers,
    cookie: response.headers.get('set-cookie')?.split(';')[0] };
}
try {
  assert.equal((await call('/api/health')).status, 200);
  assert.equal((await call('/api/journal')).status, 401);
  const a = await call('/api/users/bootstrap', { method: 'POST', body: { timezone: 'America/Argentina/Buenos_Aires' } });
  assert.equal(a.status, 200); assert.ok(a.cookie); accounts.push(a.cookie);
  assert.equal(a.data.recovery_key_hash, undefined);
  const b = await call('/api/users/bootstrap', { method: 'POST', body: { timezone: 'UTC', userId: a.data.id, legacyUserId: a.data.id } });
  assert.equal(b.status, 200); assert.notEqual(a.data.id, b.data.id); accounts.push(b.cookie);
  const id = randomUUID(); const note = `Private smoke note ${randomUUID()}`;
  const saved = await call('/api/journal', { method: 'POST', cookie: a.cookie, body: { id, mood: 'calm', note } });
  assert.equal(saved.status, 201); assert.equal(saved.data.entry.note, note); assert.equal(saved.data.entry.share_token, null);
  const retry = await call('/api/journal', { method: 'POST', cookie: a.cookie, body: { id, mood: 'happy', note: 'Retry' } });
  assert.equal(retry.status, 200); assert.equal(retry.data.entry.note, note);
  const history = await call('/api/journal', { cookie: a.cookie });
  assert.equal(history.data.entries.length, 1); assert.equal(history.data.entries[0].note, note);
  assert.equal(Number(history.data.weekly[0].count), 1);
  assert.match(history.headers.get('cache-control'), /no-store/);
  const other = await call('/api/journal', { cookie: b.cookie }); assert.equal(other.data.entries.length, 0);
  assert.equal((await call('/api/journal', { method: 'PATCH', cookie: b.cookie, body: { id, shared: true } })).status, 404);
  assert.equal((await call(`/api/journal?id=${id}`, { method: 'DELETE', cookie: b.cookie, body: {} })).status, 404);
  assert.equal((await call('/api/journal', { method: 'POST', cookie: a.cookie, origin: 'https://attacker.example', body: { id: randomUUID(), mood: 'calm', note } })).status, 403);
  const shared = await call('/api/journal', { method: 'PATCH', cookie: a.cookie, body: { id, shared: true } });
  assert.equal(shared.status, 200); const token = shared.data.entry.share_token; assert.match(token, /^[a-f0-9]{48}$/);
  const publicPage = await call(`/s/${token}`); assert.equal(publicPage.status, 200); assert.ok(!publicPage.data.includes(note));
  assert.ok(!publicPage.data.includes(a.data.id));
  assert.equal((await call('/api/journal', { method: 'PATCH', cookie: a.cookie, body: { id, shared: false } })).status, 200);
  assert.equal((await call(`/s/${token}`)).status, 404);
  const recovery = await call('/api/account/recovery-key', { method: 'POST', cookie: a.cookie, body: {} });
  assert.equal(recovery.status, 200);
  assert.equal((await call('/api/account/restore', { method: 'POST', body: { key: 'a'.repeat(64) } })).status, 400);
  const restored = await call('/api/account/restore', { method: 'POST', body: { key: recovery.data.key } });
  assert.equal(restored.status, 200);
  assert.equal((await call('/api/journal', { cookie: restored.cookie })).data.entries[0].note, note);
  await call('/api/account/recovery-key', { method: 'POST', cookie: a.cookie, body: {} });
  assert.equal((await call('/api/account/restore', { method: 'POST', body: { key: recovery.data.key } })).status, 400);
  assert.equal((await call('/api/friends/feed', { cookie: b.cookie })).status, 410);
  assert.equal((await call(`/api/journal?id=${id}`, { method: 'DELETE', cookie: a.cookie, body: {} })).status, 200);
  assert.equal((await call('/api/journal', { cookie: a.cookie })).data.entries.length, 0);
  console.log('PASS: persistence, retries, isolation, private notes, sharing/revocation, recovery/rotation, deletion and CSRF.');
} finally {
  for (const cookie of accounts) {
    const deleted = await call('/api/account', { method: 'DELETE', cookie, body: { confirmation: 'BORRAR' } });
    assert.equal(deleted.status, 200, 'Smoke account cleanup failed');
  }
}
