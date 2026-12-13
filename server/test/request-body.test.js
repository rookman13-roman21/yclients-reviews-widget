'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { gzipSync } = require('node:zlib');
const { createHmac } = require('node:crypto');
const { startServer } = require('./helpers/server-harness');

test('JSON, лимит 5 МБ и подпись исходного тела остаются независимыми', async t => {
  const key = 'fixture';
  const app = await startServer({ YCLIENTS_WEBHOOK_SECRET: key });
  t.after(() => app.stop());
  const post = (body, headers = {}, url = '/test-parser') =>
    fetch(app.baseUrl + url, {
      method: 'POST', body,
      headers: { 'Content-Type': 'application/json', Origin: 'https://baristaschool.ru', ...headers },
    });
  const raw = '{ "test": "Чашка" }';
  assert.equal((await post(raw)).status, 404);
  assert.equal((await post(gzipSync(raw), { 'Content-Encoding': 'gzip' })).status, 404);
  assert.equal((await post('{')).status, 400);
  assert.equal((await post(JSON.stringify({ value: 'x'.repeat(5 * 1024 * 1024) }))).status, 413);
  const headers = { 'X-Signature': createHmac('sha256', key).update(raw).digest('hex') };
  assert.equal((await post(raw.trim() + ' ', headers, '/webhook')).status, 401);
  const valid = await post(raw, headers, '/webhook');
  assert.equal(valid.status, 200);
  assert.deepEqual(await valid.json(), { ok: true, skipped: 'no data' });
  assert.equal((await app.request('GET', '/health')).status, 200);
});
