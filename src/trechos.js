// Divide o texto de um capítulo em trechos de ~600 palavras, sem cortar frases,
// repetindo ~90 palavras do trecho anterior para não perder ideias que caem na divisa.
import { PALAVRAS_POR_TRECHO, PALAVRAS_DE_SOBREPOSICAO } from './config.js';

const contarPalavras = (t) => (t.match(/\S+/g) ?? []).length;

// Recebe as páginas (já com o capítulo de cada uma) e devolve os trechos.
export function dividirEmTrechos(paginas) {
  // Agrupa páginas seguidas do mesmo capítulo.
  const capitulos = [];
  for (const p of paginas) {
    if (p.pular || !p.texto) continue;
    const ultimo = capitulos.at(-1);
    if (ultimo && ultimo.capitulo === p.capitulo && ultimo.ultimaPagina === p.pagina - 1) {
      ultimo.paginas.push(p);
      ultimo.ultimaPagina = p.pagina;
    } else {
      capitulos.push({ capitulo: p.capitulo, ultimaPagina: p.pagina, paginas: [p] });
    }
  }

  const trechos = [];
  for (const cap of capitulos) {
    // Frases do capítulo, cada uma lembrando de qual página veio.
    const frases = [];
    for (const p of cap.paginas) {
      const partes = p.texto.replace(/\s+/g, ' ').split(/(?<=[.!?…:])\s+(?=[\p{Lu}\d"“(•–-])/u);
      for (const f of partes) if (f.trim()) frases.push({ texto: f.trim(), pagina: p.pagina, palavras: contarPalavras(f) });
    }

    let atual = [];
    let palavras = 0;
    let novas = 0; // frases novas desde o último trecho (fora a sobreposição)
    const fechar = () => {
      if (!atual.length) return;
      trechos.push({
        capitulo: cap.capitulo,
        pagina_inicio: atual[0].pagina,
        pagina_fim: atual.at(-1).pagina,
        texto: atual.map((f) => f.texto).join(' '),
      });
      // Sobreposição: as últimas frases (até ~90 palavras) começam o próximo trecho.
      const repetir = [];
      let n = 0;
      for (let i = atual.length - 1; i > 0 && n + atual[i].palavras <= PALAVRAS_DE_SOBREPOSICAO; i--) {
        repetir.unshift(atual[i]);
        n += atual[i].palavras;
      }
      atual = repetir;
      palavras = n;
      novas = 0;
    };

    for (const f of frases) {
      if (palavras + f.palavras > PALAVRAS_POR_TRECHO && palavras > PALAVRAS_DE_SOBREPOSICAO) fechar();
      atual.push(f);
      palavras += f.palavras;
      novas++;
    }
    // O resto do capítulo vira o último trecho (se tiver algo além da sobreposição).
    if (novas > 0) fechar();
  }
  // Descarta trechos curtos (menos de 40 palavras: legenda, rodapé) e avisos de direitos autorais.
  const direitos = /\bISBN\b|all rights reserved|todos os direitos (est[aã]o )?reservados/i;
  // Sumários (livros sem sumário interno): linhas cheias de pontinhos "........ 145".
  const sumario = (t) => (t.match(/(\.\s?){6,}/g) ?? []).length >= 3;
  return trechos.filter((t) => contarPalavras(t.texto) >= 40 && !direitos.test(t.texto) && !sumario(t.texto));
}
