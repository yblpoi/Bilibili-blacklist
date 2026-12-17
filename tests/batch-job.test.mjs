import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearBatchJob,
  createBatchJob,
  loadBatchJob,
  normalizeBatchItems,
  pendingBatchItems,
  recoverInterruptedBatchJob,
  runBatchJob,
  saveBatchJob,
  summarizeBatchJob,
} from '../src/core/batch-job.js';
import { createMemoryStorage } from '../src/core/storage.js';

const items = [
  { uid: '101', name: '甲' },
  { uid: '102', name: '乙' },
  { uid: '103', name: '丙' },
  { uid: '104', name: '丁' },
];

test('batch items normalize, dedupe and reject empty jobs', () => {
  assert.deepEqual(
    normalizeBatchItems([{ uid: '101', name: '甲' }, { uid: '101', name: '重复' }, { uid: 'bad', name: '坏' }]),
    [{ uid: '101', name: '甲' }],
  );
  assert.throws(() => createBatchJob({ items: [] }));
  const job = createBatchJob({ items, now: () => 1_700_000_000_000 });
  assert.equal(job.items.length, 4);
  assert.equal(job.items[0].status, 'pending');
  assert.equal(job.createdAt, '2023-11-14T22:13:20.000Z');
  assert.deepEqual(summarizeBatchJob(job), { total: 4, pending: 4, running: 0, success: 0, failed: 0 });
});

test('runBatchJob processes sequentially, continues on normal per-user failures and pauses on risk', async () => {
  const storage = createMemoryStorage();
  const job = createBatchJob({ items });
  const calls = [];
  let active = 0;
  let maxActive = 0;
  const responses = {
    '101': { code: 0, message: '0' },
    '102': { code: -400, message: 'bad' },
    '103': { code: -412, message: 'risk' },
  };
  const result = await runBatchJob({
    job,
    storage,
    biliRequest: async (kind, params) => {
      calls.push([kind, params.uid, params.act]);
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 3));
      active -= 1;
      return responses[params.uid];
    },
  });
  assert.equal(maxActive, 1);
  assert.deepEqual(calls, [
    ['relation.modify', '101', 5],
    ['relation.modify', '102', 5],
    ['relation.modify', '103', 5],
  ]);
  assert.equal(result.status, 'paused');
  assert.equal(result.items[0].status, 'success');
  assert.equal(result.items[1].status, 'failed');
  assert.match(result.items[1].errorMessage, /code -400/);
  assert.equal(result.items[2].status, 'failed');
  assert.match(result.stopReason, /停止条件/);
  assert.equal(result.items[3].status, 'pending');
  assert.deepEqual(pendingBatchItems(result).map((item) => item.uid), ['104']);
  const saved = loadBatchJob(storage);
  assert.equal(saved.status, 'paused');
  assert.equal(saved.items[3].status, 'pending');
});

test('stop request takes effect after the current request finishes', async () => {
  const storage = createMemoryStorage();
  const job = createBatchJob({ items });
  let stop = false;
  let calls = 0;
  const updates = [];
  const result = await runBatchJob({
    job,
    storage,
    biliRequest: async () => {
      calls += 1;
      stop = true;
      return { code: 0, message: '0' };
    },
    isStopRequested: () => stop,
    onUpdate: (value) => updates.push(value.status),
  });
  assert.equal(calls, 1);
  assert.equal(result.status, 'paused');
  assert.equal(result.items[0].status, 'success');
  assert.equal(result.items[1].status, 'pending');
  assert.match(result.stopReason, /用户已停止/);
  assert.ok(updates.length >= 2);
});

test('network throw pauses without continuing to later items, and pending can resume', async () => {
  const storage = createMemoryStorage();
  const job = createBatchJob({ items });
  let calls = [];
  let fail = true;
  const firstRun = await runBatchJob({
    job,
    storage,
    biliRequest: async (_kind, params) => {
      calls.push(params.uid);
      if (fail) {
        const error = new Error('无法连接 B 站接口');
        error.code = 'NETWORK';
        throw error;
      }
      return { code: 0, message: '0' };
    },
  });
  assert.deepEqual(calls, ['101']);
  assert.equal(firstRun.status, 'paused');
  assert.equal(firstRun.items[0].status, 'failed');
  // Failed item is not silently retried; resume runs remaining pending items only.
  fail = false;
  const secondRun = await runBatchJob({
    job: firstRun,
    storage,
    biliRequest: async (_kind, params) => {
      calls.push(params.uid);
      return { code: 0, message: '0' };
    },
  });
  assert.deepEqual(calls, ['101', '102', '103', '104']);
  assert.equal(secondRun.status, 'done');
  assert.deepEqual(summarizeBatchJob(secondRun), { total: 4, pending: 0, running: 0, success: 3, failed: 1 });
});

test('save/clear batch job round-trips', () => {
  const storage = createMemoryStorage();
  const job = createBatchJob({ items, now: () => 1000 });
  saveBatchJob(storage, job, () => 2000);
  assert.equal(loadBatchJob(storage).updatedAt, new Date(2000).toISOString());
  clearBatchJob(storage);
  assert.equal(loadBatchJob(storage), null);
});

test('interrupted running item returns to pending on recovery', () => {
  const job = createBatchJob({ items, now: () => 1000 });
  job.status = 'running';
  job.items[0].status = 'success';
  job.items[1].status = 'running';
  const recovered = recoverInterruptedBatchJob(job);
  assert.equal(recovered.changed, true);
  assert.equal(job.status, 'paused');
  assert.equal(job.items[0].status, 'success');
  assert.equal(job.items[1].status, 'pending');
  assert.equal(recoverInterruptedBatchJob({ ...job, status: 'done' }).changed, false);
});
