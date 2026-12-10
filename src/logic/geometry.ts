/** Geometria do grafo: arestas, rótulos, setas e alvo do mouse. Puro (sem React). */

export const STATE_R = 30;
export const LABEL_FONT = 15;
export const LABEL_LINE = 19;
/** Largura média de um caractere do rótulo, em fonte monoespaçada. */
const LABEL_CHAR = LABEL_FONT * 0.6;

export interface Pt {
  x: number;
  y: number;
}

export interface NodeLike extends Pt {
  id: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface EdgeGeom {
  from: number;
  to: number;
  /** Índices das transições agrupadas nesta aresta (mesmo par de estados). */
  indices: number[];
  labels: string[];
  path: string;
  /** Pontos ao longo da curva, para o mouse. */
  samples: Pt[];
  /** Retângulo ocupado pelos rótulos. */
  labelBox: Box;
  arrow: [Pt, Pt, Pt];
}

const cubic = (a: Pt, b: Pt, c: Pt, d: Pt, t: number): Pt => {
  const u = 1 - t;
  const k = [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3] as const;
  return { x: k[0] * a.x + k[1] * b.x + k[2] * c.x + k[3] * d.x, y: k[0] * a.y + k[1] * b.y + k[2] * c.y + k[3] * d.y };
};

const quad = (a: Pt, c: Pt, b: Pt, t: number): Pt => {
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y };
};

const towards = (a: Pt, b: Pt, d: number): Pt => {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: a.x + ((b.x - a.x) / len) * d, y: a.y + ((b.y - a.y) / len) * d };
};

function arrowAt(tip: Pt, from: Pt): [Pt, Pt, Pt] {
  const base = towards(tip, from, 11);
  const len = Math.hypot(tip.x - from.x, tip.y - from.y) || 1;
  const ux = ((tip.x - from.x) / len) * 5.5;
  const uy = ((tip.y - from.y) / len) * 5.5;
  return [tip, { x: base.x - uy, y: base.y + ux }, { x: base.x + uy, y: base.y - ux }];
}

const SAMPLES = Array.from({ length: 33 }, (_, i) => i / 32);

const contains = (b: Box, p: Pt) => p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h;

export const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Distância do ponto ao retângulo (zero se está dentro). */
const distToBox = (b: Box, p: Pt) =>
  Math.hypot(p.x - Math.max(b.x, Math.min(p.x, b.x + b.w)), p.y - Math.max(b.y, Math.min(p.y, b.y + b.h)));

/** O retângulo encosta no círculo do estado. */
export const touchesState = (b: Box, n: Pt) => distToBox(b, n) < STATE_R;

export const distToEdge = (b: Box, e: Pick<EdgeGeom, 'samples'>) => Math.min(...e.samples.map((p) => distToBox(b, p)));

/** Folga entre um rótulo e as setas dos outros. Menos que isso, parece rótulo delas. */
const FOREIGN_GAP = 14;

/** Posições tentadas para o rótulo ao longo da seta, da preferida para a menos. */
const LABEL_SPOTS = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74];

/**
 * Agrupa transições por par (de, para) e calcula a curva de cada grupo: laço acima
 * do estado; reta quando só há um sentido; curvas opostas quando há ida e volta.
 * Depois acomoda os rótulos onde menos atrapalham.
 */
