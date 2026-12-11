import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Doc } from '../core/types';
import { accepts } from '../core/decide';
import { formalDefinition, inputAlphabet } from '../core/formal';
import { parseField, show } from '../core/labels';
import { JFLAP_BOTTOM, rulesOf, strings } from '../core/pda';

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={(e) => (e.preventDefault(), onClose())} onMouseDown={(e) => e.target === ref.current && onClose()} aria-label={title}>
      <div className="dialog-body">
        <header>
          <h2>{title}</h2>
          <button className="icon" onClick={onClose} aria-label="Fechar">×</button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

const MAX_LINES = 500;

export function TestDialog({ doc, text, setText, onSimulate, onClose }: {
  doc: Doc;
  text: string;
  setText: (s: string) => void;
  onSimulate: (w: string) => void;
  onClose: () => void;
}) {
  const [size, setSize] = useState(4);
  const sigma = useMemo(() => inputAlphabet(doc.pda), [doc]);
  const lines = useMemo(() => text.split('\n').map((l) => l.trim()).filter((l) => l !== '').map(parseField), [text]);
  const rows = useMemo(
    () => lines.slice(0, MAX_LINES).map((w) => ({ w, pda: accepts(doc.pda, w, rulesOf(doc)) })),
    [lines, doc],
  );
  const generateAll = () => {
    const out: string[] = [];
    for (const w of strings(sigma, size)) {
      if (out.length === MAX_LINES) break;
      out.push(show(w));
    }
    setText(out.join('\n'));
  };
  const mark = (ok: boolean) => <span className={ok ? 'yes' : 'no'}>{ok ? '✓ aceita' : '✗ rejeita'}</span>;
  return (
    <Dialog title="Testar cadeias" onClose={onClose}>
      <div className="test-columns">
        <div>
          <label className="field">
            Uma cadeia por linha (ε para a vazia)
            <textarea className="mono" rows={12} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
          </label>
          <div className="generate">
            <button onClick={generateAll} disabled={sigma.length === 0}>Gerar todas</button>
            <label>
              até o tamanho
              <input type="number" min={0} max={12} value={size} onChange={(e) => setSize(Math.max(0, Math.min(12, Number(e.target.value))))} />
            </label>
          </div>
          <p className="hint">{sigma.length ? `Alfabeto: ${sigma.join(' ')}. No máximo ${MAX_LINES} cadeias.` : 'O autômato ainda não lê nenhum símbolo.'}</p>
        </div>
        <div>
          {rows.length > 0 && (
            <p className="summary">
              O autômato aceita {rows.filter((r) => r.pda).length} de {rows.length}.
              {lines.length > MAX_LINES && ` Só as primeiras ${MAX_LINES} foram testadas.`}
            </p>
          )}
          <div className="results">
            <table>
              <thead><tr><th>Cadeia</th><th>Autômato</th><th /></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td className="mono">{show(r.w)}</td>
                    <td>{mark(r.pda)}</td>
                    <td><button className="link" onClick={() => onSimulate(r.w)}>ver passos</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && <p className="hint">Digite cadeias ao lado ou gere todas até um tamanho.</p>}
          </div>
        </div>
      </div>
    </Dialog>
  );
}

export function FormalDialog({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  const f = formalDefinition(doc.pda, doc.convention);
  const jflap = doc.convention === 'jflap';
  const several = f.delta.some((r) => r.results.length > 1);
  const set = (xs: string[]) => (xs.length ? `{ ${xs.join(', ')} }` : '∅');
  const rows: [string, string, string][] = [
    ['Q', 'estados', set(f.states)],
    ['Σ', 'alfabeto de entrada', set(f.inputAlphabet)],
    ['Γ', 'alfabeto da pilha', set(f.stackAlphabet)],
    ['q₀', 'estado inicial', f.initial ?? 'não definido'],
    ...(jflap ? ([['Z', 'símbolo inicial da pilha', JFLAP_BOTTOM]] as [string, string, string][]) : []),
    ['F', 'estados de aceitação', set(f.finals)],
  ];
  return (
    <Dialog title={`Definição formal: M = (Q, Σ, Γ, δ, q₀, ${jflap ? 'Z, ' : ''}F)`} onClose={onClose}>
      <div className="formal-columns">
        <dl className="formal">
          {rows.map(([symbol, meaning, value]) => (
            <div key={symbol}>
              <dt><b>{symbol}</b> {meaning}</dt>
              <dd className="mono">{value}</dd>
            </div>
          ))}
        </dl>
        <div>
          <p className="summary"><b>δ : Q × Σ<sub>ε</sub> × Γ<sub>ε</sub> → 𝒫(Q × Γ<sub>ε</sub>)</b> é a função de transição. O que não aparece vale ∅.{several && ' As linhas em destaque têm mais de um resultado: ali o autômato se divide.'}</p>
          <div className="results">
            <table>
              <tbody>
                {f.delta.map((r, i) => (
                  <tr key={i} className={r.results.length > 1 ? 'several' : ''}>
                    <td className="mono">δ({r.state}, {r.read}, {r.pop})</td>
                    <td className="mono">= {set(r.results)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {f.delta.length === 0 && <p className="hint">Nenhuma transição desenhada.</p>}
          </div>
        </div>
      </div>
    </Dialog>
  );
}