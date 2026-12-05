// The screenshot scenes behind ?shot=start|play|scan|end. Each one stages the real world —
// same physics, same fuel, same log — at a moment worth judging: the title over the chart,
// mid-flight with the instruments live, a scan in progress over Thalassa, and the completed
// chart brought home. One seed, one frame, every time.

import { DOCK, STEP } from './config.js';
import { SCREEN_LOST, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';

const IDLE = { ax: 0, ay: 0, boost: false, brake: false, scanPressed: false };

function run(world, seconds, control) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) world.step(STEP, control || IDLE);
}

function chart(world, ids) {
  const { state } = world;
  for (const id of ids) {
    const site = state.sites.find((s) => s.id === id);
    if (!site || site.scanned) continue;
    site.scanned = true;
    state.discoveries += 1;
    state.data += site.dataValue;
    world.log(`Charted ${site.name}: +${site.dataValue} data. ${site.note}`, 'good');
  }
}

function thrustToward(world, tx, ty, seconds, boost) {
  const { ship } = world.state;
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const len = Math.hypot(dx, dy) || 1;
  run(world, seconds, { ax: dx / len, ay: dy / len, boost: !!boost, brake: false, scanPressed: false });
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best score
 * to show. Any unknown name is the start scene.
 */
export function stageShot(name, world) {
  const { state } = world;
  world.reset();

  if (name === 'play') {
    run(world, 9);
    chart(world, ['verdance', 'cryon']);
    state.fuel = 67;
    state.hull = 92;
    // Under way from Cryon's neighbourhood toward Thalassa, drive lit, trail behind.
    state.ship.x = 760;
    state.ship.y = 1140;
    thrustToward(world, 980, 980, 1.6, false);
    world.log('Course set for Thalassa. Drift is free; the burn is not.', 'info');
    return { screen: SCREEN_PLAY, best: state.data + 140 };
  }

  if (name === 'scan') {
    run(world, 14);
    chart(world, ['verdance', 'cryon', 'pyrrha']);
    state.fuel = 59;
    state.hull = 88;
    const thalassa = state.sites.find((s) => s.id === 'thalassa');
    state.ship.x = thalassa.x - 128;
    state.ship.y = thalassa.y - 74;
    state.ship.vx = 18;
    state.ship.vy = 10;
    // One press of E, then hold position while the scanners run.
    world.step(STEP, { ...IDLE, scanPressed: true });
    run(world, 1.45);
    return { screen: SCREEN_PLAY, best: state.data + 140 };
  }

  if (name === 'end') {
    run(world, 20);
    chart(world, ['verdance', 'cryon', 'thalassa', 'pyrrha', 'sylvaris', 'cache-a', 'wreck', 'relay']);
    state.fuel = 31;
    state.hull = 78;
    state.ship.x = DOCK.x + 34;
    state.ship.y = DOCK.y + 12;
    state.ship.vx = -8;
    state.ship.vy = -3;
    run(world, 0.12);
    return { screen: state.won ? SCREEN_WON : SCREEN_PLAY, best: state.data };
  }

  // start: the title over the living chart, ship waiting at Haven Dock.
  run(world, 5);
  return { screen: SCREEN_TITLE, best: 0 };
}

export { SCREEN_LOST };
