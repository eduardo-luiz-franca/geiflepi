/** Operações de edição. Puras: devolvem um documento novo. */
import type { AcceptMode, Convention, Doc, PDA, PdaTransition } from '../core/types';

/** Altera o autômato. A descrição deixa de valer, então é descartada. */
function change(doc: Doc, f: (p: PDA) => Partial<PDA>): Doc {
  const { idea: _idea, ...rest } = doc;
  return { ...rest, pda: { ...doc.pda, ...f(doc.pda) } };
}

export const setRules = (doc: Doc, rules: { convention?: Convention; accept?: AcceptMode }): Doc => ({ ...change(doc, () => ({})), ...rules });

/** Altera só a aparência (posição, nome): a linguagem continua a mesma. */
const restyle = (doc: Doc, f: (p: PDA) => Partial<PDA>): Doc => ({ ...doc, pda: { ...doc.pda, ...f(doc.pda) } });

export function addState(doc: Doc, x: number, y: number): { doc: Doc; id: number } {
  const { states } = doc.pda;
  const id = Math.max(-1, ...states.map((s) => s.id)) + 1;
  const used = new Set(states.map((s) => s.name));
  let n = states.length + 1;
  while (used.has(`q${n}`)) n++;
  return { id, doc: change(doc, (p) => ({ states: [...p.states, { id, name: `q${n}`, x, y }], initial: p.initial ?? id })) };
}

export const moveState = (doc: Doc, id: number, x: number, y: number): Doc =>
  restyle(doc, (p) => ({ states: p.states.map((s) => (s.id === id ? { ...s, x, y } : s)) }));

export const renameState = (doc: Doc, id: number, name: string): Doc =>
  restyle(doc, (p) => ({ states: p.states.map((s) => (s.id === id ? { ...s, name } : s)) }));

/** Problema com um nome novo, ou `null` se serve. */
export function nameProblem(doc: Doc, id: number, name: string): string | null {
  if (name.trim() === '') return 'O estado precisa de um nome.';
  if (doc.pda.states.some((s) => s.id !== id && s.name === name.trim())) return `Já existe um estado chamado ${name.trim()}.`;
  return null;
}

export const deleteState = (doc: Doc, id: number): Doc =>
  change(doc, (p) => ({
    states: p.states.filter((s) => s.id !== id),
    transitions: p.transitions.filter((t) => t.from !== id && t.to !== id),
    initial: p.initial === id ? null : p.initial,
    finals: p.finals.filter((f) => f !== id),
  }));

export const setInitial = (doc: Doc, id: number | null): Doc => change(doc, () => ({ initial: id }));

export const toggleFinal = (doc: Doc, id: number): Doc =>
  change(doc, (p) => ({ finals: p.finals.includes(id) ? p.finals.filter((f) => f !== id) : [...p.finals, id] }));

export const addTransition = (doc: Doc, from: number, to: number): Doc =>
  change(doc, (p) => ({ transitions: [...p.transitions, { from, to, read: '', pop: '', push: '' }] }));

export const updateTransition = (doc: Doc, index: number, t: PdaTransition): Doc =>
  change(doc, (p) => ({ transitions: p.transitions.map((x, i) => (i === index ? t : x)) }));

export const deleteTransitions = (doc: Doc, indices: number[]): Doc =>
  change(doc, (p) => ({ transitions: p.transitions.filter((_, i) => !indices.includes(i)) }));

// ------------------------------------------------------------------ histórico

export interface History<T> {
  past: T[];
  present: T;
  future: T[];
}

export const HISTORY_LIMIT = 100;

export const historyOf = <T,>(present: T): History<T> => ({ past: [], present, future: [] });

export function push<T>(h: History<T>, next: T): History<T> {
  if (next === h.present) return h;
  return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present: next, future: [] };
}

/** Troca o presente sem criar passo de desfazer (durante o arraste). */
export const replace = <T,>(h: History<T>, next: T): History<T> => ({ ...h, present: next });

export function undo<T>(h: History<T>): History<T> {
  const prev = h.past.at(-1);
  return prev === undefined ? h : { past: h.past.slice(0, -1), present: prev, future: [h.present, ...h.future] };
}

export function redo<T>(h: History<T>): History<T> {
  const next = h.future[0];
  return next === undefined ? h : { past: [...h.past, h.present], present: next, future: h.future.slice(1) };
}