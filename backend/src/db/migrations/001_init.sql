-- Multi-tenant schema. Every tenant-owned row carries organization_id.

CREATE TABLE organizations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name            text NOT NULL,
  assistant_token text NOT NULL UNIQUE,            -- opaque random id, not a credential for admin APIs
  token_rotated_at timestamptz NOT NULL DEFAULT now(),
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email           text NOT NULL,
  password_hash   text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_unique ON users (lower(email));

CREATE TABLE documents (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  original_name   text NOT NULL,
  storage_path    text NOT NULL,
  size_bytes      integer NOT NULL,
  page_count      integer NOT NULL,
  chunk_count     integer NOT NULL DEFAULT 0,
  status          text NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'failed')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id)
);
CREATE INDEX documents_org_idx ON documents (organization_id);

-- Chunks carry organization_id and a COMPOSITE foreign key, so the database itself
-- guarantees a chunk can never point at another tenant's document.
CREATE TABLE chunks (
  id              bigserial PRIMARY KEY,
  organization_id uuid NOT NULL,
  document_id     uuid NOT NULL,
  page_number     integer NOT NULL,
  chunk_index     integer NOT NULL,
  content         text NOT NULL,
  tsv             tsvector GENERATED ALWAYS AS (to_tsvector('english', content)) STORED,
  FOREIGN KEY (document_id, organization_id) REFERENCES documents (id, organization_id) ON DELETE CASCADE
);
CREATE INDEX chunks_tsv_idx ON chunks USING GIN (tsv);
CREATE INDEX chunks_org_idx ON chunks (organization_id);

CREATE TABLE question_logs (
  id              bigserial PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  question        text NOT NULL,
  status          text NOT NULL CHECK (status IN ('answered', 'unable', 'error')),
  question_type   text,
  verdict         text,
  llm_used        boolean NOT NULL DEFAULT false,
  latency_ms      integer,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX question_logs_org_idx ON question_logs (organization_id, created_at DESC);
