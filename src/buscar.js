// npm run buscar -- "small touch targets on mobile"           — mostra os resultados para você ler
// npm run buscar -- "small touch targets on mobile" --json    — formato para o agente
// npm run buscar -- "..." --obra krug                         — só nas obras cujo arquivo contém "krug"
//
// Busca híbrida: junta a busca por SENTIDO (embeddings) com a busca por PALAVRAS (Postgres)
// usando RRF (Reciprocal Rank Fusion): cada lista dá pontos pela posição, 1/(60 + posição).
// Um trecho que aparece bem nas duas listas soma mais pontos e sobe.
import { conectar, comoVetor } from './banco.js';
import { embeddingDaPergunta } from './embeddings.js';
import { RESULTADOS, IDIOMAS_BUSCA } from './config.js';

const args = process.argv.slice(2);
const emJson = args.includes('--json');
const iObra = args.indexOf('--obra');
const obra = iObra >= 0 ? (args[iObra + 1] ?? '').toLowerCase() : '';
const pergunta = args
  .filter((a, i) => a !== '--json' && (iObra < 0 || (i !== iObra && i !== iObra + 1)))
  .join(' ')
  .trim();
if (!pergunta) {
  console.error('Uso: npm run buscar -- "sua pergunta" [--json] [--obra parte-do-nome-do-arquivo]');
  process.exit(1);
}

const banco = conectar();
const vetor = comoVetor(await embeddingDaPergunta(pergunta));

const { rows } = await banco.query(
  `WITH filtro AS (               -- as obras em que buscar (todas, ou só as do --obra)
     SELECT id FROM obras WHERE $4 = '' OR lower(arquivo) LIKE '%' || $4 || '%'
   ),
   semantica AS (            -- os 40 trechos de sentido mais parecido
     SELECT id, row_number() OVER (ORDER BY embedding <=> $1::vector) AS pos
     FROM trechos WHERE obra_id IN (SELECT id FROM filtro)
     ORDER BY embedding <=> $1::vector LIMIT 40
   ),
   consulta AS (                  -- a pergunta como busca de palavras, nos idiomas de RAG_IDIOMAS_BUSCA
     -- "OU" entre as palavras: basta o trecho ter ALGUMAS delas (quanto mais, mais alto ele fica)
     SELECT replace((${IDIOMAS_BUSCA.map((_, i) => `plainto_tsquery($${i + 5}::regconfig, $2)`).join(' || ')})::text, '&', '|')::tsquery AS q
   ),
   palavras AS (                  -- os 40 trechos com mais palavras da pergunta
     SELECT t.id, row_number() OVER (ORDER BY ts_rank_cd(t.busca, c.q) DESC) AS pos
     FROM trechos t, consulta c
     WHERE t.busca @@ c.q AND t.obra_id IN (SELECT id FROM filtro)
     ORDER BY ts_rank_cd(t.busca, c.q) DESC LIMIT 40
   ),
   juntos AS (
     SELECT id FROM semantica UNION SELECT id FROM palavras
   )
   SELECT t.id, o.titulo, o.autor, o.edicao, t.capitulo, t.pagina_inicio, t.pagina_fim, t.texto,
          s.pos AS pos_sentido, p.pos AS pos_palavras,
          COALESCE(1.0 / (60 + s.pos), 0) + COALESCE(1.0 / (60 + p.pos), 0) AS nota
   FROM juntos j
   JOIN trechos t ON t.id = j.id
   JOIN obras o ON o.id = t.obra_id
   LEFT JOIN semantica s ON s.id = j.id
   LEFT JOIN palavras p ON p.id = j.id
   ORDER BY nota DESC
   LIMIT $3`,
  [vetor, pergunta, RESULTADOS, obra, ...IDIOMAS_BUSCA]
);

if (emJson) {
  console.log(JSON.stringify(rows.map(({ nota, pos_sentido, pos_palavras, ...r }) => r), null, 2));
} else {
  console.log(`\n${rows.length} trechos para: "${pergunta}"\n`);
  for (const r of rows) {
    const paginas = r.pagina_inicio === r.pagina_fim ? `p. ${r.pagina_inicio}` : `p. ${r.pagina_inicio}–${r.pagina_fim}`;
    console.log(`#${r.id}  ${r.titulo} (${r.autor}) — ${r.capitulo}, ${paginas}`);
    console.log(`     sentido: ${r.pos_sentido ?? '-'}º · palavras: ${r.pos_palavras ?? '-'}º`);
    console.log(`     ${r.texto.slice(0, 220).replace(/\s+/g, ' ')}...\n`);
  }
}
await banco.end();
