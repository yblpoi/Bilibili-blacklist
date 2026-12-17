import {
  MAX_ANALYSIS_KEYWORDS,
  MAX_CATEGORY_DESCRIPTION_LENGTH,
  MAX_PAGE_SAMPLES,
  MAX_SAMPLE_AUTHOR_LENGTH,
  MAX_SAMPLE_TITLE_LENGTH,
} from './constants.js';
import { normalizeUid } from './bilibili.js';
import { validateCategoryDescription } from './page-data.js';

export class AnalysisError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AnalysisError';
    this.code = code;
  }
}

const ZERO_WIDTH_RE = /[\u200b-\u200d\u2060\ufeff]/g;
const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const GENERIC_KEYWORDS = new Set([
  '视频',
  '视频内容',
  '内容',
  '投稿',
  'up',
  'up主',
  'b站',
  'bilibili',
  '哔哩哔哩',
  '作者',
  '博主',
]);

export function normalizeDisplayText(value, maxLength = Infinity) {
  let text = String(value ?? '')
    .normalize('NFKC')
    .replace(ZERO_WIDTH_RE, '')
    .replace(CONTROL_RE, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (Number.isFinite(maxLength) && text.length > maxLength) {
    text = text.slice(0, maxLength).trim();
  }
  return text;
}

export function normalizeForCompare(value) {
  return normalizeDisplayText(value).toLowerCase();
}

export function normalizeKeyword(value) {
  return normalizeDisplayText(value).toLowerCase();
}

export function isKeywordUsable(value, options = {}) {
  const normalized = normalizeDisplayText(value).replace(/^["'`“”‘’]+|["'`“”‘’]+$/g, '').trim();
  const length = normalized.length;
  if (length < 2 || length > 30) return false;
  if (options.filterGeneric && GENERIC_KEYWORDS.has(normalizeKeyword(normalized))) return false;
  if (/[<>]/.test(normalized)) return false;
  return true;
}

/**
 * Normalize a keyword list, dedupe by folded form and preserve first-seen order.
 * Filtering of over-broad terms is applied to model output, not user-edited lists.
 */
export function normalizeKeywords(rawList, options = {}) {
  if (!Array.isArray(rawList)) return [];
  const max = options.max ?? MAX_ANALYSIS_KEYWORDS;
  const filterGeneric = Boolean(options.filterGeneric);
  const seen = new Set();
  const result = [];
  for (const raw of rawList) {
    if (typeof raw !== 'string') continue;
    const display = normalizeDisplayText(raw).replace(/^["'`“”‘’]+|["'`“”‘’]+$/g, '').trim();
    if (!isKeywordUsable(display, { filterGeneric })) continue;
    const key = normalizeKeyword(display);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(display);
    if (result.length >= max) break;
  }
  return result;
}

export function parseKeywordLines(text) {
  const result = [];
  const seen = new Set();
  let dropped = 0;
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const display = normalizeDisplayText(trimmed).replace(/^["'`“”‘’]+|["'`“”‘’]+$/g, '').trim();
    if (!isKeywordUsable(display, { filterGeneric: true })) {
      dropped += 1;
      continue;
    }
    const key = normalizeKeyword(display);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(display);
  }
  return { keywords: result, dropped };
}

export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') {
    const serialized = JSON.stringify(value);
    return serialized === undefined ? 'null' : serialized;
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  const keys = Object.keys(value)
    .filter((key) => value[key] !== undefined)
    .sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
}

export async function sha256Hex(text) {
  const data = new TextEncoder().encode(String(text));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function buildAnalysisInput(input, options = {}) {
  const checked = validateCategoryDescription(input?.categoryDescription);
  if (!checked.ok) throw new AnalysisError('INVALID_CATEGORY', checked.error);
  if (checked.value.length > MAX_CATEGORY_DESCRIPTION_LENGTH) {
    throw new AnalysisError('INVALID_CATEGORY', '类别描述过长。');
  }
  const rawSamples = Array.isArray(input?.samples) ? input.samples : [];
  const maxSamples = options.maxSamples ?? MAX_PAGE_SAMPLES;
  const seen = new Set();
  const samples = [];
  for (const raw of rawSamples) {
    if (!raw || typeof raw !== 'object') continue;
    let uid;
    try {
      uid = normalizeUid(raw.uid);
    } catch {
      continue;
    }
    const title = normalizeDisplayText(raw.title, MAX_SAMPLE_TITLE_LENGTH);
    const author = normalizeDisplayText(
      raw.authorName ?? raw.author_name ?? raw.name,
      MAX_SAMPLE_AUTHOR_LENGTH,
    );
    if (!title || !author) continue;
    const dedupeKey = `${uid}\u0000${normalizeForCompare(title)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    samples.push({
      id: `v${samples.length + 1}`,
      title,
      author_name: author,
      uid,
    });
    if (samples.length >= maxSamples) break;
  }
  if (samples.length === 0) {
    throw new AnalysisError('NO_SAMPLES', '没有可用于分析的有效样片。请刷新当前页后重试。');
  }
  return {
    category_description: checked.value,
    samples,
  };
}

export function parseModelJson(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new AnalysisError('EMPTY_RESPONSE', '模型没有返回内容。');
  }
  const text = rawText.replace(/^\ufeff/, '').trim();
  const first = text.indexOf('{');
  const last = text.lastIndexOf('}');
  if (first < 0 || last <= first) {
    throw new AnalysisError('INVALID_JSON', '模型输出中没有 JSON 对象。');
  }
  let parsed;
  try {
    parsed = JSON.parse(text.slice(first, last + 1));
  } catch {
    throw new AnalysisError('INVALID_JSON', '模型输出不是有效的 JSON，无法生成可复现结果。');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new AnalysisError('INVALID_JSON', '模型输出的 JSON 顶层必须是对象。');
  }
  return parsed;
}

function sampleIndexById(samples) {
  const map = new Map();
  for (let i = 0; i < samples.length; i += 1) {
    const sample = samples[i];
    map.set(String(sample.id), { ...sample, index: i });
  }
  return map;
}

function sortEvidenceIds(ids, sampleById) {
  return [...new Set(ids)]
    .filter((id) => sampleById.has(id))
    .sort((a, b) => sampleById.get(a).index - sampleById.get(b).index);
}

/**
 * Strictly validate and normalize the model's JSON object against the samples.
 * Hallucinated uploaders, UID/name mismatches, foreign evidence ids and
 * duplicates are dropped or merged; the result is deterministic.
 */
export function validateAnalysisOutput(raw, samples) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new AnalysisError('INVALID_OUTPUT', '模型输出结构无效。');
  }
  const sampleById = sampleIndexById(samples);
  const warnings = {
    dropped_uploaders: 0,
    dropped_keywords: 0,
    dropped_features: 0,
    truncated_uploaders: 0,
  };

  const summary = normalizeDisplayText(raw.summary, 600);
  if (!summary) throw new AnalysisError('INVALID_OUTPUT', '模型输出缺少 summary。');

  const features = [];
  const seenFeatures = new Set();
  const rawFeatures = Array.isArray(raw.features) ? raw.features : [];
  for (const value of rawFeatures) {
    if (typeof value !== 'string') continue;
    const feature = normalizeDisplayText(value, 120);
    if (feature.length < 2) {
      warnings.dropped_features += 1;
      continue;
    }
    const key = normalizeForCompare(feature);
    if (seenFeatures.has(key)) {
      warnings.dropped_features += 1;
      continue;
    }
    if (features.length >= 8) {
      warnings.dropped_features += 1;
      continue;
    }
    seenFeatures.add(key);
    features.push(feature);
  }
  if (features.length < 2) {
    throw new AnalysisError('INVALID_OUTPUT', '模型输出的 features 少于 2 条，无法形成稳定特征。');
  }

  const rawKeywords = Array.isArray(raw.keywords) ? raw.keywords : [];
  const keywords = normalizeKeywords(rawKeywords, {
    max: MAX_ANALYSIS_KEYWORDS,
    filterGeneric: true,
  });
  warnings.dropped_keywords = Math.max(0, rawKeywords.length - keywords.length);
  if (keywords.length < 3) {
    throw new AnalysisError('INVALID_OUTPUT', '模型输出的有效关键词少于 3 个。');
  }

  if (!Array.isArray(raw.uploaders)) {
    throw new AnalysisError('INVALID_OUTPUT', '模型输出的 uploaders 必须是数组。');
  }

  const merged = new Map();
  for (const item of raw.uploaders) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      warnings.dropped_uploaders += 1;
      continue;
    }
    let uid;
    try {
      uid = normalizeUid(item.uid);
    } catch {
      warnings.dropped_uploaders += 1;
      continue;
    }
    const uidSamples = samples.filter((sample) => sample.uid === uid);
    if (uidSamples.length === 0) {
      warnings.dropped_uploaders += 1;
      continue;
    }
    const proposedName = normalizeDisplayText(item.name, 60);
    const matchingSamples = uidSamples.filter(
      (sample) => normalizeForCompare(sample.author_name) === normalizeForCompare(proposedName),
    );
    if (!proposedName || matchingSamples.length === 0) {
      warnings.dropped_uploaders += 1;
      continue;
    }
    const canonicalName = matchingSamples[0].author_name;
    const rawEvidence = Array.isArray(item.evidence_video_ids)
      ? item.evidence_video_ids
      : [];
    const validEvidence = sortEvidenceIds(
      rawEvidence
        .filter((value) => typeof value === 'string')
        .filter((id) => {
          const sample = sampleById.get(id);
          return Boolean(sample && sample.uid === uid);
        }),
      sampleById,
    ).slice(0, 8);
    if (validEvidence.length === 0) {
      warnings.dropped_uploaders += 1;
      continue;
    }
    const reason = normalizeDisplayText(item.reason, 240);
    if (!reason || reason.length < 2) {
      warnings.dropped_uploaders += 1;
      continue;
    }
    const confidenceRaw = Number(item.confidence);
    const confidence = Number.isFinite(confidenceRaw)
      ? Math.min(1, Math.max(0, confidenceRaw))
      : 0.5;

    const existing = merged.get(uid);
    if (existing) {
      existing.evidence_video_ids = sortEvidenceIds(
        [...existing.evidence_video_ids, ...validEvidence],
        sampleById,
      );
      existing.confidence = Math.max(existing.confidence, confidence);
      if (reason.length > existing.reason.length) existing.reason = reason;
    } else {
      merged.set(uid, {
        uid,
        name: canonicalName,
        confidence,
        reason,
        evidence_video_ids: validEvidence,
      });
    }
  }

  const uploaders = Array.from(merged.values());
  if (uploaders.length > 40) {
    warnings.truncated_uploaders = uploaders.length - 40;
    uploaders.length = 40;
  }

  return {
    result: { summary, features, keywords, uploaders },
    warnings,
  };
}

/**
 * Normalize page/AI samples for matching and find literal keyword hits in
 * titles. No regex, no hidden cards, no network requests.
 */
export function matchKeywordVideos(samples, keywords) {
  const normalizedKeywords = normalizeKeywords(keywords, {
    max: Number.MAX_SAFE_INTEGER,
    filterGeneric: false,
  }).map((term) => ({ term, folded: normalizeKeyword(term) }));
  const videoMatches = [];
  const byUid = new Map();
  if (normalizedKeywords.length === 0) {
    return { videoMatches, uploaderMatches: [] };
  }
  let index = 0;
  for (const sample of samples || []) {
    index += 1;
    if (!sample || typeof sample !== 'object') continue;
    const uidRaw = sample.uid;
    let uid;
    try {
      uid = normalizeUid(uidRaw);
    } catch {
      continue;
    }
    const title = normalizeDisplayText(sample.title);
    const name = normalizeDisplayText(sample.authorName ?? sample.author_name ?? sample.name, 60);
    if (!title || !name) continue;
    const normalizedTitle = title.toLowerCase();
    const compactTitle = normalizedTitle.replace(/\s+/g, '');
    const matched = normalizedKeywords
      .filter((entry) => compactTitle.includes(entry.folded.replace(/\s+/g, '')))
      .map((entry) => entry.term);
    if (matched.length === 0) continue;
    const videoId =
      typeof sample.id === 'string' && sample.id
        ? sample.id
        : typeof sample.video_id === 'string' && sample.video_id
          ? sample.video_id
          : `p${index}`;
    const record = { video_id: videoId, uid, name, title, keywords: matched };
    videoMatches.push(record);
    let group = byUid.get(uid);
    if (!group) {
      group = { uid, name, videoMatches: [], keywords: [] };
      byUid.set(uid, group);
    }
    group.videoMatches.push(record);
    for (const keyword of matched) {
      if (!group.keywords.some((item) => normalizeKeyword(item) === normalizeKeyword(keyword))) {
        group.keywords.push(keyword);
      }
    }
  }
  return {
    videoMatches,
    uploaderMatches: Array.from(byUid.values()),
  };
}

export function compareUid(a, b) {
  try {
    const left = BigInt(String(a));
    const right = BigInt(String(b));
    return left < right ? -1 : left > right ? 1 : 0;
  } catch {
    return String(a).localeCompare(String(b));
  }
}

export function sortCandidates(candidates) {
  return [...candidates].sort((a, b) => {
    const aHasAi = Number.isFinite(a.ai_confidence);
    const bHasAi = Number.isFinite(b.ai_confidence);
    if (aHasAi !== bHasAi) return aHasAi ? -1 : 1;
    if (aHasAi && bHasAi && a.ai_confidence !== b.ai_confidence) {
      return b.ai_confidence - a.ai_confidence;
    }
    return compareUid(a.uid, b.uid);
  });
}

function evidenceFromSamples(ids, sampleById, keywordGroup) {
  const keywordByVideo = new Map(
    (keywordGroup?.videoMatches || []).map((match) => [match.video_id, match.keywords]),
  );
  return ids.map((id) => {
    const sample = sampleById.get(id);
    return {
      video_id: id,
      title: sample?.title || '',
      matched_keywords: keywordByVideo.get(id) || [],
    };
  });
}

/**
 * Build UI-ready candidates by merging validated AI uploaders and local
 * keyword hits. Every union member keeps its sources and sorted evidence.
 */
export function buildCandidates({ uploaders, keywordMatches, samples }) {
  const sampleById = sampleIndexById(samples);
  const keywordByUid = new Map(
    (keywordMatches?.uploaderMatches || []).map((group) => [group.uid, group]),
  );
  const candidates = new Map();

  for (const uploader of uploaders || []) {
    const keywordGroup = keywordByUid.get(uploader.uid);
    const evidence = evidenceFromSamples(
      uploader.evidence_video_ids,
      sampleById,
      keywordGroup,
    );
    const extraVideos = (keywordGroup?.videoMatches || []).filter(
      (match) => !uploader.evidence_video_ids.includes(match.video_id),
    );
    for (const extra of extraVideos) {
      evidence.push({
        video_id: extra.video_id,
        title: extra.title,
        matched_keywords: extra.keywords,
      });
    }
    candidates.set(uploader.uid, {
      uid: uploader.uid,
      name: uploader.name,
      sources: keywordGroup ? ['ai', 'keyword'] : ['ai'],
      ai_confidence: uploader.confidence,
      reason: uploader.reason,
      keywords: keywordGroup ? [...keywordGroup.keywords] : [],
      evidence,
    });
  }

  for (const group of keywordMatches?.uploaderMatches || []) {
    if (candidates.has(group.uid)) continue;
    candidates.set(group.uid, {
      uid: group.uid,
      name: group.name,
      sources: ['keyword'],
      ai_confidence: null,
      reason: `标题命中关键词：${group.keywords.join('、')}`.slice(0, 240),
      keywords: [...group.keywords],
      evidence: group.videoMatches.map((match) => ({
        video_id: match.video_id,
        title: match.title,
        matched_keywords: [...match.keywords],
      })),
    });
  }

  return sortCandidates(Array.from(candidates.values()));
}

/**
 * Re-run local keyword matching against the current page and merge any new
 * hits into existing candidates without touching AI evidence/fingerprints.
 */
export function addKeywordMatchesToCandidates(candidates, samples, keywords) {
  const keywordMatches = matchKeywordVideos(samples, keywords);
  const existingByUid = new Map(
    (candidates || []).map((candidate) => [candidate.uid, structuredClone(candidate)]),
  );
  for (const group of keywordMatches.uploaderMatches) {
    const existing = existingByUid.get(group.uid);
    if (!existing) {
      existingByUid.set(group.uid, {
        uid: group.uid,
        name: group.name,
        sources: ['keyword'],
        ai_confidence: null,
        reason: `标题命中关键词：${group.keywords.join('、')}`.slice(0, 240),
        keywords: [...group.keywords],
        evidence: group.videoMatches.map((match) => ({
          video_id: match.video_id,
          title: match.title,
          matched_keywords: [...match.keywords],
        })),
      });
      continue;
    }
    if (!existing.sources.includes('keyword')) existing.sources.push('keyword');
    existing.keywords = existing.keywords || [];
    for (const term of group.keywords) {
      if (!existing.keywords.some((item) => normalizeKeyword(item) === normalizeKeyword(term))) {
        existing.keywords.push(term);
      }
    }
    existing.evidence = existing.evidence || [];
    for (const match of group.videoMatches) {
      const same = existing.evidence.find(
        (evidence) =>
          normalizeForCompare(evidence.title) === normalizeForCompare(match.title),
      );
      if (same) {
        same.matched_keywords = same.matched_keywords || [];
        for (const term of match.keywords) {
          if (!same.matched_keywords.some((item) => normalizeKeyword(item) === normalizeKeyword(term))) {
            same.matched_keywords.push(term);
          }
        }
      } else {
        existing.evidence.push({
          video_id: match.video_id,
          title: match.title,
          matched_keywords: [...match.keywords],
        });
      }
    }
  }
  return sortCandidates(Array.from(existingByUid.values()));
}

export function hostFromEndpoint(endpoint) {
  if (!endpoint) return '';
  try {
    return new URL(endpoint).host;
  } catch {
    return '';
  }
}

/**
 * Parse raw model text and produce the versioned, reproducible record saved by
 * the userscript (and emitted by the offline reproduce tool).
 */
export async function finalizeAnalysisRun(options = {}) {
  const { rawText, input, specVersion } = options;
  const meta = options.meta || {};
  if (!Array.isArray(input?.samples) || input.samples.length === 0) {
    throw new AnalysisError('INVALID_INPUT', '分析输入缺少样片。');
  }
  const parsed = parseModelJson(rawText);
  const { result, warnings } = validateAnalysisOutput(parsed, input.samples);
  const keywordMatches = matchKeywordVideos(input.samples, result.keywords);
  const candidates = buildCandidates({
    uploaders: result.uploaders,
    keywordMatches,
    samples: input.samples,
  });
  const inputFingerprint = await sha256Hex(canonicalJson(input));
  const outputFingerprint = await sha256Hex(canonicalJson(result));
  const host =
    meta.host ||
    hostFromEndpoint(meta.endpoint || '') ||
    (meta.protocol === 'reproduce' ? '' : '');
  return {
    version: 1,
    spec_version: specVersion || '',
    input_fingerprint: inputFingerprint,
    output_fingerprint: outputFingerprint,
    protocol: meta.protocol || '',
    host,
    model: meta.model || '',
    effort: meta.effort || 'off',
    sample_scope: meta.sampleScope || 'page',
    sample_count: input.samples.length,
    category_description: input.category_description,
    created_at: meta.createdAt || new Date().toISOString(),
    summary: result.summary,
    features: result.features,
    keywords: result.keywords,
    uploaders: result.uploaders,
    candidates,
    warnings,
  };
}
