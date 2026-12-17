import { STORAGE_KEYS } from './constants.js';
import {
  describeBiliError,
  isRiskControlCode,
  normalizeUid,
} from './bilibili.js';

const STOP_CODES = new Set([-101, -111]);
const MAX_BATCH_ITEMS = 200;

function nowIso(now = Date.now) {
  const value = typeof now === 'function' ? now() : now;
  return new Date(value).toISOString();
}

function touch(job, now = Date.now) {
  job.updatedAt = nowIso(now);
}

export function normalizeBatchItems(items) {
  const seen = new Set();
  const result = [];
  for (const raw of items || []) {
    let uid;
    try {
      uid = normalizeUid(raw?.uid);
    } catch {
      continue;
    }
    if (seen.has(uid)) continue;
    seen.add(uid);
    const name = String(raw?.name ?? raw?.authorName ?? '').trim().slice(0, 60) || `UID ${uid}`;
    result.push({ uid, name });
    if (result.length >= MAX_BATCH_ITEMS) break;
  }
  return result;
}

export function createBatchJob(options = {}) {
  const items = normalizeBatchItems(options.items);
  if (items.length === 0) throw new Error('没有可拉黑的候选 UP 主。');
  const timestamp = nowIso(options.now);
  return {
    version: 1,
    id: options.id || `batch-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type: 'batch-block',
    source: options.source || 'ai',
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

export function summarizeBatchJob(job) {
  const summary = { total: 0, pending: 0, running: 0, success: 0, failed: 0 };
  if (!job || !Array.isArray(job.items)) return summary;
  summary.total = job.items.length;
  for (const item of job.items) {
    if (item.status === 'success') summary.success += 1;
    else if (item.status === 'failed') summary.failed += 1;
    else if (item.status === 'running') summary.running += 1;
    else summary.pending += 1;
  }
  return summary;
}

export function pendingBatchItems(job) {
  if (!job || !Array.isArray(job.items)) return [];
  return job.items.filter((item) => item.status === 'pending');
}

export function loadBatchJob(storage) {
  const job = storage.get(STORAGE_KEYS.BATCH_JOB, null);
  if (!job || job.type !== 'batch-block' || !Array.isArray(job.items)) return null;
  return job;
}

export function saveBatchJob(storage, job, now = Date.now) {
  touch(job, now);
  storage.set(STORAGE_KEYS.BATCH_JOB, job);
  return job;
}

export function clearBatchJob(storage) {
  storage.remove(STORAGE_KEYS.BATCH_JOB);
}

/**
 * A page reload can leave the persisted job in "running" with one in-flight
 * item. Since no request survives the reload, that item is put back to pending
 * so a later confirmed resume can retry it safely.
 */
export function recoverInterruptedBatchJob(job) {
  if (!job || !Array.isArray(job.items)) return { job, changed: false };
  let changed = false;
  if (job.status === 'running') {
    job.status = 'paused';
    job.stopReason = job.stopReason || '上次任务被页面刷新或关闭中断，可继续剩余项目。';
    changed = true;
  }
  for (const item of job.items) {
    if (item.status === 'running') {
      item.status = 'pending';
      changed = true;
    }
  }
  return { job, changed };
}

/**
 * Sequentially execute pending items in a batch. Each Bilibili request is
 * awaited before the next; the trusted executor applies the global random
 * 500–4000ms delay. Stop requests take effect after the in-flight request.
 */
export async function runBatchJob(options = {}) {
  const {
    job,
    storage,
    biliRequest,
    isStopRequested = () => false,
    onUpdate = () => {},
    now = Date.now,
  } = options;
  if (!job || !Array.isArray(job.items)) throw new Error('无效的批量任务。');
  if (typeof biliRequest !== 'function') throw new Error('缺少 B 站请求函数。');
  job.status = 'running';
  job.stopReason = null;
  saveBatchJob(storage, job, now);
  onUpdate(job);

  for (const item of job.items) {
    if (item.status !== 'pending') continue;
    if (isStopRequested()) {
      job.status = 'paused';
      job.stopReason = '用户已停止任务（当前请求完成后生效）';
      saveBatchJob(storage, job, now);
      onUpdate(job);
      return job;
    }
    item.status = 'running';
    item.errorCode = null;
    item.errorMessage = null;
    saveBatchJob(storage, job, now);
    onUpdate(job);

    let shouldPause = false;
    let pauseReason = '';
    try {
      const result = await biliRequest('relation.modify', { uid: item.uid, act: 5 });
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
      item.errorMessage = String(error?.message || '请求失败').slice(0, 300);
      // Network/timeout/risk/auth errors are not safe to continue through.
      shouldPause = true;
      pauseReason = `项目 ${item.uid} 请求中止：${item.errorMessage}`;
    }
    saveBatchJob(storage, job, now);
    onUpdate(job);

    if (shouldPause) {
      job.status = 'paused';
      job.stopReason = pauseReason;
      saveBatchJob(storage, job, now);
      onUpdate(job);
      return job;
    }
  }

  job.status = pendingBatchItems(job).length > 0 ? 'paused' : 'done';
  if (job.status === 'paused') job.stopReason = job.stopReason || '用户已停止任务';
  saveBatchJob(storage, job, now);
  onUpdate(job);
  return job;
}
