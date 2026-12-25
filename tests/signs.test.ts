import shapes from 'virtual:shapes';
import { describe, expect, it } from 'vitest';
import { drills, lessons } from '../src/content';
import samples from '../src/content/samples.json';
import type { Word } from '../src/content/types';
import { drawingOf } from '../src/lib/shapes.svelte';
import { partsOf } from '../src/lib/signs';

const words: Word[] = [
  ...lessons.flatMap((l) => l.examples.flatMap((e) => e.words)),
  ...Object.values(drills).flat().flatMap((p) => p.words),
];
/** "sign raf ُ", in the order of the word. */
const read = (text: string, irab: string) =>
  partsOf({ text, irab }).map((p) => [p.kind, p.state, 'from' in p ? text.slice(p.from, p.to) : ''].join(' ').trim());

describe('signs of i\'rab', () => {
  it('finds everything the written i\'rab names, in every word', () => {
    const off: string[] = [];
    for (const w of words) {
      // What a phrase or clause holds is not the word's own.
      const own = w.irab.replace(/،\s*و(الجار|الجملة|جملة|شبه|المصدر)[^،]*/g, '');
      const places = own.match(/في محل/g)?.length ?? 0;
      const signed = /علامة (رفعه|نصبه|خفضه|جزمه)|مرفوع|منصوب|مخفوض|مجزوم/.test(w.irab);
      const parts = partsOf(w);
      const found = parts.filter((p) => p.kind === 'place').length;
      if (found !== places || parts.length - found !== (signed ? 1 : 0)) off.push(`${w.text}: ${w.irab}`);
    }
    expect(off).toEqual([]);
  });
  it('never marks the same letter twice', () => {
    for (const w of words) {
      const at = partsOf(w).flatMap((p) => ('from' in p ? [[p.from, p.to] as const] : []));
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
    expect(read('فِي', 'حرف خفض، والجار والمجرور في محل رفع خبر')).toEqual([]);
  });
});

it('has every word drawn, with each part to colour apart from the rest', () => {
  const { cases, ...others } = samples;
  const off = new Set<string>();
  for (const w of [...words, ...cases, ...Object.values(others)] as Word[]) {
    const drawing = drawingOf(w.text, shapes);
    for (const p of partsOf(w)) {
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
