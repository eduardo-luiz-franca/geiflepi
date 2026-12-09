/** Árvore de computação: cada nó é uma cópia do autômato em um passo. */
import type { PDA } from './types';
import { accepts } from './decide';
import { configKey, initialConfig, isAccepting, runPda, successors, type PdaConfig, type RunRules } from './pda';

/**
 * `live`: ainda tem transição a aplicar. `dead`: travou sem aceitar.
 * `repeated`: configuração que já apareceu na árvore; não é expandida de novo,
 * porque tudo o que viria depois seria igual (é isso que corta os ciclos de ε).
 */
export type NodeStatus = 'live' | 'accepted' | 'dead' | 'repeated';

export interface TreeNode {
  id: number;
  parent: number | null;
  depth: number;
  config: PdaConfig;
  children: number[];
  status: NodeStatus;
  /** Nó em que a mesma configuração apareceu antes (só em `repeated`). */
  sameAs?: number;
}

export interface Simulation {
  nodes: TreeNode[];
  /** Último nível da árvore. */
  maxDepth: number;
  accepted: boolean;
  /** Nó que aceitou; `null` se rejeita ou se o ramo que aceita não coube na árvore. */
  acceptedId: number | null;
  /** A árvore completa passou do limite e só o ramo que aceitou é mostrado. */
  pathOnly: boolean;
  /** A árvore foi cortada antes do fim. */
  truncated: boolean;
}

export const MAX_TREE_NODES = 500;

/**
 * Constrói a árvore nível a nível (todas as cópias andam juntas) e para no primeiro
 * nível em que alguma aceita. Devolve `null` se não há estado inicial.
 */
export function simulate(pda: PDA, input: string, rules: RunRules, maxNodes = MAX_TREE_NODES): Simulation | null {
  const start = initialConfig(pda, rules.convention);
  if (!start) return null;

  const statusOf = (c: PdaConfig): NodeStatus =>
    isAccepting(pda, input, c, rules.accept) ? 'accepted' : successors(pda, input, c).length > 0 ? 'live' : 'dead';

  const nodes: TreeNode[] = [{ id: 0, parent: null, depth: 0, config: start, children: [], status: statusOf(start) }];
  const firstSeen = new Map([[configKey(start), 0]]);
  let level = [nodes[0]!];
  let depth = 0;

  const done = (accepted: boolean, truncated = false): Simulation => ({
    nodes,
    maxDepth: depth,
    accepted,
    acceptedId: nodes.find((n) => n.status === 'accepted')?.id ?? null,
    pathOnly: false,
    truncated,
  });

  for (;;) {
    if (level.some((n) => n.status === 'accepted')) return done(true);
    const pairs = level.filter((n) => n.status === 'live').flatMap((n) => successors(pda, input, n.config).map((c) => ({ parent: n, c })));
    if (pairs.length === 0) return done(false);
    if (nodes.length + pairs.length > maxNodes) break;
    depth++;
    level = pairs.map(({ parent, c }) => {
      const id = nodes.length;
      const k = configKey(c);
      const sameAs = firstSeen.get(k);
      const node: TreeNode = { id, parent: parent.id, depth, config: c, children: [], status: sameAs === undefined ? statusOf(c) : 'repeated' };
      if (sameAs === undefined) firstSeen.set(k, id);
      else node.sameAs = sameAs;
      nodes.push(node);
      parent.children.push(id);
      return node;
    });
  }

  // Árvore grande demais, talvez infinita: o veredito vem do procedimento exato, e a
  // busca sem árvore, que guarda menos por configuração, procura o ramo que aceita.
  if (!accepts(pda, input, rules)) return done(false, true);
  const r = runPda(pda, input, rules);
  if (!r.path) return done(true, true);
  const last = r.path.length - 1;
  return {
    nodes: r.path.map((config, i) => ({
      id: i,
      parent: i === 0 ? null : i - 1,
      depth: i,
      config,
      children: i === last ? [] : [i + 1],
      status: i === last ? 'accepted' : 'live',
    })),
    maxDepth: last,
    accepted: true,
    acceptedId: last,
    pathOnly: true,
    truncated: true,
  };
}

/** Ids da raiz até o nó. */
export function pathTo(sim: Simulation, id: number): number[] {
  const out: number[] = [];
  for (let n: TreeNode | undefined = sim.nodes[id]; n; n = n.parent === null ? undefined : sim.nodes[n.parent]) out.push(n.id);
  return out.reverse();
}

/**
 * Nó a selecionar ao avançar de `from` para o nível `depth`: o que aceitou, se já
 * está visível; senão o primeiro filho vivo; senão a primeira cópia viva do nível.
 */
export function followSelection(sim: Simulation, from: number, depth: number): number {
  const visible = (id: number | null): id is number => id !== null && sim.nodes[id]!.depth <= depth;
  if (visible(sim.acceptedId)) return sim.acceptedId;
  const isLive = (id: number) => sim.nodes[id]!.status === 'live';
  const children = sim.nodes[from]!.children.filter(visible);
  const child = children.find(isLive);
  if (child !== undefined) return child;
  const other = sim.nodes.find((n) => n.depth === depth && n.status === 'live');
  return other?.id ?? children[0] ?? from;
}

/** Linha da árvore já com a posição e as guias verticais dos ancestrais. */
export interface TreeRow {
  node: TreeNode;
  column: number;
  /** Ligação com o pai: continua na mesma coluna ou sai dela como um dos ramos. */
  link: 'root' | 'chain' | 'branch' | 'last';
  /** Colunas à esquerda com linha vertical que atravessa esta linha, e os nós a que ela leva. */
  guides: { column: number; to: number[] }[];
  /** Irmãos desenhados mais abaixo. */
  later: number[];
  /** Filhos visíveis. */
  children: number[];
}

/**
 * Achata a árvore até `depth`. Trecho sem bifurcação continua na mesma coluna; só a
 * bifurcação recua, para computações longas caberem na tela.
 */
export function layoutRows(sim: Simulation, depth: number, hideDead: boolean): TreeRow[] {
  const alive = new Set<number>();
  for (const n of sim.nodes)
    if (n.depth <= depth && (n.status === 'accepted' || (n.status === 'live' && n.depth === depth)))
      for (const id of pathTo(sim, n.id)) alive.add(id);
  const shown = (id: number) => sim.nodes[id]!.depth <= depth && (!hideDead || alive.has(id));

  const rows: TreeRow[] = [];
  const stack: Omit<TreeRow, 'children'>[] = [{ node: sim.nodes[0]!, column: 0, link: 'root', guides: [], later: [] }];
  while (stack.length) {
    const row = stack.pop()!;
    const children = row.node.children.filter(shown);
    rows.push({ ...row, children });
    // As linhas abaixo de um filho ainda precisam mostrar a ligação com os irmãos seguintes.
    const inherited = row.later.length ? [...row.guides, { column: row.column - 1, to: row.later }] : row.guides;
    const next = children.map((id, i): Omit<TreeRow, 'children'> => {
      const later = children.slice(i + 1);
      const base = { node: sim.nodes[id]!, guides: inherited, later };
      if (children.length === 1) return { ...base, column: row.column, link: 'chain' };
      return { ...base, column: row.column + 1, link: later.length ? 'branch' : 'last' };
    });
    stack.push(...next.reverse());
  }
  return rows;
}