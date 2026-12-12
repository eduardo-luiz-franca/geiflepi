import { describe, expect, it } from 'vitest';
import { BLANK, AUTOMATON_EXAMPLES } from '../src/examples';
import { formatTransition } from '../src/core/labels';
import {
  addState, addTransition, deleteState, deleteTransitions, historyOf, moveState, nameProblem, push, redo, replace,
  setInitial, toggleFinal, undo, updateTransition,
} from '../src/logic/editor';
import { bounds, computeEdges, distToEdge, fitView, hitEdge, hitState, overlap, STATE_R, touchesState, toWorld, zoomAt } from '../src/logic/geometry';

describe('editor', () => {
  it('monta um autômato do zero', () => {
    const a = addState(BLANK, 0, 0);
    const b = addState(a.doc, 100, 0);
    let d = addTransition(b.doc, a.id, b.id);
    d = updateTransition(d, 0, { from: a.id, to: b.id, read: 'a', pop: '', push: 'x' });
    d = toggleFinal(d, b.id);
    expect(d.pda).toMatchObject({ initial: a.id, finals: [b.id], transitions: [{ read: 'a', push: 'x' }] });
    expect(d.pda.states.map((s) => s.name)).toEqual(['q1', 'q2']);
    expect(BLANK.pda.states).toEqual([]);
  });

  it('apagar um estado leva as transições, o inicial e a aceitação junto', () => {
    const d = deleteState(AUTOMATON_EXAMPLES[0]!.doc, 0);
    expect(d.pda.initial).toBeNull();
    expect(d.pda.finals).toEqual([3]);
    expect(d.pda.transitions).toHaveLength(4);
    expect(setInitial(d, 1).pda.initial).toBe(1);
    // O nome q1 ficou livre, mas q2, q3 e q4 existem: o próximo não pode repetir nenhum.
    const names = addState(d, 0, 0).doc.pda.states.map((s) => s.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('apaga várias transições de uma vez pelos índices', () => {
    const d = AUTOMATON_EXAMPLES[0]!.doc;
    expect(deleteTransitions(d, [0, 2]).pda.transitions).toEqual([1, 3, 4].map((i) => d.pda.transitions[i]));
  });

  it('nome vazio ou repetido é recusado', () => {
    const d = AUTOMATON_EXAMPLES[0]!.doc;
    expect(nameProblem(d, 0, ' ')).toMatch(/precisa de um nome/);
    expect(nameProblem(d, 0, 'q2')).toMatch(/Já existe/);
    expect(nameProblem(d, 0, 'q1')).toBeNull();
  });

  it('mover não troca as transições (a simulação em andamento continua válida)', () => {
    const d = AUTOMATON_EXAMPLES[0]!.doc;
    const m = moveState(d, 0, 5, 5);
    expect(m.pda.transitions).toBe(d.pda.transitions);
    expect(m.pda.finals).toBe(d.pda.finals);
  });

  it('desfazer e refazer', () => {
    let h = push(push(historyOf(1), 2), 3);
    h = undo(undo(h));
    expect(h.present).toBe(1);
    expect(undo(h)).toBe(h);
    h = redo(h);
    expect(h.present).toBe(2);
    expect(push(h, 9).future).toEqual([]);
    expect(replace(h, 7)).toMatchObject({ present: 7, past: [1], future: [3] });
  });
});

describe('geometria', () => {
  const nodes = [{ id: 0, x: 0, y: 0 }, { id: 1, x: 200, y: 0 }, { id: 2, x: 200, y: 200 }];
  const edge = (from: number, to: number) => ({ from, to, read: 'a', pop: '', push: '' });
  const edges = (...ts: ReturnType<typeof edge>[]) => computeEdges(nodes, ts, formatTransition);

  it('agrupa transições do mesmo par e separa ida e volta', () => {
    const [go, back] = edges(edge(0, 1), edge(0, 1), edge(1, 0));
    expect(go!.indices).toEqual([0, 1]);
    expect(go!.samples[16]!.y).toBeLessThan(-10);
    expect(back!.samples[16]!.y).toBeGreaterThan(10);
  });

  it('o rótulo não cobre a seta, em qualquer direção', () => {
    for (const [f, t] of [[0, 1], [1, 0], [1, 2], [2, 1], [0, 2], [2, 0], [1, 1]] as const) {
      const [e] = edges(edge(f, t));
      const b = e!.labelBox;
      expect(e!.samples.some((p) => p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h), `${f}→${t}`).toBe(false);
    }
  });

  it('acha o que está sob o mouse', () => {
    const es = edges(edge(0, 1), edge(1, 1));
    expect(hitState(nodes, { x: 10, y: 10 })).toBe(0);
    expect(hitState(nodes, { x: 100, y: 0 })).toBeNull();
    expect(hitEdge(es, { x: 100, y: 3 })).toBe(0);
    expect(hitEdge(es, { x: es[1]!.labelBox.x + 5, y: es[1]!.labelBox.y + 5 })).toBe(1);
    expect(hitEdge(es, { x: 100, y: 120 })).toBeNull();
  });

  it('o enquadramento inclui todos os rótulos', () => {
    for (const { doc } of AUTOMATON_EXAMPLES) {
      const { pda } = doc;
      const es = computeEdges(pda.states, pda.transitions, formatTransition);
      const b = bounds(pda.states, es);
      const v = fitView(pda.states, es, 800, 500);
      const topLeft = toWorld(v, { x: 0, y: 0 });
      const bottomRight = toWorld(v, { x: 800, y: 500 });
      for (const e of es) expect(e.labelBox.y).toBeGreaterThanOrEqual(b.y);
      expect(topLeft.x).toBeLessThanOrEqual(b.x + 0.01);
      expect(topLeft.y).toBeLessThanOrEqual(b.y + 0.01);
      expect(bottomRight.x).toBeGreaterThanOrEqual(b.x + b.w - 0.01);
      expect(bottomRight.y).toBeGreaterThanOrEqual(b.y + b.h - 0.01);
    }
  });

  const docs = AUTOMATON_EXAMPLES.map((e) => e.doc.pda);

  it('nos exemplos, nenhum rótulo cobre outro, cobre um estado ou parece de outra seta', () => {
    docs.forEach((pda, k) => {
      const es = computeEdges(pda.states, pda.transitions, formatTransition);
      es.forEach((e, i) => {
        const b = e.labelBox;
        const where = `desenho ${k}, ${e.labels.join(' / ')}`;
        for (const s of pda.states) expect(touchesState(b, s), `${where} sobre ${s.name}`).toBe(false);
        es.forEach((o, j) => {
          if (j > i) expect(overlap(b, o.labelBox), `${where} sobre ${o.labels[0]}`).toBe(false);
          // Mais perto da própria seta que de qualquer outra, para ninguém ler o rótulo na seta errada.
          if (j !== i) expect(distToEdge(b, o), `${where} perto da seta de ${o.labels[0]}`).toBeGreaterThan(distToEdge(b, e) + 3);
        });
      });
    });
  });

  it('nenhum estado dos exemplos fica em cima de outro', () => {
    for (const { states } of docs)
      for (const a of states) for (const b of states) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.name} ${b.name}`).toBeGreaterThan(STATE_R * 2.4);
  });

  it('zoom mantém o ponto sob o cursor', () => {
    const v = { scale: 1, tx: 10, ty: 20 };
    const before = toWorld(v, { x: 100, y: 100 });
    const after = toWorld(zoomAt(v, { x: 100, y: 100 }, 1.5), { x: 100, y: 100 });
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });
});
