import test from 'node:test';
import assert from 'node:assert/strict';
import { getPageKind, isMainPageKind } from '../src/core/routes.js';

test('page routing is restricted to homepage, search and blacklist account page', () => {
  assert.equal(
    getPageKind({ hostname: 'www.bilibili.com', pathname: '/' }),
    'home',
  );
  assert.equal(
    getPageKind({ hostname: 'www.bilibili.com', pathname: '/index.html' }),
    'home',
  );
  assert.equal(
    getPageKind({ hostname: 'www.bilibili.com', pathname: '/video/BV123' }),
    '',
  );
  assert.equal(
    getPageKind({ hostname: 'search.bilibili.com', pathname: '/all' }),
    'search',
  );
  assert.equal(
    getPageKind({ hostname: 'search.bilibili.com', pathname: '/video' }),
    'search',
  );
  assert.equal(
    getPageKind({ hostname: 'account.bilibili.com', pathname: '/account/blacklist' }),
    'account',
  );
  assert.equal(
    getPageKind({ hostname: 'account.bilibili.com', pathname: '/account/setting' }),
    '',
  );
  assert.equal(
    getPageKind({ hostname: 'evil.example', pathname: '/' }),
    '',
  );
  assert.equal(isMainPageKind('home'), true);
  assert.equal(isMainPageKind(''), false);
});

