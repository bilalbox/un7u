import { describe, expect, it, vi } from 'vitest';
import { appCurriculum } from '../src/lib/curriculum';
import { createIndexLoader } from '../src/lib/examples';
import { searchGlossary, wordBreakdown } from '../src/lib/glossary';
import { analyze, fadeWord, type Fade } from '../src/lib/irab';
import { deviceLocale } from '../src/lib/display';
import { createAttempt, type Item } from '../src/lib/question';
import { grade } from '../src/lib/progress';
import { langOf, mixed, studied, toJarr } from '../src/lib/text';

const { catalog, lessons } = appCurriculum;

const typed = (text: string): Item => ({
  key: 'test/t',
  solutionDisplay: 'separate',
  question: { id: 'q', type: 'type', text },
});
const checkTyped = (item: Item, value: string) => {
  const a = createAttempt(item);
  if (a.kind !== 'type') throw new Error('expected type');
  return a.setInput(value).submit().result?.correct ?? false;
};

describe('typed answers', () => {
  it('ignores vowel marks and hamza seats', () => {
    expect(checkTyped(typed('{المعلمون}'), 'المُعَلِّمُونَ ')).toBe(true);
    expect(checkTyped(typed('{أخوك}'), 'اخوك')).toBe(true);
  });
  it('still tells i\'rab letters apart', () => {
    expect(checkTyped(typed('{أخوك}'), 'أخاك')).toBe(false);
    expect(checkTyped(typed('{المعلمين}'), 'المعلمون')).toBe(false);
    expect(checkTyped(typed('{يكتبوا}'), 'يكتبون')).toBe(false);
    expect(checkTyped(typed('{مفيدا}'), 'مفيد')).toBe(false);
    expect(checkTyped(typed('{البارد}'), 'باردا')).toBe(false);
    expect(checkTyped(typed('{البارد}'), 'بارد')).toBe(false);
  });
});

describe('starting language', () => {
  const now = ['ar', 'en', 'id'] as const;
  it('is Indonesian on an Indonesian device', () => {
    expect(deviceLocale('id-ID', now)).toBe('id');
    expect(deviceLocale('id', now)).toBe('id');
  });
  it('is Arabic on any device the app is not translated for', () => {
    expect(deviceLocale('ar-SA', now)).toBe('ar');
    expect(deviceLocale('fr-FR', now)).toBe('ar');
    expect(deviceLocale('idu', now)).toBe('ar');
    expect(deviceLocale(undefined, now)).toBe('ar');
  });
  it('is English on an English device', () => {
    expect(deviceLocale('en-GB', now)).toBe('en');
    expect(deviceLocale('en', now)).toBe('en');
  });
});

describe('word bank', () => {
  const item: Item = {
    key: 'test/c',
    solutionDisplay: 'separate',
    question: { id: 'q', type: 'cloze', text: '{^أ} و{^ب} ثم {ج}', extra: ['د'] },
  };
  const check = (...ws: string[]) => {
    let a = createAttempt(item);
    if (a.kind !== 'cloze') throw new Error('expected cloze');
    for (const w of ws) {
      const chip = a.bank.find((c) => !c.used && c.text === w);
      if (chip) a = a.toggleBank(chip.index);
    }
    return a.submit().blanks.map((b) => b.state === 'right');
  };
  it('accepts free blanks in any order, but not twice', () => {
    expect(check('ب', 'أ', 'ج')).toEqual([true, true, true]);
    expect(check('أ', 'د', 'ج')).toEqual([true, false, true]);
  });
  it('holds other blanks to their place', () => {
    expect(check('ج', 'ب', 'أ')).toEqual([false, true, false]);
  });
});

describe('sessions', () => {
  it('asks every written question once', () => {
    for (const lesson of lessons) {
      const keys = catalog.lessonQuiz(lesson).map((i) => i.key);
      expect(new Set(keys).size).toBe(keys.length);
      expect(catalog.authored(lesson).every((i) => keys.includes(i.key))).toBe(true);
    }
  });
  it('finds any question again by its key', () => {
    for (const lesson of lessons)
      for (const i of [...catalog.authored(lesson), ...catalog.derived(lesson)]) expect(catalog.resolve(i.key)?.key).toBe(i.key);
  });
});

