import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ANALYSIS_PROMPT,
  ANALYSIS_PROMPT_SHA256,
  ANALYSIS_SPEC_VERSION,
  ANALYSIS_OUTPUT_SCHEMA,
} from '../src/generated/skill-assets.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const skillDir = path.join(root, 'skills', 'bilibili-video-category-analysis');

test('generated skill assets match versioned prompt and schema files', () => {
  assert.equal(ANALYSIS_SPEC_VERSION, '1.0.0');
  assert.ok(ANALYSIS_PROMPT.includes(`v${ANALYSIS_SPEC_VERSION}`));
  assert.ok(!ANALYSIS_PROMPT.includes('{{SKILL_VERSION}}'));
  assert.equal(ANALYSIS_PROMPT_SHA256.length, 64);
  assert.equal(ANALYSIS_OUTPUT_SCHEMA.properties.keywords.maxItems, 20);
  assert.equal(ANALYSIS_OUTPUT_SCHEMA.additionalProperties, false);
  assert.match(ANALYSIS_PROMPT, /不可信数据/);
  assert.match(ANALYSIS_PROMPT, /evidence_video_ids/);
  const skill = readFileSync(path.join(skillDir, 'SKILL.md'), 'utf8');
  assert.match(skill, /^---\nname: bilibili-video-category-analysis\n/);
  assert.match(skill, /离线复现/);
  assert.match(skill, /不可信数据/);
});

test('offline reproduce CLI outputs identical JSON for repeated runs', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'bb-skill-test-'));
  try {
    const input = {
      category_description: 'AI 绘画引流',
      samples: [
        { id: 'v1', title: 'AI 绘画一键生成教程', author_name: '画师甲', uid: '100' },
        { id: 'v2', title: '免费领取 AI 绘画提示词', author_name: '资源丙', uid: '300' },
      ],
    };
    const response = {
      summary: '标题使用 AI 绘画与一键生成话术。',
      features: ['反复出现 AI 绘画关键词', '使用免费领取等行动话术'],
      keywords: ['AI 绘画', '一键生成', '免费领取'],
      uploaders: [
        {
          uid: '100',
          name: '画师甲',
          confidence: 0.9,
          reason: '标题出现 AI 绘画与一键生成',
          evidence_video_ids: ['v1'],
        },
      ],
    };
    const inputPath = path.join(dir, 'input.json');
    const responsePath = path.join(dir, 'response.txt');
    const outputPath = path.join(dir, 'output.json');
    writeFileSync(inputPath, JSON.stringify(input));
    writeFileSync(responsePath, `\`\`\`json\n${JSON.stringify(response)}\n\`\`\``);
    const script = path.join(skillDir, 'scripts', 'reproduce.mjs');
    const first = execFileSync(process.execPath, [script, '--input', inputPath, '--response', responsePath], {
      cwd: root,
      encoding: 'utf8',
    });
    execFileSync(process.execPath, [script, '--input', inputPath, '--response', responsePath, '--output', outputPath], {
      cwd: root,
      encoding: 'utf8',
    });
    const second = readFileSync(outputPath, 'utf8');
    assert.equal(first, second);
    const parsed = JSON.parse(first);
    assert.equal(parsed.spec_version, '1.0.0');
    assert.equal(parsed.input_fingerprint.length, 64);
    assert.equal(parsed.output_fingerprint.length, 64);
    assert.equal(parsed.keywords.length, 3);
    assert.equal(parsed.uploaders.length, 1);
    assert.deepEqual(parsed.candidates.map((candidate) => candidate.uid), ['100', '300']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

