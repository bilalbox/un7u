import { describe, expect, it } from 'vitest';
import { glossary, loadDrillTranslations, loadExplanation, locales } from '../src/content';
import type { Word, Branch, SummaryBlock } from '../src/content/types';
import { appCurriculum } from '../src/lib/curriculum';
import { resolveGlossary, wordBreakdown } from '../src/lib/glossary';
import { analyze, type Fade } from '../src/lib/irab';
import { normalizeDrillSign } from '../src/lib/passage-drill';
import { createAttempt } from '../src/lib/question';
import { bare, normalize, toJarr } from '../src/lib/text';
import { layoutTree } from '../src/lib/tree';

const { catalog, drills, getLesson, lessons } = appCurriculum;

/** Final vowel marks, ignoring shadda, silent alif and punctuation. */
const ending = (word: string) =>
  word.replace(/[^\u0621-\u0652]/g, '').replace(/\u0651/g, '').replace(/(\u064b)[اى]$/, '$1').at(-1);

const SIGNS: [RegExp, string[]][] = [
  [/^[^:]*وعلامة رفعه الضمة الظاهرة/, ['ُ', 'ٌ']],
  [/^[^:]*وعلامة نصبه الفتحة الظاهرة/, ['َ', 'ً']],
  [/^[^:]*وعلامة خفضه الكسرة الظاهرة/, ['ِ', 'ٍ']],
  [/^[^:]*وعلامة خفضه الفتحة/, ['َ']],
  [/^[^:]*وعلامة نصبه الكسرة/, ['ِ', 'ٍ']],
  [/^[^:]*وعلامة جزمه السكون(?!، وحُرّك)/, ['ْ']],
];

function wrongEndings(words: Word[]): string[] {
  const off: string[] = [];
  for (const w of words) {
    // Words with an attached pronoun do not end in their own sign.
    if (/وهو مضاف، و(الهاء|الكاف|الياء|«نا»)|^[^،]*حرف .*،/.test(w.irab) || /ضمير|للإطلاق/.test(w.irab)) continue;
    for (const [pattern, marks] of SIGNS)
      if (pattern.test(w.irab) && !marks.includes(ending(w.text) ?? '')) off.push(`${w.text}: ${w.irab}`);
  }
  return off;
}

it('has the chapters in order, each with a unique id', () => {
  expect(lessons.length).toBe(52);
  expect(new Set(lessons.map((l) => l.id)).size).toBe(lessons.length);
  expect(lessons.map((l) => l.unit)).toEqual(lessons.map((l) => l.unit).toSorted((a, b) => a - b));
});

it('is translated into every language of the app', () => {
  expect(locales.toSorted()).toEqual(['ar', 'en', 'id']);
});

