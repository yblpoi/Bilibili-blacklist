import {
  MAX_CATEGORY_DESCRIPTION_LENGTH,
  MAX_SAMPLE_AUTHOR_LENGTH,
  MAX_SAMPLE_TITLE_LENGTH,
} from './constants.js';
import { parseUidFromHref } from './bilibili.js';

export function cleanInlineText(value, maxLength = 500) {
  return String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function getCardOwnerAnchor(card) {
  if (!card || typeof card.querySelector !== 'function') return null;
  return card.querySelector('a.bili-video-card__info--owner[href*="space.bilibili.com/"]') || null;
}

export function getCardAuthorName(card) {
  if (!card || typeof card.querySelector !== 'function') return '';
  const authorEl = card.querySelector('.bili-video-card__info--author');
  return cleanInlineText(
    authorEl?.getAttribute('title') || authorEl?.textContent || '',
    MAX_SAMPLE_AUTHOR_LENGTH,
  );
}

export function getCardTitle(card) {
  if (!card || typeof card.querySelector !== 'function') return '';
  const titleEl = card.querySelector('.bili-video-card__info--tit');
  return cleanInlineText(
    titleEl?.getAttribute('title') || titleEl?.textContent || '',
    MAX_SAMPLE_TITLE_LENGTH,
  );
}

/**
 * Extract the public metadata shown on a video card. Returns null for skeleton,
 * advertisement-without-UP, banner, or incomplete cards.
 */
export function extractCardData(card) {
  if (!card || typeof card.querySelector !== 'function') return null;
  const ownerAnchor = getCardOwnerAnchor(card);
  if (!ownerAnchor) return null;
  const uid = parseUidFromHref(ownerAnchor.getAttribute('href') || ownerAnchor.href || '');
  if (!uid) return null;
  const authorName = getCardAuthorName(card);
  const title = getCardTitle(card);
  if (!authorName || !title) return null;
  return {
    uid,
    authorName,
    title,
    ownerHref: `https://space.bilibili.com/${uid}`,
    ownerAnchor,
  };
}

export function collectPageVideos(doc = globalThis.document, limit = Infinity) {
  if (!doc || typeof doc.querySelectorAll !== 'function') return [];
  const result = [];
  const seenKeys = new Set();
  const cards = doc.querySelectorAll('.bili-video-card');
  for (const card of cards) {
    const data = extractCardData(card);
    if (!data) continue;
    const key = `${data.uid}\u0000${data.title}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    result.push(data);
    if (result.length >= limit) break;
  }
  return result;
}

export function validateCategoryDescription(value) {
  const raw = String(value ?? '').trim();
  if (raw.length < 2) return { ok: false, error: '请填写至少 2 个字的类别描述。' };
  if (raw.length > MAX_CATEGORY_DESCRIPTION_LENGTH) {
    return { ok: false, error: `类别描述请控制在 ${MAX_CATEGORY_DESCRIPTION_LENGTH} 字以内。` };
  }
  return { ok: true, value: raw.replace(/[ \t]+/g, ' ') };
}

