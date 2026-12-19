// npm run criar-tabelas — cria as tabelas "obras" e "trechos" no banco do RAG.
import { readFile } from 'node:fs/promises';
import { conectar } from './banco.js';
import { DIMENSOES } from './config.js';

const banco = conectar();
// O tamanho do vetor depende do modelo de embeddings (RAG_DIMENSOES).
const modelo = await readFile(new URL('../sql/01_tabelas.sql', import.meta.url), 'utf8');
const sql = modelo.replaceAll('{DIMENSOES}', String(DIMENSOES));
await banco.query(sql);
const { rows } = await banco.query(
  "SELECT table_name FROM information_schema.tables WHERE table_name IN ('obras','trechos') ORDER BY 1"
);
console.log('Tabelas prontas:', rows.map((r) => r.table_name).join(', '));
await banco.end();
