// npm run ingerir             — processa todos os livros da PASTA_LIVROS listados em obras.json
// npm run ingerir -- krug     — processa só os arquivos cujo nome contém "krug"
// npm run ingerir -- --forcar — regrava também os livros que já estão no banco
//
// Livros que já estão no banco são PULADOS (para não refazer horas de trabalho depois
// de uma queda de conexão). Use --forcar para refazer.
//
// Para cada livro: lê o PDF, divide em trechos, gera os embeddings e grava no banco.
// Rodar de novo não duplica: o livro é apagado e gravado outra vez.
import { readFile, access } from 'node:fs/promises';
import path from 'node:path';
import { PASTA_LIVROS, ARQUIVO_OBRAS } from './config.js';
import { conectar, comoVetor, configIdioma, garantirConexao, pegarCliente } from './banco.js';
import { lerPdf } from './pdf.js';
import { dividirEmTrechos } from './trechos.js';
import { embeddingsDeTrechos } from './embeddings.js';

const LOTE = 16; // quantos trechos o modelo processa de uma vez

const argumentos = process.argv.slice(2);
const forcar = argumentos.includes('--forcar');
const filtro = (argumentos.find((a) => !a.startsWith('--')) ?? '').toLowerCase();
let lista;
try {
  lista = JSON.parse(await readFile(ARQUIVO_OBRAS, 'utf8'));
} catch {
  console.error(`Não consegui ler ${ARQUIVO_OBRAS}. Copie obras.example.json para obras.json e liste os seus livros.`);
  process.exit(1);
}
const obras = lista
  .filter((o) => o.arquivo.toLowerCase().includes(filtro));
const pasta = PASTA_LIVROS();
const banco = conectar();
await garantirConexao(banco); // falha logo, antes de gastar tempo com embeddings

let totalTrechos = 0;
for (const obra of obras) {
  const caminho = path.join(pasta, obra.arquivo);
  try {
    await access(caminho);
  } catch {
    console.warn(`⚠ Não achei ${obra.arquivo} na PASTA_LIVROS. Pulando.`);
    continue;
  }

  if (!forcar) {
    const { rows: jaTem } = await banco.query(
      'SELECT count(t.id)::int AS n FROM obras o JOIN trechos t ON t.obra_id = o.id WHERE o.arquivo = $1',
      [obra.arquivo]
    );
    if (jaTem[0].n > 0) {
      console.log(`\n📖 ${obra.titulo}: já está no banco (${jaTem[0].n} trechos). Pulando. (Use --forcar para refazer.)`);
      continue;
    }
  }

  console.log(`\n📖 ${obra.titulo}`);
  const pdf = await lerPdf(caminho);
  const trechos = dividirEmTrechos(pdf.paginas);
  const puladas = pdf.paginas.filter((p) => p.pular).length;
  console.log(`   ${pdf.totalPaginas} páginas (${puladas} puladas: capa, sumário, índice...), ` +
    `${pdf.temSumario ? 'com' : 'SEM'} sumário interno → ${trechos.length} trechos`);
  if (!trechos.length) {
    console.warn('   ⚠ Nenhum texto encontrado. O PDF pode ser imagem escaneada.');
    continue;
  }

  // Gera os embeddings em lotes, mostrando o progresso.
  const vetores = [];
  for (let i = 0; i < trechos.length; i += LOTE) {
    vetores.push(...(await embeddingsDeTrechos(trechos.slice(i, i + LOTE).map((t) => t.texto))));
    process.stdout.write(`\r   embeddings: ${Math.min(i + LOTE, trechos.length)}/${trechos.length}`);
  }
  process.stdout.write('\n');

  // Grava tudo numa transação: ou entra o livro inteiro, ou nada.
  const cliente = await pegarCliente(banco);
  try {
    await cliente.query('BEGIN');
    await cliente.query('DELETE FROM obras WHERE arquivo = $1', [obra.arquivo]); // apaga os trechos antigos junto
    const { rows } = await cliente.query(
      `INSERT INTO obras (arquivo, titulo, autor, edicao, idioma, tipo)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [obra.arquivo, obra.titulo, obra.autor, obra.edicao, obra.idioma, obra.tipo]
    );
    const obraId = rows[0].id;
    const idioma = configIdioma(obra.idioma);
    for (let i = 0; i < trechos.length; i++) {
      const t = trechos[i];
      await cliente.query(
        `INSERT INTO trechos (obra_id, capitulo, pagina_inicio, pagina_fim, texto, embedding, busca)
         VALUES ($1, $2, $3, $4, $5, $6::vector, to_tsvector($7::regconfig, $5))`,
        [obraId, t.capitulo, t.pagina_inicio, t.pagina_fim, t.texto, comoVetor(vetores[i]), idioma]
      );
    }
    await cliente.query('COMMIT');
    totalTrechos += trechos.length;
    console.log(`   ✅ gravado`);
  } catch (erro) {
    await cliente.query('ROLLBACK');
    throw erro;
  } finally {
    cliente.release();
  }
}

console.log(`\nPronto: ${totalTrechos} trechos gravados.`);
await banco.end();
