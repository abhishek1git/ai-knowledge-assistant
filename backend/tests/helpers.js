import PDFDocument from 'pdfkit';
import { createApp } from '../src/app.js';

export async function startServer() {
  const server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, close: () => new Promise((r) => server.close(r)) };
}

export const api = (base) => async (method, path, { token, json, form } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(json ? { 'Content-Type': 'application/json' } : {}) },
    body: json ? JSON.stringify(json) : form,
  });
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body };
};

export const pdfBuffer = (pages = ['Hello world. This is a test document about quokkas and marsupials.']) =>
  new Promise((resolve) => {
    const doc = new PDFDocument();
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    pages.forEach((t, i) => { if (i) doc.addPage(); doc.text(t); });
    doc.end();
  });

export const uploadForm = (buffer, name = 'doc.pdf') => {
  const fd = new FormData();
  fd.append('file', new Blob([buffer], { type: 'application/pdf' }), name);
  return fd;
};
