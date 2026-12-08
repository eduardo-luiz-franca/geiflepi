import type { AcceptMode, Convention, Doc, PDA } from './types';

/** Símbolo que o modo JFLAP põe na pilha antes de começar. */
export const JFLAP_BOTTOM = 'Z';

export const initialStack = (c: Convention) => (c === 'jflap' ? JFLAP_BOTTOM : '');

/** Configuração do autômato. A pilha é uma cadeia com o topo no índice 0. */
export interface PdaConfig {
  state: number;
  pos: number;
  stack: string;
  /** Configuração anterior e índice da transição usada para chegar aqui. */
  parent: PdaConfig | null;
  via: number | null;
}

export interface RunRules {
  convention: Convention;
  accept: AcceptMode;
}

/** Na convenção do Sipser a aceitação é sempre por estado final. */
export const rulesOf = (d: Pick<Doc, 'convention' | 'accept'>): RunRules => ({
  convention: d.convention,
  accept: d.convention === 'sipser' ? 'final' : d.accept,
});

export const configKey = (c: PdaConfig) => `${c.state}:${c.pos}:${c.stack}`;

export function initialConfig(pda: PDA, convention: Convention): PdaConfig | null {
  if (pda.initial === null || !pda.states.some((s) => s.id === pda.initial)) return null;
  return { state: pda.initial, pos: 0, stack: initialStack(convention), parent: null, via: null };
}

/** Todas as configurações alcançáveis em um passo: uma por transição aplicável. */
export function successors(pda: PDA, input: string, c: PdaConfig): PdaConfig[] {
  const out: PdaConfig[] = [];
  pda.transitions.forEach((t, via) => {
    if (t.from !== c.state || !input.startsWith(t.read, c.pos) || !c.stack.startsWith(t.pop)) return;
    out.push({ state: t.to, pos: c.pos + t.read.length, stack: t.push + c.stack.slice(t.pop.length), parent: c, via });
  });
  return out;
}

export function isAccepting(pda: PDA, input: string, c: PdaConfig, accept: AcceptMode): boolean {
  if (c.pos !== input.length) return false;
  return accept === 'final' ? pda.finals.includes(c.state) : c.stack === '';
}

export interface RunResult {
  accepted: boolean;
  /** Configurações do início até a que aceitou. */
  path: PdaConfig[] | null;
  /** A busca parou no limite: não dá para afirmar que a cadeia é rejeitada. */
  limitReached: boolean;
}

/** Busca em largura por todas as cópias do autômato, sem repetir configurações. */
export function runPda(
  pda: PDA,
  input: string,
  rules: RunRules,
  { maxSteps = 2_000, maxConfigs = 50_000 }: { maxSteps?: number; maxConfigs?: number } = {},
): RunResult {
  const start = initialConfig(pda, rules.convention);
  if (!start) return { accepted: false, path: null, limitReached: false };
  const seen = new Set([configKey(start)]);
  let level = [start];
  for (let steps = 0; level.length > 0; steps++) {
    const ok = level.find((c) => isAccepting(pda, input, c, rules.accept));
    if (ok) {
      const path: PdaConfig[] = [];
      for (let c: PdaConfig | null = ok; c; c = c.parent) path.push(c);
      return { accepted: true, path: path.reverse(), limitReached: false };
    }
    if (steps >= maxSteps || seen.size >= maxConfigs) return { accepted: false, path: null, limitReached: true };
    const next: PdaConfig[] = [];
    for (const c of level)
      for (const n of successors(pda, input, c)) {
        const k = configKey(n);
        if (seen.has(k)) continue;
        seen.add(k);
        next.push(n);
      }
    level = next;
  }
  return { accepted: false, path: null, limitReached: false };
}

/** Cadeias sobre `sigma` em ordem de tamanho, até o tamanho `max`. */
export function* strings(sigma: string[], max: number): Generator<string> {
  let level = [''];
  yield '';
  for (let n = 1; n <= max && sigma.length > 0; n++) {
    level = level.flatMap((p) => sigma.map((c) => p + c));
    yield* level;
  }
}