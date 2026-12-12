import { describe, expect, it } from 'vitest';
import { AUTOMATON_EXAMPLES } from '../src/examples';
import { accepts as decide } from '../src/core/decide';
import { formatTransition } from '../src/core/labels';
import { formalDefinition } from '../src/core/formal';
import { explainNode } from '../src/core/explain';
import { rulesOf, runPda, strings } from '../src/core/pda';
import { followSelection, layoutRows, simulate, type Simulation } from '../src/core/tree';
import type { Doc } from '../src/core/types';
import { docOf, LANGUAGES } from './helpers';

const run = (d: Doc, w: string) => runPda(d.pda, w, rulesOf(d));
const sim = (d: Doc, w: string, max?: number) => simulate(d.pda, w, rulesOf(d), max)!;
const example = (title: string) => AUTOMATON_EXAMPLES.find((e) => e.doc.title === title)!.doc;

describe('exemplos', () => {
  it('todo exemplo tem uma linguagem de referência e aceita a entrada sugerida', () => {
    expect(AUTOMATON_EXAMPLES.map((e) => e.doc.title).sort()).toEqual(Object.keys(LANGUAGES).sort());
    for (const e of AUTOMATON_EXAMPLES) expect(run(e.doc, e.input).accepted, e.doc.title).toBe(true);
  });

  it.each(Object.entries(LANGUAGES))('%s: busca, árvore e decisão concordam com a definição da linguagem', (title, { sigma, max, accepts }) => {
    const d = example(title);
    for (const w of strings(sigma, max)) {
      const r = run(d, w);
      expect(r.limitReached, w).toBe(false);
      expect(r.accepted, w).toBe(accepts(w));
      expect(sim(d, w).accepted, w).toBe(accepts(w));
      expect(decide(d.pda, w, rulesOf(d)), w).toBe(accepts(w));
    }
  });
});

describe('convenções', () => {
  it('Sipser começa com a pilha vazia; JFLAP começa com Z', () => {
    const edges: [number, number, string, string, string][] = [[0, 1, 'a', 'Z', '']];
    expect(run(docOf(2, edges, [1]), 'a').accepted).toBe(false);
    expect(run(docOf(2, edges, [1], { convention: 'jflap' }), 'a').accepted).toBe(true);
  });

  it('aceitação por pilha vazia só vale no modo JFLAP', () => {
    const edges: [number, number, string, string, string][] = [[0, 0, 'a', 'Z', '']];
    expect(run(docOf(1, edges, [], { convention: 'jflap', accept: 'empty' }), 'a').accepted).toBe(true);
    expect(run(docOf(1, edges, [], { convention: 'sipser', accept: 'empty' }), '').accepted).toBe(false);
  });

  it('pop e push de vários símbolos: o primeiro é o topo', () => {
    const d = docOf(2, [[0, 1, 'x', '', 'AB$'], [1, 1, 'y', 'AB', '']], [1]);
    expect(run(d, 'xy').path!.map((c) => c.stack)).toEqual(['', 'AB$', '$']);
  });

  it('sem estado inicial não simula', () => {
    const d = docOf(1, [], [0]);
    d.pda.initial = null;
    expect(run(d, '').accepted).toBe(false);
    expect(simulate(d.pda, '', rulesOf(d))).toBeNull();
  });
});

