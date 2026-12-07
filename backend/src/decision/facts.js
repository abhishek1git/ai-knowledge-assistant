/** Normalisation helpers shared by every System 1 model. */
export const normalizeKey = (k) =>
  String(k).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

export function coerce(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  if (typeof v === 'string') {
    const t = v.trim();
    if (t === '') return null;
    if (/^(true|yes)$/i.test(t)) return true;
    if (/^(false|no)$/i.test(t)) return false;
    const n = Number(t.replace(/[%$,]/g, ''));
    if (Number.isFinite(n) && /^[-+$]?[\d.,]+%?$/.test(t)) return n;
    return t;
  }
  return v;
}

export function normalizeFacts(raw = {}) {
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = normalizeKey(k);
    if (key) out[key] = coerce(v);
  }
  return out;
}

export const OPERATORS = ['>=', '>', '<=', '<', '==', '!=', 'in', 'not_in', 'between'];
