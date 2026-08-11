/**
 * Entry point: builds the world, wires input to the action systems, and runs
 * the frame loop.
 *
 * The loop separates rendering (every frame) from simulation (fixed 4Hz ticks),
 * because nothing in the component vocabulary needs to be resolved at 60Hz and
 * a fixed step keeps burn timers and growth honest regardless of frame rate.
 */

import { Application } from 'pixi.js';

import { tileAt, type Point } from './iso.js';
import { generateWorld } from './game/worldgen.js';
import { Player, type MoveKey } from './game/player.js';
import { Scene } from './render/scene.js';
import { loadSprites } from './render/sprites.js';
import { loadCharacter } from './render/character.js';
import { Simulation } from './systems/index.js';
import { DAY_LENGTH_S } from './systems/lighting.js';
import { consume, dropAt, give, pickUp, useOn } from './systems/actions.js';
import { Hud } from './ui/hud.js';
import { InventoryUi } from './ui/inventory.js';
import { CraftingUi, craftUseOn } from './ui/crafting.js';
import { hideTooltip, showTooltip } from './ui/tooltip.js';
import type { Definition } from './ecs/registry.js';

const KEY_TO_MOVE: Record<string, MoveKey> = {
  w: 'up', arrowup: 'up',
  s: 'down', arrowdown: 'down',
  a: 'left', arrowleft: 'left',
  d: 'right', arrowright: 'right',
};

/** Enough to make the first few crafts possible without a scavenger hunt. */
const STARTING_KIT: [string, number][] = [
  ['torch', 2],
  ['watering_can', 1],
  ['knife', 1],
  ['hatchet', 1],
  ['stick', 6],
  ['stone', 6],
  ['fibre', 4],
  ['berry', 5],
  ['berry_seed', 3],
];

async function main(): Promise<void> {
  const app = new Application();
  await app.init({
    background: '#10141f',
    resizeTo: window,
    antialias: false,
    roundPixels: true,
  });
  document.getElementById('stage')!.append(app.canvas);

  await Promise.all([loadSprites(), loadCharacter()]);

  const { world, spawn } = generateWorld();
  // Start mid-morning. Opening on a black screen is a poor first impression,
  // and dusk arriving later is what makes the light sources feel earned.
  world.elapsed = DAY_LENGTH_S * 0.33;
  const player = new Player(world, spawn);
  const sim = new Simulation(world);
  const scene = new Scene(world);
  scene.sync();
  scene.addOverlay(player.glow.sprite);
  scene.addOverlay(player.sprite);
  app.stage.addChild(scene.root);

  for (const [id, count] of STARTING_KIT) give(world, player.entity, id, count);

  const hud = new Hud();
  const crafting = new CraftingUi(
    world,
    player.entity,
    () => inventory.render(),
    (text, tone) => hud.push(text, tone),
    (def) => onDiscovered(def),
  );
  const inventory = new InventoryUi(world, player.entity, {
    isCollecting: () => crafting.isOpen,
    onSelect: (entity) => {
      if (crafting.isOpen) crafting.stage(entity);
    },
  });
  inventory.render();

  function onDiscovered(def: Definition): void {
    inventory.fresh.add(def.id);
    inventory.render();
  }

  // ── Input ─────────────────────────────────────────────────────────────────
  const held = new Set<MoveKey>();
  let cursor: Point | undefined;

  addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    const move = KEY_TO_MOVE[key];
    if (move) {
      held.add(move);
      event.preventDefault();
      return;
    }
    if (key === 'i' || key === 'tab') {
      inventory.toggle();
      event.preventDefault();
    } else if (key === 'c') {
      crafting.toggle();
    } else if (key === 'e') {
      const selected = inventory.selectedEntity;
      if (selected) {
        const result = consume(world, player.entity, selected);
        hud.push(result.message, result.ok ? 'good' : 'bad');
        inventory.render();
      }
    } else if (key === 'escape') {
      hideTooltip();
    }
  });

  addEventListener('keyup', (event) => {
    const move = KEY_TO_MOVE[event.key.toLowerCase()];
    if (move) held.delete(move);
  });
  addEventListener('blur', () => held.clear());

  app.canvas.addEventListener('mousemove', (event) => {
    const point = scene.screenToWorld(event.clientX, event.clientY);
    cursor = tileAt(point.x, point.y);
    const ground = world.groundAt(cursor.x, cursor.y);
    const occupant = world.occupantsAt(cursor.x, cursor.y)[0];
    const subject = occupant ?? ground;
    if (subject) showTooltip(world.def(subject), event.clientX, event.clientY);
    else hideTooltip();
  });
  app.canvas.addEventListener('mouseleave', () => {
    cursor = undefined;
    hideTooltip();
  });

  app.canvas.addEventListener('click', (event) => {
    if (!cursor) return;
    const selected = inventory.selectedEntity;

    if (event.shiftKey) {
      if (!selected) return hud.push('Nothing selected to put down.', 'bad');
      dropAt(world, player.entity, selected, cursor.x, cursor.y);
      inventory.render();
      return;
    }

    // A loose item on the ground is always a pickup, whatever is in hand.
    const loose = world.occupantsAt(cursor.x, cursor.y).find((e) => world.def(e).kind === 'item');
    if (loose) {
      pickUp(world, player.entity, loose);
      inventory.render();
      return;
    }

    const result = useOn(world, player.entity, selected, cursor.x, cursor.y);
    hud.push(result.message, result.ok ? 'good' : 'bad');
    inventory.render();
  });

  // Right click asks the LLM what the held item does to that tile.
  app.canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    if (!cursor) return;
    const selected = inventory.selectedEntity;
    const ground = world.groundAt(cursor.x, cursor.y);
    if (!selected || !ground) return hud.push('Select something, then right-click a tile.', 'bad');
    void craftUseOn(world, player.entity, selected, ground.def, (t, tone) => hud.push(t, tone), (def) => {
      onDiscovered(def);
      inventory.render();
    });
  });

  // ── Frame loop ────────────────────────────────────────────────────────────
  let lastTick = -1;
  app.ticker.add((ticker) => {
    const dt = Math.min(ticker.deltaMS / 1000, 0.1);

    player.move(held, dt);
    player.updateSprite(dt);
    sim.update(dt);

    scene.centreOn(player.pos, app.renderer.width, app.renderer.height);
    scene.setHighlight(cursor);

    // Scene bookkeeping follows the simulation, not the frame.
    if (world.elapsed !== lastTick) {
      lastTick = world.elapsed;
      scene.sync();
      scene.refreshPositions();
      scene.applyLighting(sim.light, world.elapsed);
      player.applyLighting(sim.light, world.elapsed);
      hud.update(world, player.entity);
      inventory.render();
    }
  });

  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-close]')) {
    button.addEventListener('click', () => {
      document.getElementById(button.dataset.close!)!.classList.add('hidden');
    });
  }

  hud.push('You wake somewhere unfamiliar. There is work to do.', 'info');
}

void main();
