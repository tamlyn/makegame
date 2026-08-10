/**
 * The craft service.
 *
 * Small on purpose: one endpoint that matters, plus health and a stats route
 * that makes the cache hit rate visible during playtesting — which is the thing
 * the plan's cost model actually turns on.
 */

import Fastify from 'fastify';
import cors from '@fastify/cors';
import { join } from 'node:path';
import { RecipeCache } from './cache.js';
import { OpenAIGenerator } from './llm.js';
import { CraftRequestError, CraftService } from './craft.js';

const PORT = Number(process.env.PORT ?? 8787);
const DB_PATH = process.env.CRAFT_DB ?? join(process.cwd(), 'data', 'recipes.db');

async function start(): Promise<void> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.error('OPENAI_API_KEY is not set. Put it in .env at the repo root.');
    process.exit(1);
  }

  const cache = new RecipeCache(DB_PATH);
  const service = new CraftService(cache, new OpenAIGenerator(apiKey));

  const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'info' } });
  await app.register(cors, { origin: true });

  app.get('/health', async () => ({ ok: true, cached_recipes: cache.count() }));

  app.post('/craft', async (request, reply) => {
    try {
      const outcome = await service.craft(request.body);
      if (outcome.notes.length) {
        request.log.info({ item: outcome.item.id, notes: outcome.notes }, 'craft adjustments');
      }
      return outcome;
    } catch (error) {
      if (error instanceof CraftRequestError) {
        return reply.status(error.status).send({ error: error.message });
      }
      request.log.error({ err: error }, 'craft failed');
      return reply.status(502).send({ error: 'The workbench is not responding. Try again.' });
    }
  });

  await app.listen({ port: PORT, host: '0.0.0.0' });
  app.log.info(`craft cache holds ${cache.count()} recipes at ${DB_PATH}`);
}

void start();
