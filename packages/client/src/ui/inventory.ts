/**
 * Inventory: the hotbar strip and the full pack sheet.
 *
 * Both views render the same Container contents, so there is no second source
 * of truth about what the player is carrying — the ECS is it.
 */

import type { Entity, World } from '../ecs/world.js';
import { contentsOf, totalValue } from '../systems/actions.js';
import { iconUrl } from '../render/sprites.js';
import { hideTooltip, showTooltip } from './tooltip.js';

const HOTBAR_SLOTS = 8;
const PACK_SLOTS = 24;

export interface InventoryHandlers {
  /** Left click: select as the held item, or send to the workbench when it is open. */
  onSelect(entity: Entity): void;
  /** Whether a click should route to the workbench instead of selecting. */
  isCollecting(): boolean;
}

export class InventoryUi {
  private readonly hotbar = document.getElementById('hotbar')!;
  private readonly grid = document.getElementById('inventory-grid')!;
  private readonly sheet = document.getElementById('inventory')!;
  private readonly worth = document.getElementById('inventory-worth')!;

  selected?: number;
  /** Ids crafted this session, so they can be flagged as new in the UI. */
  readonly fresh = new Set<string>();

  constructor(
    private readonly world: World,
    private readonly player: Entity,
    private readonly handlers: InventoryHandlers,
  ) {}

  get selectedEntity(): Entity | undefined {
    if (this.selected === undefined) return undefined;
    const entity = this.world.get(this.selected);
    if (!entity || entity.dead) {
      this.selected = undefined;
      return undefined;
    }
    return entity;
  }

  toggle(): void {
    this.sheet.classList.toggle('hidden');
    this.render();
  }

  render(): void {
    const items = contentsOf(this.world, this.player);
    this.fill(this.hotbar, items.slice(0, HOTBAR_SLOTS), HOTBAR_SLOTS);
    if (!this.sheet.classList.contains('hidden')) {
      this.fill(this.grid, items, PACK_SLOTS);
      this.worth.textContent = `${totalValue(this.world, this.player)} coin`;
    }
  }

  private fill(container: HTMLElement, items: Entity[], slots: number): void {
    container.replaceChildren();
    for (let i = 0; i < slots; i++) {
      const entity = items[i];
      container.append(entity ? this.slot(entity) : emptySlot());
    }
  }

  private slot(entity: Entity): HTMLElement {
    const def = this.world.def(entity);
    const node = document.createElement('div');
    node.className = 'slot';
    if (entity.id === this.selected) node.classList.add('selected');

    const icon = document.createElement('img');
    icon.src = iconUrl(def);
    icon.alt = def.name;
    node.append(icon);

    if (entity.count > 1) {
      const count = document.createElement('span');
      count.className = 'count';
      count.textContent = String(entity.count);
      node.append(count);
    }
    if (this.fresh.has(def.id)) {
      const pip = document.createElement('span');
      pip.className = 'fresh';
      node.append(pip);
    }

    // A durability-worn tool should look worn.
    const maxDurability = def.components.Tool?.durability as number | undefined;
    if (maxDurability && entity.state.durability !== undefined) {
      node.style.opacity = String(0.55 + 0.45 * (entity.state.durability / maxDurability));
    }

    node.addEventListener('click', () => {
      if (this.handlers.isCollecting()) {
        this.handlers.onSelect(entity);
      } else {
        this.selected = this.selected === entity.id ? undefined : entity.id;
        this.handlers.onSelect(entity);
      }
      this.render();
    });
    node.addEventListener('mousemove', (event) => showTooltip(def, event.clientX, event.clientY));
    node.addEventListener('mouseleave', hideTooltip);
    return node;
  }
}

function emptySlot(): HTMLElement {
  const node = document.createElement('div');
  node.className = 'slot empty';
  return node;
}
