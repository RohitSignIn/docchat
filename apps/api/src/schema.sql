-- Idempotent schema. Runs on every boot.
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- A logical document ("Q3 report.pdf"). Its content lives in versions.
CREATE TABLE IF NOT EXISTS documents (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name               text NOT NULL,
  name_key           text NOT NULL,           -- lower(name), used to match re-uploads
  current_version_id uuid,                    -- the ONLY version retrieval may read
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, name_key)
);

CREATE TABLE IF NOT EXISTS document_versions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id  uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  version      int  NOT NULL,
  content_hash text NOT NULL,
  mime         text NOT NULL,
  size_bytes   int  NOT NULL,
  page_count   int,
  chunk_count  int,
  status       text NOT NULL,  -- processing | ready | failed | superseded
  error        text,
  warnings     text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, version)
);
CREATE INDEX IF NOT EXISTS document_versions_user_idx ON document_versions (user_id);

CREATE TABLE IF NOT EXISTS chunks (
  id          bigserial PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  version_id  uuid NOT NULL REFERENCES document_versions(id) ON DELETE CASCADE,
  ordinal     int  NOT NULL,
  page_start  int,
  page_end    int,
  heading     text,
  content     text NOT NULL,
  suspicious  boolean NOT NULL DEFAULT false, -- looks like an embedded instruction
  embedding   vector(1536) NOT NULL,
  tsv         tsvector GENERATED ALWAYS AS (to_tsvector('english', content)) STORED
);
-- Every retrieval query starts with user_id; exact (not ANN) vector scan within one user's chunks.
CREATE INDEX IF NOT EXISTS chunks_user_idx ON chunks (user_id, version_id);
CREATE INDEX IF NOT EXISTS chunks_doc_idx ON chunks (document_id);
CREATE INDEX IF NOT EXISTS chunks_tsv_idx ON chunks USING gin (tsv);

CREATE TABLE IF NOT EXISTS messages (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       text NOT NULL,          -- user | assistant
  content    text NOT NULL,
  citations  jsonb NOT NULL DEFAULT '[]'::jsonb,
  grounded   boolean,
  question_id uuid,                 -- for assistant rows: the user question it answers
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_user_idx ON messages (user_id, created_at);

-- Which documents an answer was derived from, so deleting a document can delete those answers.
CREATE TABLE IF NOT EXISTS message_documents (
  message_id  uuid NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  document_id uuid NOT NULL,   -- intentionally no FK: must survive until we purge the message
  user_id     uuid NOT NULL,
  PRIMARY KEY (message_id, document_id)
);
CREATE INDEX IF NOT EXISTS message_documents_doc_idx ON message_documents (user_id, document_id);
