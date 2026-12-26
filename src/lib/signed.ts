/**
 * Pure SVG geometry for Signed Words: unpacks build-time glyph outlines and
 * font metrics from `virtual:shapes` and computes plain/coloured glyph groups
 * and dropped/implied ring positions for `Signed.svelte`.
 */
import { analyze, type Part, type State, type WordInput } from './irab';

export interface Shapes {
  /** Font units per em, read from the font's `head` table at build time. */
  readonly em: number;
  /** Midline offset in font units (`round((ascender + descender) / 2)` from `hhea`). */
  readonly baseline: number;
  /** Outline, then its left, bottom, right and top, in font units. */
  readonly glyphs: Readonly<Record<string, readonly [path: string, left: number, bottom: number, right: number, top: number]>>;
  /** Width, then for each glyph: its id, the index of its character, and where it stands. */
  readonly words: Readonly<Record<string, readonly (string | number)[]>>;
}

export interface Glyph {
  readonly path: string;
  readonly at: number;
  readonly x: number;
  readonly y: number;
  readonly box: readonly [left: number, bottom: number, right: number, top: number];
}

export interface ColouredGroup {
  readonly kind: 'sign' | 'place';
  readonly state: State;
  readonly glyphs: readonly Glyph[];
}

export interface Ring {
  readonly kind: 'dropped' | 'implied';
  readonly state: State;
  readonly x: number;
  readonly y: number;
}

export interface SignedLayout {
  readonly viewBox: string;
  readonly widthEm: number;
  readonly ringRadius: number;
  readonly plain: readonly Glyph[];
  readonly coloured: readonly ColouredGroup[];
  readonly rings: readonly Ring[];
}

const RING = 140;
const GAP = 250;

export function drawingOf(text: string, from: Shapes | undefined): { width: number; glyphs: Glyph[] } | undefined {
  const word = from?.words[text];
  if (!word) return undefined;
  const glyphs: Glyph[] = [];
  for (let i = 1; i < word.length; i += 4) {
    const [id, at, x, y] = word.slice(i, i + 4) as [string, number, number, number];
    const [path, left, bottom, right, top] = from.glyphs[id]!;
    glyphs.push({ path, at, x, y, box: [x + left, y + bottom, x + right, y + top] });
  }
  return { width: word[0] as number, glyphs };
}

const inside = (g: Glyph, p: Part): boolean => 'from' in p && g.at >= p.from && g.at < p.to;

/** Computes SVG viewBox, glyph groups, and ring coordinates for a Signed Word. */
export function layoutSignedWord(
  word: WordInput,
  from: Shapes | undefined,
  shown = true,
): SignedLayout | undefined {
  if (!from) return undefined;
  const drawing = drawingOf(word.text, from);
  if (!drawing) return undefined;
  const { glyphs, width } = drawing;
  const parts = shown ? analyze(word).parts : [];
  const colouredParts = parts.filter(
    (p): p is { readonly kind: 'sign' | 'place'; readonly state: State; readonly from: number; readonly to: number } =>
      p.kind === 'sign' || p.kind === 'place',
  );

  const rings: Ring[] = parts.flatMap((p): Ring[] => {
    if (p.kind === 'dropped') {
      return [{ kind: 'dropped', state: p.state, x: Math.min(...glyphs.map((g) => g.box[0])) - RING - 90, y: 260 }];
    }
    if (p.kind !== 'implied') return [];
    const letter = glyphs.filter((g) => inside(g, p));
    const base = letter.find((g) => g.at === p.from) ?? letter[0]!;
    const y =
      p.state === 'khafd'
        ? Math.min(...letter.map((g) => g.box[1])) - GAP
        : Math.max(...letter.map((g) => g.box[3])) + GAP;
    return [{ kind: 'implied', state: p.state, x: (base.box[0] + base.box[2]) / 2, y }];
  });

  return {
    viewBox: `0 ${-from.em - from.baseline} ${width} ${2 * from.em}`,
    widthEm: width / from.em,
    ringRadius: RING,
    plain: glyphs.filter((g) => !colouredParts.some((p) => inside(g, p))),
    coloured: colouredParts.map((p) => ({
      kind: p.kind,
      state: p.state,
      glyphs: glyphs.filter((g) => inside(g, p)),
    })),
    rings,
  };
}
