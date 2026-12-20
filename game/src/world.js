// The archipelago: islands, the home strip, boats, clouds and terrain height.
// Everything is placed from a fixed seed so every pilot flies the same map.

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// x, y = centre (metres, y north), rx/ry = ellipse radii, peak = summit height,
// rot = ellipse rotation, kind steers the dressing (volcano, village, reef...).
export const ISLANDS = [
  { name: 'Home Island', x: 0, y: 0, rx: 980, ry: 760, peak: 150, rot: 0.35, kind: 'home' },
  { name: 'Gull Rock', x: -950, y: -1350, rx: 420, ry: 330, peak: 210, rot: -0.4, kind: 'rock' },
  { name: 'Kettle Bay', x: -780, y: -560, rx: 640, ry: 480, peak: 120, rot: 0.9, kind: 'village' },
  { name: 'Lagoon Isle', x: 260, y: -520, rx: 560, ry: 430, peak: 90, rot: 0.2, kind: 'lagoon' },
  { name: 'Lighthouse Point', x: 1180, y: 520, rx: 520, ry: 400, peak: 190, rot: -0.7, kind: 'lighthouse' },
  { name: 'Far Light', x: 1620, y: 1180, rx: 430, ry: 350, peak: 230, rot: 0.5, kind: 'lighthouse' },
  { name: 'Ember Peak', x: -1650, y: 950, rx: 820, ry: 700, peak: 460, rot: 0.1, kind: 'volcano' },
  { name: 'Reef Shallows', x: -1350, y: 620, rx: 520, ry: 300, peak: 26, rot: 1.1, kind: 'reef' },
  { name: 'Storm Station', x: -240, y: 180, rx: 380, ry: 300, peak: 80, rot: -0.2, kind: 'village' },
  { name: 'Whaleback', x: 950, y: -820, rx: 700, ry: 420, peak: 170, rot: 0.75, kind: 'forest' },
  { name: 'Yacht Reef', x: 1850, y: -1500, rx: 460, ry: 280, peak: 20, rot: -0.9, kind: 'reef' },
  { name: 'North Sisters', x: 420, y: 1650, rx: 760, ry: 520, peak: 260, rot: 0.45, kind: 'forest' },
  { name: 'Ice Station', x: -420, y: -180, rx: 340, ry: 260, peak: 60, rot: 0.3, kind: 'village' },
  { name: 'Survey Rock', x: 1750, y: 1450, rx: 480, ry: 380, peak: 200, rot: -0.35, kind: 'rock' },
  { name: 'West Teeth', x: -2150, y: -350, rx: 520, ry: 640, peak: 340, rot: 0.65, kind: 'rock' },
  { name: 'South Shoal', x: 350, y: -2050, rx: 680, ry: 380, peak: 70, rot: -0.15, kind: 'lagoon' },
];

// The home strip: a grass runway on Home Island, heading 040/220.
export const RUNWAY = {
  x: -120, y: -160, heading: 40 * Math.PI / 180, length: 720, width: 64, elevation: 14,
};
// The lagoon water lane beside it, for the aurora finale.
export const WATER_LANE = {
  x: 620, y: -980, heading: 40 * Math.PI / 180, length: 900, width: 110, elevation: 0,
};

export function runwayEnds(strip) {
  const dx = Math.sin(strip.heading), dy = Math.cos(strip.heading);
  const half = strip.length / 2;
  return {
    a: { x: strip.x - dx * half, y: strip.y - dy * half },
    b: { x: strip.x + dx * half, y: strip.y + dy * half },
    dx, dy,
  };
}

// Signed distance into an island ellipse: 1 at centre, 0 at shoreline, <0 at sea.
export function islandDepth(island, x, y) {
  const cos = Math.cos(-island.rot), sin = Math.sin(-island.rot);
  const px = x - island.x, py = y - island.y;
  const lx = px * cos - py * sin, ly = px * sin + py * cos;
  const q = (lx / island.rx) ** 2 + (ly / island.ry) ** 2;
  return 1 - Math.sqrt(q);
}

// Terrain height in metres at a point; 0 is sea level. The strip is flattened.
export function terrainHeight(x, y) {
  let height = 0;
  for (const island of ISLANDS) {
    const depth = islandDepth(island, x, y);
    if (depth <= 0) continue;
    // Smooth cone with a shoulder, so coasts shelve and summits stand up.
    const h = island.peak * Math.pow(Math.min(1, depth * 1.55), 1.35);
    if (h > height) height = h;
  }
  const strip = stripLocal(RUNWAY, x, y);
  if (Math.abs(strip.along) < RUNWAY.length * 0.62 && Math.abs(strip.across) < RUNWAY.width * 1.7) {
    const blend = Math.max(0, 1 - Math.abs(strip.across) / (RUNWAY.width * 1.7));
    height = height * (1 - blend) + RUNWAY.elevation * blend;
  }
  return height;
}

