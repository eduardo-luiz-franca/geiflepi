import { describe, expect, it } from 'vitest';
import { AUTOMATON_EXAMPLES } from '../src/examples';
import { parseJson, serializeJson } from '../src/core/json';
import type { Doc } from '../src/core/types';
import { docOf } from './helpers';

const decorated: Doc = {
  ...docOf(2, [[0, 1, 'a', 'Z', 'ZZ']], [1], { convention: 'jflap', accept: 'empty' }),
};
decorated.pda.states[0]!.label = 'começo & <fim>';
decorated.pda.notes.push({ x: 10, y: 20, text: 'uma nota' });

describe('JSON', () => {
  it.each([...AUTOMATON_EXAMPLES.map((e) => e.doc), decorated])('ida e volta sem perda: $title', (d) => {
    expect(parseJson(serializeJson(d))).toEqual(d);
  });

  it.each([
    ['{', /JSON válido/],
    ['{"q0": {}}', /salvo pelo Geiflepi/],
    ['{"tipo":"automato-de-pilha","estados":3}', /"estados" precisa ser uma lista/],
    ['{"tipo":"automato-de-pilha","estados":[{"nome":"q"},{"nome":"q"}]}', /mesmo nome/],
    ['{"tipo":"automato-de-pilha","estados":[{"nome":"q"}],"inicial":"p"}', /estado "p" é citado/],
  ])('recusa %s com explicação', (text, message) => {
    expect(() => parseJson(text)).toThrow(message);
  });
});
