import { createHash } from 'node:crypto';
import { access, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const checks = [];

async function check(name, fn) {
  try {
    await fn();
    checks.push(name);
  } catch (error) {
    failures.push(`${name}: ${error?.message || error}`);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function exists(relative) {
  await access(path.join(root, relative));
}

const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const constants = await readFile(path.join(root, 'src/core/constants.js'), 'utf8');
const promptFile = 'src/prompts/bilibili-video-category-analysis.prompt.md';
const schemaFile = 'src/prompts/bilibili-video-category-analysis.schema.json';
const built = path.join(root, 'dist/bilibili-blacklist.user.js');

await check('required repository files exist', async () => {
  for (const file of [
    '.gitignore',
    '.gitattributes',
    'README.md',
    'LICENSE',
    'package-lock.json',
    'docs/PLAN.md',
    'docs/ARCHITECTURE.md',
    'docs/SKILL.md',
    'docs/LIMITATIONS.md',
    'docs/README.md',
    promptFile,
    schemaFile,
    'src/generated/skill-assets.js',
    'dist/bilibili-blacklist.user.js',
  ]) {
    await exists(file);
  }
});

await check('version is consistent across package, constants and built userscript', async () => {
  const expected = pkg.version;
  assert(/^\d+\.\d+\.\d+$/.test(expected), 'package.json version is not semver');
  assert(
    constants.includes(`export const APP_VERSION = '${expected}';`),
    'src/core/constants.js APP_VERSION does not match package.json',
  );
  const dist = await readFile(built, 'utf8');
  assert(dist.startsWith('// ==UserScript==\n'), 'dist metadata header missing');
  assert(dist.includes(`// @version      ${expected}\n`), 'dist @version does not match package.json');
  for (const directive of [
    '// @match        https://www.bilibili.com/*',
    '// @match        https://search.bilibili.com/*',
    '// @match        https://account.bilibili.com/account/blacklist*',
    '// @run-at       document-start',
    '// @grant        GM_getValue',
    '// @grant        GM_setValue',
    '// @grant        GM_xmlhttpRequest',
    '// @connect      *',
  ]) {
    assert(dist.includes(directive), `dist metadata missing: ${directive}`);
  }
  assert(dist.length > 100_000, 'dist bundle unexpectedly small');
  assert(!dist.includes('AI 分析模块将在下一个功能迭代启用'), 'placeholder text leaked into dist');
  assert(!dist.includes('清理模块将在后续功能迭代启用'), 'placeholder text leaked into dist');
});

await check('generated prompt assets are in sync with built-in prompt and schema', async () => {
  const promptTemplate = await readFile(path.join(root, promptFile), 'utf8');
  const version = /ANALYSIS_SPEC_VERSION = '([^']+)'/.exec(constants)?.[1];
  assert(version, 'ANALYSIS_SPEC_VERSION missing');
  const prompt = promptTemplate.replaceAll('{{SKILL_VERSION}}', version).trim();
  const promptSha = createHash('sha256').update(prompt, 'utf8').digest('hex');
  const generated = await readFile(path.join(root, 'src/generated/skill-assets.js'), 'utf8');
  assert(generated.includes(JSON.stringify(promptSha)), 'generated prompt SHA-256 is stale; run npm run generate:skill');
  assert(!prompt.includes('{{SKILL_VERSION}}'), 'prompt version placeholder was not replaced');
  const schema = JSON.parse(await readFile(path.join(root, schemaFile), 'utf8'));
  assert(schema.additionalProperties === false, 'output schema must disallow extra top-level fields');
  assert(schema.properties.keywords.maxItems === 20, 'keyword maxItems should be 20');
  const skill = await readFile(path.join(root, 'docs/SKILL.md'), 'utf8');
  assert(skill.includes('内置在用户脚本中'), 'docs/SKILL.md should explain the built-in prompt');
  assert(skill.includes(`当前分析规范版本：\`${version}\``), 'docs/SKILL.md version is out of sync');
  assert(!skill.includes('reproduce.mjs'), 'docs/SKILL.md must not instruct users to run a local skill script');
});

await check('license is AGPL-3.0-only in package and LICENSE file', async () => {
  assert(pkg.license === 'AGPL-3.0-only', 'package.json license should be AGPL-3.0-only');
  const license = await readFile(path.join(root, 'LICENSE'), 'utf8');
  assert(license.includes('GNU AFFERO GENERAL PUBLIC LICENSE'), 'LICENSE does not contain AGPL text');
  assert(license.includes('Version 3, 19 November 2007'), 'LICENSE is not AGPL version 3');
});

await check('root directory has no ad-hoc temporary files', async () => {
  const allowed = new Set([
    '.git', '.gitattributes', '.gitignore', '.tmp', 'LICENSE', 'README.md',
    'dist', 'docs', 'node_modules', 'package-lock.json', 'package.json',
    'scripts', 'src', 'tests',
  ]);
  const entries = await readdir(root, { withFileTypes: true });
  const unexpected = entries
    .map((entry) => entry.name)
    .filter((name) => !allowed.has(name) && !/^\.dsh-recall$/.test(name));
  assert(unexpected.length === 0, `unexpected root entries: ${unexpected.join(', ')}`);
  for (const entry of entries) {
    if (entry.isFile()) {
      assert(!/\.(log|tmp|bak|zip)$/i.test(entry.name), `temporary file in root: ${entry.name}`);
    }
  }
});

await check('production source does not contain hard-coded API keys', async () => {
  for (const file of [
    'src/core/constants.js',
    'src/core/llm-service.js',
    'src/core/llm-protocols.js',
    'src/core/vault.js',
    'src/core/rpc.js',
    'src/main.js',
  ]) {
    const text = await readFile(path.join(root, file), 'utf8');
    assert(!/[A-Za-z0-9_-]{0,4}sk-[A-Za-z0-9_-]{20,}/.test(text), `possible hard-coded key in ${file}`);
    assert(!/console\.(log|debug)\([^\n]*(apiKey|Authorization|x-api-key)/i.test(text), `possible key logging in ${file}`);
  }
});

if (failures.length > 0) {
  console.error(`verify failed (${failures.length}):`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`verify ok (${checks.length} checks, ${pkg.name}@${pkg.version})`);
  for (const name of checks) console.log(`  ✓ ${name}`);
}
