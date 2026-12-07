import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../sample-data');

export const loadSampleOrgs = () =>
  JSON.parse(fs.readFileSync(path.join(dir, 'organizations.json'), 'utf8')).map((o) => ({ ...o, pdfPath: path.join(dir, o.pdfDir) }));

export const loadQuestions = () => JSON.parse(fs.readFileSync(path.join(dir, 'questions.json'), 'utf8'));
