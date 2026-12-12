import { useEffect, useMemo, useRef, useState } from 'react';
import type { Doc } from '../core/types';
import { explainNode } from '../core/explain';
import { parseJson, serializeJson } from '../core/json';
import { formatTransition, parseField } from '../core/labels';
import { rulesOf } from '../core/pda';
import { followSelection, simulate, type Simulation } from '../core/tree';
import { AUTOMATON_EXAMPLES, BLANK } from '../examples';
import {
  addState, addTransition, deleteState, deleteTransitions, historyOf, moveState, push, redo, renameState, replace, setInitial,
  setRules, toggleFinal, undo, updateTransition, type History,
} from '../logic/editor';
import { computeEdges } from '../logic/geometry';
import { Canvas, type Mode } from './Canvas';
import { FormalDialog, TestDialog } from './dialogs';
import { download, openFile, toSvg } from './files';
import type { Highlight } from './GraphDrawing';
import { Menu } from './Menu';
import { StatePanel, TransitionPanel } from './panels';
import { StackView, TapeView, TreeView } from './simulation';

const STORAGE_KEY = 'geiflepi';

/** Último desenho deste navegador, ou o primeiro exemplo. */
function restore(): { doc: Doc; input: string } {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '') as { doc: string; input: string };
    return { doc: parseJson(saved.doc), input: saved.input };
  } catch {
    const { doc, input } = AUTOMATON_EXAMPLES[0]!;
    return { doc, input };
  }
}

/** Simulação em andamento. Vale enquanto o que ela usou (`deps`) não mudar. */
interface Run {
  sim: Simulation;
  deps: unknown[];
  depth: number;
  selected: number;
}

type Selection = { kind: 'state'; id: number } | { kind: 'edge'; from: number; to: number; focus: number | null } | null;

const MODES: { mode: Mode; label: string; hint: string }[] = [
  { mode: 'select', label: 'Mover', hint: 'Arraste estados, clique para editar. Duplo clique no vazio cria um estado. A roda do mouse dá zoom.' },
  { mode: 'state', label: '+ Estado', hint: 'Clique no vazio para criar um estado.' },
  { mode: 'transition', label: '+ Transição', hint: 'Arraste de um estado a outro, ou clique na origem e depois no destino. Para um laço, clique duas vezes no mesmo estado.' },
  { mode: 'delete', label: 'Apagar', hint: 'Clique num estado ou numa seta para apagar.' },
];