// Position relative to a strip: along/across in metres, heading error in radians.
export function stripLocal(strip, x, y) {
  const dx = Math.sin(strip.heading), dy = Math.cos(strip.heading);
  const px = x - strip.x, py = y - strip.y;
  return {
    along: px * dx + py * dy,
    across: px * dy - py * dx,
  };
}

export function headingError(a, b) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Dressing scattered once from the seed: pines, houses, boats, clouds, buoys.
export function buildScenery() {
  const rand = mulberry32(20261220);
  const trees = [], houses = [], boats = [], clouds = [], buoys = [], rocks = [];
  for (const island of ISLANDS) {
    const treeCount = island.kind === 'reef' ? 0 : Math.round(island.rx / 16);
    for (let i = 0; i < treeCount; i++) {
      const ang = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 0.82;
      const x = island.x + Math.cos(ang) * island.rx * r;
      const y = island.y + Math.sin(ang) * island.ry * r;
      const h = terrainHeight(x, y);
      const strip = stripLocal(RUNWAY, x, y);
      const clearOfStrip = Math.abs(strip.along) > RUNWAY.length * 0.62 || Math.abs(strip.across) > 95;
      if (h > 6 && h < island.peak * 0.78 && clearOfStrip) {
        trees.push({ x, y, h, s: 0.7 + rand() * 0.9, tone: rand() });
      }
    }
    if (island.kind === 'village' || island.kind === 'home' || island.kind === 'lighthouse') {
      const n = island.kind === 'home' ? 16 : 9;
      for (let i = 0; i < n; i++) {
        const ang = rand() * Math.PI * 2, r = 0.25 + rand() * 0.5;
        const x = island.x + Math.cos(ang) * island.rx * r;
        const y = island.y + Math.sin(ang) * island.ry * r;
        const h = terrainHeight(x, y);
        const strip = stripLocal(RUNWAY, x, y);
        const clearOfStrip = Math.abs(strip.along) > RUNWAY.length * 0.62 || Math.abs(strip.across) > 110;
        if (h > 4 && h < 90 && clearOfStrip) {
          houses.push({ x, y, h, rot: rand() * Math.PI, tone: rand(), lit: rand() > 0.45 });
        }
      }
    }
    if (island.kind === 'reef' || island.kind === 'rock') {
      for (let i = 0; i < 14; i++) {
        const ang = rand() * Math.PI * 2, r = 0.75 + rand() * 0.45;
        rocks.push({
          x: island.x + Math.cos(ang) * island.rx * r,
          y: island.y + Math.sin(ang) * island.ry * r,
          s: 8 + rand() * 26, tone: rand(),
        });
      }
    }
  }
  const boatSpots = [
    [-520, -980, 0.6], [780, -260, 2.4], [-1180, 260, 1.2], [1420, 240, 5.1],
    [-260, 1180, 3.3], [1080, 1620, 0.2], [-1980, -1180, 4.0], [420, -1620, 1.8],
  ];
  for (const [x, y, heading] of boatSpots) {
    boats.push({ x, y, heading, phase: rand() * Math.PI * 2, tone: rand(), sail: rand() > 0.4 });
  }
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (rand() - 0.5) * 9800, y: (rand() - 0.5) * 9800,
      alt: 520 + rand() * 420, s: 180 + rand() * 420, puff: 3 + Math.floor(rand() * 4),
      drift: 2 + rand() * 5, seed: rand() * 100,
    });
  }
  for (let i = 0; i < 26; i++) {
    const ang = rand() * Math.PI * 2, r = 900 + rand() * 3300;
    buoys.push({ x: Math.cos(ang) * r, y: Math.sin(ang) * r, phase: rand() * Math.PI * 2 });
  }
  return { trees, houses, boats, clouds, buoys, rocks };
}

export const SCENERY = buildScenery();

// Where the lighthouse beams and harbour lights live.
export const LIGHTHOUSES = ISLANDS
  .filter((i) => i.kind === 'lighthouse')
  .map((i) => ({ x: i.x, y: i.y, h: terrainHeight(i.x, i.y) + 46, name: i.name }));
