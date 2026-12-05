// Keyboard and mouse for Vela Drift. Held keys thrust the ship; the mouse sets a waypoint with
// a click and thrusts toward the cursor while held. One-shot presses (confirm, pause, scan,
// restart, mute) are queued as bit flags and taken once by the loop, so a press between two
// frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;
export const ACTION_RESTART = 8;
export const ACTION_MUTE = 16;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const SCAN = new Set(['KeyE', 'KeyF']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);
const BRAKE = new Set(['Space']);
const BOOST = new Set(['ShiftLeft', 'ShiftRight']);

export function createInput(canvas, toWorld) {
  const held = { up: false, down: false, left: false, right: false, brake: false, boost: false };
  let actions = 0;
  let pointerHeld = false;
  let pointerWorld = null;
  let waypoint = null;

  function press(code, down) {
    if (UP.has(code)) held.up = down;
    else if (DOWN.has(code)) held.down = down;
    else if (LEFT.has(code)) held.left = down;
    else if (RIGHT.has(code)) held.right = down;
    else if (BRAKE.has(code)) held.brake = down;
    else if (BOOST.has(code)) held.boost = down;
    else return false;
    return true;
  }

  window.addEventListener('keydown', (event) => {
    if (press(event.code, true)) { event.preventDefault(); return; }
    if (event.repeat) return;
    if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else if (SCAN.has(event.code)) actions |= ACTION_SCAN;
    else if (RESTART.has(event.code)) actions |= ACTION_RESTART;
    else if (MUTE.has(event.code)) actions |= ACTION_MUTE;
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => { press(event.code, false); });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = held.brake = held.boost = false;
    pointerHeld = false;
  });

  canvas.addEventListener('pointermove', (event) => {
    pointerWorld = toWorld(event.clientX, event.clientY);
  });
  canvas.addEventListener('pointerdown', (event) => {
    pointerWorld = toWorld(event.clientX, event.clientY);
    pointerHeld = true;
    waypoint = pointerWorld;
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('pointerup', () => { pointerHeld = false; });

  return {
    held,
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Where the mouse last clicked, in world coordinates, or null. */
    waypoint() { return waypoint; },
    clearWaypoint() { waypoint = null; },
    /** While the mouse is held, thrust toward this world point; null when not held. */
    mouseThrust() { return pointerHeld ? pointerWorld : null; },
  };
}
