/* ============================================
   HYDRA MESH — Topology Definitions
   Farm network layouts with zones, pipes, nodes
   ============================================ */

// ── Seeded PRNG (Mulberry32) ──
function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── Generate organic polygon from center point ──
function makeOrganic(cx, cy, avgR, seed, numPts = 7) {
  const rng = mulberry32(seed);
  const pts = [];
  for (let i = 0; i < numPts; i++) {
    const base = (i / numPts) * Math.PI * 2;
    const jitter = (rng() - 0.5) * ((Math.PI * 2) / numPts) * 0.55;
    const r = avgR * (0.6 + rng() * 0.6);
    pts.push([cx + Math.cos(base + jitter) * r, cy + Math.sin(base + jitter) * r]);
  }
  return pts;
}

// ── Soil types ──
export const SOIL_TYPES = {
  sandy:      { decayRate: 0.9960, absorption: 0.90, name: 'Sandy',      pulseOn: 280, pulseOff: 120 },
  clay:       { decayRate: 0.9992, absorption: 0.32, name: 'Clay',       pulseOn: 70,  pulseOff: 340 },
  loam:       { decayRate: 0.9978, absorption: 0.70, name: 'Loam',       pulseOn: 160, pulseOff: 190 },
  sandy_loam: { decayRate: 0.9970, absorption: 0.78, name: 'Sandy Loam', pulseOn: 220, pulseOff: 160 },
  clay_loam:  { decayRate: 0.9985, absorption: 0.52, name: 'Clay Loam',  pulseOn: 110, pulseOff: 300 },
  silt_loam:  { decayRate: 0.9982, absorption: 0.60, name: 'Silt Loam',  pulseOn: 170, pulseOff: 230 },
};

// ── Zone display colors (for charts) ──
export const ZONE_PALETTE = [
  '#00e5ff','#8b5cf6','#10b981','#f59e0b','#3b82f6',
  '#ec4899','#06b6d4','#84cc16','#f97316','#6366f1',
  '#14b8a6','#e11d48','#22d3ee','#a3e635','#fb923c',
  '#818cf8','#2dd4bf','#f43f5e','#38bdf8',
];

