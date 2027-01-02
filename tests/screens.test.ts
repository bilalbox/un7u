/**
 * Renders every screen on the server in every language, so that a screen that throws or shows a
 * missing value fails here. No effects or clicks run: those still need a browser.
 */
import type { Component } from 'svelte';
import { render } from 'svelte/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import Example from '../src/components/Example.svelte';
import Question from '../src/components/Question.svelte';
import ReportLink from '../src/components/ReportLink.svelte';
import Summary from '../src/components/Summary.svelte';
import { lessons, loadExplanation, locales } from '../src/content';
import { appCurriculum } from '../src/lib/curriculum';
import { chooseHelp, chooseLocale, loadDisplay, settings, switchLocale } from '../src/lib/display.svelte';
import { resolveGlossary } from '../src/lib/glossary';
import { loadProgress, progress } from '../src/lib/progress.svelte';
import type { Route } from '../src/lib/route';
import { createMemoryStorage } from '../src/lib/storage';
import Drills from '../src/screens/Drills.svelte';
import Examples from '../src/screens/Examples.svelte';
import Home from '../src/screens/Home.svelte';
import Lesson from '../src/screens/Lesson.svelte';
import NumberDrill from '../src/screens/NumberDrill.svelte';
import PassageDrill from '../src/screens/PassageDrill.svelte';
import Quiz from '../src/screens/Quiz.svelte';
import Settings from '../src/screens/Settings.svelte';
import Words from '../src/screens/Words.svelte';
import { stringsFor } from '../src/ui';

/** What a reader would see, without the markup. */
const textOf = (html: string): string => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');

