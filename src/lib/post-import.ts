/**
 * Importing a prepared article into the post editor: front matter, Markdown
 * clean-up, and lifting the Short answer / FAQ / Sources / closing CTA
 * sections into their own fields. Pure functions (no DOM), shared by the
 * editor and tests.
 */
import { attr, parseMarkdown, splitFaq } from './markdown';
import type { Lang, PostCta, PostFaq, PostSource, PostStatus } from './post-utils';

export const SITE_ORIGIN = 'https://www.starsolution.ai';

/** Every front-matter field the importer understands. */
export type FrontMatter = {
  slug?: string;
  locale?: Lang;
  title?: string;
  subtitle?: string;
  category?: string;
  tags?: string[];
  author?: string;
  /** "solutions/slug", "/ar/automations/slug" or a full URL, as written. */
  related_services?: string[];
  focus_keyword?: string;
  meta_title?: string;
  meta_description?: string;
  cover_alt?: string;
  og_title?: string;
  og_description?: string;
  canonical?: string;
  noindex?: boolean;
  status?: PostStatus;
  /** Cairo wall clock, "YYYY-MM-DDTHH:mm". */
  publish_at?: string;
  published_on?: string;
  toc?: boolean;
  /** Keys present but not understood, and values that could not be read. */
  unknown: string[];
  invalid: string[];
};

/** "a, b، c" or "[a, b]" → ["a", "b", "c"] (Arabic comma too). */
export const splitList = (v: string) =>
  v.replace(/^\[|\]$/g, '').split(/[,،]/).map((s) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);

const bool = (v: string) => (/^(true|yes|on|1)$/i.test(v) ? true : /^(false|no|off|0)$/i.test(v) ? false : undefined);

/** Splits "--- … ---" off the top and reads it (simple YAML: key: value, lists, # comments). */
export function parseFrontMatter(src: string): { meta: FrontMatter; body: string } {
  const text = src.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const meta: FrontMatter = { unknown: [], invalid: [] };
  const m = text.match(/^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  if (!m) return { meta, body: text };

  // key → raw value; a key with an empty value collects the "- item" lines under it.
  const raw: Record<string, string> = {};
  let listKey: string | null = null;
  for (const line of m[1].split('\n')) {
    const item = line.match(/^\s+-\s+(.*)$/) ?? line.match(/^-\s+(.*)$/);
    if (item && listKey) { raw[listKey] = raw[listKey] ? `${raw[listKey]}, ${item[1].trim()}` : item[1].trim(); continue; }
    const kv = line.match(/^\s*([A-Za-z_][\w-]*)\s*:\s*(.*?)\s*$/);
    if (!kv) continue;
    let value = kv[2];
    if (/^["']/.test(value)) value = value.replace(/^(["'])(.*)\1.*$/, '$2');
    else value = value.replace(/\s+#(?:\s.*)?$/, '').trim();
    const key = kv[1].toLowerCase().replace(/-/g, '_');
    raw[key] = value;
    listKey = value === '' ? key : null;
  }

  const KNOWN = new Set(['slug', 'locale', 'lang', 'language', 'title', 'subtitle', 'category', 'tags', 'author', 'related_services',
    'focus_keyword', 'keyword', 'meta_title', 'meta_description', 'cover_alt', 'og_title', 'og_description', 'canonical', 'noindex',
    'status', 'publish_at', 'published_on', 'toc', 'page', 'url', 'path', 'placement']);
  for (const k of Object.keys(raw)) if (!KNOWN.has(k)) meta.unknown.push(k);

  const page = raw.page ?? raw.url ?? raw.path;
  const pm = page?.match(/^(?:https?:\/\/[^/]+)?(\/ar)?\/blog\/([a-z0-9-]+)\/?$/);
  if (pm) { meta.slug = pm[2]; meta.locale = pm[1] ? 'ar' : 'en'; }
  if (raw.slug) meta.slug = raw.slug.replace(/^\/+|\/+$/g, '').split('/').pop();
  const loc = (raw.locale ?? raw.lang ?? raw.language ?? '').toLowerCase();
  if (loc.startsWith('ar')) meta.locale = 'ar';
  else if (loc.startsWith('en')) meta.locale = 'en';
  else if (loc) meta.invalid.push(`locale "${loc}" (use en or ar)`);

  for (const k of ['title', 'subtitle', 'category', 'author', 'meta_title', 'meta_description', 'cover_alt', 'og_title', 'og_description', 'canonical'] as const) {
    if (raw[k]) meta[k] = raw[k];
  }
  if (raw.focus_keyword ?? raw.keyword) meta.focus_keyword = raw.focus_keyword ?? raw.keyword;
  if (raw.tags) meta.tags = splitList(raw.tags);
  if (raw.related_services) meta.related_services = splitList(raw.related_services);
  if (raw.noindex) {
    const b = bool(raw.noindex);
    if (b === undefined) meta.invalid.push(`noindex "${raw.noindex}"`); else meta.noindex = b;
  }
  if (raw.toc) {
    const b = bool(raw.toc);
    if (b === undefined) meta.invalid.push(`toc "${raw.toc}"`); else meta.toc = b;
  }
  if (raw.status) {
    const s = raw.status.toLowerCase();
    if (s === 'draft' || s === 'published' || s === 'scheduled') meta.status = s;
    else meta.invalid.push(`status "${raw.status}" (use draft, scheduled or published)`);
  }
  if (raw.publish_at) {
    const p = raw.publish_at.match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}):(\d{2}))?/);
    if (p) meta.publish_at = `${p[1]}T${(p[2] ?? '09').padStart(2, '0')}:${p[3] ?? '00'}`;
    else meta.invalid.push(`publish_at "${raw.publish_at}" (use 2026-12-03 09:00)`);
  }
  if (raw.published_on) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw.published_on)) meta.published_on = raw.published_on;
    else meta.invalid.push(`published_on "${raw.published_on}" (use 2026-12-03)`);
  }
  return { meta, body: text.slice(m[0].length) };
}

