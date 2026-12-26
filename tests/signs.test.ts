import shapes from 'virtual:shapes';
import { describe, expect, it } from 'vitest';
import { drills, lessons } from '../src/content';
import samples from '../src/content/samples.json';
import type { Word } from '../src/content/types';
import { drawingOf, layoutSignedWord } from '../src/lib/signed';
import { analyze, fadeWord, type Fade } from '../src/lib/irab';

const words: Word[] = [
  ...lessons.flatMap((l) => l.examples.flatMap((e) => e.words)),
  ...Object.values(drills).flat().flatMap((p) => p.words),
];
/** "sign raf ُ", in the order of the word. */
const read = (text: string, irab: string) =>
  analyze({ text, irab }).parts.map((p) => [p.kind, p.state, 'from' in p ? text.slice(p.from, p.to) : ''].join(' ').trim());

describe('signs of i\'rab', () => {
  it('finds everything the written i\'rab names, in every word', () => {
    const off: string[] = [];
    for (const w of words) {
      // What a phrase or clause holds is not the word's own.
      const own = w.irab.replace(/،\s*و(الجار|الجملة|جملة|شبه|المصدر)[^،]*/g, '');
      const places = own.match(/في محل/g)?.length ?? 0;
      const signed = /علامة (رفعه|نصبه|خفضه|جزمه)|مرفوع|منصوب|مخفوض|مجزوم/.test(w.irab);
      const parts = analyze(w).parts;
      const found = parts.filter((p) => p.kind === 'place').length;
      if (found !== places || parts.length - found !== (signed ? 1 : 0)) off.push(`${w.text}: ${w.irab}`);
    }
    expect(off).toEqual([]);
  });
  it('never marks the same letter twice', () => {
    for (const w of words) {
      const at = analyze(w).parts.flatMap((p) => ('from' in p ? [[p.from, p.to] as const] : []));
      for (const [i, [from]] of at.entries()) if (i) expect(from, w.text).toBeGreaterThanOrEqual(at[i - 1]![1]);
    }
  });
  it('tells a letter that is a sign from a pronoun', () => {
    expect(read('المُسْلِمُونَ', 'فاعل مرفوع، وعلامة رفعه الواو لأنه جمع مذكر سالم')).toEqual(['sign raf و']);
    expect(read('يَكْتُبُونَ', 'فعل مضارع مرفوع، وعلامة رفعه ثبوت النون، والواو: ضمير في محل رفع فاعل')).toEqual(['place raf و', 'sign raf نَ']);
    expect(read('تَكْتُبُوا', 'فعل مضارع مجزوم، وعلامة جزمه حذف النون، والواو: ضمير في محل رفع فاعل')).toEqual(['place raf و', 'dropped jazm']);
  });
  it('colours by the state, not by the vowel', () => {
    expect(read('مَكَّةَ', 'اسم مخفوض بـ«إلى»، وعلامة خفضه الفتحة لأنه لا ينصرف')).toEqual(['sign khafd َ']);
    expect(read('خَالِدُ', 'منادى مفرد علم مبني على الضم في محل نصب')).toEqual(['place nasb خَالِدُ']);
  });
  it('looks past silent letters, and at the word before its pronoun', () => {
    expect(read('رَجُلًا', 'مفعول به منصوب، وعلامة نصبه الفتحة الظاهرة')).toEqual(['sign nasb ً']);
    expect(read('عَمْرٌو', 'فاعل مرفوع، وعلامة رفعه الضمة الظاهرة')).toEqual(['sign raf ٌ']);
    expect(read('لَكَ', 'اللام حرف خفض، والكاف: ضمير في محل خفض')).toEqual(['place khafd كَ']);
    expect(read('كِتَابِي', 'خبر مرفوع، وعلامة رفعه الضمة المقدرة، وهو مضاف، والياء: ضمير في محل خفض مضاف إليه')).toEqual(['implied raf بِ', 'place khafd ي']);
  });
  it('leaves a phrase that holds a place to the syntax tree', () => {
    const a = analyze({ text: 'فِي', irab: 'حرف خفض، والجار والمجرور في محل رفع خبر' });
    expect(a.parts).toEqual([]);
    expect(a.state).toBeNull();
  });
  it('keeps own-word state consistent with parts across the whole corpus', () => {
    for (const w of words) {
      const a = analyze(w);
      if (a.state !== null) expect(a.parts.length, `${w.text}: ${w.irab}`).toBeGreaterThan(0);
    }
  });
  it('fades only the parsed vowel sign at level 1 and preserves passive verbs at level 2', () => {
    // Vowel-signed word
    const w = { text: 'المُعَلِّمُ', irab: 'فاعل مرفوع، وعلامة رفعه الضمة الظاهرة' };
    expect(([0, 1, 2] as Fade[]).map((l) => fadeWord(w, l))).toEqual(['المُعَلِّمُ', 'المُعَلِّم', 'المعلّم']);
    // Attached pronoun before stem vowel & attached ـه harmony vowel
    expect(fadeWord({ text: 'صَدْرَكَ', irab: 'مفعول به منصوب، وعلامة نصبه الفتحة الظاهرة، وهو مضاف، والكاف: ضمير في محل خفض مضاف إليه' }, 1)).toBe('صَدْركَ');
    expect(fadeWord({ text: 'كِتَابُهُ', irab: 'فاعل مرفوع، وعلامة رفعه الضمة الظاهرة، وهو مضاف، والهاء: ضمير في محل خفض مضاف إليه' }, 1)).toBe('كِتَابه');
    expect(fadeWord({ text: 'كِتَابُهَا', irab: 'فاعل مرفوع، وعلامة رفعه الضمة الظاهرة، وهو مضاف، والهاء: ضمير في محل خفض مضاف إليه' }, 1)).toBe('كِتَابها'.replace('ها', 'هَا'));
    // Letter-signed and implied-sign words stay intact at level 1
    expect(fadeWord({ text: 'المُسْلِمُونَ', irab: 'فاعل مرفوع، وعلامة رفعه الواو لأنه جمع مذكر سالم' }, 1)).toBe('المُسْلِمُونَ');
    expect(fadeWord({ text: 'كِتَابِي', irab: 'خبر مرفوع، وعلامة رفعه الضمة المقدرة، وهو مضاف، والياء: ضمير في محل خفض مضاف إليه' }, 1)).toBe('كِتَابِي');
    // Built words and passive verbs
    expect(fadeWord({ text: 'قُلْتُ', irab: 'فعل ماضٍ مبني على السكون، والتاء: ضمير في محل رفع فاعل' }, 1)).toBe('قُلْتُ');
    expect(fadeWord({ text: 'قُرِئَ', irab: 'فعل ماضٍ مبني للمجهول، مبني على الفتح' }, 2)).toBe('قُرِئَ');
    expect(fadeWord({ text: 'يُكْتَبُ', irab: 'فعل مضارع مبني للمجهول مرفوع، وعلامة رفعه الضمة الظاهرة' }, 2)).toBe('يُكْتَب');
    // Corpus-wide sanity: level 0 is identity, fading never lengthens text, never throws
    for (const item of words) {
      expect(fadeWord(item, 0)).toBe(item.text);
      expect(fadeWord(item, 1).length).toBeLessThanOrEqual(item.text.length);
      expect(fadeWord(item, 2).length).toBeLessThanOrEqual(item.text.length);
    }
  });
});

