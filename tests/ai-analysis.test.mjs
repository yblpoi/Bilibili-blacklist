import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AnalysisError,
  addKeywordMatchesToCandidates,
  buildAnalysisInput,
  buildCandidates,
  canonicalJson,
  finalizeAnalysisRun,
  matchKeywordVideos,
  normalizeKeywords,
  parseKeywordLines,
  parseModelJson,
  sha256Hex,
  validateAnalysisOutput,
} from '../src/core/ai-analysis.js';

const rawSamples = [
  { uid: '100', authorName: '画师甲', title: '震惊！AI绘画一键生成爆款内容' },
  { uid: '100', authorName: '画师甲', title: 'AI 绘画零基础变现教程' },
  { uid: '200', authorName: '厨房乙', title: '每日做饭记录' },
  { uid: '300', authorName: '资源丙', title: '免费领取 AI 绘画提示词合集' },
];

function input() {
  return buildAnalysisInput({ categoryDescription: ' AI 绘画引流 / 变现内容 ', samples: rawSamples });
}

function validRaw(overrides = {}) {
  return {
    summary: '标题多用 AI 绘画、一键生成等词吸引点击。',
    features: ['反复出现 AI 绘画等主题词', '使用一键生成或免费领取等行动话术', '面向零基础变现人群'],
    keywords: ['AI 绘画', '一键生成', '免费领取'],
    uploaders: [
      {
        uid: '100',
        name: '画师甲',
        confidence: 0.86,
        reason: '两条标题都围绕 AI 绘画并带有变现或爆款话术',
        evidence_video_ids: ['v1', 'v2'],
      },
    ],
    ...overrides,
  };
}

test('buildAnalysisInput assigns deterministic ids, cleans data and dedupes', () => {
  const built = buildAnalysisInput({
    categoryDescription: ' AI   绘画 ',
    samples: [
      { uid: '100', authorName: ' 画师甲 ', title: ' 标题 一 ' },
      { uid: '100', authorName: '画师甲', title: '标题 一' },
      { uid: 'bad', authorName: '坏人', title: '无效 UID' },
      { uid: '200', authorName: '作者乙', title: '标题二' },
      { uid: '300', authorName: '作者丙', title: '标题三' },
      { uid: '400', authorName: '作者丁', title: '标题四' },
    ],
  }, { maxSamples: 3 });
  assert.equal(built.category_description, 'AI 绘画');
  assert.deepEqual(
    built.samples.map((sample) => [sample.id, sample.uid, sample.title]),
    [['v1', '100', '标题 一'], ['v2', '200', '标题二'], ['v3', '300', '标题三']],
  );
  assert.equal(built.samples[0].author_name, '画师甲');
  assert.throws(
    () => buildAnalysisInput({ categoryDescription: 'AI 绘画', samples: [] }),
    (error) => error instanceof AnalysisError && error.code === 'NO_SAMPLES',
  );
  assert.throws(
    () => buildAnalysisInput({ categoryDescription: 'x', samples: rawSamples }),
    (error) => error.code === 'INVALID_CATEGORY',
  );
});

