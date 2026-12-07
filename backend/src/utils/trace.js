import { performance } from 'node:perf_hooks';

/**
 * Lightweight execution trace. Every pipeline step is tagged with the kind of component that ran it:
 *   app      application logic (routing, combining)
 *   db       PostgreSQL retrieval
 *   system1  fast deterministic decision models
 *   llm      generative model call
 * The trace contains architecture/data-flow facts only, never model reasoning text.
 */
export function createTrace() {
  const steps = [];
  const t0 = performance.now();

  return {
    steps,
    async run(name, kind, fn, describe) {
      const s = performance.now();
      try {
        const result = await fn();
        steps.push({ name, kind, status: 'ok', ms: Math.round(performance.now() - s), detail: describe?.(result) });
        return result;
      } catch (err) {
        steps.push({ name, kind, status: 'error', ms: Math.round(performance.now() - s), detail: err.message });
        throw err;
      }
    },
    note(name, kind, detail, status = 'ok') {
      steps.push({ name, kind, status, ms: 0, detail });
    },
    totalMs: () => Math.round(performance.now() - t0),
  };
}