describe('spaced repetition', () => {
  const day = 86_400_000;
  const now = new Date(2026, 0, 1, 9).getTime();
  it('waits longer after each success and starts over after a miss', () => {
    const one = grade(undefined, 'k', true, now);
    const two = grade(one, 'k', true, now + day);
    expect([one.box, two.box]).toEqual([1, 2]);
    expect(two.due - now).toBeGreaterThan(3 * day);
    expect(grade(two, 'k', false, now + 5 * day)).toMatchObject({ box: 0, due: now + 5 * day });
  });
  it('does not count repeats on the same day', () => {
    const one = grade(undefined, 'k', true, now);
    expect(grade(one, 'k', true, now + 1000).box).toBe(1);
  });
});

it('reads the i\'rab state from the text', () => {
  expect(analyze({ text: 'كِتَابُكَ', irab: 'فاعل مرفوع، وهو مضاف، والكاف: ضمير في محل خفض مضاف إليه' }).state).toBe('raf');
  expect(analyze({ text: 'بِالقَلَمِ', irab: 'الباء حرف خفض، والقلم: اسم مخفوض' }).state).toBe('khafd');
  expect(analyze({ text: 'قُلْتُ', irab: 'فعل ماضٍ مبني على السكون، والتاء: ضمير في محل رفع فاعل' }).state).toBe(null);
});

describe('fading vowel marks', () => {
  const word = (text: string, irab: string) => ({ text, irab });
  it('hides the ending first, then all but shadda', () => {
    const w = word('المُعَلِّمُ', 'فاعل مرفوع، وعلامة رفعه الضمة الظاهرة');
    expect([0, 1, 2].map((l) => fadeWord(w, l as Fade))).toEqual(['المُعَلِّمُ', 'المُعَلِّم', 'المعلّم']);
  });
  it('hides the vowel before an attached pronoun', () => {
    const irab = 'مفعول به منصوب، وعلامة نصبه الفتحة الظاهرة، وهو مضاف، والكاف: ضمير في محل خفض مضاف إليه';
    expect(fadeWord(word('صَدْرَكَ', irab), 1)).toBe('صَدْركَ');
  });
  it('keeps built words and passive verbs readable', () => {
    expect(fadeWord(word('قُلْتُ', 'فعل ماضٍ مبني على السكون، والتاء: ضمير في محل رفع فاعل'), 1)).toBe('قُلْتُ');
    expect(fadeWord(word('قُرِئَ', 'فعل ماضٍ مبني للمجهول، مبني على الفتح'), 2)).toBe('قُرِئَ');
  });
});

describe('Arabic to study inside a line of text', () => {
  const found = (s: string, around?: 'rtl' | 'ltr') => studied(s, around).filter((r) => r.studied).map((r) => r.text);
  it('is what is written with its vowels', () => {
    expect(found('مثل: كَتَبَ الطَّالِبُ، والفاعل هنا الطَّالِبُ.')).toEqual(['كَتَبَ الطَّالِبُ', 'الطَّالِبُ']);
    expect(found('جَاءَ فِي البَيْتِ')).toEqual(['جَاءَ فِي البَيْتِ']);
  });
  it('is not prose with a mark that tells two words apart', () => {
    expect(found('يُطلب فعلٌ معيّن، وتُلوَّن الحركة، تعذّر تحميلها أيضًا')).toEqual([]);
  });
  it('is any word with a vowel in another language, but not a bare term', () => {
    expect(found('ماضٍ', 'ltr')).toEqual(['ماضٍ']);
    expect(found('فعل مضارع', 'ltr')).toEqual([]);
  });
  it('tells a vowel mark shown by itself', () => {
    expect(studied('ـَ')).toEqual([{ text: 'ـَ', studied: 'mark' }]);
    expect(studied('ـُونَ')).toEqual([{ text: 'ـُونَ', studied: 'word' }]);
  });
  it('loses no text', () => {
    for (const s of ['', 'abc', ' كَتَبَ ', 'أ ـُ ـِ ب', 'قال: «كَتَبَ» ثم ـْ.']) {
      for (const around of ['rtl', 'ltr'] as const) expect(studied(s, around).map((r) => r.text).join('')).toBe(s);
    }
  });
});

