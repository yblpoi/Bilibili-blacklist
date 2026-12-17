import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyCancelledCandidate,
  clearCleanupRun,
  clearCleanupScan,
  confirmedCleanupCandidates,
  createCleanupRun,
  createCleanupScanState,
  isCanceledListName,
  loadCleanupRun,
  loadCleanupScan,
  pendingCleanupRunItems,
  recoverInterruptedCleanupRun,
  recoverInterruptedCleanupScan,
  runCleanupRemoval,
  runCleanupScan,
  saveCleanupRun,
  saveCleanupScan,
  summarizeCleanupRun,
  summarizeCleanupScan,
} from '../src/core/cleanup.js';
import { createMemoryStorage } from '../src/core/storage.js';

function fakePages() {
  const all = [];
  for (let i = 1; i <= 45; i += 1) {
    all.push({ mid: 100 + i, uname: `普通用户${i}` });
  }
  all[0].uname = '账号已注销';
  all[1].uname = '账号已注销';
  all[20].uname = '账号已注销';
  all[40].uname = '账号已注销';
  all[44].uname = '帐号已注销';
  return [all.slice(0, 20), all.slice(20, 40), all.slice(40)];
}

function makeScanMock(options = {}) {
  const pages = options.pages || fakePages();
  const calls = [];
  const cardResponder = options.cardResponder || ((uid) => ({ code: 0, data: { card: { name: '账号已注销' } } }));
  const biliRequest = async (kind, params) => {
    calls.push({ kind, ...params });
    if (kind === 'blacklist.list') {
      if (options.pageError && options.pageError(params.page)) throw options.pageError(params.page);
      const list = pages[params.page - 1] || [];
      return { code: 0, message: '0', data: { total: pages.reduce((sum, page) => sum + page.length, 0), re_version: 1, list } };
    }
    if (kind === 'user.card') {
      if (options.cardError && options.cardError(params.uid)) throw options.cardError(params.uid);
      return cardResponder(params.uid);
    }
    throw new Error(`unexpected kind ${kind}`);
  };
  return { calls, biliRequest };
}

test('cancelled-account classification is conservative', () => {
  assert.equal(isCanceledListName('账号已注销'), true);
  assert.equal(isCanceledListName(' 帐号已注销 '), true);
  assert.equal(isCanceledListName('账号已注销123'), false);
  assert.equal(isCanceledListName('普通用户'), false);
  assert.equal(classifyCancelledCandidate('账号已注销', { code: 0, data: { card: { name: '账号已注销' } } }).status, 'confirmed');
  assert.equal(classifyCancelledCandidate('账号已注销', { code: -404, message: '啥都木有' }).status, 'confirmed');
  assert.equal(classifyCancelledCandidate('账号已注销', { code: 0, data: { card: { name: '普通用户' } } }).status, 'uncertain');
  assert.equal(classifyCancelledCandidate('账号已注销', { code: -412, message: 'risk' }).status, 'uncertain');
  assert.equal(classifyCancelledCandidate('账号已注销', { code: 0, data: { card: {} } }).status, 'uncertain');
  assert.equal(classifyCancelledCandidate('普通用户', { code: 0, data: { card: { name: '账号已注销' } } }).status, 'uncertain');
  assert.equal(classifyCancelledCandidate('账号已注销', null).status, 'uncertain');
});

test('scan reads every blacklist page in order then verifies name-matching candidates', async () => {
  const storage = createMemoryStorage();
  const state = createCleanupScanState(1000);
  saveCleanupScan(storage, state, 1000);
  const mock = makeScanMock({
    cardResponder(uid) {
      if (uid === '101') return { code: 0, data: { card: { name: '账号已注销' } } };
      if (uid === '102') return { code: 0, data: { card: { name: '普通用户' } } };
      if (uid === '121') return { code: -404, message: '啥都木有' };
      if (uid === '141') return { code: -412, message: 'risk' };
      return { code: 0, data: { card: {} } };
    },
  });
  const updates = [];
  const result = await runCleanupScan({
    state,
    storage,
    biliRequest: mock.biliRequest,
    onUpdate(value) {
      updates.push(summarizeCleanupScan(value));
    },
    now: () => 2000,
  });
  assert.equal(result.status, 'ready');
  assert.deepEqual(
    mock.calls.map((call) => `${call.kind}:${call.page ?? call.uid}`),
    ['blacklist.list:1', 'blacklist.list:2', 'blacklist.list:3', 'user.card:101', 'user.card:102', 'user.card:121', 'user.card:141', 'user.card:145'],
  );
  assert.equal(result.total, 45);
  assert.equal(result.pageCount, 3);
  assert.equal(result.seen, 45);
  assert.equal(result.listCandidates.length, 5);
  assert.deepEqual(summarizeCleanupScan(result), {
    status: 'ready', total: 45, pageCount: 3, pagesFetched: 3, nextPage: 4, seen: 45,
    listCandidates: 5, verifyIndex: 5, confirmed: 2, uncertain: 3,
  });
  assert.deepEqual(confirmedCleanupCandidates(result).map((item) => item.uid), ['101', '121']);
  assert.equal(result.verified.find((item) => item.uid === '102').status, 'uncertain');
  assert.match(result.verified.find((item) => item.uid === '141').reason, /-412/);
  assert.ok(updates.length >= 8);
  assert.equal(loadCleanupScan(storage).status, 'ready');
  assert.equal(loadCleanupScan(storage).updatedAt, new Date(2000).toISOString());
});

