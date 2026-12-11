/** Frases que explicam, em português, o que aconteceu em cada nó da árvore. */
import type { PDA, PdaTransition } from './types';
import { successors, type RunRules } from './pda';
import { show } from './labels';
import type { Simulation, TreeNode } from './tree';

export const nameOf = (pda: PDA, id: number) => pda.states.find((s) => s.id === id)?.name ?? `#${id}`;

const stackText = (s: string) => (s === '' ? 'a pilha vazia' : `a pilha ${s}`);

/** O que a transição fez. */
export function explainMove(pda: PDA, t: PdaTransition): string {
  const read = t.read === '' ? 'Não leu nada' : `Leu ${t.read}`;
  const pop = t.pop === '' ? 'não desempilhou nada' : `desempilhou ${t.pop}`;
  const push = t.push === '' ? 'não empilhou nada' : `empilhou ${t.push}${t.push.length > 1 ? ` (${t.push[0]} fica no topo)` : ''}`;
  const move = t.from === t.to ? `Continuou em ${nameOf(pda, t.to)}.` : `Foi de ${nameOf(pda, t.from)} para ${nameOf(pda, t.to)}.`;
  return `${read}, ${pop} e ${push}. ${move}`;
}

/** Por que a cópia travou. */
export function explainDeath(pda: PDA, input: string, rules: RunRules, n: TreeNode): string {
  const { state, pos, stack } = n.config;
  const q = nameOf(pda, state);
  const rest = input.slice(pos);
  if (rest === '') {
    return rules.accept === 'final'
      ? `leu toda a entrada, mas ${q} não é estado de aceitação.`
      : `leu toda a entrada, mas a pilha não ficou vazia (sobrou ${stack}).`;
  }
  if (rules.accept === 'final' && pda.finals.includes(state)) return `${q} é de aceitação, mas ainda falta ler ${rest}.`;
  if (!pda.transitions.some((t) => t.from === state)) return `nenhuma transição sai de ${q}, e ainda falta ler ${rest}.`;
  return `nenhuma transição de ${q} serve para ler ${rest[0]} com ${stack === '' ? 'a pilha vazia' : `${stack[0]} no topo da pilha`}.`;
}

export interface Explanation {
  /** Como a cópia chegou aqui. */
  move: string;
  /** Em que situação ela está. */
  status: string;
}

export function explainNode(pda: PDA, input: string, rules: RunRules, sim: Simulation, n: TreeNode): Explanation {
  const { state, stack, via } = n.config;
  const t = via === null ? undefined : pda.transitions[via];
  const move = t ? explainMove(pda, t) : `Começa em ${nameOf(pda, state)}, com ${stackText(stack)} e a entrada ${show(input)} por ler.`;
  switch (n.status) {
    case 'accepted':
      return {
        move,
        status:
          rules.accept === 'final'
            ? `Aceita: leu toda a entrada e parou em ${nameOf(pda, state)}, que é de aceitação.`
            : 'Aceita: leu toda a entrada e a pilha ficou vazia.',
      };
    case 'dead':
      return { move, status: `Ramo morto: ${explainDeath(pda, input, rules, n)}` };
    case 'repeated':
      return { move, status: `Ramo repetido: esta mesma configuração já apareceu no passo ${sim.nodes[n.sameAs!]!.depth}, e o que vem depois seria igual.` };
    case 'live': {
      const k = successors(pda, input, n.config).length;
      return {
        move,
        status: k === 1 ? 'Há 1 transição possível daqui.' : `Há ${k} transições possíveis daqui: o autômato se divide em ${k} cópias.`,
      };
    }
  }
}