describe('decisão exata', () => {
  it('concorda com a busca em autômatos sorteados, nas três formas de aceitar', { timeout: 60_000 }, () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    const pick = (xs: string[]) => xs[rnd(xs.length)]!;
    const tally = { accepted: 0, rejected: 0, limit: 0 };
    for (let i = 0; i < 300; i++) {
      const n = 1 + rnd(4);
      const edges = Array.from({ length: 2 + rnd(6) }, (): [number, number, string, string, string] => [
        rnd(n), rnd(n), pick(['', 'a', 'b', 'ab']), pick(['', '', 'Z', 'A', 'AB']), pick(['', '', 'A', 'B', 'AZ', 'BA']),
      ]);
      for (const extra of [{}, { convention: 'jflap' }, { convention: 'jflap', accept: 'empty' }] as Partial<Doc>[]) {
        const d = docOf(n, edges, [rnd(n)], extra);
        for (const w of strings(['a', 'b'], 4)) {
          const r = runPda(d.pda, w, rulesOf(d), { maxConfigs: 400, maxSteps: 60 });
          const got = decide(d.pda, w, rulesOf(d));
          if (r.limitReached) tally.limit++;
          else {
            expect(got, JSON.stringify({ edges, finals: d.pda.finals, extra, w })).toBe(r.accepted);
            tally[r.accepted ? 'accepted' : 'rejected']++;
          }
        }
      }
    }
    // O sorteio precisa cobrir os dois resultados, senão o teste não prova nada.
    expect(tally.accepted).toBeGreaterThan(500);
    expect(tally.rejected).toBeGreaterThan(1_000);
    expect(tally.limit).toBeGreaterThan(100);
  });
});

describe('árvore de computação', () => {
  it('wwᴿ com abba: a raiz se divide e um ramo aceita', () => {
    const s = sim(example('wwᴿ (palíndromo de tamanho par)'), 'abba');
    expect(s.accepted).toBe(true);
    const ok = s.nodes[s.acceptedId!]!;
    expect(ok.config).toMatchObject({ pos: 4, stack: '' });
    expect(ok.depth).toBe(s.maxDepth);
    for (const n of s.nodes) for (const c of n.children) expect(s.nodes[c]).toMatchObject({ parent: n.id, depth: n.depth + 1 });
  });

  it('ciclo de ε vira nó repetido e a árvore termina', () => {
    const s = sim(docOf(2, [[0, 1, '', '', ''], [1, 0, '', '', '']], []), '');
    expect(s.accepted).toBe(false);
    expect(s.nodes.map((n) => n.status)).toEqual(['live', 'live', 'repeated']);
    expect(s.nodes[2]!.sameAs).toBe(0);
  });

  it('laço de ε que empilha sem parar: a árvore é cortada, mas a rejeição é certa', () => {
    const d = docOf(1, [[0, 0, '', '', 'A']], []);
    expect(run(d, 'a')).toMatchObject({ accepted: false, limitReached: true });
    expect(sim(d, 'a')).toMatchObject({ accepted: false, acceptedId: null, truncated: true, pathOnly: false });
  });

  it('árvore grande demais mostra só o ramo que aceitou, com as transições usadas', () => {
    const d = example('wwᴿ (palíndromo de tamanho par)');
    const s = sim(d, 'abba', 5);
    expect(s).toMatchObject({ accepted: true, pathOnly: true, truncated: true });
    expect(s.nodes.every((n) => n.children.length <= 1)).toBe(true);
    expect(s.nodes.slice(1).every((n) => d.pda.transitions[n.config.via!]!.to === n.config.state)).toBe(true);
  });

  it('a seleção segue um ramo vivo e termina no que aceitou', () => {
    for (const e of AUTOMATON_EXAMPLES) {
      const s = sim(e.doc, e.input);
      let id = 0;
      for (let d = 1; d <= s.maxDepth; d++) {
        id = followSelection(s, id, d);
        expect(s.nodes[id]!.status, `${e.doc.title} passo ${d}`).toMatch(d === s.maxDepth ? /accepted/ : /live/);
      }
      expect(id).toBe(s.acceptedId);
    }
  });
});

