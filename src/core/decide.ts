/**
 * Decide se um AP aceita uma cadeia, mesmo quando há ramos infinitos (uma transição
 * em laço, como `ε, ε → A`, faz a pilha crescer sem limite).
 *
 * A pilha pode crescer sem limite, então explorar configurações pode não terminar. Mas
 * os pares (estado, posição na entrada) são finitos. Para cada ponto em que algo é
 * empilhado, calcula-se a que pares dá para chegar sem mexer no que estava embaixo;
 * quando o símbolo é desempilhado, o resultado volta para quem o empilhou.
 */
import type { PDA } from './types';
import { initialStack, type RunRules } from './pda';

interface Move {
  to: number;
  read: string;
  kind: 'push' | 'pop' | 'none';
  symbol: string;
}

export function accepts(pda: PDA, input: string, rules: RunRules): boolean {
  if (pda.initial === null || !pda.states.some((s) => s.id === pda.initial)) return false;

  // Quebra cada transição em movimentos de um símbolo, com estados auxiliares no meio.
  const moves: Move[][] = [];
  const stateIndex = new Map(pda.states.map((s, i) => [s.id, i]));
  pda.states.forEach(() => moves.push([]));
  const newState = () => moves.push([]) - 1;
  const addChain = (from: number, to: number, read: string, pop: string, push: string) => {
    const steps: Pick<Move, 'kind' | 'symbol'>[] = [
      ...[...pop].map((symbol) => ({ kind: 'pop' as const, symbol })),
      ...[...push].reverse().map((symbol) => ({ kind: 'push' as const, symbol })),
    ];
    if (steps.length === 0) steps.push({ kind: 'none', symbol: '' });
    let at = from;
    steps.forEach((s, i) => {
      const next = i === steps.length - 1 ? to : newState();
      moves[at]!.push({ ...s, to: next, read: i === 0 ? read : '' });
      at = next;
    });
  };
  for (const t of pda.transitions) addChain(stateIndex.get(t.from)!, stateIndex.get(t.to)!, t.read, t.pop, t.push);
  const start = newState();
  addChain(start, stateIndex.get(pda.initial)!, '', '', initialStack(rules.convention));

  // Um ponto é um par (estado, posição), codificado num número.
  const width = input.length + 1;
  const finals = new Set(pda.finals.map((f) => stateIndex.get(f)!));

  /** Pontos alcançáveis a partir de cada base sem mexer no que estava na pilha. */
  const reached = new Map<number, Set<number>>();
  const callers = new Map<number, { base: number; symbol: string }[]>();
  const returns = new Map<number, { point: number; symbol: string }[]>();
  const queue: [base: number, point: number][] = [];
  const reach = (base: number, point: number) => {
    if (!reached.has(base)) reached.set(base, new Set());
    if (reached.get(base)!.has(point)) return;
    reached.get(base)!.add(point);
    queue.push([base, point]);
  };
  const append = <T,>(m: Map<number, T[]>, k: number, v: T) => void (m.has(k) ? m.get(k)!.push(v) : m.set(k, [v]));

  const origin = start * width;
  reach(origin, origin);
  for (let next = queue.pop(); next; next = queue.pop()) {
    const [base, point] = next;
    const state = Math.floor(point / width);
    const pos = point % width;
    if (pos === input.length && state !== start && (rules.accept === 'final' ? finals.has(state) : base === origin && state < pda.states.length)) return true;
    for (const m of moves[state]!) {
      if (!input.startsWith(m.read, pos)) continue;
      const target = m.to * width + pos + m.read.length;
      if (m.kind === 'none') reach(base, target);
      else if (m.kind === 'push') {
        append(callers, target, { base, symbol: m.symbol });
        reach(target, target);
        for (const r of returns.get(target) ?? []) if (r.symbol === m.symbol) reach(base, r.point);
      } else {
        append(returns, base, { point: target, symbol: m.symbol });
        for (const c of callers.get(base) ?? []) if (c.symbol === m.symbol) reach(c.base, target);
      }
    }
  }
  return false;
}