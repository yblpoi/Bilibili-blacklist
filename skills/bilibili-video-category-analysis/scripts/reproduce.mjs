#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { finalizeAnalysisRun } from '../../../src/core/ai-analysis.js';
import { ANALYSIS_SPEC_VERSION } from '../../../src/generated/skill-assets.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

function parseArgs(argv) {
  const args = { input: '', response: '', output: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    if (key === '--input' || key === '--response' || key === '--output') {
      args[key.slice(2)] = argv[++i] || '';
    } else if (key === '--help' || key === '-h') {
      args.help = true;
    } else {
      throw new Error(`未知参数：${key}`);
    }
  }
  return args;
}

function usage() {
  return [
    '用法：node skills/bilibili-video-category-analysis/scripts/reproduce.mjs \\',
    '        --input input.json --response model-response.txt [--output result.json]',
  ].join('\n');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(usage());
    return;
  }
  if (!args.input || !args.response) {
    throw new Error(`缺少 --input 或 --response。\n${usage()}`);
  }
  const inputPath = path.resolve(process.cwd(), args.input);
  const responsePath = path.resolve(process.cwd(), args.response);
  const input = JSON.parse(await readFile(inputPath, 'utf8'));
  const responseText = await readFile(responsePath, 'utf8');
  if (!input || !Array.isArray(input.samples)) {
    throw new Error('输入 JSON 需要包含 category_description 与 samples 数组。');
  }
  const record = await finalizeAnalysisRun({
    rawText: responseText,
    input,
    specVersion: ANALYSIS_SPEC_VERSION,
    meta: {
      protocol: 'reproduce',
      endpoint: '',
      host: '',
      model: 'recorded-response',
      effort: 'off',
      sampleScope: 'manual',
      createdAt: '1970-01-01T00:00:00.000Z',
    },
  });
  const result = {
    spec_version: record.spec_version,
    input_fingerprint: record.input_fingerprint,
    output_fingerprint: record.output_fingerprint,
    summary: record.summary,
    features: record.features,
    keywords: record.keywords,
    uploaders: record.uploaders,
    candidates: record.candidates,
    warnings: record.warnings,
  };
  const serialized = `${JSON.stringify(result, null, 2)}\n`;
  if (args.output) {
    await writeFile(path.resolve(process.cwd(), args.output), serialized, 'utf8');
  } else {
    process.stdout.write(serialized);
  }
}

main().catch((error) => {
  console.error(`reproduce 失败：${error?.message || error}`);
  process.exitCode = 1;
});
