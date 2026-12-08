/** O vazio (ε) é representado por `''` em toda a base. */

export interface State {
  id: number;
  name: string;
  x: number;
  y: number;
  /** Rótulo livre abaixo do estado, guardado no JSON como "rotulo". */
  label?: string;
}

export interface Note {
  x: number;
  y: number;
  text: string;
}

/** `read, pop → push`. O primeiro símbolo de `pop` e de `push` é o topo da pilha. */
export interface PdaTransition {
  from: number;
  to: number;
  read: string;
  pop: string;
  push: string;
}

export interface PDA {
  states: State[];
  transitions: PdaTransition[];
  initial: number | null;
  finals: number[];
  notes: Note[];
}

/** `sipser`: a pilha começa vazia. `jflap`: começa com `Z`. */
export type Convention = 'sipser' | 'jflap';

/** Aceitação por estado final ou por pilha vazia (esta só no modo `jflap`). */
export type AcceptMode = 'final' | 'empty';

export interface Doc {
  title: string;
  convention: Convention;
  accept: AcceptMode;
  pda: PDA;
  /** Ideia do autômato em uma frase. Some quando ele é alterado. */
  idea?: string;
}