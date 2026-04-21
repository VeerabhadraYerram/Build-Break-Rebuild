/* ============================================
   HYDRA MESH v2 — Simulation Engine
   Proper flow physics, Dijkstra, pulse modulation
   ============================================ */
import { SOIL_TYPES, TOPOLOGIES, DEFAULT_TOPOLOGY } from './topologies.js';

export class SimulationEngine {
  constructor(topoKey = DEFAULT_TOPOLOGY) {
    this.loadTopology(topoKey);
    this.time = 0;
    this.timeScale = 3;
    this.running = true;
    this.weather = { temp: 32, humidity: 45, wind: 8, condition: 'normal', rainChance: 20, solar: 650 };
    this.MOISTURE_LOW = 40;
    this.MOISTURE_TARGET = 78;
    this.MOISTURE_CRITICAL = 20;
    this.PREDICT_AHEAD = 60;
    this.PREDICT_THRESHOLD = 42;
    this.eventLog = [];
    this.healEvents = [];
    this.activeRoutes = {};
    this.flowHistory = [];
    this.selectedZone = null;
    this.totalWaterUsed = 0;
    this.totalWaterSaved = 0;

    this.addLog('info', 'HYDRA MESH initialized — all systems nominal');
    this.addLog('info', `Topology loaded: ${this.topo.name} (${this.zones.length} zones, ${this.topo.edges.length} edges)`);
  }

  loadTopology(key) {
    const src = TOPOLOGIES[key];
    if (!src) throw new Error(`Unknown topology: ${key}`);
    // Deep clone
    this.topoKey = key;
    this.topo = {
      name: src.name,
      key: src.key,
      nodes: src.nodes.map(n => ({ ...n, polygon: n.polygon ? [...n.polygon.map(p => [...p])] : undefined })),
      edges: src.edges.map(e => ({ ...e, cp: e.cp ? [...e.cp] : undefined, clogged: false, active: false, flow: 0, healing: false, leaked: false, flowDir: 0 })),
    };
    this.zones = this.topo.nodes.filter(n => n.type === 'zone');
    this.zones.forEach(z => {
      z.irrigating = false;
      z.pulsePhase = 0;
      z.pulseState = false;
      z.unreachable = false;
    });
    this.moistureHistory = {};
    this.zones.forEach(z => {
      this.moistureHistory[z.id] = [{ t: 0, v: z.moisture }];
    });
  }

  switchTopology(key) {
    this.loadTopology(key);
    this.time = 0;
    this.activeRoutes = {};
    this.eventLog = [];
    this.healEvents = [];
    this.flowHistory = [];
    this.totalWaterUsed = 0;
    this.totalWaterSaved = 0;
    this.addLog('info', `Switched to topology: ${this.topo.name}`);
  }

  // ── Weather multiplier ──
  getDecayMult() {
    let m = 1.0;
    m *= 1 + (this.weather.temp - 25) * 0.012;
    m *= 1 + (55 - this.weather.humidity) * 0.006;
    m *= 1 + this.weather.wind * 0.003;
    if (this.weather.condition === 'rain') m *= 0.08;
    if (this.weather.condition === 'heatwave') m *= 2.5;
    return Math.max(0.05, m);
  }

  // ── Dijkstra from pump (node 0) ──
  dijkstra(target) {
    const nodes = this.topo.nodes;
    const n = Math.max(...nodes.map(nd => nd.id)) + 1;
    const dist = new Array(n).fill(Infinity);
    const prev = new Array(n).fill(-1);
    const visited = new Array(n).fill(false);
    dist[0] = 0;

    const adj = {};
    for (let i = 0; i < n; i++) adj[i] = [];
    for (const e of this.topo.edges) {
      if (e.clogged) continue;
      adj[e.from].push({ to: e.to, eid: e.id });
      adj[e.to].push({ to: e.from, eid: e.id });
    }

    for (let iter = 0; iter < n; iter++) {
      let u = -1;
      for (let j = 0; j < n; j++) {
        if (!visited[j] && (u === -1 || dist[j] < dist[u])) u = j;
      }
      if (u === -1 || dist[u] === Infinity) break;
      visited[u] = true;
      for (const { to: v } of (adj[u] || [])) {
        if (dist[u] + 1 < dist[v]) { dist[v] = dist[u] + 1; prev[v] = u; }
      }
    }

    if (dist[target] === Infinity) return null;
    const path = [];
    let cur = target;
    while (cur !== -1) { path.unshift(cur); cur = prev[cur]; }
    return path;
  }