describe('linhas da árvore', () => {
  const d = example('wwᴿ (palíndromo de tamanho par)');
  const shape = (s: Simulation, depth: number, hide = false) =>
    layoutRows(s, depth, hide).map((r) => `${r.column}${r.link[0]}:${d.pda.states[r.node.config.state]!.name}:${r.node.config.stack}`);

  it('só recua quando há bifurcação', () => {
    const s = sim(d, 'aa');
    expect(shape(s, 0)).toEqual(['0r:q1:']);
    expect(shape(s, 2)).toEqual(['0r:q1:', '0c:q2:$', '1b:q2:a$', '1l:q3:$']);
  });

  it('esconder ramos mortos mantém só os caminhos até cópias vivas', () => {
    const s = sim(d, 'aa');
    const rows = layoutRows(s, s.maxDepth, true);
    expect(rows.at(-1)!.node.id).toBe(s.acceptedId);
    expect(rows.every((r) => r.column === 0)).toBe(true);
    expect(rows.length).toBe(s.maxDepth + 1);
  });

  it('as guias verticais levam a nós que aparecem mais abaixo', () => {
    const s = sim(d, 'abba');
    const rows = layoutRows(s, s.maxDepth, false);
    const at = new Map(rows.map((r, i) => [r.node.id, i]));
    rows.forEach((r, i) => {
      for (const g of r.guides) for (const id of g.to) {
        expect(at.get(id)).toBeGreaterThan(i);
        expect(rows[at.get(id)!]!.column).toBe(g.column + 1);
      }
    });
    expect(rows.some((r) => r.guides.length > 1)).toBe(true);
  });

  it('cada nó visível aparece exatamente uma vez', () => {
    const s = sim(d, 'abba');
    const ids = layoutRows(s, s.maxDepth, false).map((r) => r.node.id);
    expect([...ids].sort((a, b) => a - b)).toEqual(s.nodes.map((n) => n.id));
  });
});

describe('explicações', () => {
  const d = example('aⁿbⁿ');
  const explain = (w: string, pick: (s: Simulation) => number) => {
    const s = sim(d, w);
    return explainNode(d.pda, w, rulesOf(d), s, s.nodes[pick(s)]!);
  };
  const deadAt = (state: string) => (s: Simulation) =>
    s.nodes.find((n) => n.status === 'dead' && d.pda.states[n.config.state]!.name === state)!.id;

  it('descreve o movimento', () => {
    expect(explain('ab', () => 0).move).toBe('Começa em q1, com a pilha vazia e a entrada ab por ler.');
    expect(explain('ab', () => 1).move).toBe('Não leu nada, não desempilhou nada e empilhou $. Foi de q1 para q2.');
    expect(explain('ab', () => 2).move).toBe('Leu a, não desempilhou nada e empilhou a. Continuou em q2.');
  });

  it('diz por que cada ramo morreu', () => {
    expect(explain('aab', deadAt('q3')).status).toBe('Ramo morto: leu toda a entrada, mas q3 não é estado de aceitação.');
    expect(explain('aba', deadAt('q4')).status).toBe('Ramo morto: q4 é de aceitação, mas ainda falta ler a.');
    expect(explain('b', deadAt('q2')).status).toBe('Ramo morto: nenhuma transição de q2 serve para ler b com $ no topo da pilha.');
  });

  it('diz por que aceitou', () => {
    expect(explain('ab', (s) => s.acceptedId!).status).toBe('Aceita: leu toda a entrada e parou em q4, que é de aceitação.');
  });
});

describe('definição formal', () => {
  it('aⁿbⁿ', () => {
    const f = formalDefinition(example('aⁿbⁿ').pda, 'sipser');
    expect(f).toMatchObject({ states: ['q1', 'q2', 'q3', 'q4'], inputAlphabet: ['a', 'b'], stackAlphabet: ['$', 'a'], initial: 'q1', finals: ['q1', 'q4'] });
    expect(f.delta[0]).toEqual({ state: 'q1', read: 'ε', pop: 'ε', results: ['(q2, $)'] });
  });

  it('junta os resultados de mesmo estado, leitura e topo', () => {
    const f = formalDefinition(example('aⁱbʲcᵏ com i = j ou i = k').pda, 'sipser');
    expect(f.delta.find((r) => r.state === 'q2' && r.read === 'ε')!.results).toEqual(['(q3, ε)', '(q5, ε)']);
  });

  it('rótulo no formato do Sipser', () => {
    expect(formatTransition({ read: 'a', pop: '', push: 'a' })).toBe('a, ε → a');
  });
});
