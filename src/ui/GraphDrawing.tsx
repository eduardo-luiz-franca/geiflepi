/**
 * Desenho do autômato em SVG. O estilo vai em atributos, não em classes, para o
 * arquivo exportado sair igual à tela.
 */
import type { PDA } from '../core/types';
import type { NodeStatus } from '../core/tree';
import { LABEL_FONT, LABEL_LINE, STATE_R, type EdgeGeom, type Pt } from '../logic/geometry';

export interface GraphColors {
  background: string;
  fill: string;
  stroke: string;
  text: string;
  muted: string;
  selected: string;
  /** Cor da cópia em destaque, conforme a situação dela. */
  status: Record<NodeStatus, string>;
  onStatus: string;
  /** Fundo dos estados em que há outras cópias vivas. */
  other: string;
}

export const SCREEN_COLORS: GraphColors = {
  background: 'var(--canvas)',
  fill: 'var(--state)',
  stroke: 'var(--ink)',
  text: 'var(--ink)',
  muted: 'var(--muted)',
  selected: 'var(--select)',
  status: { live: 'var(--live)', accepted: 'var(--accept)', dead: 'var(--reject)', repeated: 'var(--repeat)' },
  onStatus: 'var(--on-status)',
  other: 'var(--live-soft)',
};

export const PAPER_COLORS: GraphColors = {
  background: '#ffffff',
  fill: '#ffffff',
  stroke: '#16202c',
  text: '#16202c',
  muted: '#5d6b7c',
  selected: '#16202c',
  status: { live: '#1e5fa8', accepted: '#1d8a4e', dead: '#c0392b', repeated: '#9a6508' },
  onStatus: '#ffffff',
  other: '#dbe8f8',
};

export interface Highlight {
  /** Cópia selecionada na árvore: estado e transição que a trouxe até ele. */
  active?: { state: number; via: number | null; status: NodeStatus };
  /** Estados das outras cópias vivas do mesmo passo. */
  others?: Set<number>;
  selectedState?: number | null;
  selectedEdge?: { from: number; to: number } | null;
}

const FONT = 'Cascadia Mono, Consolas, Menlo, monospace';

export function GraphDrawing({ pda, edges, colors: c, highlight: h = {}, rubber }: {
  pda: PDA;
  edges: EdgeGeom[];
  colors: GraphColors;
  highlight?: Highlight;
  /** Transição sendo arrastada, ainda sem destino. */
  rubber?: { from: Pt; to: Pt } | null;
}) {
  const activeColor = h.active ? c.status[h.active.status] : c.stroke;
  return (
    <>
      {edges.map((e) => {
        const active = h.active?.via != null && e.indices.includes(h.active.via);
        const selected = h.selectedEdge?.from === e.from && h.selectedEdge.to === e.to;
        const color = active ? activeColor : selected ? c.selected : c.stroke;
        const box = e.labelBox;
        return (
          <g key={`${e.from}>${e.to}`} data-edge={`${e.from}>${e.to}`}>
            <path d={e.path} stroke={color} strokeWidth={active || selected ? 3.2 : 1.7} fill="none" />
            <polygon points={e.arrow.map((p) => `${p.x},${p.y}`).join(' ')} fill={color} />
            <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={4} fill={c.background} opacity={0.88} />
            {e.labels.map((label, i) => {
              const used = active && e.indices[i] === h.active!.via;
              return (
                <g key={e.indices[i]}>
                  {used && <rect x={box.x} y={box.y + 2 + i * LABEL_LINE} width={box.w} height={LABEL_LINE} rx={4} fill={activeColor} />}
                  <text
                    x={box.x + box.w / 2}
                    y={box.y + 2 + i * LABEL_LINE + LABEL_LINE * 0.73}
                    fontSize={LABEL_FONT}
                    fontFamily={FONT}
                    fontWeight={used ? 700 : 500}
                    textAnchor="middle"
                    fill={used ? c.onStatus : selected ? c.selected : c.text}
                  >
                    {label}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}
      {rubber && <line x1={rubber.from.x} y1={rubber.from.y} x2={rubber.to.x} y2={rubber.to.y} stroke={c.selected} strokeWidth={2} strokeDasharray="6 4" />}
      {pda.states.map((s) => {
        const active = h.active?.state === s.id;
        const selected = h.selectedState === s.id;
        const stroke = active ? activeColor : selected ? c.selected : c.stroke;
        const inner = active ? c.onStatus : stroke;
        return (
          <g key={s.id} data-state={s.name}>
            {pda.initial === s.id && (
              <path d={`M ${s.x - STATE_R * 2} ${s.y} H ${s.x - STATE_R - 9} M ${s.x - STATE_R - 11} ${s.y - 6} L ${s.x - STATE_R - 1} ${s.y} L ${s.x - STATE_R - 11} ${s.y + 6} Z`} stroke={c.stroke} strokeWidth={1.7} fill={c.stroke} />
            )}
            <circle cx={s.x} cy={s.y} r={STATE_R} fill={active ? activeColor : h.others?.has(s.id) ? c.other : c.fill} stroke={stroke} strokeWidth={selected || active ? 3.2 : 1.7} />
            {pda.finals.includes(s.id) && <circle cx={s.x} cy={s.y} r={STATE_R - 5} fill="none" stroke={inner} strokeWidth={1.5} />}
            <text x={s.x} y={s.y + 5} fontSize={s.name.length > 6 ? 10.5 : s.name.length > 5 ? 13 : 16} fontFamily={FONT} fontWeight={700} textAnchor="middle" fill={active ? c.onStatus : c.text}>
              {s.name.length > 8 ? `${s.name.slice(0, 7)}…` : s.name}
            </text>
            {s.label && (
              <text x={s.x} y={s.y + STATE_R + 16} fontSize={12} fontFamily={FONT} textAnchor="middle" fill={c.muted}>
                {s.label}
              </text>
            )}
          </g>
        );
      })}
      {pda.notes.map((n, i) => (
        <text key={i} x={n.x} y={n.y} fontSize={13} fontFamily={FONT} fill={c.muted}>
          {n.text}
        </text>
      ))}
    </>
  );
}