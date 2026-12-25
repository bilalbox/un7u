import { settings } from './settings.svelte';
import { toJarr } from './text';

/** Text with the learner's choice of term. Not for the matn or quoted sentences. */
export const term = (s: string): string => (settings.terms === 'jarr' ? toJarr(s) : s);
