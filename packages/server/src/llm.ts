/**
 * The OpenAI adapter.
 *
 * Kept behind an interface so the craft pipeline can be tested without a
 * network call or an API key — the interesting logic is validation, clamping
 * and balance, and none of that should need a live model to exercise.
 */

import OpenAI from 'openai';
import { ITEM_JSON_SCHEMA, type RawItem } from '@iso/shared';

export interface GenerationTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ItemGenerator {
  /** Returns unvalidated model output. Throwing is fine; the caller retries. */
  generate(system: string, turns: GenerationTurn[]): Promise<RawItem>;
  /** Second moderation opinion beyond the local blocklist. */
  moderate(text: string): Promise<{ flagged: boolean; reason?: string }>;
}

export class OpenAIGenerator implements ItemGenerator {
  private readonly client: OpenAI;

  constructor(
    apiKey: string,
    // A small model is the right default: the schema does the heavy lifting, and
    // per-recipe cost is the plan's whole economic argument. Override with
    // OPENAI_MODEL if generated items feel dull.
    private readonly model = process.env.OPENAI_MODEL ?? 'gpt-5.4-mini',
    private readonly moderationModel = process.env.OPENAI_MODERATION_MODEL ?? 'omni-moderation-latest',
  ) {
    this.client = new OpenAI({ apiKey });
  }

  async generate(system: string, turns: GenerationTurn[]): Promise<RawItem> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      // Some variety between recipes is desirable; too much and balance wanders.
      temperature: 0.8,
      messages: [{ role: 'system', content: system }, ...turns],
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'item_definition', strict: true, schema: ITEM_JSON_SCHEMA },
      },
    });

    const choice = response.choices[0];
    if (choice?.finish_reason === 'length') {
      throw new Error('Model output was truncated');
    }
    const content = choice?.message?.content;
    if (!content) throw new Error('Model returned no content');
    return JSON.parse(content) as RawItem;
  }

  async moderate(text: string): Promise<{ flagged: boolean; reason?: string }> {
    try {
      const result = await this.client.moderations.create({ model: this.moderationModel, input: text });
      const first = result.results[0];
      if (!first?.flagged) return { flagged: false };
      const categories = Object.entries(first.categories)
        .filter(([, on]) => on)
        .map(([name]) => name);
      return { flagged: true, reason: categories.join(', ') || 'flagged' };
    } catch {
      // A moderation outage must not take crafting down; the blocklist still ran.
      return { flagged: false };
    }
  }
}
