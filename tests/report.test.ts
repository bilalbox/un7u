import { describe, expect, it } from 'vitest';
import type { Locale } from '../src/content/types';
import { normalizeSettings } from '../src/lib/display';
import { REPORT_EMAIL, reportHref, reportMailto, type ReportDetails } from '../src/lib/report';
import { ar } from '../src/ui/ar';
import { en } from '../src/ui/en';
import { id } from '../src/ui/id';

const dictionaries = { ar, en, id };
const locales: readonly Locale[] = ['ar', 'en', 'id'];

const details = (over: Partial<ReportDetails> = {}): ReportDetails => ({
  version: '1.0.0 (7f282e9)',
  build: 'web',
  route: { name: 'quiz', id: 'hal' },
  about: 'drill/q12-7/3 sign choice',
  settings: normalizeSettings(undefined, locales),
  shown: 'en',
  offline: true,
  saved: false,
  window: '390x844 @3',
  browser: 'Mozilla/5.0 (Linux; Android 16)',
  ...over,
});

/** The parts of a `mailto:` link, decoded as an email app reads them: `+` stays a plus. */
function read(link: string): { to: string; subject: string; lines: string[] } {
  const [, to, subject, body] = /^mailto:([^?]+)\?subject=([^&]*)&body=([^&]*)$/.exec(link)!;
  return { to: to!, subject: decodeURIComponent(subject!), lines: decodeURIComponent(body!).split('\r\n') };
}

describe.each(locales)('the report email in %s', (locale) => {
  const words = dictionaries[locale];

  it('goes to the developer with every detail and ends with the line to retype', () => {
    const { to, subject, lines } = read(reportMailto(details(), words));
    expect(to).toBe(REPORT_EMAIL);
    expect(subject).toBe('Unhu: mistake report (drill/q12-7/3 sign choice)');
    expect(lines).toEqual([
      words.reportKeep,
      'App: 1.0.0 (7f282e9), web',
      'Screen: #quiz-hal',
      'Item: drill/q12-7/3 sign choice',
      'Language: ar, help none, shown en',
      'Settings: theme auto, text size 0, harakat fade, terms jarr',
      'Offline copy: yes',
      'Progress saved: no',
      'Window: 390x844 @3',
      'Browser: Mozilla/5.0 (Linux; Android 16)',
      '',
      words.reportWrite,
    ]);
  });

  it('names the screen when nothing on it is named', () => {
    const { subject, lines } = read(reportMailto(details({ about: null }), words));
    expect(subject).toBe('Unhu: mistake report (#quiz-hal)');
    expect(lines.filter((line) => line.startsWith('Item:'))).toEqual([]);
  });

  it('keeps a search exactly as it was typed', () => {
    const query = 'كَانَ & 100% + زَيْدٌ';
    for (const route of [
      { name: 'examples', query },
      { name: 'practice', query },
      { name: 'try', from: 'found', query },
    ] as const) {
      const { lines } = read(reportMailto(details({ route }), words));
      const hash = route.name === 'try' ? '#try-found' : `#${route.name}`;
      expect(lines).toContain(`Screen: ${hash} q=${query}`);
    }
  });

  it('stays short enough for an email app with the longest values', () => {
    const link = reportMailto(
      details({
        route: { name: 'examples', query: 'ض'.repeat(200) },
        about: null,
        browser: 'Mozilla/5.0 '.repeat(34).slice(0, 400),
        build: 'single file',
      }),
      words,
    );
    expect(link.length).toBeLessThan(2000);
  });

  it('cuts long values between characters', () => {
    const emoji = '😀'.repeat(300);
    const link = reportMailto(details({ route: { name: 'practice', query: emoji }, about: `a${emoji}`, browser: `a${emoji}` }), words);
    const { lines } = read(link);
    expect(lines).toContain(`Screen: #practice q=${'😀'.repeat(60)}`);
    expect(lines).toContain(`Item: a${'😀'.repeat(79)}`);
    expect(lines).toContain(`Browser: a${'😀'.repeat(249)}`);
  });

  it('cuts a long address of a screen', () => {
    const { lines } = read(reportMailto(details({ route: { name: 'lesson', id: 'x'.repeat(300) } }), words));
    expect(lines).toContain(`Screen: #lesson-${'x'.repeat(72)}`);
  });

  it('uses the hosted feedback page when online and falls back to mailto offline or single file', () => {
    const online = reportHref(details(), words, { online: true });
    expect(online.external).toBe(true);
    expect(online.href.startsWith('https://feedback.23p.dev/?')).toBe(true);
    const parsed = new URL(online.href);
    expect(parsed.searchParams.get('app')).toBe('un7u');
    expect(parsed.searchParams.get('lang')).toBe('ar');
    expect(parsed.searchParams.get('screen')).toBe('#quiz-hal');
    expect(parsed.searchParams.get('item')).toBe('drill/q12-7/3 sign choice');

    const offline = reportHref(details(), words, { online: false });
    expect(offline.external).toBe(false);
    expect(offline.href.startsWith(`mailto:${REPORT_EMAIL}`)).toBe(true);

    const single = reportHref(details({ build: 'single file' }), words, { online: true });
    expect(single.external).toBe(false);
    expect(single.href.startsWith(`mailto:${REPORT_EMAIL}`)).toBe(true);
  });
});
