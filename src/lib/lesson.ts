/**
 * Deep Lesson Study module (plain TypeScript, zero Svelte runes, zero DOM).
 * Owns step ordering (including `examplesFirst`), stale-step clamping,
 * once-only Warm-Up handoff between step 0 and 1, Matn Kufan-term note policy,
 * help-toggle hint gating, Lesson drill eligibility, and step persistence.
 */
import type { Explained } from '../content';
import type { Example, Explanation, Lesson, Locale, SummaryBlock, VocabWord } from '../content/types';
import { appCurriculum, type Curriculum } from './curriculum';
import type { HelpLocale, Settings } from './display';
import { resolveGlossary } from './glossary';
import type { LearnerProgress } from './progress';
import type { Route } from './route';
import { canDrillLesson } from './session';
import { bare } from './text';
import { isKnown, wordsToAsk } from './words';

export type LessonStep =
  | {
      readonly kind: 'intro';
      readonly goal: string;
      readonly warmUpWordCount: number;
    }
  | {
      readonly kind: 'card';
      readonly index: number;
      readonly title: string;
      readonly body: string;
    }
  | {
      readonly kind: 'example';
      readonly index: number;
      readonly total: number;
      readonly example: Example;
      readonly notice?: string;
      readonly glosses?: readonly string[];
      readonly translation?: string;
      readonly known: readonly boolean[];
      readonly closed: boolean;
      readonly explain: boolean;
    }
  | {
      readonly kind: 'matn';
      readonly text: string;
      readonly source?: string;
      readonly translation?: string;
      readonly note?: string;
      readonly showKufanTermNote: boolean;
    }
  | { readonly kind: 'composer' }
  | {
      readonly kind: 'summary';
      readonly blocks: readonly SummaryBlock[];
      readonly dir: 'rtl' | 'ltr';
    };

export interface LessonStepView {
  readonly locale: Locale;
  readonly total: number;
  readonly at: number;
  readonly isFirst: boolean;
  readonly isLast: boolean;
  readonly current: LessonStep;
  readonly glossary?: Readonly<Record<string, string>>;
  readonly showGlossary: boolean;
}

export interface LessonStudyDeps {
  readonly progress: LearnerProgress;
  readonly curriculum?: Curriculum;
  readonly meaningLocale: Locale;
  readonly hasHelpLocale: boolean;
  readonly onStep?: () => void;
}

export interface LessonStudy {
  readonly lesson: Lesson;
  readonly phase: 'studying' | 'warmup';
  readonly step: number;
  readonly warmUpLocale: HelpLocale | null;
  readonly warmUpWords: readonly VocabWord[];
  readonly showHelpHint: boolean;
  readonly canDrillLesson: boolean;
  readonly quizRoute: Route;
  readonly drillRoute: Route;
  /** Records the one-time `help-toggle` hint when `showHelpHint` is active. */
  acknowledgeHelpHint(): void;
  /** Projects the current step's renderable view for the active Explanation and genitive term choice. */
  view(explained: Explained, terms: Settings['terms']): LessonStepView;
  /** Starts from step 0: enters Warm-Up once when new/missed words exist, else advances to step 1. */
  start(): LessonStudy;
  /** Completes Warm-Up and enters step 1 (persisting step 1 and resetting Help Language). */
  finishWarmUp(): LessonStudy;
  /** Advances one step forward (clamped to `total - 1` when provided). */
  next(total?: number): LessonStudy;
  /** Moves one step backward (clamped to `0`). */
  back(): LessonStudy;
}

type WarmUpPhase = 'before' | 'on' | 'over';

const KUFAN_GENITIVE = /خفض|مخفوض/;

