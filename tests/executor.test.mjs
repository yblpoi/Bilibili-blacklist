import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BiliRequestError,
  createBiliExecutor,
  createExclusiveRunner,
  randomApiDelayMs,
} from '../src/core/executor.js';
import { sleep as timerSleep } from '../src/core/executor.js';

function fakeResponse({ status = 200, json }) {
  const text = typeof json === 'string' ? json : JSON.stringify(json);
  return {
    status,
    ok: status >= 200 && status < 300,
    async text() {
      return text;
    },
  };
}

test('random delay stays inside inclusive 500–4000ms range', () => {
  assert.equal(randomApiDelayMs(() => 0), 500);
  assert.equal(randomApiDelayMs(() => 0.999999), 4000);
  assert.equal(randomApiDelayMs(() => 0.5), 2250);
  assert.equal(randomApiDelayMs(() => 1), 4000);
  assert.equal(randomApiDelayMs(() => -1), 500);
  assert.equal(randomApiDelayMs(() => Number.NaN), 500);
});

test('random delay supports a custom range with a hard 500ms floor', () => {
  assert.equal(randomApiDelayMs(() => 0, { minMs: 800, maxMs: 1200 }), 800);
  assert.equal(randomApiDelayMs(() => 0.5, { minMs: 800, maxMs: 1200 }), 1000);
  assert.equal(randomApiDelayMs(() => 0.999999, { minMs: 800, maxMs: 1200 }), 1200);
  assert.equal(randomApiDelayMs(() => 0, { minMs: 1000, maxMs: 1000 }), 1000);
  assert.equal(randomApiDelayMs(() => 0, { minMs: 100, maxMs: 300 }), 500);
  assert.equal(randomApiDelayMs(() => 0, { minMs: 2000, maxMs: 1000 }), 2000);
});

test('executor re-reads configured delay before every request', async () => {
  let range = { minMs: 1000, maxMs: 1000 };
  const waited = [];
  const executor = createBiliExecutor({
    getCookie: () => 'bili_jct=csrf',
    random: () => 0,
    getDelayRange: () => range,
    sleep: async (ms) => {
      waited.push(ms);
    },
    fetchImpl: async () => fakeResponse({ json: { code: 0, data: {} } }),
  });
  await executor.request('relation.get', { uid: '101' });
  range = { minMs: 2000, maxMs: 2000 };
  await executor.request('relation.get', { uid: '102' });
  range = { minMs: 100, maxMs: 300 };
  await executor.request('relation.get', { uid: '103' });
  assert.deepEqual(waited, [1000, 2000, 500]);
});

test('fallback exclusive runner serializes overlapping tasks', async () => {
  const run = createExclusiveRunner({ locks: null });
  const events = [];
  const task = (id, ms) => async () => {
    events.push(`start:${id}`);
    await timerSleep(ms);
    events.push(`end:${id}`);
    return id;
  };
  const results = await Promise.all([run(task('a', 25)), run(task('b', 5)), run(task('c', 1))]);
  assert.deepEqual(results, ['a', 'b', 'c']);
  assert.deepEqual(events, ['start:a', 'end:a', 'start:b', 'end:b', 'start:c', 'end:c']);
});

test('navigator.locks adapter requests an exclusive named lock', async () => {
  const calls = [];
  const locks = {
    async request(name, options, callback) {
      calls.push({ name, options });
      return callback();
    },
  };
  const run = createExclusiveRunner({ locks, lockName: 'test-lock' });
  assert.equal(await run(async () => 7), 7);
  assert.deepEqual(calls, [{ name: 'test-lock', options: { mode: 'exclusive' } }]);
});

test('executor waits before every request and serializes two concurrent calls', async () => {
  const events = [];
  const fetchCalls = [];
  let active = 0;
  let maxActive = 0;
  const executor = createBiliExecutor({
    getCookie: () => 'bili_jct=csrf-token; DedeUserID=42',
    random: () => 0.25, // 1375ms
    sleep: async (ms) => {
      events.push(`sleep:${ms}`);
    },
    fetchImpl: async (url, init) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      events.push(`fetch:${url}`);
      fetchCalls.push({ url, init });
      await timerSleep(10);
      active -= 1;
      return fakeResponse({ json: { code: 0, message: '0', data: {} } });
    },
  });

  const [first, second] = await Promise.all([
    executor.request('relation.get', { uid: '100' }),
    executor.request('relation.modify', { uid: '200', act: 5 }),
  ]);
  assert.equal(first.code, 0);
  assert.equal(second.code, 0);
  assert.equal(maxActive, 1);
  assert.deepEqual(events.slice(0, 2), ['sleep:1375', 'fetch:https://api.bilibili.com/x/relation?fid=100']);
  assert.equal(events[2], 'sleep:1375');
  assert.equal(events[3], 'fetch:https://api.bilibili.com/x/relation/modify');

  const modifyCall = fetchCalls[1].init;
  assert.equal(modifyCall.method, 'POST');
  assert.equal(modifyCall.credentials, 'include');
  const form = new URLSearchParams(modifyCall.body);
  assert.equal(form.get('fid'), '200');
  assert.equal(form.get('act'), '5');
  assert.equal(form.get('re_src'), '11');
  assert.equal(form.get('csrf'), 'csrf-token');
});