// ═══════════════════════════════════════
//  NORTHERN FIELD
// ═══════════════════════════════════════
function buildNorthernField() {
  // ── All graph nodes ──
  const nodes = [
    // PUMP
    { id: 0, type: 'pump', x: 0.46, y: 0.06, label: 'PUMP' },
    // JUNCTIONS (pipe intersections)
    { id: 1,  type: 'junction', x: 0.30,  y: 0.14  },
    { id: 2,  type: 'junction', x: 0.60,  y: 0.12  },
    { id: 3,  type: 'junction', x: 0.14,  y: 0.27  },
    { id: 4,  type: 'junction', x: 0.42,  y: 0.27  },
    { id: 5,  type: 'junction', x: 0.74,  y: 0.22  },
    { id: 6,  type: 'junction', x: 0.20,  y: 0.48  },
    { id: 7,  type: 'junction', x: 0.52,  y: 0.48  },
    { id: 8,  type: 'junction', x: 0.32,  y: 0.65  },
    { id: 9,  type: 'junction', x: 0.70,  y: 0.55  },
    // ZONES (delivery valves with farm plot polygons)
    { id: 10, type: 'zone', x: 0.08, y: 0.16, zoneNum: 1,  soil: 'sandy_loam', moisture: 65, radius: 0.065, seed: 1001, numPts: 7 },
    { id: 11, type: 'zone', x: 0.24, y: 0.09, zoneNum: 2,  soil: 'loam',       moisture: 72, radius: 0.055, seed: 1002, numPts: 6 },
    { id: 12, type: 'zone', x: 0.38, y: 0.14, zoneNum: 3,  soil: 'clay',       moisture: 40, radius: 0.050, seed: 1003, numPts: 7 },
    { id: 13, type: 'zone', x: 0.54, y: 0.18, zoneNum: 4,  soil: 'sandy',      moisture: 55, radius: 0.055, seed: 1004, numPts: 6 },
    { id: 14, type: 'zone', x: 0.80, y: 0.14, zoneNum: 5,  soil: 'sandy_loam', moisture: 68, radius: 0.060, seed: 1005, numPts: 7 },
    { id: 15, type: 'zone', x: 0.07, y: 0.35, zoneNum: 6,  soil: 'silt_loam',  moisture: 35, radius: 0.055, seed: 1006, numPts: 7 },
    { id: 16, type: 'zone', x: 0.22, y: 0.35, zoneNum: 7,  soil: 'clay_loam',  moisture: 50, radius: 0.048, seed: 1007, numPts: 6 },
    { id: 17, type: 'zone', x: 0.38, y: 0.35, zoneNum: 8,  soil: 'clay',       moisture: 38, radius: 0.050, seed: 1008, numPts: 7 },
    { id: 18, type: 'zone', x: 0.65, y: 0.30, zoneNum: 9,  soil: 'sandy',      moisture: 58, radius: 0.055, seed: 1009, numPts: 6 },
    { id: 19, type: 'zone', x: 0.28, y: 0.56, zoneNum: 10, soil: 'loam',       moisture: 70, radius: 0.048, seed: 1010, numPts: 7 },
    { id: 20, type: 'zone', x: 0.42, y: 0.44, zoneNum: 11, soil: 'clay_loam',  moisture: 44, radius: 0.052, seed: 1011, numPts: 6 },
    { id: 21, type: 'zone', x: 0.56, y: 0.44, zoneNum: 12, soil: 'silt_loam',  moisture: 52, radius: 0.050, seed: 1012, numPts: 7 },
    { id: 22, type: 'zone', x: 0.76, y: 0.42, zoneNum: 13, soil: 'loam',       moisture: 66, radius: 0.055, seed: 1013, numPts: 6 },
    { id: 23, type: 'zone', x: 0.10, y: 0.58, zoneNum: 14, soil: 'clay',       moisture: 30, radius: 0.048, seed: 1014, numPts: 7 },
    { id: 24, type: 'zone', x: 0.38, y: 0.65, zoneNum: 15, soil: 'sandy_loam', moisture: 46, radius: 0.052, seed: 1015, numPts: 6 },
    { id: 25, type: 'zone', x: 0.52, y: 0.66, zoneNum: 16, soil: 'sandy',      moisture: 60, radius: 0.050, seed: 1016, numPts: 7 },
    { id: 26, type: 'zone', x: 0.67, y: 0.62, zoneNum: 17, soil: 'silt_loam',  moisture: 56, radius: 0.055, seed: 1017, numPts: 6 },
    { id: 27, type: 'zone', x: 0.18, y: 0.78, zoneNum: 18, soil: 'loam',       moisture: 74, radius: 0.065, seed: 1018, numPts: 7 },
    { id: 28, type: 'zone', x: 0.78, y: 0.76, zoneNum: 19, soil: 'clay_loam',  moisture: 48, radius: 0.060, seed: 1019, numPts: 6 },
  ];

  // ── Edges (pipes) ──
  const edges = [
    // Main trunk from pump
    { id: 0,  from: 0,  to: 1,  cp: [0.37, 0.10] },
    { id: 1,  from: 0,  to: 2,  cp: [0.54, 0.08] },
    // Left branch
    { id: 2,  from: 1,  to: 3,  cp: [0.20, 0.19] },
    { id: 3,  from: 1,  to: 11 },
    { id: 4,  from: 1,  to: 12 },
    { id: 5,  from: 3,  to: 10 },
    { id: 6,  from: 3,  to: 15 },
    { id: 7,  from: 3,  to: 6,  cp: [0.15, 0.36] },
    // Center branch
    { id: 8,  from: 1,  to: 4  },
    { id: 9,  from: 4,  to: 17 },
    { id: 10, from: 4,  to: 20 },
    { id: 11, from: 4,  to: 7,  cp: [0.48, 0.36] },
    // Right branch
    { id: 12, from: 2,  to: 13 },
    { id: 13, from: 2,  to: 5,  cp: [0.68, 0.16] },
    { id: 14, from: 5,  to: 14 },
    { id: 15, from: 5,  to: 18 },
    { id: 16, from: 5,  to: 22 },
    { id: 17, from: 5,  to: 9,  cp: [0.73, 0.38] },
    // Lower left
    { id: 18, from: 6,  to: 16 },
    { id: 19, from: 6,  to: 19 },
    { id: 20, from: 6,  to: 23 },
    { id: 21, from: 6,  to: 8,  cp: [0.24, 0.58] },
    // Lower center
    { id: 22, from: 7,  to: 21 },
    { id: 23, from: 7,  to: 24 },
    { id: 24, from: 7,  to: 8  },
    // Lower bottom
    { id: 25, from: 8,  to: 25 },
    { id: 26, from: 8,  to: 27, cp: [0.22, 0.72] },
    // Lower right
    { id: 27, from: 9,  to: 26 },
    { id: 28, from: 9,  to: 28, cp: [0.75, 0.66] },
    // Cross-links for reroute redundancy
    { id: 29, from: 4,  to: 2  },
    { id: 30, from: 7,  to: 9,  cp: [0.62, 0.52] },
  ];

  // Generate polygons for zones
  const zones = nodes.filter(n => n.type === 'zone');
  zones.forEach(z => {
    z.polygon = makeOrganic(z.x, z.y, z.radius, z.seed, z.numPts || 7);
  });

  // Fill in defaults for edges
  edges.forEach(e => {
    e.clogged = false;
    e.active = false;
    e.flow = 0;
    e.healing = false;
    e.leaked = false;
  });

  return { name: 'Northern Field', key: 'northern_field', nodes, edges, zones };
}

