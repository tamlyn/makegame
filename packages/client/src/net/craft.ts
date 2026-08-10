/**
 * Talks to the craft service.
 *
 * The client never validates or clamps what comes back — that is the server's
 * job, and duplicating it here would let the two drift. All this does is get
 * the definition into the registry so the ECS can instantiate it.
 */

import type { ItemDefinition, Verb } from '@iso/shared';
import { registerCrafted, type Definition } from '../ecs/registry.js';

const BASE = import.meta.env.VITE_CRAFT_API ?? 'http://localhost:8787';

export interface CraftResponse {
  item: ItemDefinition;
  /** True when the recipe had been made before, by anyone. */
  cached: boolean;
  /** Server-side adjustments, surfaced in dev so balance problems are visible. */
  notes?: string[];
}

export class CraftError extends Error {}

export async function requestCraft(ingredientIds: string[], verb: Verb, target?: string): Promise<CraftResponse & { def: Definition }> {
  let response: Response;
  try {
    response = await fetch(`${BASE}/craft`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ingredient_ids: ingredientIds, verb, target }),
    });
  } catch {
    throw new CraftError('Cannot reach the workbench service. Is the server running?');
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new CraftError(detail.slice(0, 200) || `Craft failed (${response.status})`);
  }

  const body = (await response.json()) as CraftResponse;
  const def = registerCrafted({ ...body.item, kind: 'item' });
  return { ...body, def };
}
