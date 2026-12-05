// The Silent Reach itself: ship flight with drift, fuel that makes every route a decision,
// scans that take time in range, asteroid fields, a drifting solar storm, Aurelia's gravity,
// and the win (chart 8 sites, dock at Haven) and losses (hull gone, or stranded with no fuel).
// No drawing and no browser in here: step() advances one fixed step and returns event flags.

import {
  ASTEROID_DAMAGE, DOCK, FUEL_CACHE_AMOUNT, GOAL_DISCOVERIES, SALVAGE, SCAN, SHIP, SITES,
  START, STORM_DAMAGE_PER_SECOND, WORLD, siteDataValue,
} from './config.js';
import { range } from './random.js';

export const EVENT_DISCOVERY = 1;
export const EVENT_SCAN_START = 2;
export const EVENT_HIT = 4;
export const EVENT_LOW_FUEL = 8;
export const EVENT_WIN = 16;
export const EVENT_LOSE = 32;
export const EVENT_DOCKED = 64;

const ASTEROID_COUNT = 46;
const PARTICLE_COUNT = 220;
const STRANDED_SECONDS = 3;
const LOW_FUEL_AT = 25;

function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export function createWorld(random) {
  const ship = {
    x: DOCK.x, y: DOCK.y, vx: 0, vy: 0, angle: -Math.PI / 2,
    thrusting: false, boosting: false, braking: false,
  };

  // Chartable places, copied so a reset can unscanned them without touching the config table.
  const sites = SITES.map((s) => ({ ...s, scanned: false, scanProgress: 0, dataValue: siteDataValue(s) }));

  // Asteroid fields: three loose clusters the chart must be flown around (or through, carefully).
  const asteroids = [];
  const clusters = [{ x: 1080, y: 700 }, { x: 1700, y: 1420 }, { x: 700, y: 1150 }];
  for (let i = 0; i < ASTEROID_COUNT; i += 1) {
    const c = clusters[i % clusters.length];
    const a = random() * Math.PI * 2;
    const d = random() * 230;
    asteroids.push({
      x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d,
      vx: range(random, -14, 14), vy: range(random, -14, 14),
      r: range(random, 10, 26), spin: range(random, -0.6, 0.6), angle: random() * Math.PI * 2,
      seed: random() * 1000,
    });
  }

  // The solar storm: a wide band that drifts slowly across the reach, biting hull inside it.
  const storm = { x: 1500, y: 950, r: 340, vx: -9, vy: 5 };

  // Pooled particles for engine trail, scan sparks and discovery bursts. Allocated once.
  const particles = [];
  for (let i = 0; i < PARTICLE_COUNT; i += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, kind: 0 });
  }

  const state = {
    ship, sites, asteroids, storm, particles,
    fuel: START.fuel, hull: START.hull, data: START.data,
    discoveries: 0, elapsed: 0, over: false, won: false, loseReason: '',
    scanning: null, scanProgress: 0,
    log: [],            // { t, text, tone } newest last; the renderer shows the tail
    chartRevealed: false,
    strandedTimer: 0, lowFuelWarned: false, dockHinted: false,
  };

  function log(text, tone) {
    state.log.push({ t: state.elapsed, text, tone: tone || 'info' });
    if (state.log.length > 40) state.log.shift();
  }

  function spawnParticle(x, y, vx, vy, life, size, kind) {
    for (const p of particles) {
      if (p.active) continue;
      p.active = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
      p.life = life; p.maxLife = life; p.size = size; p.kind = kind;
      return;
    }
  }

  function burst(x, y, count, speed, kind) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const s = range(random, speed * 0.3, speed);
      spawnParticle(x, y, Math.cos(a) * s, Math.sin(a) * s, range(random, 0.4, 1.1), range(random, 1.5, 3.5), kind);
    }
  }

  function reset() {
    ship.x = DOCK.x; ship.y = DOCK.y; ship.vx = 0; ship.vy = 0; ship.angle = -Math.PI / 2;
    ship.thrusting = false; ship.boosting = false; ship.braking = false;
    for (const s of sites) { s.scanned = false; s.scanProgress = 0; }
    for (const p of particles) p.active = false;
    state.fuel = START.fuel; state.hull = START.hull; state.data = START.data;
    state.discoveries = 0; state.elapsed = 0; state.over = false; state.won = false;
    state.loseReason = ''; state.scanning = null; state.scanProgress = 0;
    state.log.length = 0; state.chartRevealed = false;
    state.strandedTimer = 0; state.lowFuelWarned = false; state.dockHinted = false;
    storm.x = 1500; storm.y = 950;
    log('Departed Haven Dock. Chart 8 sites, then come home.', 'info');
    log('Fuel is the voyage: drift is free, thrust is not.', 'info');
  }

  /** The nearest unscanned site to the ship, or null when the chart is full. */
  function nearestSite() {
    let best = null;
    let bestDist = Infinity;
    for (const s of sites) {
      if (s.scanned) continue;
      const d = Math.hypot(s.x - ship.x, s.y - ship.y);
      if (d < bestDist) { bestDist = d; best = s; }
    }
    return best === null ? null : { site: best, dist: bestDist };
  }

  /** Fuel a straight burn to a point would roughly cost: the route-planning figure on the HUD. */
  function fuelToReach(x, y) {
    const d = Math.hypot(x - ship.x, y - ship.y);
    return (d / 210) * SHIP.fuelUse * 2.1; // burn out, burn to stop: about two burns
  }

  function finishScan(site) {
    site.scanned = true;
    site.scanProgress = 0;
    state.scanning = null;
    state.scanProgress = 0;
    state.discoveries += 1;
    state.data += site.dataValue;
    burst(site.x, site.y, 26, 130, 2);
    if (site.kind === 'cache') {
      state.fuel = Math.min(100, state.fuel + FUEL_CACHE_AMOUNT);
      log(`Charted ${site.name}: +${site.dataValue} data, +${FUEL_CACHE_AMOUNT} fuel salvaged.`, 'good');
    } else if (site.kind === 'wreck') {
      state.fuel = Math.min(100, state.fuel + SALVAGE.fuel);
      state.hull = Math.min(100, state.hull + SALVAGE.hull);
      log(`Charted ${site.name}: +${site.dataValue} data, salvage +${SALVAGE.fuel} fuel, +${SALVAGE.hull} hull.`, 'good');
    } else if (site.kind === 'anomaly') {
      state.hull = Math.max(0, state.hull - 12);
      log(`Charted ${site.name}: +${site.dataValue} data. The song cost 12 hull.`, 'warn');
    } else if (site.kind === 'relay') {
      state.chartRevealed = true;
      log(`Charted ${site.name}: +${site.dataValue} data. Full chart revealed.`, 'good');
    } else {
      log(`Charted ${site.name}: +${site.dataValue} data. ${site.note}`, 'good');
    }
    if (state.discoveries >= GOAL_DISCOVERIES && !state.dockHinted) {
      state.dockHinted = true;
      log('Chart complete. Bring it home to Haven Dock.', 'good');
    }
  }

  /**
   * One fixed step. `control` is { ax, ay } thrust direction (each -1..1, normalised by the
   * caller), `boost`, `brake`, and `scanPressed` for the E key's one-shot press.
   */
  function step(dt, control) {
    let events = 0;
    if (state.over) return events;
    state.elapsed += dt;

    // --- flight: thrust, drag, drift -------------------------------------------------------
    const speed = Math.hypot(ship.vx, ship.vy);
    const wantThrust = (control.ax !== 0 || control.ay !== 0) && state.fuel > 0;
    ship.thrusting = wantThrust;
    ship.boosting = wantThrust && control.boost;
    ship.braking = control.brake;
    if (wantThrust) {
      const power = ship.boosting ? SHIP.boostThrust : SHIP.thrust;
      ship.vx += control.ax * power * dt;
      ship.vy += control.ay * power * dt;
      state.fuel = Math.max(0, state.fuel - (ship.boosting ? SHIP.boostFuelUse : SHIP.fuelUse) * dt);
      // Engine trail behind the ship.
      const back = Math.atan2(control.ay, control.ax) + Math.PI;
      spawnParticle(
        ship.x + Math.cos(back) * 14, ship.y + Math.sin(back) * 14,
        Math.cos(back) * range(random, 40, 90) + ship.vx * 0.3,
        Math.sin(back) * range(random, 40, 90) + ship.vy * 0.3,
        range(random, 0.25, 0.6), range(random, 1.5, 3), ship.boosting ? 1 : 0,
      );
    }
    const drag = control.brake ? SHIP.brakeDamping : SHIP.damping;
    const keep = Math.max(0, 1 - drag * dt);
    ship.vx *= keep; ship.vy *= keep;
    const cap = ship.boosting ? SHIP.boostMaxSpeed : SHIP.maxSpeed;
    const nowSpeed = Math.hypot(ship.vx, ship.vy);
    if (nowSpeed > cap) { ship.vx = (ship.vx / nowSpeed) * cap; ship.vy = (ship.vy / nowSpeed) * cap; }
    if (nowSpeed > 12) ship.angle = angleLerp(ship.angle, Math.atan2(ship.vy, ship.vx), Math.min(1, SHIP.turnRate * dt));
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    // The reach has soft edges: the ship slides along them instead of leaving the chart.
    if (ship.x < SHIP.radius) { ship.x = SHIP.radius; ship.vx = Math.max(0, ship.vx); }
    if (ship.y < SHIP.radius) { ship.y = SHIP.radius; ship.vy = Math.max(0, ship.vy); }
    if (ship.x > WORLD.width - SHIP.radius) { ship.x = WORLD.width - SHIP.radius; ship.vx = Math.min(0, ship.vx); }
    if (ship.y > WORLD.height - SHIP.radius) { ship.y = WORLD.height - SHIP.radius; ship.vy = Math.min(0, ship.vy); }

    // --- Aurelia's gravity well ------------------------------------------------------------
    for (const s of sites) {
      if (!s.gravity) continue;
      const dx = s.x - ship.x;
      const dy = s.y - ship.y;
      const d = Math.hypot(dx, dy);
      if (d > s.r + 10 && d < 520) {
        const pull = (s.gravity * (1 - d / 520)) / Math.max(40, d);
        ship.vx += dx * pull * dt * 8;
        ship.vy += dy * pull * dt * 8;
      }
    }

    // --- solar storm -----------------------------------------------------------------------
    storm.x += storm.vx * dt;
    storm.y += storm.vy * dt;
    if (storm.x < storm.r || storm.x > WORLD.width - storm.r) storm.vx *= -1;
    if (storm.y < storm.r || storm.y > WORLD.height - storm.r) storm.vy *= -1;
    if (Math.hypot(ship.x - storm.x, ship.y - storm.y) < storm.r) {
      state.hull = Math.max(0, state.hull - STORM_DAMAGE_PER_SECOND * dt);
      if (random() < dt * 6) spawnParticle(ship.x, ship.y, range(random, -40, 40), range(random, -40, 40), 0.4, 2, 3);
    }

    // --- asteroids -------------------------------------------------------------------------
    for (const rock of asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.angle += rock.spin * dt;
      if (rock.x < 0 || rock.x > WORLD.width) rock.vx *= -1;
      if (rock.y < 0 || rock.y > WORLD.height) rock.vy *= -1;
      const dx = ship.x - rock.x;
      const dy = ship.y - rock.y;
      const d = Math.hypot(dx, dy);
      if (d < rock.r + SHIP.radius && d > 0.01) {
        state.hull = Math.max(0, state.hull - ASTEROID_DAMAGE);
        const push = 150;
        ship.vx = (dx / d) * push;
        ship.vy = (dy / d) * push;
        ship.x = rock.x + (dx / d) * (rock.r + SHIP.radius + 2);
        ship.y = rock.y + (dy / d) * (rock.r + SHIP.radius + 2);
        burst(ship.x, ship.y, 12, 110, 3);
        log(`Asteroid strike: hull ${Math.round(state.hull)}.`, 'bad');
        events |= EVENT_HIT;
      }
    }

    // --- scanning --------------------------------------------------------------------------
    if (state.scanning) {
      const site = state.scanning;
      const d = Math.hypot(site.x - ship.x, site.y - ship.y);
      if (d > SCAN.range + site.r) {
        state.scanning = null;
        state.scanProgress = 0;
        site.scanProgress = 0;
        log(`Scan of ${site.name} lost: out of range.`, 'warn');
      } else {
        state.fuel = Math.max(0, state.fuel - SHIP.scanFuelUse * dt);
        state.scanProgress += dt / SCAN.seconds;
        site.scanProgress = state.scanProgress;
        if (random() < dt * 10) {
          const a = random() * Math.PI * 2;
          spawnParticle(site.x + Math.cos(a) * site.r, site.y + Math.sin(a) * site.r, -Math.cos(a) * 30, -Math.sin(a) * 30, 0.5, 2, 2);
        }
        if (state.scanProgress >= 1) {
          finishScan(site);
          events |= EVENT_DISCOVERY;
        }
      }
    } else if (control.scanPressed) {
      const near = nearestSite();
      if (near && near.dist <= SCAN.range + near.site.r) {
        state.scanning = near.site;
        state.scanProgress = 0;
        log(`Scanning ${near.site.name}... hold position.`, 'info');
        events |= EVENT_SCAN_START;
      }
    }

    // --- docking / win ---------------------------------------------------------------------
    const dockDist = Math.hypot(ship.x - DOCK.x, ship.y - DOCK.y);
    if (state.discoveries >= GOAL_DISCOVERIES && dockDist <= DOCK.range) {
      state.over = true;
      state.won = true;
      log('Docked at Haven. The chart of the Silent Reach is yours.', 'good');
      events |= EVENT_WIN | EVENT_DOCKED;
      return events;
    }

    // --- losses ----------------------------------------------------------------------------
    if (state.hull <= 0) {
      state.over = true;
      state.won = false;
      state.loseReason = 'The Meridian broke apart in the Silent Reach.';
      log(state.loseReason, 'bad');
      burst(ship.x, ship.y, 40, 180, 3);
      events |= EVENT_LOSE;
      return events;
    }
    if (state.fuel <= 0 && speed < 10 && dockDist > DOCK.range) {
      state.strandedTimer += dt;
      if (state.strandedTimer >= STRANDED_SECONDS) {
        state.over = true;
        state.won = false;
        state.loseReason = 'Out of fuel and adrift. The Reach keeps what it catches.';
        log(state.loseReason, 'bad');
        events |= EVENT_LOSE;
        return events;
      }
    } else {
      state.strandedTimer = 0;
    }
    if (state.fuel <= LOW_FUEL_AT && !state.lowFuelWarned && state.fuel > 0) {
      state.lowFuelWarned = true;
      log('Low fuel. Nearest cache or Haven, captain — choose.', 'warn');
      events |= EVENT_LOW_FUEL;
    }
    if (state.fuel > LOW_FUEL_AT + 10) state.lowFuelWarned = false;

    // --- particles -------------------------------------------------------------------------
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.98; p.vy *= 0.98;
    }
    return events;
  }

  reset();
  return { state, reset, step, nearestSite, fuelToReach, log };
}
