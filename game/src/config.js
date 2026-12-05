// Vela Drift tuning: every number, colour and place name in one file. The chart is a fixed
// 2600x1900 reach of space; the camera shows a 1280x720 window of it and follows the ship.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2600, height: 1900 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const SHIP = {
  radius: 14,
  thrust: 260,          // px/s^2 under main drive
  boostThrust: 430,     // px/s^2 with Shift held
  maxSpeed: 340,
  boostMaxSpeed: 470,
  damping: 0.12,        // fraction of velocity kept per second is 1-damping-ish drag
  brakeDamping: 2.6,    // Space brakes hard
  turnRate: 9,          // rad/s the nose swings toward the velocity
  fuelUse: 1.55,        // fuel per second of thrust
  boostFuelUse: 4.1,
  scanFuelUse: 0.35,    // scanners sip fuel while they run
};

export const START = { fuel: 100, hull: 100, data: 0 };
export const GOAL_DISCOVERIES = 8;   // chart this many sites, then dock at Haven
export const SCAN = { range: 150, seconds: 2.6 };
export const DOCK = { x: 300, y: 950, range: 120 };
export const FUEL_CACHE_AMOUNT = 38;
export const SALVAGE = { fuel: 26, hull: 22 };
export const ASTEROID_DAMAGE = 9;
export const STORM_DAMAGE_PER_SECOND = 2.4;
export const BEST_KEY = 'vela-drift.best-data';

/**
 * The twelve chartable places of the Silent Reach. `kind` decides what a finished scan pays:
 * planet pays survey data (farther from Haven pays more), cache pays fuel, wreck pays fuel and
 * hull, anomaly pays a fortune in data but bites the hull, relay pays data and reveals the map.
 */
export const SITES = [
  { id: 'verdance',  name: 'Verdance',        kind: 'planet',  x: 620,  y: 620,  r: 44, hue: '#57d38c', deep: '#1d6b41', note: 'Photosynthetic oceans under a green sky.' },
  { id: 'cryon',     name: 'Cryon',           kind: 'planet',  x: 520,  y: 1330, r: 38, hue: '#a8d8f0', deep: '#3a6b8c', note: 'A frozen world; something moves under the ice.' },
  { id: 'thalassa',  name: 'Thalassa',        kind: 'planet',  x: 980,  y: 980,  r: 52, hue: '#4f9fd8', deep: '#1c4a78', note: 'One endless ocean, no shore in any direction.' },
  { id: 'pyrrha',    name: 'Pyrrha',          kind: 'planet',  x: 1240, y: 430,  r: 40, hue: '#e07a4a', deep: '#7c3317', note: 'Lava plains still cooling from a recent wound.' },
  { id: 'sylvaris',  name: 'Sylvaris',        kind: 'planet',  x: 1520, y: 1290, r: 46, hue: '#3ec6b8', deep: '#145a54', note: 'Crystal forests that hum at night.' },
  { id: 'karg',      name: 'Karg',            kind: 'planet',  x: 1830, y: 760,  r: 34, hue: '#b08954', deep: '#5e4423', note: 'A scarred rock of old mines and older bones.' },
  { id: 'aurelia',   name: 'Aurelia',         kind: 'planet',  x: 2140, y: 1180, r: 66, hue: '#e8c96a', deep: '#8a6d1f', ring: true, gravity: 90, note: 'A ringed giant; its gravity bends every course.' },
  { id: 'umbra',     name: 'Umbra',           kind: 'planet',  x: 2380, y: 420,  r: 42, hue: '#9a7fe0', deep: '#3d2a73', note: 'The far dark world. No signal has ever come back.' },
  { id: 'cache-a',   name: 'Fuel Cache K-3',  kind: 'cache',   x: 860,  y: 1500, r: 16, hue: '#f2c94c', deep: '#8a6d1f', note: 'A drifting tanker pod, still pressurised.' },
  { id: 'wreck',     name: 'Wreck of the Sable', kind: 'wreck', x: 1690, y: 980, r: 20, hue: '#c0c8d4', deep: '#5a6577', note: 'A survey ship that never came home. Salvage aboard.' },
  { id: 'relay',     name: 'Relay Beacon Nine', kind: 'relay', x: 1180, y: 1620, r: 16, hue: '#6ee7ff', deep: '#1f6f8c', note: 'An old beacon still whispering the chart.' },
  { id: 'choir',     name: 'The Choir',       kind: 'anomaly', x: 2260, y: 1620, r: 26, hue: '#ff7ad9', deep: '#7c1f5e', note: 'A signal that sings back. Data-rich, hull-risky.' },
];

/** Survey data a planet scan pays: base by kind, plus distance from Haven so going farther pays. */
export function siteDataValue(site) {
  const dist = Math.hypot(site.x - DOCK.x, site.y - DOCK.y);
  const far = Math.round(dist / 28);
  if (site.kind === 'planet') return 40 + far;
  if (site.kind === 'anomaly') return 150 + far;
  if (site.kind === 'relay') return 30 + far;
  return 12 + Math.round(far / 2);
}

export const PALETTE = {
  backdrop: '#05070f',
  spaceTop: '#0a1024',
  spaceBottom: '#05070f',
  nebulaA: 'rgba(64, 90, 180, 0.16)',
  nebulaB: 'rgba(150, 60, 160, 0.12)',
  nebulaC: 'rgba(30, 160, 150, 0.10)',
  star: '#dfe8ff',
  ship: '#eef3fa',
  shipTrim: '#ffb454',
  engine: '#6ee7ff',
  panel: 'rgba(10, 16, 32, 0.88)',
  panelEdge: '#2b3f66',
  text: '#eef3fa',
  muted: '#93a5c4',
  accent: '#6ee7ff',
  good: '#57d38c',
  warn: '#f2c94c',
  bad: '#ff6b6b',
  fuel: '#f2c94c',
  hull: '#57d38c',
  data: '#6ee7ff',
  rock: '#8d94a6',
  rockDark: '#565d70',
  storm: 'rgba(255, 150, 70, 0.13)',
  dock: '#ffb454',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const FONT_MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
