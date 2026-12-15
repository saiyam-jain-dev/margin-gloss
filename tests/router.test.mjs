import test from 'node:test';
import assert from 'node:assert/strict';
import { explain } from '../extension/router.js';

const sample = { action: 'Define', text: 'converge' };
const settings = { key: 'fixture', model: 'example/example' };

test('missing credentials and oversized input never leave the device', async t => {
  const network = t.mock.method(globalThis, 'fetch', () => { throw new Error(); });
  const { signal } = new AbortController();
  const missing = await explain(sample, {}, signal);
  assert.match(missing.error, /key/);
  const tooLarge = await explain({ ...sample, text: 'a'.repeat(120001) }, settings, signal);
  assert.match(tooLarge.error, /120,000/);
  assert.equal(network.mock.callCount(), 0);
});

test('the chosen model receives the complete selection with its own user role', async t => {
  let request;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    request = { url, ...options };
    return Response.json({ choices: [{ message: { content: 'They approach the same value.' } }] });
  });
  const result = await explain(sample, settings, AbortSignal.timeout(5000));
  assert.equal(result.answer, 'They approach the same value.');
  assert.equal(request.url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(request.headers.Authorization, 'Bearer fixture');
  assert.equal(request.redirect, 'error');
  assert.equal(request.credentials, 'omit');
  const body = JSON.parse(request.body);
  assert.equal(body.model, 'example/example');
  assert.deepEqual(body.messages.at(-1), { role: 'user', content: 'converge' });
  assert.ok(!request.body.includes('fixture'));
});

for (const [status, expected] of [[401, /key/], [402, /credit/], [429, /rate limit/], [503, /unavailable/]]) {
  test('handles HTTP ' + status + ' without exposing upstream error text', async t => {
    t.mock.method(globalThis, 'fetch', async () => new Response('sensitive detail', { status }));
    const result = await explain(sample, settings, AbortSignal.timeout(5000));
    assert.match(result.error, expected);
    assert.doesNotMatch(result.error, /sensitive detail/);
  });
}

test('an incomplete answer is not shown as a full explanation', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    choices: [{ finish_reason: 'length', message: { content: 'The answer is' } }]
  }));
  const result = await explain(sample, settings, AbortSignal.timeout(5000));
  assert.ok(result.error);
  assert.equal(result.answer, undefined);
});