  getPathEdges(path) {
    const out = [];
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1];
      const e = this.topo.edges.find(ed => (ed.from === a && ed.to === b) || (ed.to === a && ed.from === b));
      if (e) out.push({ edge: e, fromNode: a, toNode: b });
    }
    return out;
  }

  // ── Predict moisture ──
  predictMoisture(zone, secs) {
    const soil = SOIL_TYPES[zone.soil];
    if (!soil) return zone.moisture;
    const dm = this.getDecayMult();
    if (this.weather.condition === 'rain') return Math.min(96, zone.moisture + secs * 1.2 * soil.absorption);
    return zone.moisture * Math.pow(soil.decayRate, secs * dm * 8);
  }

  // ── Update moisture ──
  updateMoisture(dt) {
    const dm = this.getDecayMult();
    for (const z of this.zones) {
      const soil = SOIL_TYPES[z.soil];
      if (!soil) continue;
      const decay = Math.pow(soil.decayRate, dt * dm * 8);
      z.moisture *= decay;
      if (this.weather.condition === 'rain') z.moisture = Math.min(96, z.moisture + dt * 1.2 * soil.absorption);
      if (z.irrigating && !z.unreachable) {
        const cycle = soil.pulseOn + soil.pulseOff;
        const phase = (z.pulsePhase * 1000) % cycle;
        z.pulseState = phase < soil.pulseOn;
        if (z.pulseState) {
          const pathLen = this.activeRoutes[z.id]?.path?.length || 3;
          const pressureFactor = Math.max(0.3, 1 - (pathLen - 2) * 0.1);
          z.moisture = Math.min(100, z.moisture + dt * 5.5 * soil.absorption * pressureFactor);
          this.totalWaterUsed += dt * 0.5;
        }
        z.pulsePhase += dt;
      } else {
        z.pulseState = false;
      }
      z.moisture = Math.max(0, Math.min(100, z.moisture));
      const hist = this.moistureHistory[z.id];
      if (hist && this.time - hist[hist.length - 1].t >= 0.5) {
        hist.push({ t: this.time, v: z.moisture });
        if (hist.length > 250) hist.shift();
      }
    }
  }

  // ── Compute routes ──
  computeRoutes() {
    for (const e of this.topo.edges) { e.active = false; e.flow = 0; e.flowDir = 0; }
    for (const z of this.zones) { z.irrigating = false; z.unreachable = false; }
    const routes = {};

    for (const z of this.zones) {
      const low = z.moisture < this.MOISTURE_LOW;
      const crit = z.moisture < this.MOISTURE_CRITICAL;
      const predLow = this.predictMoisture(z, this.PREDICT_AHEAD) < this.PREDICT_THRESHOLD;
      let need = low || crit;
      let predictive = false;
      if (!need && predLow && z.moisture < this.MOISTURE_TARGET) { need = true; predictive = true; }
      if (z.moisture >= this.MOISTURE_TARGET) need = false;

      if (need) {
        const path = this.dijkstra(z.id);
        if (path) {
          const pe = this.getPathEdges(path);
          pe.forEach(({ edge, fromNode, toNode }) => {
            edge.active = true; edge.flow = 1;
            edge.flowDir = (edge.from === fromNode) ? 1 : -1;
          });
          z.irrigating = true;
          routes[z.id] = { path, predictive };
        } else {
          z.unreachable = true;
        }
      }
    }

    // Log transitions
    for (const z of this.zones) {
      const was = this.activeRoutes[z.id];
      const now = routes[z.id];
      if (!was && now) {
        const pathStr = now.path.map(nid => { const nd = this.topo.nodes.find(n => n.id === nid); return nd?.label || (nd?.type === 'zone' ? `Z${nd.zoneNum}` : `J${nd.id}`); }).join(' → ');
        if (now.predictive) {
          this.addLog('predict', `Zone ${z.zoneNum} predicted drop to ${this.predictMoisture(z, this.PREDICT_AHEAD).toFixed(0)}% in ${this.PREDICT_AHEAD}s. Scheduling irrigation.`);
          this.addLog('route', `Optimal path: ${pathStr}`);
        } else if (z.moisture < this.MOISTURE_CRITICAL) {
          this.addLog('alert', `🚨 Zone ${z.zoneNum} critical at ${z.moisture.toFixed(0)}%!`);
        } else {
          this.addLog('info', `Irrigating Zone ${z.zoneNum} via ${pathStr}`);
        }
        const soil = SOIL_TYPES[z.soil];
        if (soil) this.addLog('info', `${soil.name} soil detected in Zone ${z.zoneNum}. Using pulse pattern: ${soil.name.toUpperCase().replace(' ', '_')}_SOAK`);
      } else if (was && !now) {
        this.addLog('success', `✓ Zone ${z.zoneNum} reached target (${z.moisture.toFixed(0)}%) — irrigation stopped`);
        this.totalWaterSaved += 0.2;
      }
      if (z.unreachable && !this.activeRoutes[z.id]?.unreachable) {
        this.addLog('alert', `❗ Zone ${z.zoneNum} unreachable — no water access!`);
      }
    }
    this.activeRoutes = routes;
  }

  // ── Clog edge ──
  clogEdge(edgeId) {
    const e = this.topo.edges.find(ed => ed.id === edgeId);
    if (!e || e.clogged) return;
    e.clogged = true; e.active = false; e.flow = 0; e.healing = true;
    const fn = this.topo.nodes.find(n => n.id === e.from);
    const tn = this.topo.nodes.find(n => n.id === e.to);
    const fl = fn?.label || (fn?.type === 'zone' ? `Z${fn.zoneNum}` : `J${fn.id}`);
    const tl = tn?.label || (tn?.type === 'zone' ? `Z${tn.zoneNum}` : `J${tn.id}`);
    this.addLog('alert', `Clog detected in pipe (${fl} → ${tl})`);

    setTimeout(() => {
      this.addLog('heal', 'Re-routing...');
      setTimeout(() => {
        this.computeRoutes();
        e.healing = false;
        let allOk = true;
        for (const z of this.zones) { if (this.dijkstra(z.id) === null) allOk = false; }
        if (allOk) {
          this.addLog('success', `New path computed. Self-heal successful.`);
        } else {
          this.addLog('alert', `Partial heal — some zones unreachable. Manual intervention required.`);
        }
        this.healEvents.push({ time: this.time, label: `${fl}→${tl}`, ok: allOk });
      }, 800);
    }, 600);
  }

  // ── Clog random edge ──
  clogRandom() {
    const candidates = this.topo.edges.filter(e => !e.clogged && e.active);
    if (candidates.length === 0) {
      const fallback = this.topo.edges.filter(e => !e.clogged);
      if (fallback.length > 0) this.clogEdge(fallback[Math.floor(Math.random() * fallback.length)].id);
      return;
    }
    this.clogEdge(candidates[Math.floor(Math.random() * candidates.length)].id);
  }

  // ── Leak ──
  addLeak() {
    const candidates = this.topo.edges.filter(e => !e.clogged && !e.leaked);
    if (candidates.length === 0) return;
    const e = candidates[Math.floor(Math.random() * candidates.length)];
    e.leaked = true;
    this.addLog('alert', `💧 Leak detected on pipe #${e.id}. Flow reduced.`);
  }

  // ── Weather ──
  setWeather(cond) {
    if (this.weather.condition === cond) { this.weather.condition = 'normal'; cond = 'normal'; }
    this.weather.condition = cond;
    if (cond === 'rain') { this.weather.temp = 24; this.weather.humidity = 88; this.weather.wind = 3; this.weather.rainChance = 95; this.addLog('weather', '🌧 Heavy rain — reducing irrigation demand'); }
    else if (cond === 'heatwave') { this.weather.temp = 43; this.weather.humidity = 18; this.weather.wind = 14; this.weather.solar = 920; this.addLog('weather', '☀️ Heatwave alert — evaporation 2.5×'); }
    else { this.weather.temp = 32; this.weather.humidity = 45; this.weather.wind = 8; this.weather.rainChance = 20; this.weather.solar = 650; this.addLog('weather', '⛅ Weather normalized'); }
  }

  addLog(type, msg) {
    this.eventLog.unshift({ time: this.time, type, msg, id: `${Date.now()}-${Math.random().toString(36).substr(2, 4)}` });
    if (this.eventLog.length > 100) this.eventLog.pop();
  }

  tick(realDt) {
    if (!this.running) return;
    const dt = realDt * this.timeScale;
    this.time += dt;
    this.updateMoisture(dt);
    this.computeRoutes();
    // Record flow history
    if (Math.floor(this.time) > Math.floor(this.time - dt)) {
      const activeEdges = this.topo.edges.filter(e => e.active).length;
      this.flowHistory.push({ t: this.time, flow: activeEdges * 2.4, pressure: 1.2 + activeEdges * 0.03 });
      if (this.flowHistory.length > 120) this.flowHistory.shift();
    }
  }

  getMetrics() {
    const avgMoist = this.zones.length > 0 ? this.zones.reduce((s, z) => s + z.moisture, 0) / this.zones.length : 0;
    const activeEdges = this.topo.edges.filter(e => e.active).length;
    const totalEdges = this.topo.edges.length;
    const clogged = this.topo.edges.filter(e => e.clogged).length;
    const leaked = this.topo.edges.filter(e => e.leaked).length;
    const irrigating = this.zones.filter(z => z.irrigating).length;
    const unreachable = this.zones.filter(z => z.unreachable).length;
    return {
      avgMoisture: avgMoist,
      flowRate: activeEdges * 2.4,
      pressure: Math.max(0, 1.42 - clogged * 0.15 - leaked * 0.08),
      efficiency: totalEdges > 0 ? Math.max(0, Math.round((1 - clogged / totalEdges - leaked * 0.5 / totalEdges) * 100)) : 0,
      waterSaved: Math.round(this.totalWaterSaved / (this.totalWaterUsed + this.totalWaterSaved + 0.01) * 100),
      energy: Math.round(80 + activeEdges * 5),
      activeValves: `${activeEdges} / ${totalEdges}`,
      sensorsOnline: `${this.zones.length * 3 - clogged} / ${this.zones.length * 3}`,
      clogged, leaked, irrigating, unreachable,
    };
  }

  reset() {
    this.loadTopology(this.topoKey);
    this.time = 0;
    this.activeRoutes = {};
    this.eventLog = [];
    this.healEvents = [];
    this.flowHistory = [];
    this.totalWaterUsed = 0;
    this.totalWaterSaved = 0;
    this.weather = { temp: 32, humidity: 45, wind: 8, condition: 'normal', rainChance: 20, solar: 650 };
    this.addLog('info', '🔄 HYDRA MESH reset — all systems nominal');
  }
}
