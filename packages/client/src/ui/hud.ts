/**
 * HUD: vitals, the clock, and the rolling event log.
 *
 * The log is how emergent behaviour becomes visible — without it, a fire
 * spreading two screens away is invisible and the systems feel inert.
 */

import type { World } from '../ecs/world.js';
import type { Entity } from '../ecs/world.js';
import { DAY_LENGTH_S } from '../systems/lighting.js';
import { MAX_VITAL } from '../systems/vitals.js';
import { escapeHtml } from './tooltip.js';

const MAX_LINES = 6;

export class Hud {
  private readonly log = document.getElementById('log')!;
  private readonly phase = document.getElementById('clock-phase')!;
  private readonly dayLabel = document.getElementById('clock-day')!;
  private readonly bars = {
    hunger: document.getElementById('bar-hunger')!,
    thirst: document.getElementById('bar-thirst')!,
    health: document.getElementById('bar-health')!,
  };

  update(world: World, player: Entity): void {
    for (const event of world.drainEvents()) this.push(event.text, event.tone);

    const vitals = player.state.vitals;
    if (vitals) {
      this.bars.hunger.style.width = `${(vitals.hunger / MAX_VITAL) * 100}%`;
      this.bars.thirst.style.width = `${(vitals.thirst / MAX_VITAL) * 100}%`;
      this.bars.health.style.width = `${(vitals.health / MAX_VITAL) * 100}%`;
    }

    const day = Math.floor(world.elapsed / DAY_LENGTH_S) + 1;
    const fraction = (world.elapsed % DAY_LENGTH_S) / DAY_LENGTH_S;
    this.phase.textContent = describePhase(fraction);
    this.dayLabel.textContent = `Day ${day}`;
  }

  push(text: string, tone: 'info' | 'good' | 'bad' = 'info'): void {
    const line = document.createElement('p');
    line.className = tone;
    line.innerHTML = escapeHtml(text);
    this.log.append(line);
    while (this.log.childElementCount > MAX_LINES) this.log.firstElementChild!.remove();
    // Older lines dim so the newest reads first.
    [...this.log.children].forEach((child, index, all) => {
      child.classList.toggle('fade', index < all.length - 2);
    });
  }
}

function describePhase(fraction: number): string {
  if (fraction < 0.1) return 'Midnight';
  if (fraction < 0.28) return 'Before dawn';
  if (fraction < 0.42) return 'Morning';
  if (fraction < 0.58) return 'Midday';
  if (fraction < 0.72) return 'Afternoon';
  if (fraction < 0.88) return 'Dusk';
  return 'Night';
}