test('executor emits waiting/sending hooks after delay starts and before fetch', async () => {
  const events = [];
  const executor = createBiliExecutor({
    getCookie: () => 'bili_jct=csrf-token',
    random: () => 0,
    sleep: async () => {
      events.push('sleep');
    },
    fetchImpl: async () => fakeResponse({ json: { code: 0, data: {} } }),
  });
  await executor.request(
    'relation.modify',
    { uid: '123', act: 6 },
    {
      onWait(ms) {
        events.push(`wait:${ms}`);
      },
      onSend() {
        events.push('send');
      },
    },
  );
  assert.deepEqual(events, ['wait:500', 'sleep', 'send']);
});

test('skipDelay sends immediately without sleep or onWait but still uses the serial runner', async () => {
  let sleeps = 0;
  let exclusiveCalls = 0;
  const events = [];
  const executor = createBiliExecutor({
    getCookie: () => 'bili_jct=csrf',
    random: () => 0.5,
    getDelayRange: () => ({ minMs: 2000, maxMs: 2000 }),
    runExclusive: async (task) => {
      exclusiveCalls += 1;
      return task();
    },
    sleep: async () => {
      sleeps += 1;
    },
    fetchImpl: async () => fakeResponse({ json: { code: 0, message: '0', data: {} } }),
  });
  const result = await executor.request(
    'relation.modify',
    { uid: '123', act: 5 },
    {
      skipDelay: true,
      onWait() {
        events.push('wait');
      },
      onSend() {
        events.push('send');
      },
    },
  );
  assert.equal(result.code, 0);
  assert.equal(sleeps, 0);
  assert.equal(exclusiveCalls, 1);
  assert.deepEqual(events, ['send']);
});

test('missing CSRF fails before waiting or sending any request', async () => {
  let slept = false;
  let fetched = false;
  const executor = createBiliExecutor({
    getCookie: () => 'DedeUserID=42',
    sleep: async () => {
      slept = true;
    },
    fetchImpl: async () => {
      fetched = true;
      return fakeResponse({ json: { code: 0 } });
    },
  });
  await assert.rejects(
    () => executor.request('relation.modify', { uid: '123', act: 5 }),
    (error) => error instanceof BiliRequestError && error.code === 'NO_CSRF',
  );
  assert.equal(slept, false);
  assert.equal(fetched, false);
});

test('executor maps HTTP 412/429 and network errors without retrying', async () => {
  let attempts = 0;
  const risk = createBiliExecutor({
    getCookie: () => 'bili_jct=csrf',
    random: () => 0,
    sleep: async () => {},
    fetchImpl: async () => {
      attempts += 1;
      return fakeResponse({ status: 412, json: {} });
    },
  });
  await assert.rejects(
    () => risk.request('relation.get', { uid: '1' }),
    (error) => error instanceof BiliRequestError && error.code === 'HTTP_RISK',
  );
  assert.equal(attempts, 1);

  const network = createBiliExecutor({
    getCookie: () => 'bili_jct=csrf',
    random: () => 0,
    sleep: async () => {},
    fetchImpl: async () => {
      attempts += 1;
      throw new TypeError('fetch failed');
    },
  });
  await assert.rejects(
    () => network.request('relation.get', { uid: '1' }),
    (error) => error instanceof BiliRequestError && error.code === 'NETWORK',
  );
  assert.equal(attempts, 2);
});

test('executor returns provider JSON even when Bilibili code is non-zero', async () => {
  const executor = createBiliExecutor({
    getCookie: () => 'bili_jct=csrf',
    random: () => 0,
    sleep: async () => {},
    fetchImpl: async () => fakeResponse({ json: { code: -404, message: '啥都木有', data: null } }),
  });
  const result = await executor.request('user.card', { uid: '123' });
  assert.equal(result.code, -404);
  assert.equal(result.data, null);
});

test('executor rejects malformed JSON shape', async () => {
  const executor = createBiliExecutor({
    getCookie: () => 'bili_jct=csrf',
    random: () => 0,
    sleep: async () => {},
    fetchImpl: async () => fakeResponse({ json: '<html>oops</html>' }),
  });
  await assert.rejects(
    () => executor.request('relation.get', { uid: '1' }),
    (error) => error.code === 'BAD_JSON',
  );
});
