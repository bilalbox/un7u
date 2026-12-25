/** Outlines of the words, made by `build/shapes.ts`. Loaded only when signs are coloured. */

export interface Shapes {
  /** Outline, then its left, bottom, right and top, in font units. */
  glyphs: Record<string, [path: string, left: number, bottom: number, right: number, top: number]>;
  /** Width, then for each glyph: its id, the index of its character, and where it stands. */
  words: Record<string, (string | number)[]>;
}

export interface Glyph {
  path: string;
  at: number;
  x: number;
  y: number;
  box: [left: number, bottom: number, right: number, top: number];
}

let loaded = $state.raw<Shapes>();
let loading = false;

/** The outlines, once they are there; asking for them starts the loading. */
export function shapes(): Shapes | undefined {
  if (!loading) {
    loading = true;
    void import('virtual:shapes').then(
      (m) => (loaded = m.default),
      () => (loading = false),
    );
  }
  return loaded;
}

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
