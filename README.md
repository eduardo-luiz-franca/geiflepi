# Geiflepi

Editor gráfico e simulador de autômatos de pilha (AP), feito para a disciplina
Linguagens Formais e Computabilidade (UFPB).

## Como abrir

Dê dois cliques em `dist/index.html`. É um arquivo só, que roda no navegador, sem
instalar nada e sem internet.

## O que dá para fazer

- **Desenhar** o autômato com o mouse: criar, mover, renomear e apagar estados e
  transições, com desfazer e refazer.
- **Simular passo a passo.** A cada passo, todas as cópias do autômato andam juntas.
  A árvore de computação mostra de onde cada uma veio. Clicar num nó mostra a pilha
  daquela cópia, a transição usada no desenho e uma frase com o que aconteceu,
  inclusive por que um ramo morreu.
- **Testar várias cadeias** de uma vez, digitadas ou geradas automaticamente.
- **Ver a definição formal** (Q, Σ, Γ, δ, q₀, F) do que está desenhado.
- **Salvar e abrir** em JSON, o formato próprio do Geiflepi, e exportar em SVG para
  usar em documentos.

## Convenções

| Escrita | Significado |
| --- | --- |
| `a, b → c` | lê `a`, desempilha `b` e empilha `c` |
| `ε` (ou `λ`, ou campo vazio) | nada |
| `ε, ε → S$` | empilha dois símbolos, e o primeiro (`S`) fica no topo |

Por padrão vale a definição do Sipser: a pilha começa vazia, e a cadeia é aceita se
alguma cópia lê tudo e para num estado de aceitação. No modo JFLAP a pilha começa com
`Z`, e também dá para aceitar por pilha vazia.

## Como funciona

| Arquivo | Conteúdo |
| --- | --- |
| `src/core/pda.ts` | configurações (estado, posição, pilha), sucessores e busca em largura |
| `src/core/tree.ts` | árvore de computação, com ramos vivos, mortos e repetidos |
| `src/core/decide.ts` | decide a aceitação mesmo quando há ramos infinitos |
| `src/core/explain.ts` | frases que explicam cada passo |
| `src/core/formal.ts` | definição formal a partir do desenho |
| `src/core/json.ts` | formato de arquivo |
| `src/logic/` | operações do editor, histórico e geometria do desenho |
| `src/ui/` | telas, em React |

### Decisões

- **O não determinismo é explorado em largura.** Cada configuração gera uma cópia por
  transição aplicável. O autômato aceita no primeiro passo em que alguma cópia aceita.
- **Configuração repetida não é expandida de novo.** Estado, posição e pilha iguais
  levam ao mesmo futuro. Isso corta os ciclos de ε.
- **Ramos infinitos não impedem a resposta.** Uma transição em laço, como `ε, ε → A`,
  faz a pilha crescer para sempre, e a busca sozinha nunca poderia dizer "rejeita". Os
  pares (estado, posição) são finitos, então `decide.ts` calcula quais são
  alcançáveis: para cada ponto em que um símbolo é empilhado, descobre onde ele pode
  ser desempilhado.

### Limitações

- Cada símbolo é um único caractere.
- A árvore mostra até 500 nós. Acima disso aparece só o ramo que aceita ou, se a cadeia
  é rejeitada, os primeiros passos. A resposta continua exata.

## Desenvolvimento

Requer Node 22 ou superior.

```bash
npm install
npm run dev      # abre em modo de desenvolvimento
npm test         # testes
npm run build    # gera dist/index.html
```

Os testes comparam métodos independentes em todas as cadeias até um certo tamanho: os
exemplos contra a linguagem escrita à mão, e a busca contra a decisão exata (também em
autômatos sorteados).