test('canonical JSON and SHA-256 are stable for key-order variations', async () => {
  const a = canonicalJson({ b: 1, a: [2, { d: 4, c: 3 }] });
  const b = canonicalJson({ a: [2, { c: 3, d: 4 }], b: 1 });
  assert.equal(a, b);
  assert.equal(
    await sha256Hex('abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );
});

test('parseModelJson accepts plain JSON or fenced JSON with surrounding text', () => {
  assert.deepEqual(parseModelJson('{"a":1}'), { a: 1 });
  assert.deepEqual(parseModelJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseModelJson('分析如下：\n{"a":{"b":2}}\n以上。'), { a: { b: 2 } });
  assert.throws(() => parseModelJson('no json'), (error) => error.code === 'INVALID_JSON');
  assert.throws(() => parseModelJson('```json\n{a:1}\n```'), (error) => error.code === 'INVALID_JSON');
  assert.throws(() => parseModelJson('   '), (error) => error.code === 'EMPTY_RESPONSE');
});

test('keyword normalization filters generic/duplicate/invalid model terms', () => {
  assert.deepEqual(
    normalizeKeywords(['AI 绘画', 'ai  绘画', '视频', 'B站', '一键生成', 'x', '<script>', '免费领取', 'AI 绘画'], { filterGeneric: true }),
    ['AI 绘画', '一键生成', '免费领取'],
  );
  assert.deepEqual(
    parseKeywordLines('AI 绘画\nAI 绘画\n\n视频\n单\n免费领取'),
    { keywords: ['AI 绘画', '免费领取'], dropped: 2 },
  );
  // The exact input is preserved in order; full-width characters are NFKC-normalized.
  assert.deepEqual(normalizeKeywords(['ＡＩ 绘画', '一键生成', '免费领取'], { filterGeneric: true }), ['AI 绘画', '一键生成', '免费领取']);
});

test('validateAnalysisOutput keeps only grounded candidates and merges duplicates', () => {
  const built = input();
  const raw = validRaw({
    uploaders: [
      {
        uid: '100',
        name: '画师甲',
        confidence: 0.82,
        reason: '标题出现 AI 绘画',
        evidence_video_ids: ['v1', 'v3', 'not-a-sample', 'v1'],
        extra_field: 'ignored',
      },
      {
        uid: '100',
        name: '画师甲',
        confidence: 0.93,
        reason: '两条标题分别出现 AI 绘画、爆款和一键生成等话术',
        evidence_video_ids: ['v2'],
      },
      { uid: '999', name: '不存在', confidence: 0.9, reason: '伪造 UID', evidence_video_ids: ['v1'] },
      { uid: '200', name: '画师甲', confidence: 0.9, reason: '名字与 UID 不匹配', evidence_video_ids: ['v2'] },
      { uid: '300', name: '资源丙', confidence: 0.9, reason: '证据属于别人', evidence_video_ids: ['v1'] },
      { uid: '300', name: '资源丙', confidence: 0.7, reason: '无有效证据', evidence_video_ids: [] },
      { uid: '200', name: '厨房乙', confidence: 0.5, reason: '标题不相关', evidence_video_ids: ['v3'] },
    ],
  });
  const { result, warnings } = validateAnalysisOutput(raw, built.samples);
  assert.equal(result.uploaders.length, 2);
  const ai = result.uploaders.find((item) => item.uid === '100');
  assert.equal(ai.name, '画师甲');
  assert.equal(ai.confidence, 0.93);
  assert.deepEqual(ai.evidence_video_ids, ['v1', 'v2']);
  assert.match(ai.reason, /两条标题/);
  assert.ok(!('extra_field' in ai));
  const other = result.uploaders.find((item) => item.uid === '200');
  assert.equal(other.name, '厨房乙');
  assert.equal(warnings.dropped_uploaders, 4);
  assert.deepEqual(result.keywords, ['AI 绘画', '一键生成', '免费领取']);
});

test('validateAnalysisOutput rejects too few features/keywords and filters generic terms', () => {
  const samples = input().samples;
  assert.throws(
    () => validateAnalysisOutput(validRaw({ features: ['只有一条'] }), samples),
    (error) => error.code === 'INVALID_OUTPUT',
  );
  assert.throws(
    () => validateAnalysisOutput(validRaw({ keywords: ['视频', 'B站', 'AI 绘画'] }), samples),
    (error) => error.code === 'INVALID_OUTPUT',
  );
  const { result, warnings } = validateAnalysisOutput(
    validRaw({ keywords: ['视频', 'AI 绘画', '一键生成', '免费领取', 'ai 绘画'] }),
    samples,
  );
  assert.deepEqual(result.keywords, ['AI 绘画', '一键生成', '免费领取']);
  assert.equal(warnings.dropped_keywords, 2);
});

test('keyword matching is literal, NFKC/case/whitespace normalized and grouped by UID', () => {
  const built = input();
  const matches = matchKeywordVideos(built.samples, ['ＡＩ 绘画', '免费领取', '不存在词']);
  assert.deepEqual(
    matches.videoMatches.map((item) => [item.video_id, item.uid, item.keywords]),
    [
      ['v1', '100', ['AI 绘画']],
      ['v2', '100', ['AI 绘画']],
      ['v4', '300', ['AI 绘画', '免费领取']],
    ],
  );
  assert.deepEqual(
    matches.uploaderMatches.map((group) => [group.uid, group.keywords]),
    [['100', ['AI 绘画']], ['300', ['AI 绘画', '免费领取']]],
  );
});

test('buildCandidates merges AI and keyword sources in deterministic order', () => {
  const built = input();
  const validated = validateAnalysisOutput(validRaw(), built.samples).result;
  const keywordMatches = matchKeywordVideos(
    [...built.samples, { id: 'v5', uid: '400', author_name: '新作者', title: '一键生成工具合集' }],
    validated.keywords,
  );
  const candidates = buildCandidates({
    uploaders: validated.uploaders,
    keywordMatches,
    samples: [...built.samples, { id: 'v5', title: '一键生成工具合集', author_name: '新作者', uid: '400' }],
  });
  assert.deepEqual(candidates.map((candidate) => candidate.uid), ['100', '300', '400']);
  const first = candidates[0];
  assert.deepEqual(first.sources, ['ai', 'keyword']);
  assert.equal(first.ai_confidence, 0.86);
  assert.equal(first.evidence.find((item) => item.video_id === 'v2').matched_keywords[0], 'AI 绘画');
  const keywordOnly = candidates[1];
  assert.deepEqual(keywordOnly.sources, ['keyword']);
  assert.equal(keywordOnly.ai_confidence, null);
  assert.match(keywordOnly.reason, /标题命中关键词/);
  assert.equal(candidates[2].name, '新作者');
});

test('addKeywordMatchesToCandidates adds hits without mutating AI fields', () => {
  const built = input();
  const validated = validateAnalysisOutput(validRaw(), built.samples).result;
  const candidates = buildCandidates({
    uploaders: validated.uploaders,
    keywordMatches: { uploaderMatches: [] },
    samples: built.samples,
  });
  const updated = addKeywordMatchesToCandidates(
    candidates,
    [...rawSamples, { uid: '500', authorName: '另一作者', title: 'ai  绘画 新教程' }],
    ['AI 绘画', '免费领取'],
  );
  assert.deepEqual(updated.map((candidate) => candidate.uid), ['100', '300', '500']);
  const first = updated.find((candidate) => candidate.uid === '100');
  assert.equal(first.ai_confidence, 0.86);
  assert.ok(first.sources.includes('keyword'));
  assert.equal(first.sources.filter((source) => source === 'keyword').length, 1);
  const newOne = updated.find((candidate) => candidate.uid === '500');
  assert.equal(newOne.sources[0], 'keyword');
  // Original candidate objects were not mutated.
  assert.deepEqual(candidates[0].sources, ['ai']);
});

test('finalizeAnalysisRun is deterministic for identical input/response and records fingerprints', async () => {
  const built = input();
  const rawText = JSON.stringify(validRaw());
  const options = {
    rawText,
    input: built,
    specVersion: '1.0.0',
    meta: {
      protocol: 'openai-chat',
      endpoint: 'https://api.example.test/v1',
      model: 'test-model',
      effort: 'medium',
      sampleScope: 'manual',
      createdAt: '2026-12-17T00:00:00.000Z',
    },
  };
  const first = await finalizeAnalysisRun(options);
  const second = await finalizeAnalysisRun(options);
  assert.deepEqual(first, second);
  assert.equal(first.spec_version, '1.0.0');
  assert.equal(first.host, 'api.example.test');
  assert.equal(first.protocol, 'openai-chat');
  assert.equal(first.sample_count, 4);
  assert.equal(first.sample_scope, 'manual');
  assert.equal(first.input_fingerprint.length, 64);
  assert.equal(first.output_fingerprint.length, 64);
  assert.equal(first.candidates.length, 2);
  assert.equal(first.candidates[0].uid, '100');
  assert.equal(first.candidates[1].uid, '300');
  const changed = await finalizeAnalysisRun({
    ...options,
    rawText: JSON.stringify(validRaw({ summary: '另一段总结。' })),
  });
  assert.equal(changed.input_fingerprint, first.input_fingerprint);
  assert.notEqual(changed.output_fingerprint, first.output_fingerprint);
});