describe.each(lessons.map((l) => [l.id, l] as const))('%s', (_id, lesson) => {
  it('has enough material', () => {
    expect(lesson.examples.length).toBeGreaterThanOrEqual(7);
    const closing = lesson.examples.filter((e) => e.closing);
    expect(closing.length).toBeGreaterThanOrEqual(2);
    for (const e of closing) expect(e.source, e.id).toBeTruthy();
    expect(lesson.questions.length).toBeGreaterThanOrEqual(10);
    expect(new Set(lesson.questions.map((q) => q.type)).size).toBe(4);
    // This lesson is about whole sentences, so it marks no word.
    if (lesson.id !== 'kalam') {
      for (const e of lesson.examples) expect(e.words.some((w) => w.focus)).toBe(true);
    }
  });

  it('writes the vowel ending that the i\'rab names', () => {
    expect(lesson.examples.flatMap((e) => wrongEndings(e.words))).toEqual([]);
  });

  it('names governors that are other words of the sentence', () => {
    for (const e of lesson.examples)
      e.words.forEach((w, n) => {
        if (w.by !== undefined) expect(e.words[w.by] && w.by !== n, w.text).toBeTruthy();
      });
  });

  it('has sound questions', () => {
    expect(new Set(lesson.questions.map((q) => q.id)).size).toBe(lesson.questions.length);
    for (const item of catalog.authored(lesson)) {
      const q = item.question;
      const attempt = createAttempt(item);
      if (attempt.kind === 'choice' && q.type === 'choice') {
        expect(new Set([q.correct, ...q.wrong]).size, q.id).toBe(4);
      } else if (attempt.kind === 'find') {
        expect(attempt.words.filter((w) => w.correct).length, q.id).toBe(1);
        expect(attempt.words.length, q.id).toBeGreaterThanOrEqual(3);
      } else if (attempt.kind === 'cloze' && q.type === 'cloze') {
        expect(attempt.blanks.length, q.id).toBeGreaterThanOrEqual(1);
        expect(attempt.bank.length, q.id).toBeGreaterThan(attempt.blanks.length);
        let a = attempt;
        const answers = [...q.text.matchAll(/\{\^?([^/}]+)/g)].map((m) => m[1]!);
        for (const ans of answers) {
          const chip = a.bank.find((c) => !c.used && c.text === ans);
          expect(chip, q.id).toBeDefined();
          a = a.toggleBank(chip!.index);
        }
        expect(a.submit().result?.correct, q.id).toBe(true);
        for (const extra of q.extra) expect(answers, q.id).not.toContain(extra);
      } else if (attempt.kind === 'type' && q.type === 'type') {
        const matches = [...q.text.matchAll(/\{([^}]+)\}/g)];
        expect(matches.length, q.id).toBe(1);
        for (const accepted of matches[0]![1]!.split('/')) {
          expect(attempt.setInput(accepted).submit().result?.correct, q.id).toBe(true);
          expect(normalize(accepted), q.id).not.toBe('');
        }
      }
    }
  });

  it('builds example questions with one right answer', () => {
    for (const item of catalog.derived(lesson)) {
      const attempt = createAttempt(item);
      if (attempt.kind === 'choice') expect(new Set(attempt.options.map((o) => o.text)).size).toBe(attempt.options.length);
      if (attempt.kind === 'find') expect(attempt.words.filter((w) => w.correct).length).toBe(1);
    }
  });

  it.each(locales)('is explained completely in %s', async (locale) => {
    const { locale: used, content } = await loadExplanation(lesson.id, locale);
    expect(used).toBe(locale);
    const arabic = (await loadExplanation(lesson.id, 'ar')).content;
    expect(content.goal).toBeTruthy();
    expect(content.cards.length).toBe(arabic.cards.length);
    // Every word of every example is translated; the examples are already in Arabic.
    if (locale === 'ar') expect(content.glosses).toBeUndefined();
    else {
      expect(Object.keys(content.glosses ?? {})).toEqual(lesson.examples.map((e) => e.id));
      for (const e of lesson.examples) {
        const glosses = content.glosses![e.id]!;
        expect(glosses.length, e.id).toBe(e.words.length);
        for (const g of glosses) expect(g, e.id).toMatch(/^[^\u0600-\u06ff]*[a-z][^\u0600-\u06ff]*$/i);
      }
    }
    // The summary is there, with the same tables, diagrams and points in every language.
    const shape = (blocks: SummaryBlock[]) =>
      blocks.map((b) =>
        'table' in b ? [b.table.head.length, ...b.table.rows.map((r) => r.length)]
        : 'points' in b ? b.points.length
        : branches(b.diagram));
    expect(content.summary.length).toBeGreaterThan(1);
    expect(shape(content.summary)).toEqual(shape(arabic.summary));
    for (const b of content.summary)
      if ('table' in b) for (const r of b.table.rows) expect(r.length).toBe(b.table.head.length);
    expect(Object.keys(content.notice ?? {})).toEqual(lesson.examplesFirst ? lesson.examples.map((e) => e.id) : []);
    expect(Object.keys(content.questions ?? {}).filter((id) => !lesson.questions.some((q) => q.id === id))).toEqual([]);
    for (const item of catalog.authored(lesson)) {
      const base = createAttempt(item);
      const loc = base.localize(content);
      const q = loc.item.question;
      if (loc.kind === 'choice' && q.type === 'choice') expect(new Set([q.correct, ...q.wrong]).size, q.id).toBe(4);
      if ((loc.kind === 'cloze' && base.kind === 'cloze') || (loc.kind === 'type' && base.kind === 'type')) {
        const parse = (t: string) =>
          [...t.matchAll(/\{(\^?)([^}]+)\}/g)].map((m) => ({ free: m[1] === '^', accepted: m[2]!.split('/') }));
        const blanks = parse(loc.text);
        const original = parse(base.text);
        expect(blanks.map((b) => b.free), q.id).toEqual(original.map((b) => b.free));
        // Answers are Arabic terms and examples in every language.
        for (const [i, b] of blanks.entries())
          if (/[\u0600-\u06ff]/.test(b.accepted[0]!)) expect(b.accepted, q.id).toEqual(expect.arrayContaining(original[i]!.accepted));
        expect(loc.groups.flatMap((g) => g.parts).filter((p) => 'blank' in p).length, q.id).toBe(blanks.length);
        if (loc.kind === 'cloze' && q.type === 'cloze') {
          let a = loc;
          for (const b of blanks) {
            const chip = a.bank.find((c) => !c.used && c.text === b.accepted[0]!);
            expect(chip, q.id).toBeDefined();
            a = a.toggleBank(chip!.index);
          }
          expect(a.submit().result?.correct, q.id).toBe(true);
          for (const extra of q.extra) expect(blanks.map((b) => b.accepted[0]), q.id).not.toContain(extra);
        }
      }
    }
    expect(Object.keys(content.why).toSorted()).toEqual(lesson.questions.map((q) => q.id).toSorted());
  });
});

