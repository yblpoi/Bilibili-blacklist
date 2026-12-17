export function getPageKind(locationLike = globalThis.location) {
  try {
    const host = locationLike.hostname;
    const path = locationLike.pathname || '/';
    if (host === 'www.bilibili.com' && (path === '/' || path === '/index.html')) {
      return 'home';
    }
    if (host === 'search.bilibili.com') return 'search';
    if (host === 'account.bilibili.com' && path.startsWith('/account/blacklist')) {
      return 'account';
    }
  } catch {
    return '';
  }
  return '';
}

export function isMainPageKind(kind) {
  return kind === 'home' || kind === 'search' || kind === 'account';
}

