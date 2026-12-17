import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BiliApiError,
  buildBiliRequest,
  describeBiliError,
  isBlockedAttribute,
  isRiskControlCode,
  parseBlacklistPage,
  parseCookieValue,
  parseUidFromHref,
} from '../src/core/bilibili.js';
import {
  cleanInlineText,
  validateCategoryDescription,
} from '../src/core/page-data.js';
import {
  createMemoryStorage,
} from '../src/core/storage.js';
import {
  forgetBlocked,
  loadKnownBlocked,
  rememberBlocked,
} from '../src/core/state.js';

test('cookie parsing extracts only the exact exact-name value', () => {
  const cookie = 'a=1; bili_jct=abc123; DedeUserID=42; notbili_jct=evil';
  assert.equal(parseCookieValue(cookie, 'bili_jct'), 'abc123');
  assert.equal(parseCookieValue(cookie, 'DedeUserID'), '42');
  assert.equal(parseCookieValue(cookie, 'missing'), '');
  assert.equal(parseCookieValue('x=hello%20world', 'x'), 'hello world');
  assert.equal(parseCookieValue(null, 'x'), '');
});

test('space links normalize to a validated numeric UID', () => {
  assert.equal(parseUidFromHref('//space.bilibili.com/477791'), '477791');
  assert.equal(parseUidFromHref('https://space.bilibili.com/477791/video'), '477791');
  assert.equal(parseUidFromHref('http://space.bilibili.com/477791?from=search'), '477791');
  assert.equal(parseUidFromHref('https://space.bilibili.com/0'), '');
  assert.equal(parseUidFromHref('https://example.com/space.bilibili.com/123'), '');
  assert.equal(parseUidFromHref('javascript:space.bilibili.com/123'), '');
  assert.equal(parseUidFromHref(''), '');
});

test('relation attribute 128 (and combined flags) means blocked', () => {
  assert.equal(isBlockedAttribute(128), true);
  assert.equal(isBlockedAttribute(128 + 2), true);
  assert.equal(isBlockedAttribute(2), false);
  assert.equal(isBlockedAttribute(0), false);
  assert.equal(isBlockedAttribute(null), false);
});

test('buildBiliRequest allows only the four Bilibili API operations', () => {
  assert.equal(
    buildBiliRequest('relation.get', { uid: '123' }).url,
    'https://api.bilibili.com/x/relation?fid=123',
  );
  assert.equal(
    buildBiliRequest('blacklist.list', { page: 3 }).url,
    'https://api.bilibili.com/x/relation/blacks?re_version=0&ps=20&pn=3',
  );
  assert.equal(
    buildBiliRequest('user.card', { uid: '456' }).url,
    'https://api.bilibili.com/x/web-interface/card?mid=456&photo=false',
  );
  const modify = buildBiliRequest('relation.modify', { uid: '789', act: 5 }, 'csrf-token');
  assert.equal(modify.method, 'POST');
  assert.equal(modify.url, 'https://api.bilibili.com/x/relation/modify');
  assert.equal(modify.headers['Content-Type'], 'application/x-www-form-urlencoded');
  const form = new URLSearchParams(modify.body);
  assert.equal(form.get('fid'), '789');
  assert.equal(form.get('act'), '5');
  assert.equal(form.get('re_src'), '11');
  assert.equal(form.get('csrf'), 'csrf-token');

  assert.throws(() => buildBiliRequest('relation.modify', { uid: '789', act: 2 }, 'csrf-token'));
  assert.throws(() => buildBiliRequest('relation.modify', { uid: '789', act: 5 }, ''));
  assert.throws(() => buildBiliRequest('relation.get', { uid: '../admin' }));
  assert.throws(() => buildBiliRequest('evil', {}));
});

test('blacklist response parser validates structure and errors', () => {
  const parsed = parseBlacklistPage({
    code: 0,
    message: '0',
    data: { total: 724, re_version: 9, list: [{ mid: 1 }] },
  });
  assert.equal(parsed.total, 724);
  assert.equal(parsed.reVersion, 9);
  assert.deepEqual(parsed.list, [{ mid: 1 }]);
  assert.throws(
    () => parseBlacklistPage({ code: -101, message: '账号未登录' }),
    (error) => error instanceof BiliApiError && error.code === -101,
  );
  assert.throws(() => parseBlacklistPage({ code: 0, data: {} }));
  assert.throws(() => parseBlacklistPage({}));
});

test('Bilibili error hints include auth, CSRF and risk-control codes', () => {
  assert.match(describeBiliError(-101, '账号未登录'), /未登录/);
  assert.match(describeBiliError(-111, 'csrf'), /CSRF/);
  assert.match(describeBiliError(-412, ''), /风控/);
  assert.match(describeBiliError(22015, '账号异常'), /账号异常/);
  assert.equal(isRiskControlCode(-412), true);
  assert.equal(isRiskControlCode(-509), true);
  assert.equal(isRiskControlCode(22015), true);
  assert.equal(isRiskControlCode(0), false);
});

test('text cleanup normalizes whitespace and category validation bounds', () => {
  assert.equal(cleanInlineText('  A\u00a0  B\nC  '), 'A B C');
  assert.equal(cleanInlineText('abcdef', 3), 'abc');
  assert.deepEqual(validateCategoryDescription(' 标题党  搬运 '), {
    ok: true,
    value: '标题党 搬运',
  });
  assert.equal(validateCategoryDescription('x').ok, false);
  assert.equal(validateCategoryDescription('x'.repeat(601)).ok, false);
});

test('known-blocked cache deduplicates and forgets UIDs', () => {
  const storage = createMemoryStorage();
  rememberBlocked(storage, '100');
  rememberBlocked(storage, '100');
  rememberBlocked(storage, '200');
  assert.deepEqual([...loadKnownBlocked(storage)].sort(), ['100', '200']);
  forgetBlocked(storage, '100');
  assert.deepEqual([...loadKnownBlocked(storage)], ['200']);
});

