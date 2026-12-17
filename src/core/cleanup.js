import {
  CANCELLED_ACCOUNT_NAME,
  STORAGE_KEYS,
} from './constants.js';
import {
  BiliApiError,
  describeBiliError,
  isRiskControlCode,
  normalizeUid,
  parseBlacklistPage,
} from './bilibili.js';
import { normalizeDisplayText } from './ai-analysis.js';

const CANCELLED_NAME_VARIANTS = new Set([
  CANCELLED_ACCOUNT_NAME,
  '帐号已注销',
]);
const PAGE_SIZE = 20;
const STOP_CODES = new Set([-101, -111]);
const MAX_CLEANUP_ITEMS = 5000;

function nowIso(now = Date.now) {
  const value = typeof now === 'function' ? now() : now;
  return new Date(value).toISOString();
}

function touch(state, now = Date.now) {
  state.updatedAt = nowIso(now);
}

function errorMessage(error) {
  return String(error?.message || '请求失败').replace(/\s+/g, ' ').slice(0, 300);
}

export function isCanceledListName(name) {
  return CANCELLED_NAME_VARIANTS.has(normalizeDisplayText(name, 60));
}

/**
 * Conservative cancellation verdict. A candidate is confirmed only when both
 * the blacklist name and the profile-card check clearly indicate cancellation.
 * Everything else stays "uncertain" and is excluded from cleanup.
 */
export function classifyCancelledCandidate(listName, cardJson) {
  if (!isCanceledListName(listName)) {
    return {
      status: 'uncertain',
      reason: '黑名单昵称不是“账号已注销”',
    };
  }
  if (!cardJson || typeof cardJson !== 'object') {
    return {
      status: 'uncertain',
      reason: '资料卡接口返回格式异常，未确认注销',
    };
  }
  const code = Number(cardJson.code);
  if (code === -404) {
    return {
      status: 'confirmed',
      reason: '黑名单名称为“账号已注销”，资料接口明确返回账号不存在 (-404)',
    };
  }
  if (code !== 0) {
    return {
      status: 'uncertain',
      reason: `资料卡接口返回 code ${Number.isFinite(code) ? code : String(cardJson.code)}，未确认注销`,
    };
  }
  const card = cardJson.data?.card;
  const cardName = normalizeDisplayText(card?.name ?? card?.uname ?? '', 60);
  if (isCanceledListName(cardName)) {
    return {
      status: 'confirmed',
      reason: '黑名单与资料卡名称均为“账号已注销”',
    };
  }
  return {
    status: 'uncertain',
    reason: cardName
      ? `资料卡名称与“账号已注销”不一致：${cardName.slice(0, 30)}`
      : '资料卡未返回可确认的名称，未确认注销',
  };
}

