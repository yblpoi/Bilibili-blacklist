import test from 'node:test';
import assert from 'node:assert/strict';
import {
  keywordsToText,
  loadKeywords,
  mergeKeywords,
  saveKeywords,
  saveKeywordsFromText,
} from '../src/core/keywords.js';
import { createMemoryStorage } from '../src/core/storage.js';

test('keyword store dedupes, preserves order and accumulates generated terms', () => {
  const storage = createMemoryStorage();
  assert.deepEqual(loadKeywords(storage), []);
  assert.deepEqual(
    saveKeywords(storage, ['AI 绘画', 'ai  绘画', '一键生成', 'AI 绘画', 'x']),
    ['AI 绘画', '一键生成'],
  );
  assert.deepEqual(loadKeywords(storage), ['AI 绘画', '一键生成']);
  assert.equal(keywordsToText(loadKeywords(storage)), 'AI 绘画\n一键生成');

  const merged = mergeKeywords(storage, ['一键生成', '免费领取', '提示词']);
  assert.deepEqual(merged.keywords, ['AI 绘画', '一键生成', '免费领取', '提示词']);
  assert.deepEqual(merged.added, ['免费领取', '提示词']);
  assert.deepEqual(loadKeywords(storage), merged.keywords);
});

test('user-edited keyword text reports dropped invalid lines', () => {
  const storage = createMemoryStorage();
  const result = saveKeywordsFromText(storage, `AI 绘画\n\n单\n一键生成\nAI 绘画\n${'a'.repeat(31)}`);
  assert.deepEqual(result.keywords, ['AI 绘画', '一键生成']);
  assert.equal(result.dropped, 2);
  assert.deepEqual(loadKeywords(storage), result.keywords);
});