export function App() {
  const [initial] = useState(restore);
  const [history, setHistory] = useState<History<Doc>>(() => historyOf(initial.doc));
  const [input, setInput] = useState(initial.input);
  const [run, setRun] = useState<Run | null>(null);
  const [mode, setMode] = useState<Mode>('select');
  const [selection, setSelection] = useState<Selection>(null);
  const [pendingFrom, setPendingFrom] = useState<number | null>(null);
  const [fitKey, setFitKey] = useState(0);
  const [hideDead, setHideDead] = useState(false);
  const [dialog, setDialog] = useState<'test' | 'formal' | null>(null);
  const [testText, setTestText] = useState('');
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  /** Lado do cartão de edição, oposto ao último clique para não cobrir o que se edita. */
  const [cardSide, setCardSide] = useState<'left' | 'right'>('right');
  const dragStart = useRef<Doc | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const doc = history.present;
  const { pda } = doc;
  const word = parseField(input);
  const rules = rulesOf(doc);
  const edges = useMemo(() => computeEdges(pda.states, pda.transitions, formatTransition), [pda.states, pda.transitions]);

  const edit = (f: (d: Doc) => Doc) => setHistory((h) => push(h, f(h.present)));
  const notify = (text: string, error = false) => setMessage({ text, error });

  useEffect(() => {
    // Com atraso, para não gravar a cada pixel de um arraste.
    const t = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ doc: serializeJson(doc), input }));
      } catch {
        // Armazenamento bloqueado ou cheio: só se perde a restauração automática.
      }
    }, 300);
    return () => clearTimeout(t);
  }, [doc, input]);

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 7_000);
    return () => clearTimeout(t);
  }, [message]);

  // ------------------------------------------------------------ simulação
  // Mover ou renomear estados preserva estas referências, então não interrompe a simulação.
  const depsFor = (w: string) => [pda.transitions, pda.finals, pda.initial, doc.convention, doc.accept, w];
  const deps = depsFor(word);
  const active = run && run.deps.every((d, i) => d === deps[i]) ? run : null;
  const node = active ? active.sim.nodes[active.selected]! : null;
  const finished = active !== null && active.depth === active.sim.maxDepth;

  const begin = (w = word): Run | null => {
    const sim = simulate(pda, w, rules);
    if (!sim) notify('Defina o estado inicial antes de simular: clique num estado e marque “Estado inicial”.', true);
    return sim && { sim, deps: depsFor(w), depth: 0, selected: 0 };
  };
  const advance = (r: Run): Run =>
    r.depth === r.sim.maxDepth ? r : { ...r, depth: r.depth + 1, selected: followSelection(r.sim, r.selected, r.depth + 1) };
  const toEnd = (r: Run | null): Run | null => {
    let out = r;
    while (out && out.depth < out.sim.maxDepth) out = advance(out);
    return out;
  };
  const step = () => setRun(active ? advance(active) : begin());
  const back = () => {
    if (!active || active.depth === 0) return setRun(null);
    const depth = active.depth - 1;
    setRun({ ...active, depth, selected: node!.depth > depth ? node!.parent! : active.selected });
  };

  const liveNow = useMemo(() => (active ? active.sim.nodes.filter((n) => n.depth === active.depth && n.status === 'live') : []), [active]);
  const others = useMemo(() => new Set(liveNow.map((n) => n.config.state)), [liveNow]);
  const explanation = active && node ? explainNode(pda, word, rules, active.sim, node) : null;

  // ------------------------------------------------------------ documento
  const openDoc = (d: Doc, nextInput: string | null = null) => {
    edit(() => d);
    setSelection(null);
    setPendingFrom(null);
    setMode('select');
    setRun(null);
    setDialog(null);
    if (nextInput !== null) setInput(nextInput);
    setFitKey((k) => k + 1);
  };
  const open = async (file: File | undefined) => {
    if (!file) return;
    try {
      openDoc(await openFile(file));
    } catch (e) {
      notify(`Não deu para abrir ${file.name}. ${(e as Error).message}`, true);
    }
  };
  // ------------------------------------------------------------ edição
  const changeMode = (m: Mode) => {
    setMode(m);
    setPendingFrom(null);
    setSelection(null);
  };
  const connect = (from: number, to: number) => {
    edit((d) => addTransition(d, from, to));
    setPendingFrom(null);
    setSelection({ kind: 'edge', from, to, focus: pda.transitions.length });
  };
  const clickState = (id: number) => {
    if (mode === 'delete') {
      edit((d) => deleteState(d, id));
      setSelection(null);
    } else if (mode === 'transition') {
      if (pendingFrom === null) setPendingFrom(id);
      else connect(pendingFrom, id);
    } else setSelection({ kind: 'state', id });
  };
  const createState = (x: number, y: number) => edit((d) => addState(d, Math.round(x), Math.round(y)).doc);
  const dragState = (id: number, p: { x: number; y: number }, done: boolean) => {
    if (!done) {
      dragStart.current ??= doc;
      return setHistory((h) => replace(h, moveState(h.present, id, p.x, p.y)));
    }
    // O arraste inteiro vira um único passo de desfazer.
    const before = dragStart.current;
    dragStart.current = null;
    if (before) setHistory((h) => push({ ...h, present: before }, h.present));
  };

  const selectedState = selection?.kind === 'state' ? pda.states.find((s) => s.id === selection.id) : undefined;
  const selectedEdge = selection?.kind === 'edge' ? selection : null;
  const edgeRows = selectedEdge
    ? pda.transitions.map((t, index) => ({ index, t })).filter(({ t }) => t.from === selectedEdge.from && t.to === selectedEdge.to)
    : [];
  const nameOf = (id: number) => pda.states.find((s) => s.id === id)?.name ?? '';

  const onKey = useRef<(e: KeyboardEvent) => void>(() => {});
  onKey.current = (e) => {
    if (dialog) return;
    if (e.key === 'Escape') {
      setSelection(null);
      setPendingFrom(null);
      setMode('select');
    }
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const key = e.key.toLowerCase();
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && key === 'z' && !e.shiftKey) {
      e.preventDefault();
      setHistory(undo);
    } else if (ctrl && (key === 'y' || key === 'z')) {
      e.preventDefault();
      setHistory(redo);
    } else if (key === 'delete' && selectedState) {
      edit((d) => deleteState(d, selectedState.id));
      setSelection(null);
    } else if (key === 'delete' && edgeRows.length) {
      edit((d) => deleteTransitions(d, edgeRows.map((r) => r.index)));
      setSelection(null);
    }
  };
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey.current(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const highlight: Highlight = {
    active: node ? { state: node.config.state, via: node.config.via, status: node.status } : undefined,
    others,
    selectedState: selectedState?.id ?? null,
    selectedEdge,
  };

  return (
    <div className="app">
      <header className="topbar">
        <h1>Geiflepi</h1>
        <input
          className="title"
          aria-label="Nome do autômato"
          value={doc.title}
          onChange={(e) => setHistory((h) => replace(h, { ...h.present, title: e.target.value }))}
        />
        <nav>
          <button onClick={() => openDoc(BLANK, '')}>Novo</button>
          <button onClick={() => fileInput.current!.click()}>Abrir</button>
          <Menu
            label="Salvar"
            items={[
              { title: 'Geiflepi (.json)', hint: 'Guarda tudo, para abrir aqui de novo', run: () => download(doc.title, 'json', serializeJson(doc), 'application/json') },
              { title: 'Imagem (.svg)', hint: 'Para usar em documentos', run: () => download(doc.title, 'svg', toSvg(doc), 'image/svg+xml') },
            ]}
          />
          <Menu label="Exemplos" items={AUTOMATON_EXAMPLES.map((e) => ({ title: e.doc.title, hint: e.doc.idea, run: () => openDoc(e.doc, e.input) }))} />
          <span className="divider" />
          <button onClick={() => setDialog('test')}>Testar cadeias</button>
          <button onClick={() => setDialog('formal')}>Definição formal</button>
        </nav>
        <input
          ref={fileInput}
          type="file"
          hidden
          accept=".json"
          onChange={(e) => {
            void open(e.target.files?.[0]);
            // Permite abrir o mesmo arquivo duas vezes seguidas.
            e.target.value = '';
          }}
        />
      </header>

      <div className="toolbar">
        <div className="segmented" role="group" aria-label="Ferramenta">
          {MODES.map((m) => (
            <button key={m.mode} aria-pressed={mode === m.mode} onClick={() => changeMode(m.mode)}>{m.label}</button>
          ))}
        </div>
        <button onClick={() => setHistory(undo)} disabled={history.past.length === 0} title="Ctrl+Z">Desfazer</button>
        <button onClick={() => setHistory(redo)} disabled={history.future.length === 0} title="Ctrl+Y">Refazer</button>
        <button onClick={() => setFitKey((k) => k + 1)}>Enquadrar</button>
        <span className="spacer" />
        <label className="rule">
          A pilha começa
          <select value={doc.convention} onChange={(e) => edit((d) => setRules(d, { convention: e.target.value as Doc['convention'] }))}>
            <option value="sipser">vazia (Sipser)</option>
            <option value="jflap">com Z (JFLAP)</option>
          </select>
        </label>
        {doc.convention === 'jflap' && (
          <label className="rule">
            Aceita por
            <select value={doc.accept} onChange={(e) => edit((d) => setRules(d, { accept: e.target.value as Doc['accept'] }))}>
              <option value="final">estado final</option>
              <option value="empty">pilha vazia</option>
            </select>
          </label>
        )}
      </div>

      <main>
        <div
          className={`canvas-area card-${cardSide}`}
          onPointerUpCapture={(e) => {
            if (!(e.target instanceof SVGElement)) return;
            const r = e.currentTarget.getBoundingClientRect();
            setCardSide(e.clientX > r.left + r.width / 2 ? 'left' : 'right');
          }}
        >
          <Canvas
            pda={pda}
            edges={edges}
            mode={mode}
            highlight={highlight}
            fitKey={fitKey}
            pendingFrom={pendingFrom}
            onClickEmpty={(p) => {
              setSelection(null);
              setPendingFrom(null);
              if (mode === 'state') createState(p.x, p.y);
            }}
            onDoubleClickEmpty={(p) => createState(p.x, p.y)}
            onClickState={clickState}
            onClickEdge={(e) => {
              if (mode === 'delete') edit((d) => deleteTransitions(d, e.indices));
              else setSelection({ kind: 'edge', from: e.from, to: e.to, focus: null });
            }}
            onDragState={dragState}
            onConnect={connect}
          />
          <p className="canvas-hint">
            {pendingFrom !== null ? `Origem: ${nameOf(pendingFrom)}. Clique no destino.` : MODES.find((m) => m.mode === mode)!.hint}
          </p>
          {pda.states.length === 0 && <p className="canvas-empty">Dê um duplo clique aqui para criar o primeiro estado.</p>}
          {selectedState && (
            <StatePanel
              doc={doc}
              state={selectedState}
              onRename={(name) => edit((d) => renameState(d, selectedState.id, name))}
              onInitial={(on) => edit((d) => setInitial(d, on ? selectedState.id : null))}
              onFinal={() => edit((d) => toggleFinal(d, selectedState.id))}
              onDelete={() => {
                edit((d) => deleteState(d, selectedState.id));
                setSelection(null);
              }}
              onClose={() => setSelection(null)}
            />
          )}
          {selectedEdge && edgeRows.length > 0 && (
            <TransitionPanel
              key={`${selectedEdge.from}>${selectedEdge.to}`}
              title={`${nameOf(selectedEdge.from)} → ${nameOf(selectedEdge.to)}`}
              rows={edgeRows}
              focusIndex={selectedEdge.focus}
              onChange={(i, t) => edit((d) => updateTransition(d, i, t))}
              onDelete={(i) => edit((d) => deleteTransitions(d, [i]))}
              onAdd={() => connect(selectedEdge.from, selectedEdge.to)}
              onClose={() => setSelection(null)}
            />
          )}
        </div>

        <StackView node={node} pda={pda} />

        <section className="tree-panel" aria-label="Árvore de computação">
          <header>
            <h2>Árvore de computação</h2>
            <label className="check">
              <input type="checkbox" checked={hideDead} onChange={(e) => setHideDead(e.target.checked)} />
              Só ramos vivos
            </label>
          </header>
          {active?.sim.pathOnly && <p className="notice">A árvore completa tem nós demais. Aqui aparece só o ramo que aceita.</p>}
          {active?.sim.truncated && !active.sim.pathOnly && <p className="notice">A árvore é grande demais ou infinita. Aqui aparecem só os primeiros passos.</p>}
          {active ? (
            <TreeView
              sim={active.sim}
              pda={pda}
              input={word}
              depth={active.depth}
              selected={active.selected}
              hideDead={hideDead}
              onSelect={(selected) => setRun({ ...active, selected })}
            />
          ) : (
            <p className="tree-empty">
              Quando há mais de uma transição possível, o autômato se divide em cópias, e cada cópia tem a sua pilha. Clique em Passo para ver a árvore crescer.
            </p>
          )}
        </section>
      </main>

      <footer className="simbar">
        <div className="controls">
          <label className="input">
            Entrada
            <input
              className="mono"
              value={input}
              placeholder="ε (vazia)"
              spellCheck={false}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && step()}
            />
          </label>
          <TapeView input={word} pos={node?.config.pos ?? 0} justRead={node?.config.via == null ? 0 : pda.transitions[node.config.via]!.read.length} />
          <span className="spacer" />
          <button onClick={() => setRun(null)} disabled={!active}>Reiniciar</button>
          <button onClick={back} disabled={!active}>◀ Voltar</button>
          <button className="primary" onClick={step} disabled={finished}>Passo ▶</button>
          <button onClick={() => setRun(toEnd(active ?? begin()))} disabled={finished}>Executar</button>
        </div>
        <div className="narration" aria-live="polite">
          {active ? (
            <>
              <span className={`badge ${finished ? (active.sim.accepted ? 'accepted' : 'rejected') : ''}`}>
                {finished
                  ? active.sim.accepted ? 'Aceita' : 'Rejeita'
                  : `Passo ${active.depth} · ${liveNow.length} ${liveNow.length === 1 ? 'cópia viva' : 'cópias vivas'}`}
              </span>
              <p>
                {explanation!.move} <span className={`status ${node!.status}`}>{explanation!.status}</span>
                {finished && !active.sim.accepted && (
                  <strong> {active.sim.truncated ? 'Não achamos nenhum ramo que aceite dentro do limite de busca.' : 'Todos os ramos pararam sem aceitar.'}</strong>
                )}
                {finished && active.sim.accepted && active.sim.acceptedId === null && <strong> Algum ramo aceita, mas fica além do que cabe nesta árvore.</strong>}
              </p>
            </>
          ) : (
            <p className="idea">{doc.idea ?? 'Digite uma entrada e clique em Passo, ou em Executar para ir direto ao resultado.'}</p>
          )}
        </div>
      </footer>

      {message && (
        <div className={`toast ${message.error ? 'error' : ''}`} role="status">
          {message.text}
          <button className="icon" onClick={() => setMessage(null)} aria-label="Fechar aviso">×</button>
        </div>
      )}
      {dialog === 'formal' && <FormalDialog doc={doc} onClose={() => setDialog(null)} />}
      {dialog === 'test' && (
        <TestDialog
          doc={doc}
          text={testText}
          setText={setTestText}
          onClose={() => setDialog(null)}
          onSimulate={(w) => {
            setInput(w);
            setRun(begin(w));
            setDialog(null);
          }}
        />
      )}
    </div>
  );
}