/**
 * Brings Markdown into the dialect the site renders: a leading "# Title"
 * is returned separately (the post title is the H1), other "# " become "## ",
 * "####"+ become "### ", "* " bullets become "- ", images become ::image
 * blocks, links to www.starsolution.ai become relative, and any HTML tag that
 * slipped through is dropped (the body is never stored as HTML).
 */
export function normalizeMarkdown(src: string): { body: string; title?: string } {
  let text = src.replace(/\r\n?/g, '\n');
  let title: string | undefined;
  const h1 = text.match(/^\s*#\s+(.+)\n/);
  if (h1) { title = h1[1].trim(); text = text.slice(h1[0].length); }
  text = text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^#\s+/gm, '## ')
    .replace(/^#{4,6}\s+/gm, '### ')
    .replace(/^(\s*)\*\s+/gm, '$1- ')
    .replace(/^\s*!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)\s*$/gm, (_m, alt: string, src: string, caption?: string) =>
      `::image{src=${attr(src)} alt=${attr(alt)}${caption ? ` caption=${attr(caption)}` : ''}}`)
    .replace(/\]\(https?:\/\/(?:www\.)?starsolution\.ai(\/[^)\s]*)?\)/gi, (_m, path?: string) => `](${path || '/'})`)
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { body: text, title };
}

/** A source link as stored: our own relative paths become full https://www.starsolution.ai URLs. */
export function absoluteUrl(url: string): string {
  const u = url.trim();
  if (u.startsWith('/') && !u.startsWith('//')) return `${SITE_ORIGIN}${u}`;
  return u;
}

const bare = (s: string) => s.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '').replace(/[:：]\s*$/, '').replace(/\s+/g, ' ').trim().toLowerCase();

const FAQ = /^(frequently asked questions|faqs?\b|أسئلة شائعة|الأسئلة الشائعة|اسئلة شائعة|الأسئلة المتكررة)/;
const SOURCES = /^(sources|references|المصادر|المراجع|مصادر)/;
const SUMMARY = /^(short answer|the short answer|in short|tl;?dr|key takeaways|الإجابة|الاجابة|الخلاصة|باختصار)/;

export type Detected = {
  body: string;
  faqTitle?: string;
  faq: PostFaq[];
  sources: PostSource[];
  summary: string[];
  /** The first other section after the FAQ: the post's closing CTA block. */
  cta?: PostCta;
  /** What was found, for the confirmation message. */
  found: string[];
};

/** A paragraph that is only a link (bold and emoji allowed around it): the CTA's button. */
function buttonOf(paragraph: string): { label: string; href: string } | null {
  const m = paragraph.trim().replace(/^\*\*|\*\*$/g, '').trim()
    .match(/^[\p{Extended_Pictographic}\u{FE0F}\s]*\[([^\]]+)\]\(([^)\s]+)\)[\p{Extended_Pictographic}\u{FE0F}\s]*$/u);
  return m ? { label: m[1].replace(/\*\*/g, '').trim(), href: m[2] } : null;
}

/** Heading, text and (when a paragraph is just a link) button, from a section's lines. */
function ctaOf(heading: string, inner: string[]): PostCta {
  const paragraphs = inner.join('\n').trim().split(/\n{2,}/);
  const btnIndex = paragraphs.findIndex((p) => buttonOf(p));
  const cta: PostCta = { heading: heading.trim() };
  if (btnIndex !== -1) {
    const b = buttonOf(paragraphs[btnIndex])!;
    cta.button_label = b.label;
    cta.button_href = b.href;
    paragraphs.splice(btnIndex, 1);
  }
  const text = paragraphs.join('\n\n').trim();
  if (text) cta.text = text;
  return cta;
}

