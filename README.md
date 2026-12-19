# auditor-ui-ux-rag

Um agente de [Claude Code](https://claude.com/claude-code) que audita telas de uma interface contra as regras do **seu** design system e contra os **livros de UI/UX que você tem**. Cada apontamento cita obra, capítulo e página.

Nasceu num projeto pessoal como um exercício para aprender RAG na prática, e foi deixado configurável para servir a qualquer projeto.

## O que ele faz

1. Lê a configuração do seu projeto, o seu design system e o código da tela.
2. Busca nos seus livros as regras que se aplicam: hierarquia, formulários, tabelas, gráficos, cor, alvo de toque, estados vazios e de erro.
3. Devolve um parecer, do apontamento mais grave ao menos grave, cada um com gravidade, local, problema, fonte e sugestão. No fim vêm as divergências (o livro diz uma coisa, o seu projeto outra) e o que já está bom.

O agente só lê: nunca edita arquivos. As regras do seu projeto vencem; quando um livro diverge, ele aponta a divergência e não decide por você.

## Como funciona o RAG

| Etapa | O que acontece | Arquivo |
| --- | --- | --- |
| Leitura | O texto de cada página do PDF e os capítulos, pelo sumário interno. Capa, direitos autorais, sumário e índice são pulados. | `src/pdf.js` |
| Trechos | Pedaços de ~600 palavras, sem cortar frase, com ~90 palavras de sobreposição. | `src/trechos.js` |
| Embeddings | Um modelo local transforma cada trecho em números que representam o sentido. Padrão: `multilingual-e5-small` (português e inglês). | `src/embeddings.js` |
| Armazenamento | PostgreSQL com pgvector. | `sql/01_tabelas.sql` |
| Busca | Híbrida: por sentido (vetores) e por palavras (busca textual do Postgres), unidas por RRF. | `src/buscar.js` |

Nada dos livros sai do seu computador e do seu banco: o modelo de embeddings roda localmente.

## Direitos autorais (importante)

Este repositório **não contém livros**, nem texto extraído, trechos ou vetores deles. Cada pessoa usa os próprios PDFs. `*.pdf`, `obras.json` e as pastas de prints e pareceres estão no `.gitignore`. Não publique o conteúdo dos livros; os pareceres citam só frases curtas, com a referência.

## Instalação

Requisitos: Node 20.6 ou mais novo, Google Chrome (só para os prints) e um PostgreSQL com a extensão pgvector. O plano grátis do [Neon](https://neon.tech) serve; crie um banco ou uma branch só para isto.

```bash
# 1. Clone ao lado do seu projeto (ou onde preferir)
git clone https://github.com/benitocneto/auditor-ui-ux-rag.git
cd auditor-ui-ux-rag
npm install

# 2. Configure
cp .env.example .env               # no Windows (cmd): copy .env.example .env
cp obras.example.json obras.json   # liste aqui os seus livros

# 3. Confira e prepare o banco
npm run verificar
npm run criar-tabelas

# 4. Ingira os livros (na primeira vez baixa o modelo, ~120 MB)
npm run ingerir

# 5. Teste a busca
npm run buscar -- "small touch targets on mobile"
```

## Ligar o agente ao seu projeto

1. Copie `agente/auditor-ui.md` para a pasta `.claude/agents/` do seu projeto.
2. Copie `agente/auditor-ui.config.example.json` para a raiz do seu projeto com o nome `auditor-ui.config.json`.
3. Ajuste a configuração (veja abaixo). O mais importante é o `comando_busca` apontar para onde você clonou este repositório.
4. No Claude Code, dentro do seu projeto, peça: *"Use o auditor-ui para auditar a tela de cadastro."*

## Configuração do agente (`auditor-ui.config.json`)

| Campo | O que é |
| --- | --- |
| `projeto` | Nome do projeto, usado no parecer. |
| `idioma_do_parecer` e `publico` | Em que idioma e para quem o parecer é escrito (iniciante, time de design...). |
| `comando_busca` | O comando que o agente roda para buscar nos livros. `{pergunta}` é trocado pela pergunta. Ex.: `npm --prefix ../auditor-ui-ux-rag run buscar -- "{pergunta}" --json`. É o único comando que o agente pode rodar. |
| `design_system` | Lista de arquivos com as regras do seu projeto. |
| `checklist` | Onde está o seu checklist de revisão de tela. |
| `mapa_de_telas` | Arquivo que liga telas, rotas e componentes (opcional). |
| `pasta_de_prints` | Onde o agente procura prints quando você não indicar. |
| `prioridade` | Quem vence num conflito. Padrão: design system > WCAG > guias > livros. |
| `limites` | Máximo de buscas, de apontamentos e de palavras por citação. |
| `aspectos` | O que olhar em cada tela. |
| `gravidades` | Os nomes e o significado dos níveis de gravidade. |
| `regras_extras` | Regras do projeto que ainda não estão escritas em arquivo. |

## Configuração do RAG (`.env`)

| Variável | Padrão | O que é |
| --- | --- | --- |
| `RAG_DATABASE_URL` | obrigatória | Banco PostgreSQL com pgvector. |
| `PASTA_LIVROS` | obrigatória | Pasta com os seus PDFs (fora do repositório). |
| `RAG_OBRAS` | `obras.json` | Lista das obras. |
| `RAG_MODELO` e `RAG_DIMENSOES` | `Xenova/multilingual-e5-small`, `384` | Modelo de embeddings e tamanho do vetor. Trocou o modelo? Apague as tabelas, rode `criar-tabelas` e ingira de novo. |
| `RAG_PREFIXO_TRECHO` e `RAG_PREFIXO_PERGUNTA` | `passage: `, `query: ` | Prefixos dos modelos "e5". Deixe vazios para outros modelos. |
| `RAG_PALAVRAS_POR_TRECHO` e `RAG_SOBREPOSICAO` | `600`, `90` | Tamanho dos trechos e sobreposição. |
| `RAG_RESULTADOS` | `20` | Quantos trechos a busca devolve. |
| `RAG_IDIOMAS_BUSCA` | `portuguese,english` | Idiomas da busca por palavras. |
| `RAG_EMBEDDINGS=teste` | desligado | Testa tudo sem baixar o modelo (não entende sentido). |

## Comandos

| Comando | O que faz |
| --- | --- |
| `npm run verificar` | Confere Node, pasta, PDFs, banco, pgvector e tabelas, e diz o que falta. |
| `npm run criar-tabelas` | Cria as tabelas `obras` e `trechos`. Pode rodar de novo. |
| `npm run ingerir` | Ingere os livros de `obras.json`. Livros já ingeridos são pulados. |
| `npm run ingerir -- krug` | Só os arquivos com "krug" no nome. |
| `npm run ingerir -- --forcar` | Refaz também os já ingeridos. |
| `npm run buscar -- "pergunta"` | Mostra os trechos mais relevantes, com obra, capítulo e página. |
| `npm run buscar -- "pergunta" --json` | O mesmo, no formato que o agente lê. |
| `npm run buscar -- "pergunta" --obra krug` | Busca só numa obra. |
| `npm run prints -- inicio` | Prints da tela em cada tamanho de `telas.json`. Com `--escuro`, também no tema escuro. |

### Prints das telas (opcional)

1. Copie `telas.example.json` para `telas.json` e liste as telas (nome → rota) e os tamanhos.
2. Rode o seu app e ajuste `PRINTS_URL` no `.env`.
3. Telas com login: salve uma sessão uma vez com `npx playwright codegen --save-storage=sessao.json http://localhost:5173`, entre com um **usuário de teste** e feche. Depois, `PRINTS_SESSAO=sessao.json` no `.env`.
4. `npm run prints -- painel` salva em `prints/painel-pc.png`, `prints/painel-celular.png`.

## Adicionar um livro

Coloque o PDF na `PASTA_LIVROS`, acrescente uma linha em `obras.json` (arquivo, título, autor, edição, idioma `pt`/`en`/`es`..., tipo `livro`/`apoio`/`guia`/`norma`) e rode `npm run ingerir -- parte-do-nome`.

PDFs escaneados (só imagem) não têm texto e são pulados.

## Limites

- A qualidade do parecer depende dos livros que você ingerir.
- Sem fonte para um apontamento, o agente escreve "Opinião sem fonte".
- A ordem final dos resultados é decidida pelo próprio agente (não há um modelo de reordenação separado).
- Feito para uso pessoal e estudo, não é um produto.

## Licença

Código sob a licença MIT (veja `LICENSE`). Os livros pertencem aos seus autores e editoras.
