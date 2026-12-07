import Anthropic from '@anthropic-ai/sdk';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

const client = env.ANTHROPIC_API_KEY
  ? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: 30_000, maxRetries: 1 })
  : null;

export const llmAvailable = () => Boolean(client);

/** Single choke point for all LLM calls. Maps provider failures to a stable AppError. */
export async function complete({ model, system, user, maxTokens = 800, temperature = 0 }) {
  if (!client) throw new AppError(503, 'LLM_UNAVAILABLE', 'The language model is not configured.');
  try {
    const res = await client.messages.create({
      model,
      max_tokens: maxTokens,
      temperature,
      system,
      messages: [{ role: 'user', content: user }],
    });
    return res.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
  } catch (err) {
    console.error('LLM call failed:', err?.status, err?.message);
    throw new AppError(503, 'LLM_UNAVAILABLE', 'The language model is temporarily unavailable.');
  }
}
