/**
 * The number drills (plain TypeScript, zero Svelte runes): the stable deck `NUMBER_DRILLS`
 * and its two ways of asking, Tap Build and Spot Error. The question catalog asks them in
 * the quiz of Lesson `adad` and in review, and `number-session.ts` in the drills.
 */
import {
  NUMBER_NOUNS,
  composeNumber,
  type CaseState,
  type ComposedNumber,
  type CountedNoun,
  type NumberSpec,
  type ReadingOrder,
} from './numbers';
import { shuffle } from './question/markup';
import type { Rng } from './question/types';
import { pickOne, startHunt, type Hunt } from './spot-error';

export const NUMBERS_LESSON_ID = 'adad';

export type NumberQuestionKind = 'build' | 'audit';

export interface NumberDrillPreset {
  /** Stable key suffix persisted as `num/<id>`. Never renumber. */
  readonly id: string;
  readonly spec: NumberSpec;
}

const nounById = (id: string): CountedNoun => NUMBER_NOUNS.find((n) => n.id === id) ?? NUMBER_NOUNS[0]!;
const card = (id: string, value: number, noun: string, state: CaseState, order: ReadingOrder = 'descending'): NumberDrillPreset => ({
  id,
  spec: { value, noun: nounById(noun), state, mode: 'cardinal', order },
});

/** Stable persisted drill deck (`num/<id>`). Never renumber or delete IDs. */
export const NUMBER_DRILLS: readonly NumberDrillPreset[] = [
  card('p01', 1, 'cat', 'nasb'),
  card('p02', 2, 'book', 'raf'),
  card('p03', 3, 'cat', 'raf'),
  card('p04', 3, 'day', 'raf'),
  card('p05', 3, 'pound', 'raf'),
  card('p06', 8, 'night', 'khafd'),
  card('p07', 10, 'book', 'nasb'),
  card('p08', 10, 'cat', 'raf'),
  card('p09', 11, 'book', 'nasb'),
  card('p10', 12, 'cat', 'raf'),
  card('p11', 12, 'book', 'nasb'),
  card('p12', 17, 'book', 'nasb'),
  card('p13', 23, 'cat', 'raf'),
  card('p14', 28, 'cat', 'nasb'),
  card('p15', 300, 'dirham', 'raf'),
  card('p16', 1001, 'cat', 'raf'),
  card('p17', 1417, 'cat', 'raf', 'descending'),
  card('p18', 1417, 'cat', 'raf', 'ascending'),
  { id: 'p19', spec: { value: 1417, noun: nounById('cat'), state: 'khafd', mode: 'year-sana', order: 'descending' } },
  { id: 'p20', spec: { value: 1417, noun: nounById('book'), state: 'khafd', mode: 'year-aam', order: 'descending' } },
  { id: 'p21', spec: { value: 2026, noun: nounById('cat'), state: 'khafd', mode: 'year-sana', order: 'descending' } },
  { id: 'p22', spec: { value: 1, noun: nounById('cat'), state: 'raf', mode: 'ordinal', order: 'descending' } },
  { id: 'p23', spec: { value: 17, noun: nounById('book'), state: 'raf', mode: 'ordinal', order: 'descending' } },
  { id: 'p24', spec: { value: 22, noun: nounById('book'), state: 'khafd', mode: 'ordinal', order: 'descending' } },
];

/** The presets that the cards of Lesson `adad` teach; the rest are met in the composer and the drills. */
export const NUMBER_QUIZ_DRILLS: readonly NumberDrillPreset[] = NUMBER_DRILLS.filter(
  ({ spec }) => spec.mode !== 'ordinal' && composeNumber(spec).ruleKey !== 'thousandTail',
);

export const numberKey = (presetId: string): string => `num/${presetId}`;

// ---------------------------------------------------------------- Tap Build

export interface NumberBuildAttempt {
  readonly kind: 'build';
  readonly key: string;
  readonly spec: NumberSpec;
  readonly composed: ComposedNumber;
  readonly slotPos: number;
  readonly choices: readonly string[];
  readonly missed: boolean;
  readonly finished: boolean;
  readonly inspectIndex: number;
  pick(value: string): { readonly next: NumberBuildAttempt; readonly hit: boolean };
  inspect(index: number): NumberBuildAttempt;
}