describe('language of a text', () => {
  it('is Arabic only when all of it is', () => {
    expect(langOf('مرفوع', 'en')).toBe('ar');
    expect(langOf('إعراب practice', 'en')).toBe('en');
    expect(langOf('12')).toBeUndefined();
  });
});

describe('Arabic inside another language', () => {
  const arabic = (s: string) => mixed(s).filter((p) => p.arabic).map((p) => p.runs.map((r) => r.text).join(''));
  it('sets each term or quotation apart', () => {
    expect(arabic('الفاعل, المبتدأ, dan الخبر.')).toEqual(['الفاعل', 'المبتدأ', 'الخبر']);
    expect(arabic('Ketuk اسم «كان» pada «أَنَا، هُوَ».')).toEqual(['اسم «كان»', '«أَنَا، هُوَ»']);
    expect(arabic('فاعل-nya مرفوع')).toEqual(['فاعل', 'مرفوع']);
  });
  it('keeps the choices, gaps and patterns of a phrase together', () => {
    expect(arabic('مَا وَصَلَ إِلَّا خَالِد**ًا** / خَالِد**ٌ** — Not one arrived.')).toEqual(['مَا وَصَلَ إِلَّا خَالِدًا / خَالِدٌ']);
    expect(arabic('وَ**الجَيْشُ/الجَيْشَ** — and the army')).toEqual(['وَالجَيْشُ/الجَيْشَ']);
    expect(arabic('**إِمَّا** … وَإِمَّا — either … or')).toEqual(['إِمَّا … وَإِمَّا']);
    expect(arabic('Verb + doer (فعل + فاعل + مفعول به)')).toEqual(['فعل + فاعل + مفعول به']);
  });
  it('leaves to the sentence what belongs to it', () => {
    expect(arabic('مَا + أَجْمَلَ + a noun')).toEqual(['مَا', 'أَجْمَلَ']);
    expect(arabic('كِتَابٌ → كِتَابُ زَيْدٍ, a book')).toEqual(['كِتَابٌ', 'كِتَابُ زَيْدٍ']);
    expect(arabic('رفع — ضمة: the doctor')).toEqual(['رفع', 'ضمة']);
    expect(arabic('They are «لَيْتَ» … «إِنَّ» is')).toEqual(['«لَيْتَ»', '«إِنَّ»']);
  });
  it('ends an example with its own mark', () => {
    expect(arabic('مَا أَجْمَلَ السَّمَاءَ! — How beautiful!')).toEqual(['مَا أَجْمَلَ السَّمَاءَ!']);
    expect(arabic('وَصَلَ … — … arrived')).toEqual(['وَصَلَ …']);
    expect(arabic('after لَنْ, أَنْ …')).toEqual(['لَنْ', 'أَنْ']);
    expect(arabic('Is it a حال?')).toEqual(['حال']);
  });
  it('keeps bold across the pieces', () => {
    const bold = mixed('**Yang diberi «ال»**: x').flatMap((p) => p.runs).filter((r) => r.bold);
    expect(bold.map((r) => r.text)).toEqual(['Yang diberi ', '«ال»']);
  });
  it('leaves an Arabic sentence whole', () => {
    expect(mixed('الفاعل اسم **مرفوع**.').length).toBe(1);
  });
  it('keeps a blank inside its Arabic phrase', () => {
    const groupsOf = (text: string) => {
      const a = createAttempt(typed(text));
      if (a.kind !== 'type') throw new Error('expected type');
      return a.groups;
    };
    expect(groupsOf('The **big** one: {كبرى}').flatMap((g) => g.parts)).toEqual([
      { text: 'The ' }, { text: 'big', bold: true }, { text: ' one: ' }, { blank: 0 },
    ]);
    const groups = groupsOf('Lengkapi: «نَجَحَ {أخوك} اليَوْمَ» dan {فاعل}');
    expect(groups.map((g) => [g.arabic, g.parts.length])).toEqual([[false, 1], [true, 3], [false, 1], [true, 1]]);
  });
  it('changes the term there too', () => {
    expect(toJarr('Ketuk اسم yang مخفوض')).toBe('Ketuk اسم yang مجرور');
  });
});

