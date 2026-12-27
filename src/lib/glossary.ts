/**
 * Pure glossary resolution, bilingual word breakdown, and cross-lesson term search.
 * Zero Svelte runes and zero DOM coupling.
 */
import { glossary } from '../content';
import type { DrillWord, Lesson, Locale, Word } from '../content/types';
import { analyze, type State } from './irab';
import { normalizeArabicSearch, normalizeLatinSearch } from './text';

export interface BreakdownField {
  readonly term: string;
  readonly detail?: string;
  readonly gloss?: string;
}

export interface WordBreakdown {
  readonly role?: BreakdownField;
  readonly status?: BreakdownField;
  readonly marker?: BreakdownField;
  readonly builtOn?: BreakdownField;
}

export interface GlossaryHit {
  readonly term: string;
  readonly definition: string;
}

const STATE_TERMS: Readonly<Record<State, string>> = {
  raf: 'مرفوع',
  nasb: 'منصوب',
  khafd: 'مخفوض',
  jazm: 'مجزوم',
};

const SIGN_KEYS: Readonly<Record<string, string>> = {
  'الضمة الظاهرة': 'ضمة',
  الضمة: 'ضمة',
  'الفتحة الظاهرة': 'فتحة',
  الفتحة: 'فتحة',
  'الكسرة الظاهرة': 'كسرة',
  الكسرة: 'كسرة',
  'الضمة المقدرة': 'ضمة مقدرة',
  'الفتحة المقدرة': 'فتحة مقدرة',
  'الكسرة المقدرة': 'كسرة مقدرة',
  السكون: 'سكون',
  الواو: 'واو',
  الألف: 'ألف',
  الياء: 'ياء',
};

const BUILT_ON_KEYS: Readonly<Record<string, string>> = {
  الفتح: 'فتح',
  الضم: 'ضم',
  الكسر: 'كسر',
  السكون: 'سكون',
  'الفتح المقدر': 'فتح مقدر',
};

export function normalizeSignKey(sign: string): string {
  return SIGN_KEYS[sign] ?? sign;
}

export function normalizeBuiltOnKey(builtOn: string): string {
  return BUILT_ON_KEYS[builtOn] ?? builtOn;
}

function lookupGlossary(
  key: string,
  locale: Exclude<Locale, 'ar'>,
  overrides?: Record<string, string>,
): string | undefined {
  return overrides?.[key] ?? glossary[key]?.[locale];
}

/**
 * Resolves a lesson's ordered glossary entries for `locale`, merging optional
 * per-lesson overrides on top of `glossary.json`. Returns `undefined` for `'ar'`
 * or when `lesson.terms` is absent.
 */
export function resolveGlossary(
  lesson: Lesson,
  locale: Locale,
  overrides?: Record<string, string>,
): Record<string, string> | undefined {
  if (locale === 'ar' || !lesson.terms) return undefined;
  const resolved: Record<string, string> = {};
  for (const term of lesson.terms) {
    const def = lookupGlossary(term, locale, overrides);
    if (def !== undefined) resolved[term] = def;
  }
  return resolved;
}

/**
 * Builds the non-Arabic grammatical breakdown for a lesson `Word` or Drill Passage
 * `DrillWord`, returning `null` in Arabic-only mode or when no field applies.
 *
 * Guided Lesson words (`word.guide`) carry a concise role gloss plus bare status/marker
 * labels so Example cards stay uncluttered; unguided Drill Passage words carry full
 * glossary glosses for every field.
 */
export function wordBreakdown(
  word: Word | DrillWord,
  locale: Locale,
  overrides?: Record<string, string>,
): WordBreakdown | null {
  if (locale === 'ar') return null;
  const lookup = (key: string): string | undefined => lookupGlossary(key, locale, overrides);

  if (word.guide) {
    const [roleTerm, statusTerm, markerTerm, detail] = word.guide;
    const role: BreakdownField = { term: roleTerm, gloss: lookup(roleTerm) };
    if (word.guide.length !== 4 || !statusTerm || !markerTerm) return { role };
    return {
      role,
      status: { term: statusTerm },
      marker: { term: markerTerm, detail },
    };
  }

  const analysis = analyze(word);
  let role: BreakdownField | undefined;
  if ('role' in word && word.role) {
    const roleKey = word.role === 'verb' ? (/^فعل أمر/.test(word.irab) ? 'فعل أمر' : 'فعل ماضٍ') : word.role;
    role = { term: roleKey, gloss: lookup(roleKey) };
  }

  let status: BreakdownField | undefined;
  if (analysis.state) {
    const stateKey = STATE_TERMS[analysis.state];
    status = { term: stateKey, gloss: lookup(stateKey) };
  }

  let marker: BreakdownField | undefined;
  let builtOn: BreakdownField | undefined;
  if (analysis.sign) {
    marker = { term: analysis.sign, gloss: lookup(normalizeSignKey(analysis.sign)) };
  } else if (analysis.builtOn) {
    builtOn = { term: analysis.builtOn, gloss: lookup(normalizeBuiltOnKey(analysis.builtOn)) };
  }

  if (!role && !status && !marker && !builtOn) return null;
  return { role, status, marker, builtOn };
}

/**
 * Searches `glossary.json` by Arabic term or non-Arabic definition.
 * Returns `[]` when `locale === 'ar'` or `query` is blank.
 */
export function searchGlossary(query: string, locale: Locale, limit = 5): GlossaryHit[] {
  if (locale === 'ar') return [];
  const trimmed = query.trim();
  if (!trimmed) return [];

  const entries = Object.entries(glossary);
  const scored: { hit: GlossaryHit; rank: number }[] = [];

  if (/[\u0600-\u06ff]/.test(trimmed)) {
    const asked = normalizeArabicSearch(trimmed);
    if (!asked) return [];
    const bareAl = asked.replace(/^ال(?=..)/, '');

    for (const [term, defs] of entries) {
      const definition = defs[locale];
      const key = normalizeArabicSearch(term);
      const words = key.split(' ');
      let rank: number | null = null;
      if (key === asked || (bareAl !== asked && key === bareAl)) {
        rank = 0;
      } else if (
        key.startsWith(asked) ||
        words.some(
          (w) =>
            w.startsWith(asked) ||
            w.startsWith(bareAl) ||
            w.replace(/^ال(?=..)/, '').startsWith(bareAl),
        )
      ) {
        rank = 1;
      } else {
        const def = normalizeArabicSearch(definition);
        if (def.includes(asked) || (bareAl !== asked && def.includes(bareAl))) rank = 2;
      }
      if (rank !== null) scored.push({ hit: { term, definition }, rank });
    }
  } else {
    const parts = normalizeLatinSearch(trimmed).split(' ').filter(Boolean);
    if (!parts.length) return [];
    const phrase = parts.join(' ');

    for (const [term, defs] of entries) {
      const definition = defs[locale];
      const normDef = normalizeLatinSearch(definition);
      if (!parts.every((p) => normDef.includes(p))) continue;
      const words = normDef.split(' ');
      const rank =
        normDef === phrase ? 0 : parts.every((p) => words.some((w) => w.startsWith(p))) ? 1 : 2;
      scored.push({ hit: { term, definition }, rank });
    }
  }

  return scored
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map(({ hit }) => hit);
}
