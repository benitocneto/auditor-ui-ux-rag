// Lê um PDF página por página e descobre os capítulos pelo sumário interno (os "marcadores").
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFile } from 'node:fs/promises';

// Partes do livro que não ensinam nada de UI/UX e só atrapalhariam a busca.
const PULAR = /^(cover|capa|title|half title|copyright|contents|table of contents|sum[aá]rio|[ií]ndice|index|acknowledg|agradecimentos|about the author|sobre (o|a)s? autor|praise|dedication|dedicat[oó]ria|also by|colophon|bibliograph|refer[eê]ncias|references|notes|notas|endnotes|preface|foreword|pref[aá]cio|pr[oó]logo)/i;

export async function lerPdf(caminho) {
  const dados = new Uint8Array(await readFile(caminho));
  const pdf = await getDocument({ data: dados, verbosity: 0 }).promise;

  // 1) Texto de cada página.
  const paginas = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const pagina = await pdf.getPage(n);
    const conteudo = await pagina.getTextContent();
    let texto = '';
    for (const item of conteudo.items) texto += item.str + (item.hasEOL ? '\n' : '');
    paginas.push(limpar(texto));
  }

  // 2) Sumário interno: em que página começa cada capítulo/seção.
  const marcos = [];
  const sumario = (await pdf.getOutline()) ?? [];
  async function percorrer(itens, caminhoAtual) {
    for (const item of itens) {
      const titulo = (item.title ?? '').trim();
      const pagina = await paginaDoDestino(pdf, item.dest);
      const caminhoItem = [...caminhoAtual, titulo];
      if (pagina) marcos.push({ pagina, caminho: caminhoItem });
      if (item.items?.length) await percorrer(item.items, caminhoItem);
    }
  }
  await percorrer(sumario, []);
  marcos.sort((a, b) => a.pagina - b.pagina);

  // 3) Para cada página, qual é o capítulo dela (o último marco antes ou nela).
  const secoes = [];
  for (let n = 1; n <= paginas.length; n++) {
    const marcosAteAqui = marcos.filter((m) => m.pagina <= n);
    const atual = marcosAteAqui.at(-1);
    const caminho = atual ? atual.caminho : ['(sem sumário)'];
    // Páginas antes do primeiro item do sumário são capa, direitos autorais etc. (nos livros que têm sumário).
    const antesDoPrimeiro = marcos.length > 0 && !atual;
    const pular = antesDoPrimeiro || caminho.some((parte) => PULAR.test(parte));
    secoes.push({ pagina: n, capitulo: caminho.join(' › '), pular, texto: paginas[n - 1] });
  }
  await pdf.destroy();
  return { totalPaginas: paginas.length, temSumario: marcos.length > 0, paginas: secoes };
}

async function paginaDoDestino(pdf, dest) {
  try {
    const destino = typeof dest === 'string' ? await pdf.getDestination(dest) : dest;
    if (!destino) return null;
    return (await pdf.getPageIndex(destino[0])) + 1;
  } catch {
    return null;
  }
}

// Junta palavras quebradas com hífen no fim da linha ("inter-\nface" → "interface")
// e tira espaços repetidos.
function limpar(texto) {
  return texto
    .replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
