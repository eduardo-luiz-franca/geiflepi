import type { Doc, PdaTransition, State } from './core/types';

type Edge = [from: string, to: string, read: string, pop: string, push: string];

function automaton(title: string, idea: string, positions: Record<string, [number, number]>, initial: string, finals: string[], edges: Edge[]): Doc {
  const names = Object.keys(positions);
  const id = (n: string) => names.indexOf(n);
  return {
    title,
    idea,
    convention: 'sipser',
    accept: 'final',
    pda: {
      states: names.map((name, i): State => ({ id: i, name, x: positions[name]![0], y: positions[name]![1] })),
      transitions: edges.map(([from, to, read, pop, push]): PdaTransition => ({ from: id(from), to: id(to), read, pop, push })),
      initial: id(initial),
      finals: finals.map(id),
      notes: [],
    },
  };
}

export interface AutomatonExample {
  doc: Doc;
  /** Entrada interessante para começar. */
  input: string;
}

const inLine = { q1: [90, 220], q2: [310, 220], q3: [530, 220], q4: [750, 220] } satisfies Record<string, [number, number]>;

export const AUTOMATON_EXAMPLES: AutomatonExample[] = [
  {
    input: 'aabb',
    doc: automaton('aⁿbⁿ', 'Empilha um a para cada a lido e desempilha um para cada b. Aceita se as contas fecham.', inLine, 'q1', ['q1', 'q4'], [
      ['q1', 'q2', '', '', '$'],
      ['q2', 'q2', 'a', '', 'a'],
      ['q2', 'q3', 'b', 'a', ''],
      ['q3', 'q3', 'b', 'a', ''],
      ['q3', 'q4', '', '$', ''],
    ]),
  },
  {
    input: '(()())',
    doc: automaton('Parênteses balanceados', 'Cada ( fica na pilha até aparecer o ) que o fecha. No fim não pode sobrar nenhum.', { q1: [90, 220], q2: [330, 220], q3: [570, 220] }, 'q1', ['q3'], [
      ['q1', 'q2', '', '', '$'],
      ['q2', 'q2', '(', '', '('],
      ['q2', 'q2', ')', '(', ''],
      ['q2', 'q3', '', '$', ''],
    ]),
  },
  {
    input: 'aabbc',
    doc: automaton(
      'aⁱbʲcᵏ com i = j ou i = k',
      'Não sabe se os a devem ser comparados com os b ou com os c: tenta as duas opções em cópias separadas.',
      { q1: [90, 270], q2: [270, 270], q3: [470, 150], q4: [690, 150], q5: [470, 400], q6: [690, 400], q7: [910, 400] },
      'q1',
      ['q4', 'q7'],
      [
        ['q1', 'q2', '', '', '$'],
        ['q2', 'q2', 'a', '', 'a'],
        ['q2', 'q3', '', '', ''],
        ['q3', 'q3', 'b', 'a', ''],
        ['q3', 'q4', '', '$', ''],
        ['q4', 'q4', 'c', '', ''],
        ['q2', 'q5', '', '', ''],
        ['q5', 'q5', 'b', '', ''],
        ['q5', 'q6', '', '', ''],
        ['q6', 'q6', 'c', 'a', ''],
        ['q6', 'q7', '', '$', ''],
      ],
    ),
  },
  {
    input: 'abba',
    doc: automaton('wwᴿ (palíndromo de tamanho par)', 'Não tem como saber onde é o meio da cadeia. A cada passo, uma cópia aposta que é ali.', inLine, 'q1', ['q4'], [
      ['q1', 'q2', '', '', '$'],
      ['q2', 'q2', 'a', '', 'a'],
      ['q2', 'q2', 'b', '', 'b'],
      ['q2', 'q3', '', '', ''],
      ['q3', 'q3', 'a', 'a', ''],
      ['q3', 'q3', 'b', 'b', ''],
      ['q3', 'q4', '', '$', ''],
    ]),
  },
];

export const BLANK: Doc = {
  title: 'Sem título',
  convention: 'sipser',
  accept: 'final',
  pda: { states: [], transitions: [], initial: null, finals: [], notes: [] },
};