/** Partes da simulação: fita, pilha e árvore de computação. */
import { useEffect, useMemo, useRef } from 'react';
import type { PDA } from '../core/types';
import { nameOf } from '../core/explain';
import { show } from '../core/labels';
import { layoutRows, pathTo, type NodeStatus, type Simulation, type TreeNode, type TreeRow } from '../core/tree';

/** Entrada com a posição da cabeça. `justRead` é quanto o último passo leu. */
export function TapeView({ input, pos, justRead }: { input: string; pos: number; justRead: number }) {
  const head = useRef<HTMLLIElement>(null);
  // Em entradas longas a fita rola junto com a cabeça.
  useEffect(() => {
    void head.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [pos, input]);
  return (
    <ol className="tape" aria-label={`Entrada ${show(input)}, ${pos} símbolos lidos`}>
      {[...input].map((c, i) => (
        <li key={i} ref={i === pos ? head : undefined} className={i === pos ? 'next' : i >= pos - justRead && i < pos ? 'now' : i < pos ? 'read' : ''}>{c}</li>
      ))}
      <li ref={pos === input.length ? head : undefined} className={`end ${pos === input.length ? 'next' : ''}`}>fim</li>
    </ol>
  );
}

export function StackView({ node, pda }: { node: TreeNode | null; pda: PDA }) {
  const stack = node?.config.stack ?? '';
  const t = node?.config.via == null ? undefined : pda.transitions[node.config.via];
  const pushed = t?.push.length ?? 0;
  return (
    <section className="stack-panel" aria-label="Pilha do ramo selecionado">
      <h2>Pilha</h2>
      <div className="stack-scroll">
        {node && stack === '' && <p className="stack-empty">vazia</p>}
        <ol className="stack">
          {[...stack].map((c, i) => (
            // A chave conta a partir do fundo: só o que foi empilhado agora é elemento novo, e anima.
            <li key={`${stack.length - i}${c}${i < pushed ? node!.id : ''}`} className={i < pushed ? 'pushed' : ''}>
              {c}
              {i === 0 && <span className="top-mark">topo</span>}
            </li>
          ))}
        </ol>
      </div>
      {t && (
        <dl className="stack-change">
          <div><dt>saiu</dt><dd className={t.pop ? 'out' : ''}>{show(t.pop)}</dd></div>
          <div><dt>entrou</dt><dd className={t.push ? 'in' : ''}>{show(t.push)}</dd></div>
        </dl>
      )}
    </section>
  );
}

const COL = 18;
const ROW = 30;
const STATUS_TEXT: Record<NodeStatus, string> = { live: '', accepted: 'aceita', dead: 'morto', repeated: 'repetido' };

/** Linhas que ligam o nó ao pai e aos filhos. As do caminho até o nó selecionado ganham destaque. */
function Connector({ row, path }: { row: TreeRow; path: Set<number> }) {
  const x = (c: number) => c * COL + COL / 2;
  const mid = ROW / 2;
  const { node, column, link, later, children, guides } = row;
  const onPath = (ids: number[]) => ids.some((id) => path.has(id));
  const lines: { d: string; lit: boolean }[] = guides.map((g) => ({ d: `M ${x(g.column)} 0 V ${ROW}`, lit: onPath(g.to) }));
  if (link === 'chain') lines.push({ d: `M ${x(column)} 0 V ${mid}`, lit: path.has(node.id) });
  if (link === 'branch' || link === 'last') {
    lines.push({ d: `M ${x(column - 1)} 0 V ${mid}`, lit: path.has(node.id) || onPath(later) });
    lines.push({ d: `M ${x(column - 1)} ${mid} H ${x(column)}`, lit: path.has(node.id) });
  }
  if (link === 'branch') lines.push({ d: `M ${x(column - 1)} ${mid} V ${ROW}`, lit: onPath(later) });
  if (children.length) lines.push({ d: `M ${x(column)} ${mid} V ${ROW}`, lit: onPath(children) });
  return (
    <svg className="connector" width={(column + 1) * COL} height={ROW} aria-hidden="true">
      {lines.map((l) => <path key={l.d} d={l.d} className={l.lit ? 'lit' : ''} />)}
      <circle className={`dot ${node.status}`} cx={x(column)} cy={mid} r={5.5} />
    </svg>
  );
}

export function TreeView({ sim, pda, input, depth, selected, hideDead, onSelect }: {
  sim: Simulation;
  pda: PDA;
  input: string;
  depth: number;
  selected: number;
  hideDead: boolean;
  onSelect: (id: number) => void;
}) {
  const rows = useMemo(() => layoutRows(sim, depth, hideDead), [sim, depth, hideDead]);
  const path = useMemo(() => new Set(pathTo(sim, selected)), [sim, selected]);
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Com chaves: em navegadores recentes scrollIntoView devolve uma Promise, e o React a chamaria como limpeza.
    void current.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selected, depth, hideDead]);
  return (
    <div className="tree">
      {rows.map((row) => {
        const n = row.node;
        const rest = input.slice(n.config.pos);
        return (
          <button
            key={n.id}
            ref={n.id === selected ? current : undefined}
            className={`tree-row ${n.status} ${n.id === selected ? 'selected' : ''}`}
            aria-pressed={n.id === selected}
            onClick={() => onSelect(n.id)}
          >
            <span className="step">{n.depth}</span>
            <Connector row={row} path={path} />
            <b>{nameOf(pda, n.config.state)}</b>
            <span><small>falta</small> {show(rest)}</span>
            <span><small>pilha</small> <span className="stack-text">{show(n.config.stack)}</span></span>
            {n.status !== 'live' && <em>{STATUS_TEXT[n.status]}</em>}
          </button>
        );
      })}
    </div>
  );
}