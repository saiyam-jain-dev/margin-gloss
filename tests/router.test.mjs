import test from 'node:test';
import assert from 'node:assert/strict';
import { explain } from '../extension/router.js';

const sample = { action: 'Define', text: 'converge' };


test('empty and oversized input never leave the device', async t => {
  const network = t.mock.method(globalThis, 'fetch', () => { throw new Error(); });
  const { signal } = new AbortController();
  const missing = await explain({ ...sample, text: '' }, signal);
  assert.match(missing.error, /Select/);
  const tooLarge = await explain({ ...sample, text: 'a'.repeat(120001) }, signal);
  assert.match(tooLarge.error, /120,000/);
  assert.equal(network.mock.callCount(), 0);
});

test('only the action and text go to the project gateway without credentials', async t => {
  let request;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    request = { url, ...options };
    return Response.json({answer:'They approach the same value.'});
  });
  const result = await explain(sample, AbortSignal.timeout(5000));
  assert.equal(result.answer, 'They approach the same value.');
  assert.equal(request.url, 'https://www.saiyamjain.in/api/ai');
  assert.equal(request.headers.Authorization, undefined);
  assert.equal(request.redirect, 'error');
  assert.equal(request.credentials, 'omit');
  const body = JSON.parse(request.body);
  assert.deepEqual(body, { project:'margin', action:'Define', text:'converge' });
});

for (const [status, expected] of [[403, /unavailable/], [413, /shorter/], [429, /Too many/], [503, /unavailable/]]) {
  test('handles HTTP ' + status + ' without exposing upstream error text', async t => {
    t.mock.method(globalThis, 'fetch', async () => new Response('sensitive detail', { status }));
    const result = await explain(sample, AbortSignal.timeout(5000));
    assert.match(result.error, expected);
    assert.doesNotMatch(result.error, /sensitive detail/);
  });
}

test('an incomplete answer is not shown as a full explanation', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    choices: [{ finish_reason: 'length', message: { content: 'The answer is' } }]
  }));
  const result = await explain(sample, AbortSignal.timeout(5000));
  assert.ok(result.error);
  assert.equal(result.answer, undefined);
});
