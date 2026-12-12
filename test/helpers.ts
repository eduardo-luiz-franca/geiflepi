import type { Doc, PdaTransition } from '../src/core/types';

/** AP com estados q0..qn a partir de tuplas [de, para, lê, desempilha, empilha]. */
export function docOf(n: number, edges: [number, number, string, string, string][], finals: number[], extra: Partial<Doc> = {}): Doc {
  return {
    title: 'teste',
    convention: 'sipser',
    accept: 'final',
    pda: {
      states: Array.from({ length: n }, (_, id) => ({ id, name: `q${id}`, x: id * 100, y: 0 })),
      transitions: edges.map(([from, to, read, pop, push]): PdaTransition => ({ from, to, read, pop, push })),
      initial: 0,
      finals,
      notes: [],
    },
    ...extra,
  };
}

const count = (w: string, c: string) => [...w].filter((x) => x === c).length;

/** Linguagem de cada exemplo, escrita à mão, sem autômato. */
export const LANGUAGES: Record<string, { sigma: string[]; max: number; accepts: (w: string) => boolean }> = {
  'aⁿbⁿ': { sigma: ['a', 'b'], max: 8, accepts: (w) => /^a*b*$/.test(w) && count(w, 'a') === count(w, 'b') },
  'Parênteses balanceados': {
    sigma: ['(', ')'],
    max: 8,
    accepts: (w) => {
      let open = 0;
      for (const c of w) if ((open += c === '(' ? 1 : -1) < 0) return false;
      return open === 0;
    },
  },
  'aⁱbʲcᵏ com i = j ou i = k': {
    sigma: ['a', 'b', 'c'],
    max: 6,
    accepts: (w) => /^a*b*c*$/.test(w) && (count(w, 'a') === count(w, 'b') || count(w, 'a') === count(w, 'c')),
  },
  'wwᴿ (palíndromo de tamanho par)': { sigma: ['a', 'b'], max: 8, accepts: (w) => w.length % 2 === 0 && w === [...w].reverse().join('') },
};
