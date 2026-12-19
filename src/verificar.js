// npm run verificar — confere, passo a passo, se está tudo pronto para ingerir e buscar.
// Não grava nada: só lê e mostra o que falta.
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { ARQUIVO_OBRAS, DIMENSOES, MODELO, IDIOMAS_BUSCA } from './config.js';

let problemas = 0;
const ok = (msg) => console.log(`  ✅ ${msg}`);
const falta = (msg, dica) => {
  problemas++;
  console.log(`  ❌ ${msg}${dica ? `\n     → ${dica}` : ''}`);
};

console.log('\nVerificando o auditor-ui-ux-rag\n');

// 1) Node
const [maior, menor] = process.versions.node.split('.').map(Number);
if (maior > 20 || (maior === 20 && menor >= 6)) ok(`Node ${process.versions.node}`);
else falta(`Node ${process.versions.node}`, 'Instale o Node 20.6 ou mais novo.');

// 2) Pasta dos livros
const pasta = process.env.PASTA_LIVROS;
if (!pasta || pasta.startsWith('cole-aqui')) falta('PASTA_LIVROS não preenchida no .env');
else {
  try {
    await access(pasta);
    ok(`Pasta dos livros: ${pasta}`);
  } catch {
    falta(`Não achei a pasta ${pasta}`, 'Confira o caminho (use barras normais: C:/Users/...).');
  }
}

// 3) Lista de obras e os PDFs que ela cita
try {
  const obras = JSON.parse(await readFile(ARQUIVO_OBRAS, 'utf8'));
  ok(`${obras.length} obra(s) em ${path.basename(ARQUIVO_OBRAS)}`);
  if (pasta && !pasta.startsWith('cole-aqui')) {
    for (const o of obras) {
      try {
        await access(path.join(pasta, o.arquivo));
      } catch {
        falta(`PDF não encontrado: ${o.arquivo}`, 'O nome em obras.json precisa ser igual ao do arquivo.');
      }
    }
  }
} catch {
  falta(`Não consegui ler ${ARQUIVO_OBRAS}`, 'Copie obras.example.json para obras.json e liste os seus livros.');
}

// 4) Banco e pgvector
const url = process.env.RAG_DATABASE_URL;
if (!url || url.startsWith('cole-aqui')) falta('RAG_DATABASE_URL não preenchida no .env');
else {
  const banco = new pg.Client({ connectionString: url, connectionTimeoutMillis: 20000 });
  try {
    await banco.connect();
    ok('Conexão com o banco');
    const ext = await banco.query("SELECT 1 FROM pg_available_extensions WHERE name = 'vector'");
    if (ext.rowCount) ok('pgvector disponível');
    else falta('O banco não oferece a extensão pgvector', 'Use um Postgres com pgvector (o Neon já tem).');
    const tab = await banco.query("SELECT to_regclass('trechos') IS NOT NULL AS existe");
    if (!tab.rows[0].existe) falta('Tabelas ainda não criadas', 'Rode: npm run criar-tabelas');
    else {
      const dim = await banco.query(
        `SELECT atttypmod AS d FROM pg_attribute
         WHERE attrelid = 'trechos'::regclass AND attname = 'embedding'`,
      );
      if (dim.rows[0]?.d && dim.rows[0].d !== DIMENSOES) {
        falta(
          `As tabelas foram criadas com vetores de ${dim.rows[0].d}, mas RAG_DIMENSOES é ${DIMENSOES}`,
          'Trocou o modelo? Apague as tabelas obras e trechos, rode criar-tabelas e ingira de novo.',
        );
      }
      const n = await banco.query(
        'SELECT (SELECT count(*) FROM obras)::int AS obras, (SELECT count(*) FROM trechos)::int AS trechos',
      );
      ok(`Tabelas criadas: ${n.rows[0].obras} obra(s), ${n.rows[0].trechos} trecho(s) ingeridos`);
    }
  } catch (erro) {
    falta(`Não consegui conectar ao banco (${erro.code ?? erro.message})`, 'Confira a RAG_DATABASE_URL.');
  } finally {
    await banco.end().catch(() => {});
  }
}

// 5) Resumo da configuração
console.log(`\n  Modelo: ${MODELO} (${DIMENSOES} dimensões)`);
console.log(`  Idiomas da busca por palavras: ${IDIOMAS_BUSCA.join(', ')}`);
if (process.env.RAG_EMBEDDINGS === 'teste') console.log('  ⚠ Modo de teste ligado (RAG_EMBEDDINGS=teste)');

console.log(problemas ? `\n${problemas} coisa(s) para arrumar.\n` : '\nTudo pronto.\n');
process.exit(problemas ? 1 : 0);