/** The "## " sections of a body: [heading line index, end index). */
function sections(lines: string[]) {
  const out: { start: number; end: number; heading: string }[] = [];
  lines.forEach((l, i) => {
    const m = l.trim().match(/^##\s+(.*)$/);
    if (m) out.push({ start: i, end: lines.length, heading: m[1] });
  });
  for (let i = 0; i < out.length; i++) {
    const next = out[i + 1]?.start ?? lines.length;
    // A "---" rule also ends a section.
    const rule = lines.slice(out[i].start + 1, next).findIndex((l) => /^-{3,}$/.test(l.trim()));
    out[i].end = rule === -1 ? next : out[i].start + 1 + rule;
  }
  return out;
}

const LIST_ITEM = /^\s*(?:[-*]|\d+[.)])\s+(.*)$/;

/** One source from a list item: "[title](link)" or "title — link"; our relative links made absolute. */
function sourceOf(item: string): PostSource | null {
  const link = item.match(/\[([^\]]+)\]\(((?:https?:\/\/|\/)[^)\s]*)\)/);
  if (link) {
    const rest = item.replace(link[0], '').replace(/^[\s:–—-]+|[\s:–—-]+$/g, '').replace(/\*\*/g, '').trim();
    const title = link[1].replace(/\*\*/g, '').trim() || rest;
    return { title, url: absoluteUrl(link[2]) };
  }
  const url = item.match(/(?:https?:\/\/|(?<=\s|^)\/)[^\s)]+/)?.[0].replace(/[).,]+$/, '');
  if (!url) return null;
  const title = item.replace(url, '').replace(/[\s:–—-]+$/, '').replace(/^[\s:–—-]+/, '').replace(/\*\*/g, '').trim();
  return { title: title || url, url: absoluteUrl(url) };
}

/**
 * Finds the "Short answer" bullets, the FAQ, the Sources and the closing
 * section after the FAQ (its CTA); returns them and the body without them.
 * Anything else in those sections — e.g. the intro paragraph written right
 * after the short-answer bullets — stays in the body where it was.
 */
export function detectSections(body: string): Detected {
  const lines = body.replace(/\r\n?/g, '\n').split('\n');
  const result: Detected = { body, faq: [], sources: [], summary: [], found: [] };
  const drop = new Set<number>();
  const dropRange = (a: number, b: number) => { for (let i = a; i < b; i++) drop.add(i); };
  const all = sections(lines);
  const faqIndex = all.findIndex((s) => FAQ.test(bare(s.heading)));

  all.forEach((s, index) => {
    const name = bare(s.heading);
    const innerIdx = Array.from({ length: s.end - s.start - 1 }, (_, i) => s.start + 1 + i);
    const inner = innerIdx.map((i) => lines[i]);

    if (SUMMARY.test(name) && result.summary.length === 0) {
      // Only the bullets move. A section written as paragraphs only becomes bullets.
      const listIdx = innerIdx.filter((i) => LIST_ITEM.test(lines[i]));
      if (listIdx.length) {
        result.summary = listIdx.map((i) => lines[i].match(LIST_ITEM)![1].trim());
        drop.add(s.start);
        listIdx.forEach((i) => drop.add(i));
      } else {
        result.summary = inner.join('\n').split(/\n{2,}/).map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
        if (result.summary.length) dropRange(s.start, s.end);
      }
      if (result.summary.length) result.found.push(`${result.summary.length} bullet${result.summary.length === 1 ? '' : 's'} → "Short answer in 30 seconds" box`);
      return;
    }
    if (index === faqIndex && result.faq.length === 0) {
      const { faq } = splitFaq(parseMarkdown(lines.slice(s.start, s.end).join('\n')), [s.heading]);
      if (faq.length) {
        result.faq = faq;
        result.faqTitle = s.heading.trim();
        result.found.push(`${faq.length} FAQ question${faq.length === 1 ? '' : 's'} → FAQ fields`);
        dropRange(s.start, s.end);
      }
      return;
    }
    if (SOURCES.test(name) && result.sources.length === 0) {
      const sources = inner.map((l) => l.match(LIST_ITEM)?.[1]).filter((x): x is string => !!x).map(sourceOf).filter((x): x is PostSource => !!x);
      if (sources.length) {
        result.sources = sources;
        result.found.push(`${sources.length} source${sources.length === 1 ? '' : 's'} → Sources fields`);
        dropRange(s.start, s.end);
      }
      return;
    }
    // The first ordinary section after the FAQ is the closing CTA.
    if (faqIndex !== -1 && index > faqIndex && !result.cta && inner.join('').trim()) {
      result.cta = ctaOf(s.heading, inner);
      result.found.push(`"${s.heading.trim()}" (after the FAQ) → CTA block${result.cta.button_label ? ` with button "${result.cta.button_label}"` : ''}`);
      dropRange(s.start, s.end);
    }
  });

  if (drop.size) {
    result.body = lines.filter((_, i) => !drop.has(i)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  return result;
}

/** "solutions/x", "/ar/solutions/x", "https://www.starsolution.ai/solutions/x" → { section, slug }. */
export function parseServiceRef(ref: string): { section: string; slug: string } | null {
  const m = ref.trim().replace(/^https?:\/\/[^/]+/, '').match(/^\/?(?:ar\/)?(solutions|automations|systems)\/([a-z0-9-]+)\/?$/);
  return m ? { section: m[1], slug: m[2] } : null;
}
