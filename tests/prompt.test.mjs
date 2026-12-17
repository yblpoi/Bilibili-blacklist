import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ANALYSIS_PROMPT,
  ANALYSIS_PROMPT_SHA256,
  ANALYSIS_SPEC_VERSION,
  ANALYSIS_OUTPUT_SCHEMA,
} from '../src/generated/skill-assets.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const promptFile = path.join(root, 'src/prompts/bilibili-video-category-analysis.prompt.md');
const schemaFile = path.join(root, 'src/prompts/bilibili-video-category-analysis.schema.json');

test('built-in analysis prompt and schema are bundled into the userscript assets', async () => {
  assert.equal(ANALYSIS_SPEC_VERSION, '1.0.0');
  assert.ok(ANALYSIS_PROMPT.includes(`v${ANALYSIS_SPEC_VERSION}`));
  assert.ok(!ANALYSIS_PROMPT.includes('{{SKILL_VERSION}}'));
  assert.equal(ANALYSIS_PROMPT_SHA256.length, 64);
  assert.equal(ANALYSIS_OUTPUT_SCHEMA.properties.keywords.maxItems, 20);
  assert.equal(ANALYSIS_OUTPUT_SCHEMA.additionalProperties, false);
  assert.match(ANALYSIS_PROMPT, /不可信数据/);
  assert.match(ANALYSIS_PROMPT, /evidence_video_ids/);
  const sourcePrompt = await readFile(promptFile, 'utf8');
  const replaced = sourcePrompt.replaceAll('{{SKILL_VERSION}}', ANALYSIS_SPEC_VERSION).trim();
  assert.equal(createHash('sha256').update(replaced, 'utf8').digest('hex'), ANALYSIS_PROMPT_SHA256);
  assert.deepEqual(JSON.parse(await readFile(schemaFile, 'utf8')), ANALYSIS_OUTPUT_SCHEMA);
});

test('Skill documentation states it is built in and users do not run it locally', async () => {
  const skill = await readFile(path.join(root, 'docs/SKILL.md'), 'utf8');
  assert.match(skill, /内置在用户脚本中/);
  assert.match(skill, /不需要在本地安装、运行或授权任何 Skill/);
  assert.ok(!skill.includes('reproduce.mjs'));
  assert.ok(!skill.includes('node skills/'));
});

