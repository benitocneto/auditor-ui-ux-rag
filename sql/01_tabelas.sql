-- Tabelas da base de conhecimento do auditor de UI/UX (RAG).
-- Rode num banco (ou branch) SÓ para isto, nunca no banco de produção do seu app.
-- Pode rodar mais de uma vez: "IF NOT EXISTS" não recria o que já existe.
-- {DIMENSOES} é trocado pelo número de RAG_DIMENSOES quando você roda "npm run criar-tabelas".

-- Liga o pgvector: a extensão que sabe guardar e comparar vetores (embeddings).
CREATE EXTENSION IF NOT EXISTS vector;

-- Uma linha por livro ou guia. Autor e edição ficam aqui uma vez só,
-- em vez de se repetirem em cada trecho.
CREATE TABLE IF NOT EXISTS obras (
  id      serial PRIMARY KEY,
  arquivo text UNIQUE NOT NULL,   -- nome do PDF na PASTA_LIVROS
  titulo  text NOT NULL,
  autor   text NOT NULL,
  edicao  text,
  idioma  text NOT NULL,          -- 'pt', 'en', 'es'...
  tipo    text NOT NULL CHECK (tipo IN ('livro', 'apoio', 'ficha', 'guia', 'norma'))
);

-- Uma linha por trecho (~600 palavras). É isso que a busca devolve.
CREATE TABLE IF NOT EXISTS trechos (
  id            serial PRIMARY KEY,
  obra_id       int NOT NULL REFERENCES obras(id) ON DELETE CASCADE,
  capitulo      text,                         -- caminho no sumário, ex.: "4 Layout › Grids"
  pagina_inicio int,                          -- página do PDF onde o trecho começa
  pagina_fim    int,
  texto         text NOT NULL,
  embedding     vector({DIMENSOES}) NOT NULL, -- o "sentido" do trecho
  busca         tsvector NOT NULL             -- as palavras do trecho, para a busca exata
);

-- Índice para achar rápido os vetores mais parecidos (distância de cosseno).
CREATE INDEX IF NOT EXISTS trechos_embedding_idx ON trechos USING hnsw (embedding vector_cosine_ops);
-- Índice para a busca por palavras.
CREATE INDEX IF NOT EXISTS trechos_busca_idx ON trechos USING gin (busca);
