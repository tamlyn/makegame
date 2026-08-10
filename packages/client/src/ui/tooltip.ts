/**
 * Item tooltips.
 *
 * The component list is rendered generically from the vocabulary rather than
 * from a table of hand-written descriptions, so an LLM-crafted item explains
 * itself the moment it exists — including components the base library never uses.
 */

import { VOCABULARY, type ComponentName, type Effect } from '@iso/shared';
import type { Definition } from '../ecs/registry.js';

const element = document.getElementById('tooltip')!;

function formatValue(value: unknown): string {
  if (Array.isArray(value)) {
    if (value.length === 0) return 'any';
    if (typeof value[0] === 'object' && value[0] && 'type' in (value[0] as object)) {
      return (value as Effect[]).map((e) => `${e.type} ${e.magnitude} for ${e.duration_s}s`).join(', ');
    }
    return value.map((v) => String(v).replace(/_/g, ' ')).join(', ');
  }
  if (value && typeof value === 'object' && 'w' in (value as object)) {
    const f = value as { w: number; h: number };
    return `${f.w}x${f.h}`;
  }
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  return String(value).replace(/_/g, ' ');
}

/** One line per component, with its fields inline. */
export function describeComponents(def: Definition): string {
  const rows: string[] = [];
  for (const [name, bag] of Object.entries(def.components) as [ComponentName, Record<string, unknown>][]) {
    if (!VOCABULARY[name] || !bag) continue;
    if (name === 'Flavor') continue; // shown as prose instead
    const fields = Object.entries(bag)
      .filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0 && name !== 'Container'))
      .map(([field, value]) => `${field.replace(/_/g, ' ')} ${formatValue(value)}`)
      .join(', ');
    rows.push(`<li><b>${name}</b>${fields ? ` — ${fields}` : ''}</li>`);
  }
  return rows.length ? `<ul>${rows.join('')}</ul>` : '';
}

export function showTooltip(def: Definition, x: number, y: number): void {
  const flavour = def.components.Flavor?.misc_text as string | undefined;
  element.innerHTML = `
    <h3>${escapeHtml(def.name)}</h3>
    <span class="rarity">${def.rarity} ${def.category}</span>
    <p>${escapeHtml(def.description)}</p>
    ${describeComponents(def)}
    ${flavour ? `<p>${escapeHtml(flavour)}</p>` : ''}
    ${def.origin ? `<div class="origin">Crafted from ${def.origin.ingredients.map((i) => i.replace(/_/g, ' ')).join(' + ')}</div>` : ''}
  `;
  element.classList.remove('hidden');
  // Flip to the other side of the cursor when it would run off screen.
  const rect = element.getBoundingClientRect();
  element.style.left = `${Math.min(x + 14, window.innerWidth - rect.width - 8)}px`;
  element.style.top = `${Math.min(y + 14, window.innerHeight - rect.height - 8)}px`;
}

export function hideTooltip(): void {
  element.classList.add('hidden');
}

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