test('scan stop persists pages and resumes without refetching earlier pages', async () => {
  const storage = createMemoryStorage();
  const state = createCleanupScanState(1000);
  const mock = makeScanMock();
  let stop = false;
  const first = await runCleanupScan({
    state,
    storage,
    biliRequest: mock.biliRequest,
    isStopRequested: () => stop,
    onUpdate(value) {
      if (value.pagesFetched === 1) stop = true;
    },
  });
  assert.equal(first.status, 'paused');
  assert.equal(first.pagesFetched, 1);
  assert.equal(first.verifyIndex, 0);
  assert.equal(mock.calls.filter((call) => call.kind === 'blacklist.list').length, 1);

  stop = false;
  const resumed = await runCleanupScan({
    state: first,
    storage,
    biliRequest: mock.biliRequest,
    isStopRequested: () => stop,
  });
  assert.equal(resumed.status, 'ready');
  assert.deepEqual(
    mock.calls.filter((call) => call.kind === 'blacklist.list').map((call) => call.page),
    [1, 2, 3],
  );
  assert.equal(resumed.listCandidates.length, 5);
});

test('scan pauses on page/card errors, keeps uncertain data separate, and can resume', async () => {
  const storage = createMemoryStorage();
  const state = createCleanupScanState(1000);
  let failPage = true;
  let failCard = true;
  const calls = [];
  const pages = [[
    { mid: 1, uname: '账号已注销' },
    { mid: 2, uname: '普通用户' },
  ]];
  const biliRequest = async (kind, params) => {
    calls.push({ kind, ...params });
    if (kind === 'blacklist.list') {
      if (failPage) {
        failPage = false;
        throw new Error('network down');
      }
      return { code: 0, message: '0', data: { total: 2, list: pages[0] } };
    }
    if (failCard) {
      failCard = false;
      throw new Error('risk control');
    }
    return { code: 0, data: { card: { name: '账号已注销' } } };
  };
  const pausedAtPage = await runCleanupScan({ state, storage, biliRequest });
  assert.equal(pausedAtPage.status, 'paused');
  assert.equal(pausedAtPage.pagesFetched, 0);
  assert.match(pausedAtPage.lastError, /第 1 页失败/);
  assert.equal(pausedAtPage.verified.length, 0);

  const pausedAtCard = await runCleanupScan({ state: pausedAtPage, storage, biliRequest });
  assert.equal(pausedAtCard.status, 'paused');
  assert.equal(pausedAtCard.pagesFetched, 1);
  assert.equal(pausedAtCard.verifyIndex, 0);
  assert.match(pausedAtCard.lastError, /资料卡失败/);
  assert.equal(pausedAtCard.verified.length, 0);

  const ready = await runCleanupScan({ state: pausedAtCard, storage, biliRequest });
  assert.equal(ready.status, 'ready');
  assert.equal(ready.verified.length, 1);
  assert.equal(ready.verified[0].status, 'confirmed');
  assert.deepEqual(calls.map((call) => call.kind), ['blacklist.list', 'blacklist.list', 'user.card', 'user.card']);
});

test('empty blacklist finishes without card lookups', async () => {
  const storage = createMemoryStorage();
  const state = createCleanupScanState(1000);
  const calls = [];
  const ready = await runCleanupScan({
    state,
    storage,
    biliRequest: async (kind, params) => {
      calls.push({ kind, ...params });
      return { code: 0, message: '0', data: { total: 0, re_version: 0, list: [] } };
    },
  });
  assert.equal(ready.status, 'ready');
  assert.equal(ready.total, 0);
  assert.equal(calls.length, 1);
  assert.deepEqual(ready.verified, []);
});

