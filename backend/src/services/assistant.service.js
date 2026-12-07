import { env } from '../config/env.js';
import { query } from '../db/pool.js';
import { AppError } from '../utils/errors.js';
import { generateAssistantToken } from './auth.service.js';

function buildAssistant(org) {
  const url = `${env.APP_PUBLIC_URL}/assistant/${org.assistant_token}`;
  return {
    token: org.assistant_token,
    url,
    rotatedAt: org.token_rotated_at,
    embed: {
      iframe: `<iframe src="${url}" title="${org.name} assistant" width="420" height="640" style="border:0;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.15)" allow="clipboard-write"></iframe>`,
      script: `<script src="${env.APP_PUBLIC_URL}/widget.js" data-token="${org.assistant_token}" async></script>`,
    },
  };
}

export async function getAssistant(orgId) {
  const { rows } = await query('SELECT id, name, assistant_token, token_rotated_at FROM organizations WHERE id = $1', [orgId]);
  if (!rows[0]) throw new AppError(404, 'NOT_FOUND', 'Organization not found.');
  return buildAssistant(rows[0]);
}

/** Rotating invalidates the old URL immediately (lookups are by exact token). */
export async function regenerateAssistantToken(orgId) {
  const { rows } = await query(
    `UPDATE organizations SET assistant_token = $2, token_rotated_at = now() WHERE id = $1
     RETURNING id, name, assistant_token, token_rotated_at`,
    [orgId, generateAssistantToken()],
  );
  return buildAssistant(rows[0]);
}