function makeBuildAttempt(
  preset: NumberDrillPreset,
  composed: ComposedNumber,
  choices: readonly (readonly string[])[],
  slotPos: number,
  missed: boolean,
  finished: boolean,
  inspectIndex: number,
): NumberBuildAttempt {
  const activeTok = finished ? undefined : composed.tokens[slotPos];
  const self: NumberBuildAttempt = {
    kind: 'build',
    key: numberKey(preset.id),
    spec: preset.spec,
    composed,
    slotPos,
    choices: activeTok ? choices[slotPos]! : [],
    missed,
    finished,
    inspectIndex,
    pick(value: string) {
      if (finished || !activeTok) return { next: self, hit: false };
      if (value !== activeTok.text) {
        return { next: makeBuildAttempt(preset, composed, choices, slotPos, true, false, -1), hit: false };
      }
      const last = slotPos + 1 >= composed.tokens.length;
      return {
        next: makeBuildAttempt(preset, composed, choices, last ? slotPos : slotPos + 1, missed, last, -1),
        hit: true,
      };
    },
    inspect(index: number) {
      if (!finished || index < 0 || index >= composed.tokens.length) return self;
      return makeBuildAttempt(preset, composed, choices, slotPos, missed, true, inspectIndex === index ? -1 : index);
    },
  };
  return self;
}

export function createNumberBuildAttempt(preset: NumberDrillPreset, rng: Rng = Math.random): NumberBuildAttempt {
  const composed = composeNumber(preset.spec);
  // Skip non-interactive ordinal noun token (0 contrasts).
  const firstPos = composed.tokens.findIndex((t) => t.contrasts.length >= 2);
  const start = firstPos >= 0 ? firstPos : 0;
  // Shuffled once, so that a miss does not move the choices.
  const choices = composed.tokens.map((t) => shuffle(t.contrasts, rng));
  return makeBuildAttempt(preset, composed, choices, start, false, composed.tokens.length === 0, -1);
}

// ---------------------------------------------------------------- Spot Error

export interface NumberAuditTokenView {
  readonly id: string;
  readonly shown: string;
  readonly right: string;
  readonly wrong: boolean;
  readonly hit: boolean;
  readonly dim: boolean;
  readonly irab: string;
}

export interface NumberAuditAttempt {
  readonly kind: 'audit';
  readonly key: string;
  readonly spec: NumberSpec;
  readonly composed: ComposedNumber;
  readonly tokens: readonly NumberAuditTokenView[];
  readonly hasError: boolean;
  readonly missed: boolean;
  readonly resolved: boolean;
  readonly wrongAllRight: boolean;
  tapToken(index: number): { readonly next: NumberAuditAttempt; readonly hit: boolean };
  tapAllRight(): { readonly next: NumberAuditAttempt; readonly hit: boolean };
}

export type NumberAttempt = NumberBuildAttempt | NumberAuditAttempt;

type AuditTokenSpec = Omit<NumberAuditTokenView, 'hit' | 'dim'>;

function makeAuditAttempt(
  preset: NumberDrillPreset,
  composed: ComposedNumber,
  specs: readonly AuditTokenSpec[],
  hunt: Hunt,
): NumberAuditAttempt {
  const after = ({ next, hit }: { next: Hunt; hit: boolean }) => ({ next: makeAuditAttempt(preset, composed, specs, next), hit });
  return {
    kind: 'audit',
    key: numberKey(preset.id),
    spec: preset.spec,
    composed,
    tokens: specs.map((s) => ({ ...s, hit: hunt.resolved && s.wrong, dim: hunt.resolved && !s.wrong })),
    hasError: hunt.hasError,
    missed: hunt.missed,
    resolved: hunt.resolved,
    wrongAllRight: hunt.wrongAllRight,
    tapToken: (index) => after(hunt.tap(specs[index]?.wrong ?? false)),
    tapAllRight: () => after(hunt.tapAllRight()),
  };
}

export interface NumberAuditOptions {
  /** Shows the number without an error, so that "all correct" is the answer. */
  readonly clean?: boolean;
  readonly rng?: Rng;
}

export function createNumberAuditAttempt(
  preset: NumberDrillPreset,
  { clean = false, rng = Math.random }: NumberAuditOptions = {},
): NumberAuditAttempt {
  const composed = composeNumber(preset.spec);
  const candidates = composed.tokens.flatMap((t, i) => (t.contrasts.length >= 2 ? [i] : []));
  const at = clean || !candidates.length ? -1 : pickOne(candidates, rng);
  const specs = composed.tokens.map((t, i): AuditTokenSpec => ({
    id: t.id,
    shown: i === at ? pickOne(t.contrasts.slice(1), rng) : t.text,
    right: t.text,
    wrong: i === at,
    irab: t.irab,
  }));
  return makeAuditAttempt(preset, composed, specs, startHunt(at >= 0));
}
