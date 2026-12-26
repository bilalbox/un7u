/** App-wide QuestionCatalog wired to the static curriculum and Warm-Up vocabulary. */
import { drills, lessons } from '../content';
import type { VocabWord } from '../content/types';
import wordsList from '../content/words.json';
import { createQuestionCatalog } from './question';

export const catalog = createQuestionCatalog({
  lessons,
  drills,
  vocabulary: wordsList as VocabWord[],
});
