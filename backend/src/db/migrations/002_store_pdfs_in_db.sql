-- Render (and most PaaS) web services have an ephemeral filesystem, so original PDFs are stored in PostgreSQL.
ALTER TABLE documents ADD COLUMN file_data bytea;
ALTER TABLE documents ALTER COLUMN storage_path DROP NOT NULL;
