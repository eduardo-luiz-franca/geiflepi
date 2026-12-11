/** Baixar, abrir e exportar. */
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Doc } from '../core/types';
import { parseJson } from '../core/json';
import { formatTransition } from '../core/labels';
import { bounds, computeEdges } from '../logic/geometry';
import { GraphDrawing, PAPER_COLORS } from './GraphDrawing';

/** Nome de arquivo sem caracteres que o Windows recusa. */
const fileName = (title: string, ext: string) => `${title.replace(/[\\/:*?"<>|]/g, '').trim() || 'automato'}.${ext}`;

export function download(title: string, ext: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName(title, ext);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export async function openFile(file: File): Promise<Doc> {
  const text = (await file.text()).replace(/^﻿/, '');
  return parseJson(text);
}

/** SVG do autômato em fundo branco, sem os destaques da tela. */
export function toSvg(doc: Doc): string {
  const edges = computeEdges(doc.pda.states, doc.pda.transitions, formatTransition);
  const b = bounds(doc.pda.states, edges);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `${b.x} ${b.y} ${b.w} ${b.h}`);
  svg.setAttribute('width', String(Math.round(b.w)));
  svg.setAttribute('height', String(Math.round(b.h)));
  const root = createRoot(svg);
  flushSync(() =>
    root.render(
      <>
        <title>{doc.title}</title>
        <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={PAPER_COLORS.background} />
        <GraphDrawing pda={doc.pda} edges={edges} colors={PAPER_COLORS} />
      </>,
    ),
  );
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(svg)}\n`;
  root.unmount();
  return xml;
}