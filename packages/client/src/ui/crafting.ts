/**
 * The workbench.
 *
 * Two or three ingredients plus a verb go out; an item definition comes back and
 * lands in the pack. The interesting property is what is *not* here: no mapping
 * from results to behaviour. Whatever the server sends is instantiated by the
 * same `give` call that hands out a berry.
 */

import { VERBS, type Verb } from '@iso/shared';
import type { Entity, World } from '../ecs/world.js';
import { getDef, type Definition } from '../ecs/registry.js';
import { give, take } from '../systems/actions.js';
import { iconUrl } from '../render/sprites.js';
import { requestCraft, CraftError } from '../net/craft.js';
import { escapeHtml, hideTooltip, showTooltip } from './tooltip.js';

/** use_on needs a world target, which the workbench has no way to pick. */
const BENCH_VERBS: Verb[] = VERBS.filter((v) => v !== 'use_on');

const VERB_HINTS: Record<Verb, string> = {
  combine: 'Put things together and see what holds.',
  cook: 'Heat changes things, usually for the better.',
  grind: 'Break it down to its useful parts.',
  use_on: 'Use the held item on something in the world.',
};

export class CraftingUi {
  private readonly sheet = document.getElementById('crafting')!;
  private readonly verbRow = document.getElementById('craft-verbs')!;
  private readonly slotRow = document.getElementById('craft-slots')!;
  private readonly hint = document.getElementById('craft-hint')!;
  private readonly button = document.getElementById('craft-go') as HTMLButtonElement;
  private readonly result = document.getElementById('craft-result')!;

  private verb: Verb = 'combine';
  /** Entity ids staged for crafting, in click order. */
  private staged: number[] = [];
  private busy = false;

  constructor(
    private readonly world: World,
    private readonly player: Entity,
    private readonly onChanged: () => void,
    private readonly onMessage: (text: string, tone: 'info' | 'good' | 'bad') => void,
    private readonly onDiscovered: (def: Definition) => void,
  ) {
    this.buildVerbs();
    this.button.addEventListener('click', () => void this.craft());
    this.render();
  }

  get isOpen(): boolean {
    return !this.sheet.classList.contains('hidden');
  }

  toggle(): void {
    this.sheet.classList.toggle('hidden');
    if (!this.isOpen) this.clear();
    this.render();
  }

  /** Called by the inventory when a slot is clicked while the bench is open. */
  stage(entity: Entity): void {
    if (this.busy) return;
    const at = this.staged.indexOf(entity.id);
    if (at !== -1) this.staged.splice(at, 1);
    else if (this.staged.length < 3) this.staged.push(entity.id);
    this.render();
  }

  private clear(): void {
    this.staged = [];
    this.result.classList.add('hidden');
  }

  private buildVerbs(): void {
    for (const verb of BENCH_VERBS) {
      const button = document.createElement('button');
      button.textContent = verb;
      button.addEventListener('click', () => {
        this.verb = verb;
        this.render();
      });
      this.verbRow.append(button);
    }
  }

  private stagedEntities(): Entity[] {
    return this.staged
      .map((id) => this.world.get(id))
      .filter((e): e is Entity => !!e && !e.dead);
  }

  private render(): void {
    [...this.verbRow.children].forEach((child, i) => {
      child.classList.toggle('on', BENCH_VERBS[i] === this.verb);
    });

    const entities = this.stagedEntities();
    this.staged = entities.map((e) => e.id);

    this.slotRow.replaceChildren();
    for (let i = 0; i < 3; i++) {
      const entity = entities[i];
      const node = document.createElement('div');
      node.className = entity ? 'slot' : 'slot empty';
      if (entity) {
        const def = this.world.def(entity);
        const icon = document.createElement('img');
        icon.src = iconUrl(def);
        icon.alt = def.name;
        node.append(icon);
        node.addEventListener('click', () => this.stage(entity));
        node.addEventListener('mousemove', (event) => showTooltip(def, event.clientX, event.clientY));
        node.addEventListener('mouseleave', hideTooltip);
      }
      this.slotRow.append(node);
    }

    this.hint.textContent = entities.length < 2
      ? `${VERB_HINTS[this.verb]} Pick ${2 - entities.length} more from your pack.`
      : `${this.verb} ${entities.map((e) => this.world.def(e).name).join(' + ')}`;

    this.button.disabled = this.busy || entities.length < 2;
    this.button.classList.toggle('busy', this.busy);
    this.button.textContent = this.busy ? 'Working…' : 'Make something';
  }

  private async craft(): Promise<void> {
    const entities = this.stagedEntities();
    if (entities.length < 2 || this.busy) return;

    this.busy = true;
    this.render();
    const ingredientIds = entities.map((e) => e.def);

    try {
      const { def, cached, notes } = await requestCraft(ingredientIds, this.verb);

      // Only consume the ingredients once the server has actually produced something.
      for (const entity of entities) {
        const taken = take(this.world, this.player, entity, 1);
        if (taken) this.world.kill(taken);
      }
      const leftOver = give(this.world, this.player, def.id, 1);
      if (leftOver > 0) {
        this.world.spawn(def.id, { ...this.player.pos! });
        this.onMessage(`Your pack is full — ${def.name} dropped at your feet.`, 'bad');
      }

      this.onDiscovered(def);
      this.showResult(def, cached);
      this.onMessage(`${cached ? 'Recalled' : 'Discovered'} ${def.name}.`, 'good');
      if (notes?.length) console.info('[craft] server adjustments:', notes);
      this.staged = [];
    } catch (error) {
      const message = error instanceof CraftError ? error.message : 'The workbench refused.';
      this.onMessage(message, 'bad');
    } finally {
      this.busy = false;
      this.render();
      this.onChanged();
    }
  }

  private showResult(def: Definition, cached: boolean): void {
    this.result.classList.remove('hidden');
    this.result.innerHTML = `
      <img src="${iconUrl(def)}" alt="">
      <div>
        <h3>${escapeHtml(def.name)}</h3>
        <p>${escapeHtml(def.description)}</p>
        ${cached ? '<span class="cached">from the recipe cache</span>' : ''}
      </div>
    `;
  }
}

/**
 * The `use_on` path: an item used against a world tile rather than another item.
 * Lives here so both crafting routes share one result-handling shape.
 */
export async function craftUseOn(
  world: World,
  player: Entity,
  held: Entity,
  targetDefId: string,
  onMessage: (text: string, tone: 'info' | 'good' | 'bad') => void,
  onDiscovered: (def: Definition) => void,
): Promise<void> {
  const heldDef = world.def(held);
  const targetDef = getDef(targetDefId);
  onMessage(`Trying ${heldDef.name} on ${targetDef.name}…`, 'info');
  try {
    const { def, cached } = await requestCraft([held.def], 'use_on', targetDefId);
    const taken = take(world, player, held, 1);
    if (taken) world.kill(taken);
    give(world, player, def.id, 1);
    onDiscovered(def);
    onMessage(`${cached ? 'Recalled' : 'Discovered'} ${def.name}.`, 'good');
  } catch (error) {
    onMessage(error instanceof CraftError ? error.message : 'Nothing came of it.', 'bad');
  }
}