describe.each(['en', 'id'] as const)('explanations in %s', (locale) => {
  it.each(lessons)('$id explains each example and question', async (lesson) => {
    const { content } = await loadExplanation(lesson.id, locale);
    const resolved = resolveGlossary(lesson, locale, content.glossary);
    expect(lesson.terms?.length).toBeGreaterThan(0);
    for (const t of lesson.terms!) {
      expect(glossary[t]?.en).toBeTruthy();
      expect(glossary[t]?.id).toBeTruthy();
    }
    if (lesson.unit > 1 || !lesson.early) {
      expect(content.glossary).toBeUndefined();
    } else if (content.glossary) {
      for (const [k, v] of Object.entries(content.glossary)) {
        expect(lesson.terms).toContain(k);
        expect(v).not.toBe(glossary[k]?.[locale]);
      }
    }
    for (const { id } of lesson.questions) expect(content.questions?.[id], id).toBeDefined();
    for (const { id, words, closing } of lesson.examples) {
      if (closing) {
        expect(content.translations?.[id], id).toMatch(/[a-z]/i);
        expect(content.translations?.[id], id).not.toMatch(/\[\d+\]/);
        expect(content.translations?.[id], id).not.toMatch(/[\u0600-\u06ff]/);
        expect(content.translations?.[id], id).not.toContain('**');
      } else {
        expect(content.translations?.[id], id).toMatch(/\*\*.+\*\*/);
      }
      for (const word of words) {
        const guide = word.guide!;
        expect(lesson.terms, word.text).toContain(guide[0]);
        expect(resolved?.[guide[0]], word.text).toBeTruthy();
        expect(word.irab).toContain(guide[0]);
        if (guide.length === 4) {
          const [, status, marker, suffix] = guide;
          expect(word.irab).toContain(status);
          expect(lesson.terms).toContain(status);
          expect(resolved?.[status]).toBeTruthy();
          expect(lesson.terms).toContain(marker);
          expect(resolved?.[marker]).toBeTruthy();
          expect(word.text.endsWith(suffix), word.text).toBe(true);
        }
      }
    }
  });

  it('reverses the meaning when only the endings change', async () => {
    const { content } = await loadExplanation('fail-maful', locale);
    expect(content.glosses!.e4).toEqual(content.glosses!.e5);
    expect(content.translations!.e4).not.toEqual(content.translations!.e5);
    const pair = getLesson('hal')!.questions.filter((q) => q.id === 'q25' || q.id === 'q26');
    expect(pair).toHaveLength(2);
    const [a, b] = pair;
    expect(bare(a!.sentence!)).toBe(bare(b!.sentence!));
    expect(a!.sentence).not.toBe(b!.sentence);
    const hal = (await loadExplanation('hal', locale)).content;
    expect(hal.questions!.q25!.correct).not.toBe(hal.questions!.q26!.correct);
  });
});

const branches = (b: Branch): unknown[] => (b.children ?? []).map(branches);