function makeLessonStudy(
  lesson: Lesson,
  step: number,
  warmUp: WarmUpPhase,
  showHelpHint: boolean,
  deps: LessonStudyDeps,
): LessonStudy {
  const curriculum = deps.curriculum ?? appCurriculum;
  const snap = deps.progress.snapshot();
  const warmUpLocale: HelpLocale | null = deps.meaningLocale === 'ar' ? null : deps.meaningLocale;
  const warmUpWords = wordsToAsk(lesson, deps.meaningLocale, snap.words, curriculum);
  const quizRoute: Route = { name: 'quiz', id: lesson.id };
  const drillRoute: Route = { name: 'lesson-drill', id: lesson.id };

  const move = (to: number): LessonStudy => {
    const target = Math.max(0, Math.floor(to));
    deps.progress.record({ type: 'step', lessonId: lesson.id, step: target });
    deps.onStep?.();
    return makeLessonStudy(lesson, target, warmUp, false, deps);
  };

  return {
    lesson,
    phase: warmUp === 'on' ? 'warmup' : 'studying',
    step,
    warmUpLocale,
    warmUpWords,
    showHelpHint,
    canDrillLesson: canDrillLesson(lesson, deps.progress, curriculum),
    quizRoute,
    drillRoute,
    acknowledgeHelpHint() {
      if (showHelpHint) deps.progress.record({ type: 'hint', hint: 'help-toggle' });
    },
    view(explained: Explained, terms: Settings['terms']): LessonStepView {
      const { content, locale } = explained;
      const cards = content.cards.length;
      const examples = lesson.examples.length;
      const hasComposer = Boolean(lesson.composer);
      const hasMatn = Boolean(lesson.matn);
      const total = 1 + cards + examples + (hasComposer ? 1 : 0) + (hasMatn ? 1 : 0) + 1;
      const at = Math.max(0, Math.min(Math.floor(step), total - 1));
      const isFirst = at === 0;
      const isLast = at === total - 1;
      const cardAt = lesson.examplesFirst ? at - examples : at;
      const exampleAt = lesson.examplesFirst ? at : at - cards;
      const glossary = resolveGlossary(lesson, locale, content.glossary);
      const liveWords = deps.progress.snapshot().words;

      let current: LessonStep;
      if (at === 0) {
        current = {
          kind: 'intro',
          goal: content.goal,
          warmUpWordCount: warmUp === 'before' ? warmUpWords.length : 0,
        };
      } else if (cardAt >= 1 && cardAt <= cards) {
        const card = content.cards[cardAt - 1]!;
        current = { kind: 'card', index: cardAt, title: card.title, body: card.body };
      } else if (exampleAt >= 1 && exampleAt <= examples) {
        const example = lesson.examples[exampleAt - 1]!;
        const notice = content.notice?.[example.id];
        current = {
          kind: 'example',
          index: exampleAt,
          total: examples,
          example,
          notice,
          glosses: content.glosses?.[example.id],
          translation: content.translations?.[example.id],
          known: example.words.map((w) => isKnown(lesson, w.text, liveWords)),
          closed: Boolean(notice),
          explain: exampleAt === 1,
        };
      } else if (isLast) {
        current = {
          kind: 'summary',
          blocks: content.summary,
          dir: locale === 'ar' ? 'rtl' : 'ltr',
        };
      } else if (hasComposer && at === 1 + cards + examples) {
        current = { kind: 'composer' };
      } else {
        const matnText = lesson.matn ?? '';
        current = {
          kind: 'matn',
          text: matnText,
          source: lesson.matnSource,
          translation: content.matn,
          note: content.matnNote,
          showKufanTermNote: terms === 'jarr' && Boolean(matnText) && KUFAN_GENITIVE.test(bare(matnText)),
        };
      }

      return {
        locale,
        total,
        at,
        isFirst,
        isLast,
        current,
        glossary,
        showGlossary: at > 0 && Boolean(glossary),
      };
    },
    start(): LessonStudy {
      if (warmUp === 'before' && warmUpWords.length > 0 && warmUpLocale !== null) {
        deps.onStep?.();
        return makeLessonStudy(lesson, step, 'on', false, deps);
      }
      return move(1);
    },
    finishWarmUp(): LessonStudy {
      deps.progress.record({ type: 'step', lessonId: lesson.id, step: 1 });
      deps.onStep?.();
      return makeLessonStudy(lesson, 1, 'over', false, deps);
    },
    next(total?: number): LessonStudy {
      const target = total !== undefined ? Math.min(Math.floor(step) + 1, total - 1) : Math.floor(step) + 1;
      return move(target);
    },
    back(): LessonStudy {
      return move(Math.max(0, Math.floor(step) - 1));
    },
  };
}

/** Creates an immutable Lesson Study session starting at the learner's persisted step. */
export function createLessonStudy(lesson: Lesson, deps: LessonStudyDeps): LessonStudy {
  const snap = deps.progress.snapshot();
  const initialStep = snap.lessons.get(lesson.id)?.step ?? 0;
  const showHelpHint = deps.hasHelpLocale && !snap.hints.has('help-toggle');
  return makeLessonStudy(lesson, initialStep, 'before', showHelpHint, deps);
}
