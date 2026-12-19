// Conexão com o banco do RAG (RAG_DATABASE_URL).
import pg from 'pg';
import { URL_BANCO } from './config.js';

export function conectar() {
  return new pg.Pool({
    connectionString: URL_BANCO(),
    max: 2,
    connectionTimeoutMillis: 20000, // desiste de uma tentativa de conexão após 20 s
    keepAlive: true,                // mantém a conexão viva durante pausas longas
  });
}

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Testa a conexão ANTES de gastar minutos gerando embeddings. Tenta até 4 vezes,
// esperando um pouco mais a cada falha (bancos na nuvem, como o Neon, podem estar "acordando").
export async function garantirConexao(banco) {
  for (let tentativa = 1; tentativa <= 4; tentativa++) {
    try {
      await banco.query('SELECT 1');
      return;
    } catch (erro) {
      if (tentativa === 4) {
        console.error(`\nNão consegui conectar ao banco (${erro.code ?? erro.message}).`);
        console.error('Confira a internet, se há VPN ou antivírus bloqueando, e a RAG_DATABASE_URL no .env desta pasta.');
        process.exit(1);
      }
      console.warn(`Conexão falhou (${erro.code ?? erro.message}). Tentando de novo em ${tentativa * 5} s...`);
      await esperar(tentativa * 5000);
    }
  }
}

// Pega uma conexão do pool, com a mesma paciência.
export async function pegarCliente(banco) {
  for (let tentativa = 1; ; tentativa++) {
    try {
      return await banco.connect();
    } catch (erro) {
      if (tentativa === 4) throw erro;
      console.warn(`\n   Conexão falhou (${erro.code ?? erro.message}). Tentando de novo em ${tentativa * 5} s...`);
      await esperar(tentativa * 5000);
    }
  }
}

// O pgvector entende um vetor escrito como texto: "[0.1,0.2,...]".
export const comoVetor = (numeros) => `[${numeros.join(',')}]`;

// Configuração de idioma da busca por palavras do Postgres
// (ela sabe, por exemplo, que "botões" e "botão" são a mesma palavra).
// Idiomas sem configuração própria usam 'simple' (não junta plural e singular, mas funciona).
const IDIOMAS = { pt: 'portuguese', en: 'english', es: 'spanish', fr: 'french', de: 'german', it: 'italian' };
export const configIdioma = (idioma) => IDIOMAS[idioma] ?? 'simple';