describe('syntax trees', () => {
  const plain = (s: string) => bare(s).replace(/ـ/g, '').replace(/[أإآ]/g, 'ا');
  it.each(lessons.flatMap((l) => l.examples.map((e) => [`${l.id}/${e.id}`, e] as const)))('%s', (_, example) => {
    const { nodes, arcs, groups = [] } = example.tree;
    for (const n of nodes) {
      expect(n.tag).toBeTruthy();
      if (n.hidden) expect(n.text).toMatch(/^\(.+\)$/);
      else if (!/^(الله|نا)$/.test(plain(n.text))) expect(plain(example.words[n.word!]!.text)).toContain(plain(n.text));
    }
    // Words stand in the order they are said.
    const order = nodes.flatMap((n) => n.word ?? []);
    expect(order).toEqual(order.toSorted((a, b) => a - b));
    expect(arcs.length).toBeGreaterThan(0);
    for (const a of [...arcs, ...groups]) {
      expect(nodes[a.from]).toBeDefined();
      expect(nodes[a.to]).toBeDefined();
    }
    for (const a of arcs) expect(a.from).not.toBe(a.to);
    for (const g of groups) expect(g.from).toBeLessThanOrEqual(g.to);

    // Labels neither collide nor leave the drawing.
    const small = (s: string) => bare(s).length * 6;
    const layout = layoutTree(example.tree, { rem: 16, word: (s) => bare(s).length * 11, small });
    const boxes = [
      ...arcs.map((a, i) => [layout.arcs[i]!.label, small(a.label)] as const),
      ...groups.map((g, i) => [layout.groups[i]!.label, small(g.label)] as const),
    ];
    for (const [i, [[x, y], w]] of boxes.entries()) {
      expect(x - w / 2).toBeGreaterThanOrEqual(-1);
      expect(x + w / 2).toBeLessThanOrEqual(layout.width + 1);
      for (const [[x2, y2], w2] of boxes.slice(i + 1))
        expect(Math.abs(y - y2) > 14 || Math.abs(x - x2) >= (w + w2) / 2 - 1).toBe(true);
    }
  });
});

describe('matn', () => {
  const withMatn = lessons.filter((l) => l.matn);
  it.each(['en', 'id'] as const)('is translated in %s, and quotes only what the author wrote', async (locale) => {
    for (const lesson of lessons) {
      const { content } = await loadExplanation(lesson.id, locale);
      expect(Boolean(content.matn), lesson.id).toBe(Boolean(lesson.matn));
      if (content.matnNote) expect(content.matn, lesson.id).toBeTruthy();
      for (const [, quote] of (content.matn ?? '').matchAll(/«([^»]+)»/g))
        for (const part of quote!.split('، ')) expect(lesson.matn, `${lesson.id}: ${part}`).toContain(part);
    }
  });
  it('has its notes in the same lessons in both languages', async () => {
    const noted = async (locale: 'en' | 'id') =>
      (await Promise.all(withMatn.map((l) => loadExplanation(l.id, locale)))).map((e) => Boolean(e.content.matnNote));
    expect(await noted('en')).toEqual(await noted('id'));
  });
});

it('can say جر for every خفض', async () => {
  const explained = await Promise.all(lessons.map((l) => loadExplanation(l.id, 'ar')));
  const text = JSON.stringify([lessons.map(({ matn, ...rest }) => rest), explained, drills, glossary]);
  expect(text).toContain('خفض');
  expect(bare(toJarr(text))).not.toMatch(/خفض|خفوض|خافض/);
  // The two terms are never set against each other, which would read as "جر is جر".
  expect(text).not.toMatch(/الخفض (هو|أو) الجر/);
});

/** A sign written without «الظاهرة», which has a second spelling. */
const hasShortSign = (w: Word) => ['الضمة', 'الفتحة', 'الكسرة'].includes(analyze(w).sign ?? '');

it('has drill words whose sign is written short', () => {
  const words = Object.values(drills).flatMap((passages) => passages.flatMap((p) => p.words));
  expect(words.filter((w) => w.role && hasShortSign(w)).length).toBeGreaterThan(0);
});