function shown(html: string): string {
  const text = textOf(html);
  expect(text.trim()).not.toBe('');
  expect(text).not.toMatch(/\bundefined\b|\bNaN\b|\[object /);
  return text;
}

const html = <P extends Record<string, any>>(component: Component<P>, props: NoInfer<P>): string =>
  render(component as Component<Record<string, any>>, { props }).body;

function screen<P extends Record<string, any>>(component: Component<P>, props: NoInfer<P>): string {
  const body = html(component, props);
  shown(body);
  expect(body).toContain('<h1');
  return body;
}

/** Runs one check and keeps its failure, so that one run names every broken lesson and item. */
function collect(failures: string[], what: string, check: () => void): void {
  try {
    check();
  } catch (error) {
    failures.push(`${what}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

beforeAll(async () => {
  const storage = createMemoryStorage();
  await loadDisplay(storage);
  await loadProgress(storage);
});

describe.each(locales)('screens in %s', (locale) => {
  beforeAll(() => {
    chooseLocale(locale);
    // A syntax tree makes a canvas to measure text with as soon as it is set up, and there is no
    // DOM here. It draws nothing until it is mounted, so an empty context is enough.
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({}) }) });
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it('renders the screens that belong to no lesson', () => {
    screen(Home, {});
    screen(Drills, {});
    screen(Settings, {});
    screen(Words, {});
    screen(Words, { review: true });
    screen(Quiz, { mode: { kind: 'review' } });
    screen(Examples, {});
    screen(NumberDrill, { mode: 'free' });
    screen(NumberDrill, { mode: 'drill' });
    screen(PassageDrill, { style: 'tape', collection: 'quran', free: true });
    screen(PassageDrill, { style: 'audit', collection: 'quran', free: true });
  });

  it('renders the lesson and quiz screens of every lesson', () => {
    const failures: string[] = [];
    for (const lesson of lessons) {
      collect(failures, `${lesson.id} Lesson`, () => screen(Lesson, { lesson }));
      collect(failures, `${lesson.id} Quiz`, () => screen(Quiz, { mode: { kind: 'lesson', lesson } }));
    }
    expect(failures).toEqual([]);
  });

  it('renders the summary and examples of every lesson', async () => {
    const failures: string[] = [];
    for (const lesson of lessons) {
      const { content } = await loadExplanation(lesson.id, locale);
      const dir = locale === 'ar' ? 'rtl' : 'ltr';
      collect(failures, `${lesson.id} summary`, () => shown(html(Summary, { blocks: content.summary, dir })));
      const glossary = resolveGlossary(lesson, locale, content.glossary);
      for (const example of lesson.examples) {
        collect(failures, `${lesson.id} example ${example.id}`, () =>
          shown(
            html(Example, {
              example,
              glosses: content.glosses?.[example.id],
              translation: content.translations?.[example.id],
              glossary,
              glossLang: locale,
            }),
          ),
        );
      }
    }
    expect(failures).toEqual([]);
  });

  it('renders every quiz question of every lesson', async () => {
    const failures: string[] = [];
    const met = new Set<string>();
    for (const lesson of lessons) {
      const { content } = await loadExplanation(lesson.id, locale);
      for (const item of appCurriculum.catalog.lessonQuiz(lesson)) {
        met.add(item.question.type);
        collect(failures, `${lesson.id} question ${item.key}`, () =>
          shown(html(Question, { item, wording: content, onanswer: () => {} })),
        );
      }
    }
    expect(failures).toEqual([]);
    expect([...met].sort()).toEqual(['choice', 'cloze', 'find', 'label', 'number', 'type']);
  });
});

/** The link's text, and the feedback page URL it opens. */
function reportLink(route: Route): { text: string; url: URL } {
  const body = html(ReportLink, { route });
  const address = /href="(https:\/\/feedback\.23p\.dev\/\?[^"]*)"/.exec(body)![1]!.replaceAll('&amp;', '&');
  return { text: shown(body).trim(), url: new URL(address) };
}

describe.each(locales)('the report link in %s', (locale) => {
  beforeAll(() => {
    chooseLocale(locale);
  });

  it('is offered on any screen, in that language', () => {
    const routes: Route[] = [
      { name: 'home' },
      { name: 'quiz', id: lessons[0]!.id },
      { name: 'examples', query: 'زَيْدٌ' },
      { name: 'options' },
    ];
    for (const route of routes) {
      const { text, url } = reportLink(route);
      expect(text).toBe(stringsFor(locale).report);
      expect(url.searchParams.get('app')).toBe('un7u');
      expect(url.searchParams.get('lang')).toBe(locale);
    }
  });
});

describe('the report link while the help language is shown', () => {
  let before: Pick<typeof settings, 'locale' | 'help'>;

  beforeAll(() => {
    before = { locale: settings.locale, help: settings.help };
    chooseLocale('ar');
    chooseHelp('en');
    switchLocale();
  });
  afterAll(() => {
    chooseHelp(before.help);
    chooseLocale(before.locale);
  });

  it('reads in the help language and writes the email in the chosen one', () => {
    const { text, url } = reportLink({ name: 'home' });
    expect(text).toBe(stringsFor('en').report);
    expect(url.searchParams.get('lang')).toBe('ar');
    expect(url.searchParams.get('details')).toContain('Language: ar, help en, shown en');
  });
});

// The progress is loaded once for the file, so these come after the tests that need it empty.
describe.each(locales)('screens of a learner with progress, in %s', (locale) => {
  beforeAll(() => {
    chooseLocale(locale);
    for (const lesson of lessons) progress.record({ type: 'quiz', lessonId: lesson.id, share: 1 });
    progress.record({ type: 'word', wordId: appCurriculum.vocabulary[0]!.id, correct: false });
    const lesson = lessons[0]!;
    progress.record({ type: 'answer', key: appCurriculum.authoredKeys(lesson.id)[0]!, correct: false });
  });

  it('renders what only progress shows', () => {
    const home = screen(Home, {});
    expect(home).toContain('href="#review"');
    screen(Drills, {});
    screen(Words, {});
    screen(PassageDrill, { style: 'tape', collection: 'quran' });
  });
});
