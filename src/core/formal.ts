/** Definição formal (Q, Σ, Γ, δ, q₀, F) montada a partir do desenho. */
import type { Convention, PDA } from './types';
import { nameOf } from './explain';
import { show } from './labels';
import { JFLAP_BOTTOM } from './pda';

export interface FormalDefinition {
  states: string[];
  inputAlphabet: string[];
  stackAlphabet: string[];
  /** Uma linha por δ(q, a, b) não vazio, com o conjunto de resultados (estado, empilha). */
  delta: { state: string; read: string; pop: string; results: string[] }[];
  initial: string | null;
  finals: string[];
}

const charsOf = (xs: string[]) => [...new Set(xs.flatMap((x) => [...x]))].sort();

export const inputAlphabet = (pda: PDA) => charsOf(pda.transitions.map((t) => t.read));

export function formalDefinition(pda: PDA, convention: Convention): FormalDefinition {
  const delta = new Map<string, FormalDefinition['delta'][number]>();
  for (const t of pda.transitions) {
    const k = JSON.stringify([t.from, t.read, t.pop]);
    if (!delta.has(k)) delta.set(k, { state: nameOf(pda, t.from), read: show(t.read), pop: show(t.pop), results: [] });
    const row = delta.get(k)!;
    const r = `(${nameOf(pda, t.to)}, ${show(t.push)})`;
    if (!row.results.includes(r)) row.results.push(r);
  }
  const bottom = convention === 'jflap' ? [JFLAP_BOTTOM] : [];
  return {
    states: pda.states.map((s) => s.name),
    inputAlphabet: inputAlphabet(pda),
    stackAlphabet: charsOf([...bottom, ...pda.transitions.flatMap((t) => [t.pop, t.push])]),
    delta: [...delta.values()],
    initial: pda.initial === null ? null : nameOf(pda, pda.initial),
    finals: pda.finals.map((f) => nameOf(pda, f)),
  };
}