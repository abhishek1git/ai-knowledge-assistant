const STOP = new Set(('a an the and or but if of to in on at by for with about as into than then so is are was were be been being am do does did done have has had having i me my we our you your he she it its they them their this that these those ' +
  'what which who whom whose when where why how can could should would will shall may might must not no yes any some all each per ' +
  'there here from up down out over under again further once only own same too very just also tell please give me get want need know ' +
  'university company organization organisation').split(/\s+/));

/** Crude suffix stemmer. Only used for JS-side coverage matching; PostgreSQL does its own stemming. */
export function stem(w) {
  return w
    .replace(/(ies)$/, 'y')
    .replace(/(ing|edly|ed|es|s)$/, (m, _s, off) => (off >= 3 ? '' : m));
}

export const words = (text) => (text.toLowerCase().match(/[a-z][a-z0-9'-]*/g) || []).map((w) => w.replace(/'s$/, ''));

/** Distinctive, non-numeric question terms (numbers are user facts, not policy vocabulary). */
export function keyTerms(question) {
  const seen = new Set();
  const out = [];
  for (const w of words(question)) {
    if (STOP.has(w) || w.length < 3) continue;
    const s = stem(w);
    if (seen.has(s)) continue;
    seen.add(s);
    out.push({ word: w, stem: s });
  }
  return out.slice(0, 12);
}
