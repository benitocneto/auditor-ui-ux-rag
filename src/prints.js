// npm run prints -- inicio              — prints da tela "inicio" (todos os tamanhos, tema claro)
// npm run prints -- inicio --escuro     — acrescenta os prints no tema escuro
// npm run prints -- inicio painel       — várias telas de uma vez
//
// Abre o seu app no Chrome e salva prints da página inteira para o agente auditor olhar.
// As telas e os tamanhos ficam em telas.json (copie de telas.example.json).
// Telas com login: salve uma sessão do Playwright e aponte PRINTS_SESSAO para ela (veja o README).
import { chromium } from 'playwright-core';
import { mkdir, readFile, access } from 'node:fs/promises';
import path from 'node:path';
import { RAIZ } from './config.js';

const SITE = (process.env.PRINTS_URL || 'http://localhost:5173').replace(/\/$/, '');
const PASTA = path.resolve(RAIZ, process.env.PRINTS_PASTA || 'prints');
const ARQUIVO_TELAS = path.resolve(RAIZ, process.env.PRINTS_TELAS || 'telas.json');
const SESSAO = process.env.PRINTS_SESSAO ? path.resolve(RAIZ, process.env.PRINTS_SESSAO) : null;

function falhar(mensagem) {
  console.error(`\n${mensagem}`);
  process.exit(1);
}

let config;
try {
  config = JSON.parse(await readFile(ARQUIVO_TELAS, 'utf8'));
} catch {
  falhar(`Não consegui ler ${ARQUIVO_TELAS}. Copie telas.example.json para telas.json e liste as suas telas.`);
}
const TELAS = config.telas ?? {};
const TAMANHOS = config.tamanhos ?? { pc: { width: 1440, height: 900 }, celular: { width: 390, height: 844 } };

const argumentos = process.argv.slice(2);
const escuro = argumentos.includes('--escuro');
const pedidas = argumentos.filter((a) => !a.startsWith('--'));
const opcoes = Object.keys(TELAS).join(', ');
if (!pedidas.length) falhar(`Diga a tela. Opções: ${opcoes}.\nEx.: npm run prints -- ${Object.keys(TELAS)[0] ?? 'inicio'}`);
for (const nome of pedidas) if (!TELAS[nome]) falhar(`Não conheço a tela "${nome}". Opções: ${opcoes}.`);

const precisaLogin = pedidas.some((n) => !TELAS[n].semLogin);
if (precisaLogin && SESSAO) {
  try {
    await access(SESSAO);
  } catch {
    falhar(`Não achei a sessão ${SESSAO}. Veja no README como salvar uma (npx playwright codegen --save-storage).`);
  }
}

await mkdir(PASTA, { recursive: true });
const navegador = await chromium
  .launch(process.env.PRINTS_CHROME ? { executablePath: process.env.PRINTS_CHROME } : { channel: 'chrome' })
  .catch(() => falhar('Não achei o Google Chrome. Instale o Chrome ou defina PRINTS_CHROME com o caminho do navegador.'));

const temas = escuro ? ['claro', 'escuro'] : ['claro'];
const gerados = [];
for (const nome of pedidas) {
  const tela = TELAS[nome];
  for (const [tamanho, viewport] of Object.entries(TAMANHOS)) {
    for (const tema of temas) {
      const contexto = await navegador.newContext({
        viewport,
        colorScheme: tema === 'escuro' ? 'dark' : 'light', // o app que segue o tema do sistema troca sozinho
        storageState: !tela.semLogin && SESSAO ? SESSAO : undefined,
      });
      const pagina = await contexto.newPage();
      try {
        await pagina.goto(SITE + tela.rota, { waitUntil: 'networkidle' });
      } catch {
        falhar(`Não consegui abrir ${SITE + tela.rota}. O seu app está rodando? (PRINTS_URL)`);
      }
      await pagina.waitForTimeout(600); // deixa animações e fontes terminarem
      const arquivo = `${nome}-${tamanho}${tema === 'escuro' ? '-escuro' : ''}.png`;
      await pagina.screenshot({ path: path.join(PASTA, arquivo), fullPage: true });
      gerados.push(path.join(PASTA, arquivo));
      await contexto.close();
    }
  }
}
await navegador.close();

console.log(`\n${gerados.length} prints salvos:`);
for (const g of gerados) console.log(`  ${g}`);
