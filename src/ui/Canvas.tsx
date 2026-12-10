/** Área de desenho: mouse, zoom e enquadramento. */
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import type { PDA } from '../core/types';
import { fitView, hitEdge, hitState, toWorld, zoomAt, type EdgeGeom, type Pt, type View } from '../logic/geometry';
import { GraphDrawing, SCREEN_COLORS, type Highlight } from './GraphDrawing';

export type Mode = 'select' | 'state' | 'transition' | 'delete';

type Gesture =
  | { kind: 'press'; start: Pt; state: number | null; edge: number | null }
  | { kind: 'drag'; id: number; offset: Pt }
  | { kind: 'pan'; start: Pt; view: View }
  /** `left`: o mouse já saiu do estado de origem (voltar a ele cria um laço). */
  | { kind: 'connect'; from: number; left: boolean };

const SLOP = 4;

export interface CanvasProps {
  pda: PDA;
  edges: EdgeGeom[];
  mode: Mode;
  highlight: Highlight;
  /** Mude o valor para reenquadrar. */
  fitKey: number;
  /** Origem já escolhida de uma transição feita em dois cliques. */
  pendingFrom: number | null;
  onClickEmpty: (p: Pt) => void;
  onDoubleClickEmpty: (p: Pt) => void;
  onClickState: (id: number) => void;
  onClickEdge: (e: EdgeGeom) => void;
  onDragState: (id: number, p: Pt, done: boolean) => void;
  onConnect: (from: number, to: number) => void;
}

export function Canvas(props: CanvasProps) {
  const { pda, edges, mode, highlight, fitKey, pendingFrom } = props;
  const svg = useRef<SVGSVGElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [view, setView] = useState<View>({ scale: 1, tx: 0, ty: 0 });
  const [cursor, setCursor] = useState<Pt | null>(null);
  const [dragging, setDragging] = useState<Gesture['kind'] | null>(null);

  useLayoutEffect(() => {
    const r = svg.current!.getBoundingClientRect();
    setView(fitView(pda.states, edges, r.width, r.height));
    // Só quando pedido: reenquadrar a cada edição tiraria o desenho do lugar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  const local = (e: { clientX: number; clientY: number }): Pt => {
    const r = svg.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  // O React registra `wheel` como passivo, e aí não dá para impedir a rolagem da página.
  useEffect(() => {
    const el = svg.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const at = { x: e.clientX - r.left, y: e.clientY - r.top };
      setView((v) => zoomAt(v, at, Math.exp(-e.deltaY * 0.0015)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    svg.current!.setPointerCapture(e.pointerId);
    const start = local(e);
    const at = toWorld(view, start);
    const state = hitState(pda.states, at);
    if (mode === 'transition' && state !== null && pendingFrom === null) gesture.current = { kind: 'connect', from: state, left: false };
    else gesture.current = { kind: 'press', start, state, edge: state === null ? hitEdge(edges, at) : null };
  };

  const onPointerMove = (e: PointerEvent) => {
    const p = local(e);
    const at = toWorld(view, p);
    const g = gesture.current;
    if (mode === 'transition') setCursor(at);
    if (!g) return;
    if (g.kind === 'press') {
      if (Math.hypot(p.x - g.start.x, p.y - g.start.y) < SLOP) return;
      const s = mode === 'delete' ? undefined : pda.states.find((x) => x.id === g.state);
      const from = toWorld(view, g.start);
      gesture.current = s ? { kind: 'drag', id: s.id, offset: { x: s.x - from.x, y: s.y - from.y } } : { kind: 'pan', start: g.start, view };
      setDragging(gesture.current.kind);
    }
    const now = gesture.current!;
    if (now.kind === 'drag') props.onDragState(now.id, { x: Math.round(at.x + now.offset.x), y: Math.round(at.y + now.offset.y) }, false);
    if (now.kind === 'pan') setView({ ...now.view, tx: now.view.tx + p.x - now.start.x, ty: now.view.ty + p.y - now.start.y });
    if (now.kind === 'connect' && !now.left && hitState(pda.states, at) !== now.from) {
      now.left = true;
      setDragging('connect');
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    const g = gesture.current;
    gesture.current = null;
    setDragging(null);
    if (!g) return;
    const at = toWorld(view, local(e));
    if (g.kind === 'drag') {
      const s = pda.states.find((x) => x.id === g.id);
      if (s) props.onDragState(s.id, { x: s.x, y: s.y }, true);
    } else if (g.kind === 'connect') {
      const to = hitState(pda.states, at, 12);
      // Sem sair do estado, foi um clique: escolhe a origem e espera o destino.
      if (!g.left) props.onClickState(g.from);
      else if (to !== null) props.onConnect(g.from, to);
    } else if (g.kind === 'press') {
      if (g.state !== null) props.onClickState(g.state);
      else if (g.edge !== null) props.onClickEdge(edges[g.edge]!);
      else props.onClickEmpty(at);
    }
  };

  const g = gesture.current;
  const rubberFrom = pda.states.find((s) => s.id === (g?.kind === 'connect' && dragging === 'connect' ? g.from : pendingFrom));
  return (
    <svg
      ref={svg}
      className={`canvas mode-${mode} ${dragging ? `is-${dragging}` : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={(e) => {
        const at = toWorld(view, local(e));
        if (mode === 'select' && hitState(pda.states, at) === null && hitEdge(edges, at) === null) props.onDoubleClickEmpty(at);
      }}
      role="img"
      aria-label="Desenho do autômato"
    >
      <g transform={`translate(${view.tx} ${view.ty}) scale(${view.scale})`}>
        <GraphDrawing
          pda={pda}
          edges={edges}
          colors={SCREEN_COLORS}
          highlight={pendingFrom === null ? highlight : { ...highlight, selectedState: pendingFrom }}
          rubber={mode === 'transition' && rubberFrom && cursor ? { from: rubberFrom, to: cursor } : null}
        />
      </g>
    </svg>
  );
}