describe.each(Object.entries(drills))('drills: %s', (collection, passages) => {
  it('has unique ids, sources and known lessons', () => {
    expect(new Set(passages.map((p) => p.id)).size).toBe(passages.length);
    for (const p of passages) {
      expect(p.source).toBeTruthy();
      for (const w of p.words) {
        expect(w.irab, w.text).toBeTruthy();
        if (w.role) expect(w.needs!.every((id) => getLesson(id)), w.text).toBe(true);
      }
    }
  });

  it('writes the vowel ending that the i\'rab names', () => {
    expect(passages.flatMap((p) => wrongEndings(p.words))).toEqual([]);
  });

  it('asks sound questions at every stage', () => {
    for (const p of passages)
      p.words.forEach((w, n) => {
        if (!w.role) return;
        for (let seen = 0; seen < 4; seen++)
          for (const level of [0, 1, 2] as Fade[]) {
            const item = catalog.drillItem(collection as 'quran', p, n, { seen, level, knownRoles: new Set() });
            const q = item.question;
            const attempt = createAttempt(item);
            const at = `${p.id} ${w.text} ${q.type}`;
            if (attempt.kind === 'choice' && q.type === 'choice') {
              expect(q.correct, at).toBeTruthy();
              expect(new Set([q.correct, ...q.wrong]).size, at).toBe(4);
            } else if (attempt.kind === 'find') {
              expect(attempt.words.length, at).toBe(p.words.length);
              expect(attempt.words.filter((x) => x.correct).length, at).toBe(1);
              expect(attempt.words.filter((x) => x.about).length, at).toBe(1);
              const rightIdx = attempt.words.findIndex((x) => x.correct);
              expect(attempt.pick(rightIdx).words.length, at).toBe(attempt.words.length);
            } else if (attempt.kind === 'cloze' && q.type === 'cloze') {
              const answers = [...q.text.matchAll(/\{\^?([^/}]+)/g)].map((m) => m[1]!);
              expect(answers.length, at).toBeGreaterThanOrEqual(1);
              expect(new Set([...answers, ...q.extra]).size, at).toBe(answers.length + q.extra.length);
              for (const a of answers) expect(q.text.split(a).length, `${at}: ${q.text}`).toBe(2);
            }
          }
      });
  });

  it('offers no second spelling of the right sign as a wrong one', () => {
    const off: string[] = [];
    for (const p of passages)
      p.words.forEach((w, n) => {
        if (!w.role || !hasShortSign(w)) return;
        for (let seen = 0; seen < 4; seen++)
          for (let i = 0; i < 40; i++) {
            const { question: q } = catalog.drillItem(collection as 'quran', p, n, { seen, level: 0, knownRoles: new Set() });
            let choices: string[] = [];
            if (q.type === 'choice') choices = [q.correct, ...q.wrong];
            else if (q.type === 'cloze') choices = [...[...q.text.matchAll(/\{\^?([^/}]+)/g)].map((m) => m[1]!), ...q.extra];
            if (new Set(choices.map(normalizeDrillSign)).size !== choices.length)
              off.push(`${p.id}/${n} ${q.type}: ${choices.join('، ')}`);
          }
      });
    expect(off).toEqual([]);
  });

  it.each(['en', 'id'] as const)('resolves glossary breakdowns in %s for every askable word', (locale) => {
    for (const p of passages) {
      for (const w of p.words) {
        if (!w.role) continue;
        const b = wordBreakdown(w, locale);
        expect(b, `${p.id} ${w.text}`).not.toBeNull();
        expect(b!.role?.gloss, `${p.id} ${w.text} role`).toBeTruthy();
        if (b!.status) expect(b!.status.gloss, `${p.id} ${w.text} status`).toBeTruthy();
        if (b!.marker) expect(b!.marker.gloss, `${p.id} ${w.text} marker`).toBeTruthy();
        if (b!.builtOn) expect(b!.builtOn.gloss, `${p.id} ${w.text} builtOn`).toBeTruthy();
      }
    }
  });
});

it('recognizes الكسر in BUILT_ON analysis', () => {
  expect(analyze({ text: 'هَذِهِ', irab: 'اسم إشارة مبني على الكسر في محل نصب مفعول به' }).builtOn).toBe('الكسر');
});

describe('drill passage translations', () => {
  const allPassageIds = Object.values(drills)
    .flat()
    .map((p) => p.id)
    .toSorted();

  it('has no translation file for Arabic', async () => {
    expect(await loadDrillTranslations('ar')).toBeUndefined();
  });

  it.each(['en', 'id'] as const)('translates every drill passage cleanly in %s', async (locale) => {
    const map = await loadDrillTranslations(locale);
    expect(map).toBeDefined();
    expect(Object.keys(map!).toSorted()).toEqual(allPassageIds);
    for (const id of allPassageIds) {
      const text = map![id]!;
      expect(text.trim(), `${locale}/${id}`).toBe(text);
      expect(text, `${locale}/${id}`).toMatch(/[a-z]/i);
      expect(text, `${locale}/${id} stray footnote`).not.toMatch(/\[\d+\]/);
      expect(text, `${locale}/${id} Arabic script`).not.toMatch(/[\u0600-\u06ff]/);
      expect(text, `${locale}/${id} markdown bold`).not.toContain('**');
    }
  });
});
