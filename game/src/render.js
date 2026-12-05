// Drawing only: the world's state and the current screen in, pixels out. A 1280x720 window
// onto the 2600x1900 reach, camera on the ship: parallax stars and nebulae, planets as places
// with names and orbit rings, the survey ship with its engine trail, scan pulses, and the
// cartographer's instruments — fuel and hull gauges, survey data, the discovery log, a minimap
// and a route readout that prices the next leg in fuel.

import { DOCK, FONT, FONT_MONO, GOAL_DISCOVERIES, PALETTE, SCAN, VIEW, WORLD } from './config.js';
import { range } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WON = 'won';
export const SCREEN_LOST = 'lost';

const STAR_COUNT = 420;
const NEBULA_COUNT = 14;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function createRenderer(canvas, random) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const camera = { x: DOCK.x, y: DOCK.y };

  // Fixed scenery from the seed: two star layers (far stars drift slower) and nebula washes.
  const stars = [];
  for (let i = 0; i < STAR_COUNT; i += 1) {
    stars.push({
      x: random() * WORLD.width, y: random() * WORLD.height,
      r: range(random, 0.6, 2.1), depth: i % 3 === 0 ? 0.45 : 1, tw: random() * Math.PI * 2,
    });
  }
  const nebulae = [];
  for (let i = 0; i < NEBULA_COUNT; i += 1) {
    nebulae.push({
      x: random() * WORLD.width, y: random() * WORLD.height,
      r: range(random, 180, 460), tint: [PALETTE.nebulaA, PALETTE.nebulaB, PALETTE.nebulaC][i % 3],
    });
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  /** Client (mouse) coordinates to world coordinates, through the letterbox and the camera. */
  function toWorld(clientX, clientY) {
    const ratio = window.devicePixelRatio || 1;
    const vx = (clientX * ratio - view.x) / view.scale;
    const vy = (clientY * ratio - view.y) / view.scale;
    return { x: camera.x - VIEW.width / 2 + vx, y: camera.y - VIEW.height / 2 + vy };
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, mono) {
    const key = `${size}|${mono ? 'm' : 's'}`;
    if (!fonts.has(key)) fonts.set(key, `${size}px ${mono ? FONT_MONO : FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function panel(x, y, w, h) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  function gauge(x, y, w, label, value, max, color) {
    text(label, x, y + 1, 12, PALETTE.muted, 'left', true);
    const shown = Math.max(0, Math.round(value));
    text(String(shown), x + w, y + 1, 15, PALETTE.text, 'right', true);
    context.fillStyle = 'rgba(255,255,255,0.10)';
    context.fillRect(x, y + 20, w, 8);
    context.fillStyle = color;
    context.fillRect(x, y + 20, (w * clamp(value / max, 0, 1)), 8);
  }

  function drawShip(ship, time) {
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    // Engine flame first, under the hull.
    if (ship.thrusting) {
      const flicker = 0.8 + 0.35 * Math.sin(time * 40);
      const len = (ship.boosting ? 30 : 20) * flicker;
      const grad = context.createLinearGradient(-12, 0, -12 - len, 0);
      grad.addColorStop(0, 'rgba(110,231,255,0.95)');
      grad.addColorStop(1, 'rgba(110,231,255,0)');
      context.fillStyle = grad;
      context.beginPath();
      context.moveTo(-11, -4.5);
      context.lineTo(-12 - len, 0);
      context.lineTo(-11, 4.5);
      context.closePath();
      context.fill();
    }
    // Hull: a survey dart — long nose, swept fins, amber trim stripe, lit canopy.
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.moveTo(18, 0);
    context.lineTo(4, -6);
    context.lineTo(-6, -13);
    context.lineTo(-11, -13);
    context.lineTo(-9, -4);
    context.lineTo(-12, 0);
    context.lineTo(-9, 4);
    context.lineTo(-11, 13);
    context.lineTo(-6, 13);
    context.lineTo(4, 6);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.shipTrim;
    context.fillRect(-2, -1.6, 13, 3.2);
    context.fillStyle = '#12324a';
    context.beginPath();
    context.ellipse(7, 0, 4.2, 2.4, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawPlanet(site, time) {
    // Orbit ring the ship must cross to scan.
    context.strokeStyle = site.scanned ? 'rgba(87,211,140,0.35)' : 'rgba(147,165,196,0.30)';
    context.lineWidth = 1;
    context.setLineDash([5, 7]);
    context.beginPath();
    context.arc(site.x, site.y, site.r + 26, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    // Atmosphere glow, then the lit sphere with a terminator shadow.
    const glow = context.createRadialGradient(site.x, site.y, site.r * 0.6, site.x, site.y, site.r * 1.9);
    glow.addColorStop(0, 'rgba(255,255,255,0.10)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(site.x, site.y, site.r * 1.9, 0, Math.PI * 2);
    context.fill();
    if (site.ring) {
      context.strokeStyle = 'rgba(232,201,106,0.55)';
      context.lineWidth = 5;
      context.beginPath();
      context.ellipse(site.x, site.y, site.r * 1.75, site.r * 0.42, -0.35, 0, Math.PI * 2);
      context.stroke();
    }
    const body = context.createRadialGradient(
      site.x - site.r * 0.45, site.y - site.r * 0.45, site.r * 0.2,
      site.x, site.y, site.r * 1.05,
    );
    body.addColorStop(0, site.hue);
    body.addColorStop(1, site.deep);
    context.fillStyle = body;
    context.beginPath();
    context.arc(site.x, site.y, site.r, 0, Math.PI * 2);
    context.fill();
    // A couple of surface bands so each world reads as a place, not a disc.
    context.save();
    context.beginPath();
    context.arc(site.x, site.y, site.r, 0, Math.PI * 2);
    context.clip();
    context.fillStyle = 'rgba(255,255,255,0.10)';
    context.fillRect(site.x - site.r, site.y - site.r * 0.35, site.r * 2, site.r * 0.22);
    context.fillStyle = 'rgba(0,0,0,0.16)';
    context.fillRect(site.x - site.r, site.y + site.r * 0.3, site.r * 2, site.r * 0.3);
    context.restore();
    if (site.ring) {
      context.strokeStyle = 'rgba(232,201,106,0.75)';
      context.lineWidth = 3;
      context.beginPath();
      context.ellipse(site.x, site.y, site.r * 1.75, site.r * 0.42, -0.35, Math.PI * 0.05, Math.PI * 0.95);
      context.stroke();
    }
    // Name plate under the world.
    context.textBaseline = 'top';
    text(site.name, site.x, site.y + site.r + 8, 15, site.scanned ? PALETTE.good : PALETTE.text, 'center');
    if (site.scanned) text('CHARTED', site.x, site.y + site.r + 26, 10, PALETTE.good, 'center', true);
    else if (site.scanProgress > 0) {
      const w = 84;
      context.fillStyle = 'rgba(255,255,255,0.14)';
      context.fillRect(site.x - w / 2, site.y + site.r + 26, w, 6);
      context.fillStyle = PALETTE.accent;
      context.fillRect(site.x - w / 2, site.y + site.r + 26, w * site.scanProgress, 6);
    }
    void time;
  }

  function drawSiteMarker(site, time) {
    // Small places (cache, wreck, relay, anomaly) get a beacon diamond instead of a sphere.
    const pulse = 1 + 0.18 * Math.sin(time * 3 + site.x);
    context.save();
    context.translate(site.x, site.y);
    context.rotate(Math.PI / 4);
    context.fillStyle = site.hue;
    const s = site.r * pulse;
    context.fillRect(-s / 2, -s / 2, s, s);
    context.restore();
    context.strokeStyle = 'rgba(147,165,196,0.35)';
    context.setLineDash([4, 6]);
    context.beginPath();
    context.arc(site.x, site.y, site.r + 20, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    context.textBaseline = 'top';
    text(site.name, site.x, site.y + site.r + 10, 14, site.scanned ? PALETTE.good : PALETTE.text, 'center');
    if (site.scanned) text('CHARTED', site.x, site.y + site.r + 27, 10, PALETTE.good, 'center', true);
  }

  function drawRock(rock) {
    context.save();
    context.translate(rock.x, rock.y);
    context.rotate(rock.angle);
    context.fillStyle = PALETTE.rock;
    context.beginPath();
    const points = 7;
    for (let i = 0; i < points; i += 1) {
      const a = (i / points) * Math.PI * 2;
      const rr = rock.r * (0.72 + 0.28 * Math.sin(rock.seed + i * 2.4));
      if (i === 0) context.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else context.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.rockDark;
    context.beginPath();
    context.arc(rock.r * 0.2, rock.r * 0.15, rock.r * 0.3, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawDock(time) {
    const pulse = 1 + 0.1 * Math.sin(time * 2.4);
    context.strokeStyle = 'rgba(255,180,84,0.5)';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(DOCK.x, DOCK.y, DOCK.range * 0.55 * pulse, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.dock;
    context.save();
    context.translate(DOCK.x, DOCK.y);
    context.rotate(time * 0.4);
    context.fillRect(-16, -3, 32, 6);
    context.fillRect(-3, -16, 6, 32);
    context.restore();
    context.fillStyle = '#fff3df';
    context.beginPath();
    context.arc(DOCK.x, DOCK.y, 5, 0, Math.PI * 2);
    context.fill();
    context.textBaseline = 'top';
    text('Haven Dock', DOCK.x, DOCK.y + 24, 15, PALETTE.dock, 'center');
    text('HOME', DOCK.x, DOCK.y + 42, 10, PALETTE.muted, 'center', true);
  }

  function drawWorld(state, time, waypoint) {
    // Space itself.
    const bg = context.createLinearGradient(0, 0, 0, VIEW.height);
    bg.addColorStop(0, PALETTE.spaceTop);
    bg.addColorStop(1, PALETTE.spaceBottom);
    context.fillStyle = bg;
    context.fillRect(0, 0, VIEW.width, VIEW.height);

    const camX = camera.x - VIEW.width / 2;
    const camY = camera.y - VIEW.height / 2;

    // Nebulae (far layer, half-parallax).
    for (const n of nebulae) {
      const x = n.x - camX * 0.55;
      const y = n.y - camY * 0.55;
      if (x < -n.r || y < -n.r || x > VIEW.width + n.r || y > VIEW.height + n.r) continue;
      const g = context.createRadialGradient(x, y, 0, x, y, n.r);
      g.addColorStop(0, n.tint);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      context.fillStyle = g;
      context.beginPath();
      context.arc(x, y, n.r, 0, Math.PI * 2);
      context.fill();
    }
    // Stars.
    for (const s of stars) {
      const x = s.x - camX * s.depth;
      const y = s.y - camY * s.depth;
      if (x < -4 || y < -4 || x > VIEW.width + 4 || y > VIEW.height + 4) continue;
      const tw = 0.55 + 0.45 * Math.sin(time * 1.7 + s.tw);
      context.globalAlpha = tw;
      context.fillStyle = PALETTE.star;
      context.beginPath();
      context.arc(x, y, s.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;

    // Everything on the chart, in world space.
    context.save();
    context.translate(-camX, -camY);

    // Solar storm band.
    const storm = state.storm;
    const sg = context.createRadialGradient(storm.x, storm.y, storm.r * 0.2, storm.x, storm.y, storm.r);
    sg.addColorStop(0, PALETTE.storm);
    sg.addColorStop(1, 'rgba(255,150,70,0)');
    context.fillStyle = sg;
    context.beginPath();
    context.arc(storm.x, storm.y, storm.r, 0, Math.PI * 2);
    context.fill();
    context.textBaseline = 'top';
    text('SOLAR STORM', storm.x, storm.y - storm.r - 6, 11, 'rgba(255,180,120,0.8)', 'center', true);

    drawDock(time);
    for (const site of state.sites) {
      if (site.kind === 'planet') drawPlanet(site, time);
      else drawSiteMarker(site, time);
    }
    for (const rock of state.asteroids) drawRock(rock);

    // Scan pulse around the site being charted.
    if (state.scanning) {
      const site = state.scanning;
      const ringR = (site.r + 14) + (SCAN.range * state.scanProgress);
      context.strokeStyle = 'rgba(110,231,255,0.7)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(site.x, site.y, ringR, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = 'rgba(110,231,255,0.35)';
      context.beginPath();
      context.arc(site.x, site.y, SCAN.range + site.r, 0, Math.PI * 2);
      context.stroke();
    }

    // Particles.
    for (const p of state.particles) {
      if (!p.active) continue;
      const fade = clamp(p.life / p.maxLife, 0, 1);
      context.globalAlpha = fade;
      context.fillStyle = p.kind === 3 ? '#ffb08a' : p.kind === 2 ? PALETTE.accent : p.kind === 1 ? '#bdf3ff' : '#7fd8f7';
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;

    // Waypoint marker.
    if (waypoint) {
      context.strokeStyle = PALETTE.warn;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(waypoint.x, waypoint.y, 12, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.moveTo(waypoint.x - 18, waypoint.y);
      context.lineTo(waypoint.x - 6, waypoint.y);
      context.moveTo(waypoint.x + 6, waypoint.y);
      context.lineTo(waypoint.x + 18, waypoint.y);
      context.moveTo(waypoint.x, waypoint.y - 18);
      context.lineTo(waypoint.x, waypoint.y - 6);
      context.moveTo(waypoint.x, waypoint.y + 6);
      context.lineTo(waypoint.x, waypoint.y + 18);
      context.stroke();
    }

    drawShip(state.ship, time);
    context.restore();

    // Nav arrow at the screen edge toward the current objective.
    const objective = state.discoveries >= GOAL_DISCOVERIES
      ? { x: DOCK.x, y: DOCK.y }
      : (state.sites.find((s) => !s.scanned) || null);
    if (objective) {
      const sx = objective.x - camX;
      const sy = objective.y - camY;
      if (sx < 30 || sy < 30 || sx > VIEW.width - 30 || sy > VIEW.height - 30) {
        const cx = clamp(sx, 36, VIEW.width - 36);
        const cy = clamp(sy, 70, VIEW.height - 36);
        const a = Math.atan2(sy - VIEW.height / 2, sx - VIEW.width / 2);
        context.save();
        context.translate(cx, cy);
        context.rotate(a);
        context.fillStyle = state.discoveries >= GOAL_DISCOVERIES ? PALETTE.dock : PALETTE.accent;
        context.beginPath();
        context.moveTo(10, 0);
        context.lineTo(-7, -6);
        context.lineTo(-7, 6);
        context.closePath();
        context.fill();
        context.restore();
      }
    }
  }

  function drawHud(state, world, best) {
    context.textBaseline = 'top';
    // Top instrument bar.
    panel(0, 0, VIEW.width, 64);
    text('VELA DRIFT', 18, 10, 20, PALETTE.text, 'left');
    text('SS Meridian — survey of the Silent Reach', 18, 36, 12, PALETTE.muted, 'left', true);
    gauge(300, 8, 170, 'FUEL', state.fuel, 100, state.fuel <= 25 ? PALETTE.bad : PALETTE.fuel);
    gauge(500, 8, 170, 'HULL', state.hull, 100, state.hull <= 30 ? PALETTE.bad : PALETTE.hull);
    text('SURVEY DATA', 700, 8, 13, PALETTE.muted, 'left', true);
    text(String(state.data), 700, 24, 26, PALETTE.data, 'left', true);
    text('CHARTED', 850, 8, 13, PALETTE.muted, 'left', true);
    text(`${state.discoveries} / ${GOAL_DISCOVERIES}`, 850, 24, 26, PALETTE.text, 'left', true);
    text('TIME', 980, 8, 13, PALETTE.muted, 'left', true);
    text(formatClock(state.elapsed), 980, 24, 26, PALETTE.text, 'left', true);
    text('BEST DATA', 1090, 8, 13, PALETTE.muted, 'left', true);
    text(String(Math.max(best, state.data)), 1090, 24, 26, PALETTE.muted, 'left', true);

    // Route readout: nearest uncharted site, its distance, and the fuel the leg would cost.
    const near = world.nearestSite();
    panel(14, VIEW.height - 118, 380, 104);
    text('NEXT LEG', 28, VIEW.height - 106, 12, PALETTE.muted, 'left', true);
    if (state.discoveries >= GOAL_DISCOVERIES) {
      const d = Math.round(Math.hypot(state.ship.x - DOCK.x, state.ship.y - DOCK.y));
      const cost = world.fuelToReach(DOCK.x, DOCK.y);
      text('Return to Haven Dock', 28, VIEW.height - 84, 19, PALETTE.dock, 'left');
      text(`${d} km · ≈${cost.toFixed(0)} fuel to dock`, 28, VIEW.height - 58, 14, PALETTE.muted, 'left', true);
      text(cost > state.fuel ? 'NOT ENOUGH FUEL — find a cache first' : 'Fuel is sufficient. Bring her home.', 28, VIEW.height - 36, 13, cost > state.fuel ? PALETTE.bad : PALETTE.good, 'left', true);
    } else if (near) {
      const cost = world.fuelToReach(near.site.x, near.site.y);
      const homeCost = world.fuelToReach(DOCK.x, DOCK.y);
      text(near.site.name, 28, VIEW.height - 84, 19, PALETTE.text, 'left');
      text(`${Math.round(near.dist)} km · ≈${cost.toFixed(0)} fuel · pays ${near.site.dataValue} data`, 28, VIEW.height - 58, 14, PALETTE.muted, 'left', true);
      text(`Reserve to Haven ≈${homeCost.toFixed(0)} fuel`, 28, VIEW.height - 36, 13, cost + homeCost > state.fuel ? PALETTE.warn : PALETTE.muted, 'left', true);
    } else {
      text('Chart complete', 28, VIEW.height - 84, 19, PALETTE.good, 'left');
    }
    if (state.scanning) {
      text(`SCANNING ${state.scanning.name.toUpperCase()} ${(state.scanProgress * 100) | 0}%`, 28, VIEW.height - 128, 13, PALETTE.accent, 'left', true);
    }

    // Discovery log, right side.
    const logX = VIEW.width - 396;
    const logY = 76;
    const logH = 196;
    panel(logX, logY, 382, logH);
    text('DISCOVERY LOG', logX + 14, logY + 10, 13, PALETTE.accent, 'left', true);
    text(`${state.log.length} entries`, logX + 368, logY + 10, 12, PALETTE.muted, 'right', true);
    const rows = state.log.slice(-6);
    rows.forEach((entry, i) => {
      const y = logY + 36 + i * 26;
      const color = entry.tone === 'good' ? PALETTE.good : entry.tone === 'bad' ? PALETTE.bad : entry.tone === 'warn' ? PALETTE.warn : PALETTE.text;
      text(formatClock(entry.t), logX + 14, y, 12, PALETTE.muted, 'left', true);
      // Trim long notes to the panel width.
      let line = entry.text;
      if (line.length > 52) line = `${line.slice(0, 51)}…`;
      text(line, logX + 58, y, 13, color, 'left');
    });

    // Minimap under the log.
    const mapX = VIEW.width - 396;
    const mapY = logY + logH + 10;
    const mapW = 382;
    const mapH = 150;
    panel(mapX, mapY, mapW, mapH);
    text('CHART OF THE SILENT REACH', mapX + 14, mapY + 8, 12, PALETTE.muted, 'left', true);
    const mx = (wx) => mapX + 12 + (wx / WORLD.width) * (mapW - 24);
    const my = (wy) => mapY + 30 + (wy / WORLD.height) * (mapH - 42);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(mapX + 12.5, mapY + 30.5, mapW - 25, mapH - 43);
    for (const s of state.sites) {
      context.fillStyle = s.scanned ? PALETTE.good : s.hue;
      context.beginPath();
      context.arc(mx(s.x), my(s.y), s.kind === 'planet' ? 4 : 3, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = PALETTE.dock;
    context.fillRect(mx(DOCK.x) - 3, my(DOCK.y) - 3, 6, 6);
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(mx(state.ship.x), my(state.ship.y), 3.4, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#ffffff';
    context.beginPath();
    context.arc(mx(state.ship.x), my(state.ship.y), 6.5, 0, Math.PI * 2);
    context.stroke();

    // Controls hint, bottom centre.
    context.textBaseline = 'bottom';
    text('WASD / arrows thrust · hold mouse to steer · Shift boost · Space brake · E scan · click sets waypoint · P pause · R restart · M mute',
      VIEW.width / 2, VIEW.height - 8, 12, 'rgba(147,165,196,0.85)', 'center', true);
    context.textBaseline = 'top';
  }

  function drawPanel(title, lines, prompt, accent) {
    const w = 640;
    const lineH = 27;
    const h = 150 + lines.length * lineH;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    panel(x, y, w, h);
    context.fillStyle = accent || PALETTE.accent;
    context.fillRect(x, y, w, 4);
    context.textBaseline = 'top';
    text(title, VIEW.width / 2, y + 26, 42, PALETTE.text, 'center');
    lines.forEach((line, i) => {
      text(line, VIEW.width / 2, y + 92 + i * lineH, 17, PALETTE.muted, 'center');
    });
    text(prompt, VIEW.width / 2, y + h - 42, 19, PALETTE.warn, 'center', true);
  }

  function draw(state, screen, best, world, waypoint) {
    const time = state.elapsed;
    // Camera eases toward the ship and stays inside the reach.
    camera.x += (clamp(state.ship.x, VIEW.width / 2, WORLD.width - VIEW.width / 2) - camera.x) * 0.14;
    camera.y += (clamp(state.ship.y, VIEW.height / 2, WORLD.height - VIEW.height / 2) - camera.y) * 0.14;

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    drawWorld(state, time, waypoint);
    drawHud(state, world, best);

    if (screen === SCREEN_TITLE) {
      drawPanel('VELA DRIFT', [
        'Cartographer of the Silent Reach',
        '',
        'Pilot the survey ship Meridian. Chart 8 planets and sites,',
        'then bring the chart home to Haven Dock.',
        'Thrust burns fuel; drifting is free. Scan with E in range.',
        'Farther worlds pay more data — if your fuel lasts the leg.',
        '',
        `Best survey data: ${best}`,
      ], 'PRESS SPACE OR CLICK TO DEPART', PALETTE.accent);
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The Reach waits for no one. Well — it waits for you.'], 'PRESS P TO RESUME', PALETTE.muted);
    } else if (screen === SCREEN_WON) {
      const charted = state.sites.filter((s) => s.scanned).map((s) => s.name);
      drawPanel('CHART COMPLETE', [
        `Survey data banked: ${state.data}`,
        `Voyage time: ${formatClock(state.elapsed)} · Fuel left: ${Math.round(state.fuel)} · Hull: ${Math.round(state.hull)}`,
        '',
        `Charted: ${charted.slice(0, 4).join(', ')}`,
        charted.length > 4 ? `${charted.slice(4).join(', ')}` : '',
        '',
        'The Silent Reach has a map now. It has your name on it.',
      ], 'PRESS SPACE OR CLICK TO SAIL AGAIN', PALETTE.good);
    } else if (screen === SCREEN_LOST) {
      drawPanel('SHIP LOST', [
        state.loseReason || 'The voyage ended in the dark.',
        '',
        `Survey data gathered: ${state.data} · Sites charted: ${state.discoveries} / ${GOAL_DISCOVERIES}`,
        `Voyage time: ${formatClock(state.elapsed)}`,
      ], 'PRESS SPACE OR CLICK TO TRY AGAIN', PALETTE.bad);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toWorld };
}