test('interrupted scan recovery turns scanning into paused and keeps verified entries', () => {
  const state = createCleanupScanState(1000);
  state.status = 'verifying';
  state.verified = [{ uid: '1', status: 'confirmed' }];
  state.verifyIndex = 1;
  const recovered = recoverInterruptedCleanupScan(state);
  assert.equal(recovered.changed, true);
  assert.equal(recovered.state.status, 'paused');
  assert.match(recovered.state.lastError, /中断/);
  assert.equal(recovered.state.verified.length, 1);
  assert.equal(recoverInterruptedCleanupScan({ ...state, status: 'ready' }).changed, false);
  const storage = createMemoryStorage();
  saveCleanupScan(storage, state);
  clearCleanupScan(storage);
  assert.equal(loadCleanupScan(storage), null);
});

function makeRemovalRun() {
  return createCleanupRun({
    items: [
      { uid: '101', name: '账号已注销' },
      { uid: '102', name: '账号已注销' },
      { uid: '103', name: '账号已注销' },
      { uid: '104', name: '账号已注销' },
    ],
    now: () => 1000,
  });
}

test('cleanup removal calls act=6 sequentially, pauses on risk and leaves pending items', async () => {
  const storage = createMemoryStorage();
  const run = makeRemovalRun();
  const calls = [];
  let active = 0;
  let maxActive = 0;
  const result = await runCleanupRemoval({
    run,
    storage,
    biliRequest: async (kind, params) => {
      calls.push({ kind, ...params });
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 3));
      active -= 1;
      if (params.uid === '101') return { code: 0, message: '0' };
      if (params.uid === '102') return { code: -400, message: 'bad' };
      return { code: -412, message: 'risk' };
    },
    now: () => 2000,
  });
  assert.equal(maxActive, 1);
  assert.deepEqual(calls.map((call) => [call.kind, call.uid, call.act]), [
    ['relation.modify', '101', 6],
    ['relation.modify', '102', 6],
    ['relation.modify', '103', 6],
  ]);
  assert.equal(result.status, 'paused');
  assert.equal(result.items[0].status, 'success');
  assert.equal(result.items[1].status, 'failed');
  assert.equal(result.items[2].status, 'failed');
  assert.equal(result.items[3].status, 'pending');
  assert.deepEqual(pendingCleanupRunItems(result).map((item) => item.uid), ['104']);
  assert.match(result.stopReason, /停止条件/);
  assert.equal(loadCleanupRun(storage).status, 'paused');
  assert.deepEqual(summarizeCleanupRun(result), { total: 4, pending: 1, running: 0, success: 1, failed: 2 });
});

test('cleanup removal stop and network throw stop after the in-flight item and resume pending only', async () => {
  const storage = createMemoryStorage();
  const run = makeRemovalRun();
  let stop = false;
  const firstCalls = [];
  const paused = await runCleanupRemoval({
    run,
    storage,
    isStopRequested: () => stop,
    biliRequest: async (_kind, params) => {
      firstCalls.push(params.uid);
      stop = true;
      return { code: 0, message: '0' };
    },
  });
  assert.deepEqual(firstCalls, ['101']);
  assert.equal(paused.status, 'paused');
  assert.equal(paused.items[0].status, 'success');
  assert.equal(paused.items[1].status, 'pending');

  let fail = true;
  const secondCalls = [];
  const pausedOnThrow = await runCleanupRemoval({
    run: paused,
    storage,
    biliRequest: async (_kind, params) => {
      secondCalls.push(params.uid);
      if (fail) {
        const error = new Error('offline');
        error.code = 'NETWORK';
        throw error;
      }
      return { code: 0, message: '0' };
    },
  });
  assert.deepEqual(secondCalls, ['102']);
  assert.equal(pausedOnThrow.status, 'paused');
  assert.equal(pausedOnThrow.items[1].status, 'failed');
  fail = false;
  const done = await runCleanupRemoval({
    run: pausedOnThrow,
    storage,
    biliRequest: async (_kind, params) => {
      secondCalls.push(params.uid);
      return { code: 0, message: '0' };
    },
  });
  assert.deepEqual(secondCalls, ['102', '103', '104']);
  assert.equal(done.status, 'done');
  assert.deepEqual(summarizeCleanupRun(done), { total: 4, pending: 0, running: 0, success: 3, failed: 1 });
});

test('interrupted cleanup run recovery and storage helpers behave correctly', () => {
  const storage = createMemoryStorage();
  const run = makeRemovalRun();
  run.status = 'running';
  run.items[0].status = 'running';
  const recovered = recoverInterruptedCleanupRun(run);
  assert.equal(recovered.changed, true);
  assert.equal(run.status, 'paused');
  assert.equal(run.items[0].status, 'pending');
  saveCleanupRun(storage, run, () => 3000);
  assert.equal(loadCleanupRun(storage).updatedAt, new Date(3000).toISOString());
  clearCleanupRun(storage);
  assert.equal(loadCleanupRun(storage), null);
  assert.throws(() => createCleanupRun({ items: [] }));
});