describe('examples index cache', () => {
  it('evicts failed loads so a retry can succeed and cache', async () => {
    let shouldFail = true;
    const loader = vi.fn(async () => {
      if (shouldFail) throw new Error('network');
      return {};
    });
    const load = createIndexLoader(loader);

    await expect(load('en')).rejects.toThrow('network');

    shouldFail = false;
    const second = load('en');
    const entries = await second;
    const expectedCount = lessons.reduce((sum, l) => sum + l.examples.length, 0);
    expect(entries).toHaveLength(expectedCount);
    expect(entries[0]?.key).toBe(`${lessons[0]!.id}/${lessons[0]!.examples[0]!.id}`);

    const callsAfterSecond = loader.mock.calls.length;
    expect(callsAfterSecond).toBeGreaterThan(lessons.length);

    const third = load('en');
    expect(third).toBe(second);
    await third;
    expect(loader).toHaveBeenCalledTimes(callsAfterSecond);
  });
});

describe('glossary breakdown and lookup', () => {
  it('returns null in Arabic-only mode', () => {
    expect(
      wordBreakdown({ text: 'الْوَلَدُ', irab: 'فاعل مرفوع، وعلامة رفعه الضمة الظاهرة', role: 'فاعل' }, 'ar'),
    ).toBeNull();
  });

  it('resolves verb sentinel role to past vs imperative', () => {
    const past = wordBreakdown({ text: 'قَالَ', irab: 'فعل ماضٍ مبني على الفتح', role: 'verb' }, 'en');
    expect(past?.role).toEqual({ term: 'فعل ماضٍ', gloss: 'past-tense verb' });
    expect(past?.builtOn).toEqual({ term: 'الفتح', gloss: 'fixed a ending (بناء on ـَ)' });

    const imperative = wordBreakdown({ text: 'اكْتُبْ', irab: 'فعل أمر مبني على السكون', role: 'verb' }, 'id');
    expect(imperative?.role).toEqual({ term: 'فعل أمر', gloss: 'kata perintah, seperti “tulislah!”' });
    expect(imperative?.builtOn).toEqual({ term: 'السكون', gloss: 'tanpa harakat (ـْ)' });
  });

  it('resolves الكسر built-on and كسرة مقدرة sign cleanly', () => {
    const kasr = wordBreakdown(
      { text: 'هَذِهِ', irab: 'اسم إشارة مبني على الكسر في محل نصب مفعول به', role: 'مفعول به' },
      'en',
    );
    expect(kasr?.status?.term).toBe('منصوب');
    expect(kasr?.builtOn).toEqual({ term: 'الكسر', gloss: 'fixed i ending (بناء on ـِ)' });

    const impliedKasra = wordBreakdown(
      { text: 'الدَّاعِي', irab: 'اسم مخفوض بحرف الخفض، وعلامة خفضه الكسرة المقدرة', role: 'اسم مخفوض بحرف' },
      'en',
    );
    expect(impliedKasra?.role).toEqual({ term: 'اسم مخفوض بحرف', gloss: 'noun in خفض after a preposition' });
    expect(impliedKasra?.marker).toEqual({
      term: 'الكسرة المقدرة',
      gloss: 'implied i vowel (not pronounced)',
    });
  });

  it('omits status and marker glosses on guided lesson words while keeping them on unguided drill words', () => {
    const guided = wordBreakdown(
      {
        text: 'الْوَلَدُ',
        irab: 'فاعل مرفوع، وعلامة رفعه الضمة الظاهرة',
        guide: ['فاعل', 'مرفوع', 'ضمة', 'ـُ'],
      },
      'en',
    );
    expect(guided?.role?.gloss).toBeTruthy();
    expect(guided?.status).toEqual({ term: 'مرفوع' });
    expect(guided?.marker).toEqual({ term: 'ضمة', detail: 'ـُ' });
  });

  it('searches glossary across Arabic (including جر/خفض), Latin, and hides in Arabic mode', () => {
    expect(searchGlossary('فاعل', 'ar')).toEqual([]);
    expect(searchGlossary('مجرور', 'en')[0]?.term).toBe('مخفوض');
    expect(searchGlossary('doer', 'en')[0]?.term).toBe('فاعل');
  });
});