// ═══════════════════════════════════════
//  EASTERN ORCHARD
// ═══════════════════════════════════════
function buildEasternOrchard() {
  const nodes = [
    { id: 0, type: 'pump', x: 0.50, y: 0.06, label: 'PUMP' },
    { id: 1, type: 'junction', x: 0.50, y: 0.20 },
    { id: 2, type: 'junction', x: 0.25, y: 0.22 },
    { id: 3, type: 'junction', x: 0.75, y: 0.22 },
    { id: 4, type: 'junction', x: 0.50, y: 0.45 },
    { id: 5, type: 'junction', x: 0.25, y: 0.50 },
    { id: 6, type: 'junction', x: 0.75, y: 0.50 },
    { id: 10, type: 'zone', x: 0.14, y: 0.25, zoneNum: 1, soil: 'loam',       moisture: 62, radius: 0.07, seed: 2001, numPts: 6 },
    { id: 11, type: 'zone', x: 0.36, y: 0.24, zoneNum: 2, soil: 'clay',       moisture: 48, radius: 0.065, seed: 2002, numPts: 7 },
    { id: 12, type: 'zone', x: 0.64, y: 0.24, zoneNum: 3, soil: 'sandy_loam', moisture: 55, radius: 0.065, seed: 2003, numPts: 6 },
    { id: 13, type: 'zone', x: 0.86, y: 0.25, zoneNum: 4, soil: 'sandy',      moisture: 70, radius: 0.07, seed: 2004, numPts: 7 },
    { id: 14, type: 'zone', x: 0.14, y: 0.55, zoneNum: 5, soil: 'clay_loam',  moisture: 38, radius: 0.07, seed: 2005, numPts: 7 },
    { id: 15, type: 'zone', x: 0.36, y: 0.55, zoneNum: 6, soil: 'silt_loam',  moisture: 52, radius: 0.065, seed: 2006, numPts: 6 },
    { id: 16, type: 'zone', x: 0.64, y: 0.55, zoneNum: 7, soil: 'loam',       moisture: 60, radius: 0.065, seed: 2007, numPts: 7 },
    { id: 17, type: 'zone', x: 0.86, y: 0.55, zoneNum: 8, soil: 'clay',       moisture: 44, radius: 0.07, seed: 2008, numPts: 6 },
  ];
  const edges = [
    { id: 0, from: 0, to: 1 },
    { id: 1, from: 1, to: 2 }, { id: 2, from: 1, to: 3 }, { id: 3, from: 1, to: 4 },
    { id: 4, from: 2, to: 10 }, { id: 5, from: 2, to: 11 },
    { id: 6, from: 3, to: 12 }, { id: 7, from: 3, to: 13 },
    { id: 8, from: 4, to: 5 }, { id: 9, from: 4, to: 6 },
    { id: 10, from: 5, to: 14 }, { id: 11, from: 5, to: 15 },
    { id: 12, from: 6, to: 16 }, { id: 13, from: 6, to: 17 },
    // Cross links
    { id: 14, from: 2, to: 5 }, { id: 15, from: 3, to: 6 },
  ];
  const zones = nodes.filter(n => n.type === 'zone');
  zones.forEach(z => { z.polygon = makeOrganic(z.x, z.y, z.radius, z.seed, z.numPts || 7); });
  edges.forEach(e => { e.clogged = false; e.active = false; e.flow = 0; e.healing = false; e.leaked = false; });
  return { name: 'Eastern Orchard', key: 'eastern_orchard', nodes, edges, zones };
}

// ═══════════════════════════════════════
//  EXPORTS
// ═══════════════════════════════════════
export const TOPOLOGIES = {
  northern_field: buildNorthernField(),
  eastern_orchard: buildEasternOrchard(),
};

export const TOPOLOGY_LIST = [
  { key: 'northern_field',   name: 'Northern Field',    icon: '🌾', available: true },
  { key: 'eastern_orchard',  name: 'Eastern Orchard',   icon: '🌳', available: true },
  { key: 'mixed_terrain',    name: 'Mixed Terrain',     icon: '⛰️', available: false },
  { key: 'terraced_layout',  name: 'Terraced Layout',   icon: '🏔️', available: false },
  { key: 'large_farm',       name: 'Large Farm Layout', icon: '🗺️', available: false },
];

export const DEFAULT_TOPOLOGY = 'northern_field';
