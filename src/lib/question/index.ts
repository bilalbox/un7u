/**
 * Deep Question & Attempt module:
 * - `createQuestionCatalog`: owns all question generation, key minting, active-key
 *   enumeration, resolution, queue spreading, and plain-text extraction.
 * - `createAttempt`: runs immutable interactive Question Attempts across all 6 kinds
 *   with stable shuffle order across mid-question Help Language switches.
 */
export { createAttempt } from './attempt';
export { createQuestionCatalog } from './catalog';
export type {
  AskedChoice,
  AskedFind,
  AskedLabel,
  AskedNumber,
  AskedQuestion,
  AttemptByKind,
  AttemptOptions,
  AttemptResult,
  CatalogOptions,
  ChoiceAttempt,
  ChoiceOptionView,
  ClozeAttempt,
  ClozeBankChipView,
  ClozeBlankView,
  ClozeGroup,
  ClozePart,
  DerivedKind,
  DerivedOptions,
  DrillItemOptions,
  FindAttempt,
  FindWordView,
  Item,
  KeyTarget,
  LabelAttempt,
  LabelOptionView,
  LabelWordView,
  LevelOf,
  NumberItemAttempt,
  PromptKey,
  QuestionAttempt,
  QuestionCatalog,
  QuestionCurriculum,
  QuestionKind,
  QuestionPrompt,
  QuestionWay,
  ResolveContext,
  Rng,
  SolutionDisplay,
  TypeAttempt,
} from './types';
