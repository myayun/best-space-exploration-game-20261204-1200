// Boot and the one loop for Vela Drift: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints the chart. Five screens: title, play, paused,
// chart complete, ship lost. Keyboard thrusts, the mouse steers and sets waypoints, E scans.
//
// ?seed=N fixes the reach. ?shot=start|play|scan|end (with &seed=N) stages that scene
// instead of running the loop, paints it until the camera settles, and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_DISCOVERY, EVENT_HIT, EVENT_LOSE, EVENT_LOW_FUEL, EVENT_SCAN_START, EVENT_WIN, createWorld,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_SCAN, createInput,
} from './input.js';
import { createRenderer, SCREEN_LOST, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, createRandom(seed ^ 0x9e3779b9));
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, world, null);
    painted += 1;
    // Forty paints let the camera ease onto the staged ship before the shutter.
    if (painted < 40) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => renderer.toWorld(x, y));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startVoyage() {
    world.reset();
    input.clearWaypoint();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Under way. Chart 8 sites, then dock at Haven.');
  }

  function finishVoyage(won) {
    screen = won ? SCREEN_WON : SCREEN_LOST;
    if (world.state.data > best) {
      best = world.state.data;
      saveBest(best);
    }
    if (won) audio.win();
    else audio.lose();
    announce(won
      ? `Chart complete. Survey data ${world.state.data}.`
      : `Ship lost. Survey data ${world.state.data}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      announce(audio.toggleMute() ? 'Sound off.' : 'Sound on.');
    }
    if ((actions & ACTION_CONFIRM) && (screen === SCREEN_TITLE || screen === SCREEN_WON || screen === SCREEN_LOST)) {
      startVoyage();
    } else if ((actions & ACTION_RESTART) && screen !== SCREEN_TITLE) {
      startVoyage();
    } else if ((actions & ACTION_PAUSE) && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if ((actions & (ACTION_PAUSE | ACTION_CONFIRM)) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Under way.');
    }
    return actions;
  }

  function controlFromInput(actions) {
    const held = input.held;
    let ax = (held.right ? 1 : 0) - (held.left ? 1 : 0);
    let ay = (held.down ? 1 : 0) - (held.up ? 1 : 0);
    const mouse = input.mouseThrust();
    if (mouse && screen === SCREEN_PLAY) {
      const dx = mouse.x - world.state.ship.x;
      const dy = mouse.y - world.state.ship.y;
      const len = Math.hypot(dx, dy);
      if (len > 24) { ax = dx / len; ay = dy / len; }
    }
    const len = Math.hypot(ax, ay);
    if (len > 1) { ax /= len; ay /= len; }
    return {
      ax, ay,
      boost: held.boost,
      brake: held.brake,
      scanPressed: (actions & ACTION_SCAN) !== 0,
    };
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { ax: 0, ay: 0, boost: false, brake: false, scanPressed: false });
      return;
    }
    const events = world.step(STEP, controlFromInput(actions));
    if (events & EVENT_SCAN_START) audio.scanStart();
    if (events & EVENT_DISCOVERY) {
      audio.discovery();
      announce(`Charted. ${world.state.discoveries} sites. Survey data ${world.state.data}.`);
    }
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_LOW_FUEL) {
      audio.lowFuel();
      announce('Low fuel.');
    }
    if (events & EVENT_WIN) finishVoyage(true);
    else if (events & EVENT_LOSE) finishVoyage(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      let first = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(first ? actions : 0);
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, world, input.waypoint());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Vela Drift. Press Space or click to depart.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