export function createCleanupScanState(now = Date.now) {
  const timestamp = nowIso(now);
  return {
    version: 1,
    status: 'scanning',
    total: 0,
    pageCount: 0,
    pagesFetched: 0,
    nextPage: 1,
    seen: 0,
    listCandidates: [],
    verifyIndex: 0,
    verified: [],
    lastError: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function saveCleanupScan(storage, state, now = Date.now) {
  touch(state, now);
  storage.set(STORAGE_KEYS.CLEANUP_SCAN, state);
  return state;
}

export function loadCleanupScan(storage) {
  const state = storage.get(STORAGE_KEYS.CLEANUP_SCAN, null);
  if (!state || state.version !== 1 || !Array.isArray(state.verified)) return null;
  return state;
}

export function clearCleanupScan(storage) {
  storage.remove(STORAGE_KEYS.CLEANUP_SCAN);
}

export function recoverInterruptedCleanupScan(state) {
  if (!state) return { state, changed: false };
  let changed = false;
  if (state.status === 'scanning' || state.status === 'verifying') {
    state.status = 'paused';
    state.lastError = state.lastError || '上次扫描被页面刷新或关闭中断，可继续扫描。';
    changed = true;
  }
  return { state, changed };
}

export function summarizeCleanupScan(state) {
  const confirmed = (state?.verified || []).filter((item) => item.status === 'confirmed');
  const uncertain = (state?.verified || []).filter((item) => item.status === 'uncertain');
  return {
    status: state?.status || 'idle',
    total: Number(state?.total) || 0,
    pageCount: Number(state?.pageCount) || 0,
    pagesFetched: Number(state?.pagesFetched) || 0,
    nextPage: Number(state?.nextPage) || 1,
    seen: Number(state?.seen) || 0,
    listCandidates: state?.listCandidates?.length || 0,
    verifyIndex: Number(state?.verifyIndex) || 0,
    confirmed: confirmed.length,
    uncertain: uncertain.length,
  };
}

export function confirmedCleanupCandidates(state) {
  return (state?.verified || []).filter((item) => item.status === 'confirmed');
}

function addCandidateFromBlacklistPage(state, list) {
  const known = new Set(state.listCandidates.map((item) => item.uid));
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const name = normalizeDisplayText(entry.uname ?? entry.name ?? '', 60);
    if (!isCanceledListName(name)) continue;
    let uid;
    try {
      uid = normalizeUid(entry.mid ?? entry.uid);
    } catch {
      continue;
    }
    if (known.has(uid)) continue;
    known.add(uid);
    state.listCandidates.push({ uid, name });
  }
}

/**
 * Read the blacklist pages sequentially and verify each name-matching
 * candidate through the profile-card endpoint. All network work goes through
 * biliRequest (the global rate-limited executor). State is persisted after
 * every request so stopping/reloading can resume without refetching pages.
 */
export async function runCleanupScan(options = {}) {
  const {
    state,
    storage,
    biliRequest,
    isStopRequested = () => false,
    onUpdate = () => {},
    now = Date.now,
  } = options;
  if (!state || !Array.isArray(state.verified) || !Array.isArray(state.listCandidates)) {
    throw new Error('无效的黑名单扫描状态。');
  }
  if (typeof biliRequest !== 'function') throw new Error('缺少 B 站请求函数。');
  state.lastError = null;

  while (true) {
    const needPages = state.pagesFetched === 0 || state.pagesFetched < state.pageCount;
    if (needPages) {
      state.status = 'scanning';
      if (isStopRequested()) {
        state.status = 'paused';
        saveCleanupScan(storage, state, now);
        onUpdate(state);
        return state;
      }
      const page = state.pagesFetched === 0 ? 1 : state.nextPage;
      let raw;
      try {
        raw = await biliRequest('blacklist.list', { page });
      } catch (error) {
        state.status = 'paused';
        state.lastError = `读取黑名单第 ${page} 页失败：${errorMessage(error)}`;
        saveCleanupScan(storage, state, now);
        onUpdate(state);
        return state;
      }
      let parsed;
      try {
        parsed = parseBlacklistPage(raw);
      } catch (error) {
        state.status = 'paused';
        state.lastError = `读取黑名单第 ${page} 页失败：${errorMessage(error)}`;
        saveCleanupScan(storage, state, now);
        onUpdate(state);
        return state;
      }
      if (state.pagesFetched === 0) {
        state.total = parsed.total;
        state.pageCount = Math.ceil(parsed.total / PAGE_SIZE);
      }
      addCandidateFromBlacklistPage(state, parsed.list);
      state.pagesFetched += 1;
      state.nextPage = page + 1;
      state.seen = Math.min(state.total, state.seen + parsed.list.length);
      if (parsed.list.length === 0) state.pageCount = state.pagesFetched;
      saveCleanupScan(storage, state, now);
      onUpdate(state);
      continue;
    }

    state.status = 'verifying';
    if (state.verifyIndex >= state.listCandidates.length) {
      state.status = 'ready';
      saveCleanupScan(storage, state, now);
      onUpdate(state);
      return state;
    }
    if (isStopRequested()) {
      state.status = 'paused';
      saveCleanupScan(storage, state, now);
      onUpdate(state);
      return state;
    }
    const candidate = state.listCandidates[state.verifyIndex];
    let cardResponse;
    try {
      cardResponse = await biliRequest('user.card', { uid: candidate.uid });
    } catch (error) {
      state.status = 'paused';
      state.lastError = `复核 UID ${candidate.uid} 的资料卡失败：${errorMessage(error)}`;
      saveCleanupScan(storage, state, now);
      onUpdate(state);
      return state;
    }
    const verdict = classifyCancelledCandidate(candidate.name, cardResponse);
    state.verified.push({
      uid: candidate.uid,
      name: candidate.name,
      status: verdict.status,
      reason: verdict.reason,
    });
    state.verifyIndex += 1;
    saveCleanupScan(storage, state, now);
    onUpdate(state);
  }
}

export function createCleanupRun(options = {}) {
  const items = [];
  const seen = new Set();
  for (const raw of options.items || []) {
    let uid;
    try {
      uid = normalizeUid(raw?.uid);
    } catch {
      continue;
    }
    if (seen.has(uid)) continue;
    seen.add(uid);
    items.push({ uid, name: normalizeDisplayText(raw?.name, 60) || CANCELLED_ACCOUNT_NAME });
    if (items.length >= MAX_CLEANUP_ITEMS) break;
  }
  if (items.length === 0) throw new Error('没有可清理的已确认注销账号。');
  const timestamp = nowIso(options.now);
  return {
    version: 1,
    id: options.id || `cleanup-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type: 'cleanup-remove',
    status: 'running',
    stopReason: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    items: items.map((item) => ({
      uid: item.uid,
      name: item.name,
      status: 'pending',
      errorCode: null,
      errorMessage: null,
    })),
  };
}

export function saveCleanupRun(storage, run, now = Date.now) {
  touch(run, now);
  storage.set(STORAGE_KEYS.CLEANUP_RUN, run);
  return run;
}

export function loadCleanupRun(storage) {
  const run = storage.get(STORAGE_KEYS.CLEANUP_RUN, null);
  if (!run || run.type !== 'cleanup-remove' || !Array.isArray(run.items)) return null;
  return run;
}

export function clearCleanupRun(storage) {
  storage.remove(STORAGE_KEYS.CLEANUP_RUN);
}

export function pendingCleanupRunItems(run) {
  return (run?.items || []).filter((item) => item.status === 'pending');
}

export function summarizeCleanupRun(run) {
  const summary = { total: 0, pending: 0, running: 0, success: 0, failed: 0 };
  if (!run || !Array.isArray(run.items)) return summary;
  summary.total = run.items.length;
  for (const item of run.items) {
    if (item.status === 'success') summary.success += 1;
    else if (item.status === 'failed') summary.failed += 1;
    else if (item.status === 'running') summary.running += 1;
    else summary.pending += 1;
  }
  return summary;
}

export function recoverInterruptedCleanupRun(run) {
  if (!run || !Array.isArray(run.items)) return { run, changed: false };
  let changed = false;
  if (run.status === 'running') {
    run.status = 'paused';
    run.stopReason = run.stopReason || '上次清理被页面刷新或关闭中断，可继续剩余项目。';
    changed = true;
  }
  for (const item of run.items) {
    if (item.status === 'running') {
      item.status = 'pending';
      changed = true;
    }
  }
  return { run, changed };
}

/**
 * Execute confirmed cleanup removals sequentially (act=6), each through the
 * globally rate-limited executor. Any network/risk/auth failure pauses the run.
 */
export async function runCleanupRemoval(options = {}) {
  const {
    run,
    storage,
    biliRequest,
    isStopRequested = () => false,
    onUpdate = () => {},
    now = Date.now,
  } = options;
  if (!run || !Array.isArray(run.items)) throw new Error('无效的清理任务。');
  if (typeof biliRequest !== 'function') throw new Error('缺少 B 站请求函数。');
  run.status = 'running';
  run.stopReason = null;
  saveCleanupRun(storage, run, now);
  onUpdate(run);

  for (const item of run.items) {
    if (item.status !== 'pending') continue;
    if (isStopRequested()) {
      run.status = 'paused';
      run.stopReason = '用户已停止任务（当前请求完成后生效）';
      saveCleanupRun(storage, run, now);
      onUpdate(run);
      return run;
    }
    item.status = 'running';
    item.errorCode = null;
    item.errorMessage = null;
    saveCleanupRun(storage, run, now);
    onUpdate(run);

    let shouldPause = false;
    let pauseReason = '';
    try {
      const result = await biliRequest('relation.modify', { uid: item.uid, act: 6 });
      if (result && result.code === 0) {
        item.status = 'success';
      } else {
        const numericCode = Number(result?.code);
        item.status = 'failed';
        item.errorCode = result?.code ?? 'UNKNOWN';
        item.errorMessage = result
          ? describeBiliError(result.code, result.message).slice(0, 300)
          : 'B 站没有返回有效结果。';
        if (isRiskControlCode(numericCode) || STOP_CODES.has(numericCode)) {
          shouldPause = true;
          pauseReason = `项目 ${item.uid} 触发停止条件：${item.errorMessage}`;
        }
      }
    } catch (error) {
      item.status = 'failed';
      item.errorCode = error?.code ?? 'ERROR';
      item.errorMessage = errorMessage(error);
      shouldPause = true;
      pauseReason = `项目 ${item.uid} 请求中止：${item.errorMessage}`;
    }
    saveCleanupRun(storage, run, now);
    onUpdate(run);
    if (shouldPause) {
      run.status = 'paused';
      run.stopReason = pauseReason;
      saveCleanupRun(storage, run, now);
      onUpdate(run);
      return run;
    }
  }

  run.status = pendingCleanupRunItems(run).length > 0 ? 'paused' : 'done';
  if (run.status === 'paused') run.stopReason = run.stopReason || '用户已停止任务';
  saveCleanupRun(storage, run, now);
  onUpdate(run);
  return run;
}

