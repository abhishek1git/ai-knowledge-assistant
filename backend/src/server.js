import { env } from './config/env.js';
import { createApp } from './app.js';
import { migrate } from './db/migrate.js';
import { llmAvailable } from './llm/client.js';

await migrate();
createApp().listen(env.PORT, () => {
  console.log(`API listening on http://localhost:${env.PORT}`);
  console.log(llmAvailable() ? 'LLM: enabled' : 'LLM: DISABLED (no ANTHROPIC_API_KEY) – running retrieval + System 1 only');
});
