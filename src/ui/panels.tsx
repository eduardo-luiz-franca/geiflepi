/** Cartões de edição que aparecem sobre o desenho. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Doc, PdaTransition, State } from '../core/types';
import { formatTransition, parseField } from '../core/labels';
import { nameProblem } from '../logic/editor';

function Card({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <section className="card" aria-label={title}>
      <header>
        <h2>{title}</h2>
        <button className="icon" onClick={onClose} aria-label="Fechar">×</button>
      </header>
      {children}
    </section>
  );
}

export function StatePanel({ doc, state, onRename, onInitial, onFinal, onDelete, onClose }: {
  doc: Doc;
  state: State;
  onRename: (name: string) => void;
  onInitial: (on: boolean) => void;
  onFinal: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(state.name);
  useEffect(() => setName(state.name), [state.id, state.name]);
  const problem = nameProblem(doc, state.id, name);
  const commit = () => {
    if (problem) setName(state.name);
    else if (name.trim() !== state.name) onRename(name.trim());
  };
  return (
    <Card title={`Estado ${state.name}`} onClose={onClose}>
      <label className="field">
        Nome
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !problem) {
              commit();
              onClose();
            }
          }}
        />
      </label>
      {problem && <p className="problem">{problem}</p>}
      <label className="check">
        <input type="checkbox" checked={doc.pda.initial === state.id} onChange={(e) => onInitial(e.target.checked)} />
        Estado inicial
      </label>
      <label className="check">
        <input type="checkbox" checked={doc.pda.finals.includes(state.id)} onChange={onFinal} />
        Estado de aceitação
      </label>
      <button className="danger" onClick={onDelete}>Apagar estado</button>
    </Card>
  );
}

const FIELDS = [
  { key: 'read', label: 'lê' },
  { key: 'pop', label: 'desempilha' },
  { key: 'push', label: 'empilha' },
] as const;

function TransitionRow({ t, autoFocus, onChange, onDelete, onDone }: {
  t: PdaTransition;
  autoFocus: boolean;
  onChange: (t: PdaTransition) => void;
  onDelete: () => void;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState(t);
  const first = useRef<HTMLInputElement>(null);
  // Desfazer e refazer mudam a transição por fora.
  useEffect(() => setDraft(t), [t]);
  useEffect(() => {
    if (autoFocus) first.current?.focus();
  }, [autoFocus]);
  const clean = { ...draft, read: parseField(draft.read), pop: parseField(draft.pop), push: parseField(draft.push) };
  const commit = () => {
    if (FIELDS.some(({ key }) => clean[key] !== t[key])) onChange(clean);
    else setDraft(t);
  };
  return (
    <div className="transition-row">
      <div className="triple">
        {FIELDS.map(({ key, label }, i) => (
          <label key={key} className="field">
            {label}
            <input
              ref={i === 0 ? first : undefined}
              className="mono"
              value={draft[key]}
              placeholder="ε"
              spellCheck={false}
              onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                commit();
                onDone();
              }}
            />
          </label>
        ))}
      </div>
      <div className="preview">
        <code>{formatTransition(clean)}</code>
        <button className="link danger-text" onClick={onDelete}>apagar</button>
      </div>
    </div>
  );
}

export function TransitionPanel({ title, rows, focusIndex, onChange, onDelete, onAdd, onClose }: {
  title: string;
  rows: { index: number; t: PdaTransition }[];
  /** Transição recém-criada, que recebe o cursor. */
  focusIndex: number | null;
  onChange: (index: number, t: PdaTransition) => void;
  onDelete: (index: number) => void;
  onAdd: () => void;
  onClose: () => void;
}) {
  return (
    <Card title={title} onClose={onClose}>
      <div className="transition-rows">
        {rows.map(({ index, t }) => (
          <TransitionRow key={index} t={t} autoFocus={index === focusIndex} onChange={(x) => onChange(index, x)} onDelete={() => onDelete(index)} onDone={onClose} />
        ))}
      </div>
      <p className="hint">Campo vazio vale ε. Em “empilha”, o primeiro símbolo fica no topo.</p>
      <button onClick={onAdd}>+ Outra transição entre estes estados</button>
    </Card>
  );
}