it('has every word drawn, with each part to colour apart from the rest', () => {
  const { cases, ...others } = samples;
  const off = new Set<string>();
  for (const w of [...words, ...cases, ...Object.values(others)] as Word[]) {
    const drawing = drawingOf(w.text, shapes);
    for (const p of analyze(w).parts) {
      if (!('from' in p)) continue;
      const drawn = (i: number) => drawing?.glyphs.some((g) => g.at === i);
      for (let i = p.from; i < p.to; i++) {
        // The font draws لا as one shape, which is right when the part has both letters.
        const lam = w.text[i] === 'ا' ? w.text.slice(0, i).lastIndexOf('ل') : -1;
        const joined = lam >= p.from && /^ل[\u064b-\u0652]*$/.test(w.text.slice(lam, i)) && drawn(lam);
        if (!drawn(i) && !joined) off.add(`${w.text} ${i}`);
      }
    }
    if (!drawing) off.add(w.text);
  }
  expect([...off]).toEqual([]);
});

it('emits font metrics and lays out every Signed Word across the corpus', () => {
  expect(shapes.em).toBe(2048);
  expect(shapes.baseline).toBe(662);
  const { cases, ...others } = samples;
  for (const w of [...words, ...cases, ...Object.values(others)] as Word[]) {
    const layout = layoutSignedWord(w, shapes, true);
    expect(layout, w.text).toBeDefined();
    expect(Number.isFinite(layout!.widthEm) && layout!.widthEm > 0, w.text).toBe(true);
    for (const group of layout!.coloured) expect(group.glyphs.length, w.text).toBeGreaterThan(0);
    for (const ring of layout!.rings) {
      expect(Number.isFinite(ring.x) && Number.isFinite(ring.y), w.text).toBe(true);
      if (ring.kind === 'implied' && ring.state === 'khafd') expect(ring.y, w.text).toBeLessThan(2000);
    }
    const plainLayout = layoutSignedWord(w, shapes, false)!;
    expect(plainLayout.coloured).toEqual([]);
    expect(plainLayout.rings).toEqual([]);
  }
});
