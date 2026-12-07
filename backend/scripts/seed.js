// Creates the two demo organizations, uploads their PDFs through the real ingestion pipeline,
// and writes demo/external-site.html with the generated assistant tokens.   Usage: npm run seed
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from '../src/db/migrate.js';
import { pool, query } from '../src/db/pool.js';
import * as auth from '../src/services/auth.service.js';
import * as docs from '../src/services/documents.service.js';
import * as assistant from '../src/services/assistant.service.js';
import { loadSampleOrgs } from './sampleData.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export async function seedOrganizations() {
  const created = {};
  for (const org of loadSampleOrgs()) {
    const existing = (await query('SELECT organization_id FROM users WHERE lower(email) = lower($1)', [org.email])).rows[0];
    if (existing) {
      await query('DELETE FROM organizations WHERE id = $1', [existing.organization_id]);
    }
    const reg = await auth.register({ organizationName: org.name, email: org.email, password: org.password });
    const orgId = reg.organization.id;
    for (const file of fs.readdirSync(org.pdfPath).filter((f) => f.endsWith('.pdf')).sort()) {
      await docs.addDocument(orgId, { originalname: file, buffer: fs.readFileSync(path.join(org.pdfPath, file)) });
    }
    const a = await assistant.getAssistant(orgId);
    created[org.key] = { ...org, organizationId: orgId, jwt: reg.token, assistantToken: a.token, assistantUrl: a.url };
  }
  return created;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await migrate();
  const orgs = await seedOrganizations();
  const tpl = fs.readFileSync(path.join(root, 'demo/external-site.template.html'), 'utf8');
  const origin = new URL(Object.values(orgs)[0].assistantUrl).origin;
  fs.writeFileSync(
    path.join(root, 'demo/external-site.html'),
    tpl.replaceAll('{{APP_ORIGIN}}', origin).replaceAll('{{TOKEN_NORTHFIELD}}', orgs.northfield.assistantToken).replaceAll('{{TOKEN_MERIDIAN}}', orgs.meridian.assistantToken),
  );
  console.log('\nSeeded organizations:');
  for (const o of Object.values(orgs)) console.log(`  ${o.name}\n    login:     ${o.email} / ${o.password}\n    assistant: ${o.assistantUrl}`);
  console.log('\nExternal demo page written to demo/external-site.html (open it in a browser).');
  await pool.end();
}
