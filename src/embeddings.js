// Transforma texto em embedding: uma lista de números (384 no modelo padrão) que representa o sentido do texto.
// O modelo roda no seu PC (nada dos livros vai para serviço externo). Na primeira vez,
// ele é baixado da internet (~120 MB no modelo padrão) e fica guardado para as próximas.
import { MODELO, DIMENSOES, PREFIXO_TRECHO, PREFIXO_PERGUNTA } from './config.js';

let extrator = null;

async function carregar() {
  if (!extrator) {
    const { pipeline } = await import('@huggingface/transformers');
    console.error(`Carregando o modelo ${MODELO} (na primeira vez ele é baixado)...`);
    try {
      // Versão "q8": menor e mais rápida, com quase a mesma qualidade.
      extrator = await pipeline('feature-extraction', MODELO, { dtype: 'q8' });
    } catch {
      extrator = await pipeline('feature-extraction', MODELO); // versão completa, se a q8 falhar
    }
  }
  return extrator;
}

// O modelo e5 foi treinado com prefixos: "passage: " para o que é guardado
// e "query: " para a pergunta. Usar os prefixos melhora a busca.
async function gerar(textos, prefixo) {
  if (process.env.RAG_EMBEDDINGS === 'teste') return textos.map(embeddingDeTeste);
  const modelo = await carregar();
  const saida = await modelo(textos.map((t) => prefixo + t), { pooling: 'mean', normalize: true });
  return saida.tolist();
}

export const embeddingsDeTrechos = (textos) => gerar(textos, PREFIXO_TRECHO);
export const embeddingDaPergunta = async (texto) => (await gerar([texto], PREFIXO_PERGUNTA))[0];

// MODO DE TESTE (RAG_EMBEDDINGS=teste): um vetor feito só das palavras, sem modelo.
// Serve para testar o resto do sistema sem baixar nada. Não entende sentido.
function embeddingDeTeste(texto) {
  const v = new Array(DIMENSOES).fill(0);
  for (const palavra of texto.toLowerCase().match(/\p{L}+/gu) ?? []) {
    let h = 0;
    for (const c of palavra) h = (h * 31 + c.codePointAt(0)) >>> 0;
    v[h % DIMENSOES] += 1;
  }
  const norma = Math.hypot(...v) || 1;
  return v.map((x) => x / norma);
}
