/** Formato próprio em JSON. Guarda tudo, inclusive a convenção da pilha. */
import type { AcceptMode, Convention, Doc, PdaTransition, State } from './types';
import { parseField, show } from './labels';

export class FileError extends Error {}

export function serializeJson(doc: Doc): string {
  const { pda } = doc;
  const name = (id: number) => pda.states.find((s) => s.id === id)!.name;
  return (
    JSON.stringify(
      {
        tipo: 'automato-de-pilha',
        titulo: doc.title,
        ...(doc.idea ? { descricao: doc.idea } : {}),
        pilha: doc.convention === 'sipser' ? 'vazia' : 'Z',
        aceitacao: doc.accept === 'final' ? 'estado-final' : 'pilha-vazia',
        estados: pda.states.map((s) => ({ nome: s.name, x: s.x, y: s.y, ...(s.label ? { rotulo: s.label } : {}) })),
        inicial: pda.initial === null ? null : name(pda.initial),
        finais: pda.finals.map(name),
        transicoes: pda.transitions.map((t) => ({
          de: name(t.from),
          le: show(t.read),
          desempilha: show(t.pop),
          empilha: show(t.push),
          para: name(t.to),
        })),
        ...(pda.notes.length ? { notas: pda.notes.map((n) => ({ texto: n.text, x: n.x, y: n.y })) } : {}),
      },
      null,
      2,
    ) + '\n'
  );
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function objects(v: unknown, field: string): Obj[] {
  if (!Array.isArray(v) || !v.every(isObj)) throw new FileError(`O campo "${field}" precisa ser uma lista de objetos.`);
  return v;
}

const str = (o: Obj, k: string): string => {
  const v = o[k] ?? '';
  if (typeof v !== 'string') throw new FileError(`O campo "${k}" precisa ser um texto.`);
  return v;
};

const num = (o: Obj, k: string): number => (typeof o[k] === 'number' && Number.isFinite(o[k]) ? o[k] : 0);

export function parseJson(text: string): Doc {
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch {
    throw new FileError('O arquivo não é um JSON válido.');
  }
  if (!isObj(root) || root['tipo'] !== 'automato-de-pilha') throw new FileError('O arquivo não é um autômato de pilha salvo pelo Geiflepi.');

  const states = objects(root['estados'], 'estados').map((s, id): State => {
    const label = str(s, 'rotulo');
    return { id, name: str(s, 'nome'), x: num(s, 'x'), y: num(s, 'y'), ...(label ? { label } : {}) };
  });
  const ids = new Map(states.map((s) => [s.name, s.id]));
  if (ids.size !== states.length) throw new FileError('Há dois estados com o mesmo nome.');
  const idOf = (name: unknown): number => {
    const id = typeof name === 'string' ? ids.get(name) : undefined;
    if (id === undefined) throw new FileError(`O estado "${String(name)}" é citado, mas não está em "estados".`);
    return id;
  };
  const finals = root['finais'] ?? [];
  if (!Array.isArray(finals)) throw new FileError('O campo "finais" precisa ser uma lista de nomes.');
  const convention: Convention = root['pilha'] === 'Z' ? 'jflap' : 'sipser';
  const accept: AcceptMode = root['aceitacao'] === 'pilha-vazia' ? 'empty' : 'final';
  const idea = str(root, 'descricao');
  return {
    title: str(root, 'titulo') || 'Sem título',
    convention,
    accept,
    pda: {
      states,
      initial: root['inicial'] === null || root['inicial'] === undefined ? null : idOf(root['inicial']),
      finals: finals.map(idOf),
      transitions: objects(root['transicoes'] ?? [], 'transicoes').map(
        (t): PdaTransition => ({
          from: idOf(t['de']),
          to: idOf(t['para']),
          read: parseField(str(t, 'le')),
          pop: parseField(str(t, 'desempilha')),
          push: parseField(str(t, 'empilha')),
        }),
      ),
      notes: objects(root['notas'] ?? [], 'notas').map((n) => ({ text: str(n, 'texto'), x: num(n, 'x'), y: num(n, 'y') })),
    },
    ...(idea ? { idea } : {}),
  };
}