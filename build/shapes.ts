import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import * as hb from 'harfbuzzjs';
import type { Plugin } from 'vite';

/**
 * The words of the examples and passages as outlines, for the coloured signs of
 * i'rab. No browser colours one vowel mark in the same way as another does, so
 * the words are shaped here, when the app is built, with every mark apart.
 *
 * `import shapes from 'virtual:shapes'` gives a `Shapes` (see `src/lib/shapes.svelte.ts`).
 */

const FONT = '@fontsource/scheherazade-new/files/scheherazade-new-arabic-400-normal.woff';
const MARK = /[\u064b-\u0652\u0670]/;

/** HarfBuzz reads plain font tables, and a WOFF file holds the same ones compressed. */
function unpack(woff: Buffer): { buffer: ArrayBuffer; em: number; baseline: number } {
  const count = woff.readUInt16BE(12);
  const head = Buffer.alloc(12 + 16 * count);
  woff.copy(head, 0, 4, 8);
  head.writeUInt16BE(count, 4);
  const parts: Buffer[] = [head];
  let at = head.length;
  let em = 0;
  let baseline = 0;
  for (let i = 0; i < count; i++) {
    const entry = 44 + i * 20;
    const tag = woff.toString('ascii', entry, entry + 4);
    const from = woff.readUInt32BE(entry + 4);
    const packed = woff.readUInt32BE(entry + 8);
    const size = woff.readUInt32BE(entry + 12);
    const raw = woff.subarray(from, from + packed);
    const table = packed < size ? inflateSync(raw) : raw;
    if (tag === 'head') em = table.readUInt16BE(18);
    if (tag === 'hhea') baseline = Math.round((table.readInt16BE(4) + table.readInt16BE(6)) / 2);
    woff.copy(head, 12 + i * 16, entry, entry + 4);
    head.writeUInt32BE(woff.readUInt32BE(entry + 16), 12 + i * 16 + 4);
    head.writeUInt32BE(at, 12 + i * 16 + 8);
    head.writeUInt32BE(size, 12 + i * 16 + 12);
    const padding = Buffer.alloc((4 - (size % 4)) % 4);
    parts.push(table, padding);
    at += size + padding.length;
  }
  return { buffer: new Uint8Array(Buffer.concat(parts)).buffer, em, baseline };
}

interface Glyph {
  id: string;
  path: string;
  /** Index in the text of the character it draws. */
  at: number;
  x: number;
  y: number;
}

type Box = [left: number, bottom: number, right: number, top: number];

function boxOf(path: string): Box {
  const n = path.match(/-?\d+(\.\d+)?/g)!.map(Number);
  const x = n.filter((_, i) => i % 2 === 0);
  const y = n.filter((_, i) => i % 2 === 1);
  return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
}

const contours = (path: string): string[] => path.split(/(?<=Z)/).filter(Boolean);

function shaper() {
  const { buffer, em, baseline } = unpack(readFileSync(createRequire(import.meta.url).resolve(FONT)));
  const font = new hb.Font(new hb.Face(new hb.Blob(buffer)));

  function raw(text: string): { glyphs: Glyph[]; width: number } {
    const buffer = new hb.Buffer();
    buffer.setClusterLevel(hb.ClusterLevel.CHARACTERS);
    buffer.addText(text);
    buffer.guessSegmentProperties();
    hb.shape(font, buffer);
    const positions = buffer.getGlyphPositions();
    const glyphs: Glyph[] = [];
    let x = 0;
    buffer.getGlyphInfos().forEach((info, i) => {
      const p = positions[i]!;
      const path = font.glyphToPath(info.codepoint);
      if (path) glyphs.push({ id: String(info.codepoint), path, at: info.cluster, x: x + p.xOffset, y: p.yOffset });
      x += p.xAdvance;
    });
    return { glyphs, width: x };
  }

  /** Width and height of each contour of a mark by itself. */
  const alone = new Map<string, [number, number][]>();
  function sizes(mark: string): [number, number][] {
    if (!alone.has(mark)) {
      const glyph = raw(`ب${mark}`).glyphs.find((g) => g.at === 1);
      alone.set(mark, glyph ? contours(glyph.path).map((c) => size(boxOf(c))) : []);
    }
    return alone.get(mark)!;
  }
  const size = ([left, bottom, right, top]: Box): [number, number] => [right - left, top - bottom];

  /** Shapes a word, and takes apart the marks that the font joins, such as shadda with a vowel. */
  function shape(text: string) {
    const { glyphs, width } = raw(text);
    for (let i = 0; i < text.length; i++) {
      if (!MARK.test(text[i]!) || glyphs.some((g) => g.at === i)) continue;
      const own = (path: string) => {
        const [w, h] = size(boxOf(path));
        return sizes(text[i]!).some(([a, b]) => Math.abs(a - w) < 3 && Math.abs(b - h) < 3);
      };
      // The joined glyph is counted under one of its characters, next to this one.
      const joined = glyphs
        .filter((g) => Math.abs(g.at - i) <= 2 && contours(g.path).some(own) && !contours(g.path).every(own))
        .sort((a, b) => Math.abs(a.at - i) - Math.abs(b.at - i))[0];
      if (!joined) continue;
      const pick = (mine: boolean) => contours(joined.path).filter((c) => own(c) === mine).join('');
      const mark = text.codePointAt(i)!.toString(16);
      glyphs.splice(
        glyphs.indexOf(joined),
        1,
        { ...joined, id: `${joined.id}-${mark}`, path: pick(false) },
        { ...joined, id: `${joined.id}+${mark}`, path: pick(true), at: i },
      );
    }
    return { glyphs, width };
  }
  return { shape, em, baseline };
}

/** Every word that is drawn with its i'rab: the examples, the passages and the samples of the settings. */
function wordsOf(content: string): { texts: Set<string>; files: string[] } {
  const files = [
    `${content}/samples.json`,
    ...readdirSync(`${content}/lessons`).map((name) => `${content}/lessons/${name}/core.json`),
    ...readdirSync(`${content}/drills`).map((name) => `${content}/drills/${name}`),
  ];
  const texts = new Set<string>();
  const collect = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(collect);
    if (!value || typeof value !== 'object') return;
    if ('text' in value && 'irab' in value) texts.add(value.text as string);
    Object.values(value).forEach(collect);
  };
  for (const file of files) collect(JSON.parse(readFileSync(file, 'utf8')));
  return { texts, files };
}

export function shapes(): Plugin {
  const NAME = 'virtual:shapes';
  return {
    name: 'nahw-shapes',
    resolveId: (id) => (id === NAME ? `\0${NAME}` : undefined),
    load(id) {
      if (id !== `\0${NAME}`) return undefined;
      const { texts, files } = wordsOf(resolve('src/content'));
      for (const file of files) this.addWatchFile(file);
      const { shape, em, baseline } = shaper();
      const glyphs: Record<string, [string, ...Box]> = {};
      const words: Record<string, (string | number)[]> = {};
      for (const text of texts) {
        const { glyphs: list, width } = shape(text);
        words[text] = [width];
        for (const g of list) {
          glyphs[g.id] ??= [g.path, ...boxOf(g.path)];
          words[text].push(g.id, g.at, g.x, g.y);
        }
      }
      return `export default JSON.parse(${JSON.stringify(JSON.stringify({ em, baseline, glyphs, words }))})`;
    },
  };
}
