import type { PdaTransition } from './types';

export const EPSILON = 'ε';

/** ε para a cadeia vazia. */
export const show = (s: string) => (s === '' ? EPSILON : s);

/** Rótulo `lê, desempilha → empilha`. */
export const formatTransition = (t: Pick<PdaTransition, 'read' | 'pop' | 'push'>) => `${show(t.read)}, ${show(t.pop)} → ${show(t.push)}`;

/** O que o usuário digitou, com ε e λ virando vazio. */
export const parseField = (s: string) => s.replace(/[ελ\s]/g, '');