// Todas as configurações vêm do .env desta pasta (carregado pelo "node --env-file" dos scripts
// do package.json). Só as duas primeiras são obrigatórias; o resto tem um padrão razoável.
// Se faltar algo, para com uma mensagem clara em vez de um erro confuso lá na frente.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function obrigatoria(nome, dica) {
  const valor = process.env[nome];
  if (!valor || valor.startsWith('cole-aqui')) {
    console.error(`Falta a variável ${nome} no .env desta pasta.\n${dica}`);
    process.exit(1);
  }
  return valor;
}

function numero(nome, padrao) {
  const valor = Number(process.env[nome]);
  return Number.isFinite(valor) && valor > 0 ? valor : padrao;
}

// Banco PostgreSQL com a extensão pgvector (use um banco ou branch SÓ para isto).
export const URL_BANCO = () =>
  obrigatoria(
    'RAG_DATABASE_URL',
    'Use a connection string de um PostgreSQL com pgvector (ex.: uma branch do Neon só para o RAG).',
  );

// Pasta com os seus PDFs. Ela fica fora do repositório e nunca vai para o GitHub.
export const PASTA_LIVROS = () =>
  obrigatoria(
    'PASTA_LIVROS',
    'Ex.: PASTA_LIVROS=C:/Users/voce/livros-de-design  (no Mac: /Users/voce/livros-de-design)',
  );

// Lista das obras (só metadados). Padrão: obras.json nesta pasta.
export const ARQUIVO_OBRAS = path.resolve(RAIZ, process.env.RAG_OBRAS || 'obras.json');

// Modelo de embeddings (roda no seu computador) e quantos números ele gera por texto.
// Se trocar o modelo depois de ingerir, apague as tabelas e ingira tudo de novo.
export const MODELO = process.env.RAG_MODELO || 'Xenova/multilingual-e5-small';
export const DIMENSOES = numero('RAG_DIMENSOES', 384);
// Prefixos que alguns modelos (como os "e5") esperam. Deixe vazio para modelos que não usam.
export const PREFIXO_TRECHO = process.env.RAG_PREFIXO_TRECHO ?? 'passage: ';
export const PREFIXO_PERGUNTA = process.env.RAG_PREFIXO_PERGUNTA ?? 'query: ';

// Tamanho dos trechos, em palavras, e quanto um trecho repete do anterior.
export const PALAVRAS_POR_TRECHO = numero('RAG_PALAVRAS_POR_TRECHO', 600);
export const PALAVRAS_DE_SOBREPOSICAO = numero('RAG_SOBREPOSICAO', 90);

// Quantos trechos a busca devolve por padrão.
export const RESULTADOS = numero('RAG_RESULTADOS', 20);

// Idiomas da busca por palavras (configurações de texto do Postgres), separados por vírgula.
const IDIOMAS_VALIDOS = /^(simple|portuguese|english|spanish|french|german|italian|dutch|russian)$/;
export const IDIOMAS_BUSCA = (process.env.RAG_IDIOMAS_BUSCA || 'portuguese,english')
  .split(',')
  .map((i) => i.trim().toLowerCase())
  .filter((i) => IDIOMAS_VALIDOS.test(i));
if (!IDIOMAS_BUSCA.length) IDIOMAS_BUSCA.push('simple');
