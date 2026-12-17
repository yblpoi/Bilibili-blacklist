import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { generateSkillAssets } from './generate-skill-assets.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
await generateSkillAssets();
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));

const header = [
  '// ==UserScript==',
  '// @name         Bilibili 黑名单工具',
  '// @namespace    https://bb-blacklist.local/',
  `// @version      ${pkg.version}`,
  '// @description  首页/搜索页确认拉黑 UP 主、AI 类别分析与可复现 Skill、清理已注销黑名单账号',
  '// @author       Bilibili Blacklist contributors',
  '// @license      MIT',
  '// @match        https://www.bilibili.com/*',
  '// @match        https://search.bilibili.com/*',
  '// @match        https://account.bilibili.com/account/blacklist*',
  '// @run-at       document-start',
  '// @grant        GM_getValue',
  '// @grant        GM_setValue',
  '// @grant        GM_deleteValue',
  '// @grant        GM_xmlhttpRequest',
  '// @connect      *',
  '// ==/UserScript==',
  '',
].join('\n');

const outfile = path.join(root, 'dist', 'bilibili-blacklist.user.js');
await mkdir(path.dirname(outfile), { recursive: true });

await build({
  entryPoints: [path.join(root, 'src', 'main.js')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['chrome120'],
  charset: 'utf8',
  legalComments: 'none',
  minify: false,
  outfile,
  banner: { js: header },
  logLevel: 'info',
});

console.log(`Built ${path.relative(root, outfile)} (${pkg.name}@${pkg.version})`);
