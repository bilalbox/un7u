import type { SyntaxTree } from '../content/types';

/** Text widths and heights in pixels, for one font size. */
export interface Measure {
  word: (s: string) => number;
  small: (s: string) => number;
  /** Size of the root font. */
  rem: number;
}

export interface TreeLayout {
  width: number;
  height: number;
  nodes: { x: number; half: number; word: number; tag: number; sign: number; box: [top: number, height: number] }[];
  arcs: { path: string; tip: [x: number, y: number]; label: [x: number, y: number] }[];
  groups: { path: string; label: [x: number, y: number] }[];
}

/**
 * Places a syntax tree: words in a row from right to left, arcs above them from
 * each word to the one it depends on, brackets for phrases below. Words move
 * apart until every label fits over its own arc.
 */
export function layoutTree(tree: SyntaxTree, m: Measure): TreeLayout {
  const { rem } = m;
  const groups = tree.groups ?? [];
  const half = tree.nodes.map((n, i) => {
    const alone = groups.filter((g) => g.from === i && g.to === i).map((g) => m.small(g.label));
    return Math.max(m.word(n.text) + (n.hidden ? 0.8 * rem : 0), m.small(n.tag), n.sign ? m.small(n.sign) : 0, ...alone) / 2;
  });
  const gap = 0.7 * rem;

  // Distances from the right edge.
  const at: number[] = [];
  for (const [i, h] of half.entries()) at.push(i ? at[i - 1]! + half[i - 1]! + gap + h : h);
  const spread = (from: number, by: number) => {
    if (by > 0) for (let i = from; i < at.length; i++) at[i]! += by;
  };
  const span = (a: { from: number; to: number }) => Math.abs(a.from - a.to);
  for (const arc of tree.arcs.toSorted((a, b) => span(a) - span(b))) {
    const [near, far] = [Math.min(arc.from, arc.to), Math.max(arc.from, arc.to)];
    spread(far, m.small(arc.label) + 1.1 * rem - (at[far]! - at[near]!));
  }
  for (const g of groups)
    if (g.from !== g.to) spread(g.to, m.small(g.label) - (at[g.to]! + half[g.to]! - at[g.from]! + half[g.from]!));
  const width = at.at(-1)! + half.at(-1)!;
  const x = at.map((d) => width - d);

  // An arc is one level above the highest arc it encloses.
  const encloses = (a: { from: number; to: number }, b: { from: number; to: number }) =>
    a !== b && Math.min(a.from, a.to) <= Math.min(b.from, b.to) && Math.max(a.from, a.to) >= Math.max(b.from, b.to);
  const levelIn = <T extends { from: number; to: number }>(list: T[], a: T): number =>
    1 + Math.max(0, ...list.filter((b) => encloses(a, b)).map((b) => levelIn(list, b)));
  const levels = tree.arcs.map((a) => levelIn(tree.arcs, a));
  const step = 1.65 * rem;
  const base = Math.max(0, ...levels) * step + 0.9 * rem;

  // Where several arcs meet at a word, they stand side by side without crossing.
  const foot = (node: number, arc: number) => {
    const ends = tree.arcs
      .map((a, i) => ({ i, other: a.from === node ? a.to : a.to === node ? a.from : -1, level: levels[i]! }))
      .filter((e) => e.other >= 0)
      // From right to left: arcs going right, inner first; then arcs going left, outer first.
      .toSorted((a, b) => {
        const side = (e: typeof a) => (e.other < node ? 0 : 1);
        return side(a) - side(b) || (side(a) ? b.level - a.level : a.level - b.level);
      });
    const place = ends.findIndex((e) => e.i === arc);
    return x[node]! - (place - (ends.length - 1) / 2) * 0.55 * rem;
  };

  const arcs = tree.arcs.map((a, i) => {
    const [from, to] = [foot(a.from, i), foot(a.to, i)];
    const top = base - levels[i]! * step;
    const dir = Math.sign(to - from);
    const r = Math.min(0.8 * rem, Math.abs(to - from) / 2);
    return {
      path: `M${from} ${base}V${top + r}Q${from} ${top} ${from + dir * r} ${top}H${to - dir * r}Q${to} ${top} ${to} ${top + r}V${base - 0.3 * rem}`,
      tip: [to, base] as [number, number],
      label: [(from + to) / 2, top] as [number, number],
    };
  });

  const signed = tree.nodes.some((n) => n.sign);
  const nodes = tree.nodes.map((_, i) => ({
    x: x[i]!,
    half: half[i]!,
    word: base + 2.05 * rem,
    tag: base + 3.95 * rem,
    sign: base + 5.15 * rem,
    box: [base + 0.35 * rem, 2.75 * rem] as [number, number],
  }));
  const under = base + (signed ? 5.6 : 4.4) * rem;
  const deepest = Math.max(0, ...groups.map((g) => levelIn(groups, g)));
  return {
    width,
    height: under + deepest * 1.9 * rem,
    nodes,
    arcs,
    groups: groups.map((g) => {
      const y = under + (levelIn(groups, g) - 1) * 1.9 * rem + 0.55 * rem;
      const [right, left] = [x[g.from]! + half[g.from]!, x[g.to]! - half[g.to]!];
      return {
        path: `M${right} ${y - 0.35 * rem}V${y}H${left}V${y - 0.35 * rem}`,
        label: [(right + left) / 2, y + 1.05 * rem] as [number, number],
      };
    }),
  };
}
