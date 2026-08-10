/**
 * The recipe cache.
 *
 * Determinism is the whole economic argument in the plan: the first player to
 * try a combination pays for the generation, everybody else gets it free and
 * instantly, and the cost per recipe amortises toward nothing. That only works
 * if the key is canonical and the store is durable.
 *
 * SQLite via node:sqlite rather than Postgres — this is a single-node dev
 * service, and the schema is small enough that swapping the driver later is a
 * contained change. See the note in README about what M4 would need instead.
 */

import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { ItemDefinition } from '@iso/shared';

export type ModerationStatus = 'approved' | 'rejected';

export interface CachedRecipe {
  recipeKey: string;
  canonical: string;
  item: ItemDefinition;
  moderation: ModerationStatus;
  createdAt: number;
}

export class RecipeCache {
  private readonly db: DatabaseSync;

  constructor(path: string) {
    mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS recipes (
        recipe_key TEXT PRIMARY KEY,
        canonical  TEXT NOT NULL,
        item_id    TEXT NOT NULL,
        definition TEXT NOT NULL,
        moderation TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS recipes_item_id ON recipes (item_id);
    `);
  }

  get(recipeKey: string): CachedRecipe | undefined {
    const row = this.db
      .prepare('SELECT * FROM recipes WHERE recipe_key = ?')
      .get(recipeKey) as Record<string, string | number> | undefined;
    if (!row) return undefined;
    return {
      recipeKey: String(row.recipe_key),
      canonical: String(row.canonical),
      item: JSON.parse(String(row.definition)) as ItemDefinition,
      moderation: String(row.moderation) as ModerationStatus,
      createdAt: Number(row.created_at),
    };
  }

  put(recipeKey: string, canonical: string, item: ItemDefinition, moderation: ModerationStatus): void {
    this.db
      .prepare(
        `INSERT INTO recipes (recipe_key, canonical, item_id, definition, moderation, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(recipe_key) DO UPDATE SET
           definition = excluded.definition,
           moderation = excluded.moderation`,
      )
      .run(recipeKey, canonical, item.id, JSON.stringify(item), moderation, Date.now());
  }

  /**
   * Ids already taken by cached items, so a second "Ember Jam" from different
   * ingredients does not collide with the first in the client registry.
   */
  itemIdExists(itemId: string): boolean {
    const row = this.db.prepare('SELECT 1 FROM recipes WHERE item_id = ? LIMIT 1').get(itemId);
    return row !== undefined;
  }

  /** Lets a previously crafted item be used as an ingredient in a later craft. */
  getByItemId(itemId: string): ItemDefinition | undefined {
    const row = this.db
      .prepare("SELECT definition FROM recipes WHERE item_id = ? AND moderation = 'approved' LIMIT 1")
      .get(itemId) as { definition: string } | undefined;
    return row ? (JSON.parse(row.definition) as ItemDefinition) : undefined;
  }

  count(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS n FROM recipes').get() as { n: number };
    return Number(row.n);
  }

  /** Supports the M4 admin purge; harmless to have now and awkward to retrofit. */
  purge(recipeKey: string): void {
    this.db.prepare('DELETE FROM recipes WHERE recipe_key = ?').run(recipeKey);
  }

  close(): void {
    this.db.close();
  }
}
