# auditor-ui_ux-rag

Um agente que audita telas de uma interface, a partir de livros de design de interfaces.

## O que ele faz

1. Lê o design system do projeto e o código da tela.
2. Busca nos livros as regras que se aplicam (hierarquia, formulários, tabelas, gráficos, cor, alvo de toque, estados vazios e de erro).
3. Devolve um parecer de até 10 apontamentos, do mais grave ao menos grave, cada um com gravidade, local, problema, fonte e sugestão.

O agente só lê: nunca edita arquivos. As regras do seu design system são prioridade; quando um livro diverge, ele aponta a divergência.

## Como funciona o RAG

| Etapa | O que acontece |
| --- | --- |
| Leitura | O texto de cada página do PDF e os capítulos (pelo sumário interno). Capa, direitos autorais, sumário e índice são pulados. |
| Trechos | Pedaços de ~600 palavras, sem cortar frase, com ~90 palavras de sobreposição. |
| Embeddings | Modelo local `multilingual-e5-small` (384 números por trecho; português e inglês). |
| Armazenamento | PostgreSQL com pgvector (um branch do Neon, por exemplo). |
| Busca | Híbrida: por sentido (vetores) e por palavras (busca textual), unidas por RRF. |

## Direitos autorais (importante)

Este repositório **não contém livros**, nem texto extraído, trechos ou vetores deles. Você usa os seus próprios PDFs, e eles ficam só no seu computador e no seu banco. A pasta de livros e `*.pdf` estão no `.gitignore`. Não publique o conteúdo dos livros.

## Como usar

Requisitos: Node 20.6 ou mais novo e um PostgreSQL com a extensão pgvector.

1. `cd rag && npm install`
2. Copie `.env.example` para `.env` e preencha:
   - `CONHECIMENTO_DATABASE_URL`: a string do banco dos livros
   - `PASTA_LIVROS`: a pasta com os seus PDFs
3. Liste as suas obras em `rag/obras.json` (só metadados).
4. `npm run criar-tabelas`
5. `npm run ingerir`
6. Teste a busca: `npm run buscar -- "small touch targets on mobile"`
7. Copie `.claude/agents/auditor-ui.md` para o seu projeto e ajuste o caminho do seu design system.
8. No Claude Code, peça: "audite a tela X com o auditor-ui".

Dica: escreva as perguntas de busca no idioma do livro (a maioria dos livros de design é em inglês).

## Limites

- A qualidade do parecer depende dos livros que você ingerir.
- Sem fonte para um apontamento, o agente escreve "Opinião sem fonte".
- Feito para uso pessoal e de estudo, não é um produto.

## Licença

MIT (código). Os livros pertencem aos seus autores e editoras.