export function computeEdges<T extends { from: number; to: number }>(nodes: NodeLike[], transitions: T[], label: (t: T) => string): EdgeGeom[] {
  const pos = new Map(nodes.map((n) => [n.id, n]));
  const groups = new Map<string, number[]>();
  transitions.forEach((t, i) => {
    const k = `${t.from}>${t.to}`;
    groups.set(k, [...(groups.get(k) ?? []), i]);
  });

  const out: EdgeGeom[] = [];
  /** Setas entre estados diferentes, à espera de um lugar para o rótulo. */
  const pending: { edge: EdgeGeom; spots: Box[] }[] = [];
  for (const indices of groups.values()) {
    const { from, to } = transitions[indices[0]!]!;
    const a = pos.get(from);
    const b = pos.get(to);
    if (!a || !b) continue;
    const labels = indices.map((i) => label(transitions[i]!));
    const w = Math.max(...labels.map((l) => l.length)) * LABEL_CHAR + 10;
    const h = labels.length * LABEL_LINE + 4;
    const common = { from, to, indices, labels };

    if (from === to) {
      const r = STATE_R;
      const p0 = { x: a.x - r * 0.55, y: a.y - r * 0.84 };
      const p1 = { x: a.x + r * 0.55, y: a.y - r * 0.84 };
      const c0 = { x: a.x - r * 1.5, y: a.y - r * 2.9 };
      const c1 = { x: a.x + r * 1.5, y: a.y - r * 2.9 };
      const top = cubic(p0, c0, c1, p1, 0.5).y;
      out.push({
        ...common,
        path: `M ${p0.x} ${p0.y} C ${c0.x} ${c0.y} ${c1.x} ${c1.y} ${p1.x} ${p1.y}`,
        samples: SAMPLES.map((t) => cubic(p0, c0, c1, p1, t)),
        labelBox: { x: a.x - w / 2, y: top - h - 3, w, h },
        arrow: arrowAt(p1, c1),
      });
      continue;
    }

    const bend = groups.has(`${to}>${from}`) ? 60 : 0;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    // Normal à esquerda de quem vai de `a` para `b`; com y para baixo, aponta para cima em setas para a direita.
    const n = { x: (b.y - a.y) / len, y: -(b.x - a.x) / len };
    const mid = { x: (a.x + b.x) / 2 + n.x * bend, y: (a.y + b.y) / 2 + n.y * bend };
    const p0 = towards(a, mid, STATE_R);
    const p1 = towards(b, mid, STATE_R);
    // Lado preferido: o de fora da curva; em retas, acima (ou à direita, se vertical).
    const side = bend === 0 && (n.y > 0.01 || (Math.abs(n.y) <= 0.01 && n.x < 0)) ? -1 : 1;
    const dist = (Math.abs(n.x) * w + Math.abs(n.y) * h) / 2 + 5;
    const spots = [side, -side].flatMap((s) =>
      LABEL_SPOTS.map((t): Box => {
        const at = quad(p0, mid, p1, t);
        return { x: at.x + n.x * s * dist - w / 2, y: at.y + n.y * s * dist - h / 2, w, h };
      }),
    );
    const edge: EdgeGeom = {
      ...common,
      path: bend ? `M ${p0.x} ${p0.y} Q ${mid.x} ${mid.y} ${p1.x} ${p1.y}` : `M ${p0.x} ${p0.y} L ${p1.x} ${p1.y}`,
      samples: SAMPLES.map((t) => quad(p0, mid, p1, t)),
      labelBox: spots[0]!,
      arrow: arrowAt(p1, quad(p0, mid, p1, 0.9)),
    };
    out.push(edge);
    pending.push({ edge, spots });
  }

  // Cada rótulo fica no primeiro lugar com menos sobreposição. Os laços já têm lugar fixo.
  const placed = out.filter((e) => e.from === e.to).map((e) => e.labelBox);
  for (const { edge, spots } of pending) {
    let best = Infinity;
    for (const box of spots) {
      const cost =
        10 * placed.filter((b) => overlap(b, box)).length +
        10 * nodes.filter((s) => touchesState(box, s)).length +
        out.reduce((sum, e) => {
          const d = distToEdge(box, e);
          return sum + (d === 0 ? 10 : e !== edge && d < FOREIGN_GAP ? 6 : 0);
        }, 0);
      if (cost < best) [best, edge.labelBox] = [cost, box];
    }
    placed.push(edge.labelBox);
  }
  return out;
}

/** Estado sob o ponto (o mais próximo, dentro do raio + folga). */
export function hitState(nodes: NodeLike[], p: Pt, slop = 4): number | null {
  let best: number | null = null;
  let bestD = STATE_R + slop;
  for (const n of nodes) {
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d <= bestD) [best, bestD] = [n.id, d];
  }
  return best;
}

/** Aresta sob o ponto: perto da curva ou sobre os rótulos. Devolve o índice em `edges`. */
export function hitEdge(edges: EdgeGeom[], p: Pt, slop = 8): number | null {
  let best: number | null = null;
  let bestD = slop;
  edges.forEach((e, i) => {
    let d = contains(e.labelBox, p) ? 0 : Infinity;
    for (let k = 1; k < e.samples.length && d > 0; k++) d = Math.min(d, distToSegment(p, e.samples[k - 1]!, e.samples[k]!));
    if (d <= bestD) [best, bestD] = [i, d];
  });
  return best;
}

function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Menor retângulo que contém estados, setas e rótulos. */
export function bounds(nodes: NodeLike[], edges: EdgeGeom[], pad = 24): Box {
  const pts: Pt[] = [
    // À esquerda cabe também a seta do estado inicial.
    ...nodes.flatMap((n) => [{ x: n.x - STATE_R * 2, y: n.y - STATE_R }, { x: n.x + STATE_R, y: n.y + STATE_R }]),
    ...edges.flatMap((e) => [...e.samples, { x: e.labelBox.x, y: e.labelBox.y }, { x: e.labelBox.x + e.labelBox.w, y: e.labelBox.y + e.labelBox.h }]),
  ];
  if (pts.length === 0) return { x: 0, y: 0, w: 400, h: 300 };
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs) - pad;
  const y = Math.min(...ys) - pad;
  return { x, y, w: Math.max(...xs) + pad - x, h: Math.max(...ys) + pad - y };
}

/** Transformação do desenho para a tela (zoom `scale`, deslocamento `tx, ty`). */
export interface View {
  scale: number;
  tx: number;
  ty: number;
}

export const toWorld = (v: View, p: Pt): Pt => ({ x: (p.x - v.tx) / v.scale, y: (p.y - v.ty) / v.scale });

/** Zoom em torno de um ponto da tela, limitado a [0.25, 4]. */
export function zoomAt(v: View, center: Pt, factor: number): View {
  const scale = Math.max(0.25, Math.min(4, v.scale * factor));
  const f = scale / v.scale;
  return { scale, tx: center.x - (center.x - v.tx) * f, ty: center.y - (center.y - v.ty) * f };
}

/** Vista que enquadra o desenho inteiro, rótulos incluídos, numa área `w × h`. */
export function fitView(nodes: NodeLike[], edges: EdgeGeom[], w: number, h: number): View {
  const b = bounds(nodes, edges);
  if (nodes.length === 0 || w <= 0 || h <= 0) return { scale: 1, tx: 0, ty: 0 };
  const scale = Math.max(0.25, Math.min(1.5, w / b.w, h / b.h));
  return { scale, tx: (w - b.w * scale) / 2 - b.x * scale, ty: (h - b.h * scale) / 2 - b.y * scale };
}