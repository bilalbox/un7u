import { afterEach, describe, expect, it } from 'vitest';
import { getLesson, locales } from '../src/content';
import { settings } from '../src/lib/display.svelte';
import { parseHash } from '../src/lib/router.svelte';
import { screenTitle } from '../src/ui/title';

const HASHES = [
  '', 'options', 'drills', 'drill-quran', 'try-quran', 'try-found?q=x', 'examples', 'practice',
  'review', 'words', 'words-review', 'lesson-fil-fail', 'quiz-fil-fail', 'drill-lesson-fil-fail', 'lesson-none',
];
const titleOf = (hash: string) => {
  const at = parseHash(hash);
  return screenTitle(at, 'id' in at ? getLesson(at.id) : undefined);
};
const before = settings.locale;
afterEach(() => {
  settings.locale = before;
});

describe.each(locales)('screen titles in %s', (locale) => {
  it('gives every screen its own title, with the app name in it', () => {
    settings.locale = locale;
    const titles = HASHES.map(titleOf);
    expect(new Set(titles).size).toBe(HASHES.length);
    for (const title of titles) expect(title).toContain('اُنْحُ');
  });
});
