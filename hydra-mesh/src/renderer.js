/* ============================================
   HYDRA MESH v2 — Renderer
   Terrain canvas, organic zones, curved pipes,
   directional flow, dashboard panels, charts
   ============================================ */
import { SOIL_TYPES, ZONE_PALETTE, TOPOLOGY_LIST } from './topologies.js';

// ── Seeded PRNG for terrain ──
function mulberry32(s){return function(){let t=s+=0x6d2b79f5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296};}

// ── Moisture → Color ──
function moistColor(m) {
  const t = Math.max(0, Math.min(1, m / 100));
  let r, g, b;
  if (t > 0.6) { const p = (t - 0.6) / 0.4; r = Math.floor(120 * (1 - p)); g = Math.floor(140 + 115 * p); b = Math.floor(50 * (1 - p * 0.3)); }
  else if (t > 0.3) { const p = (t - 0.3) / 0.3; r = Math.floor(200 - 80 * p); g = Math.floor(100 + 40 * p); b = 40; }
  else { const p = t / 0.3; r = Math.floor(200 + 55 * (1 - p)); g = Math.floor(60 + 40 * p); b = 30; }
  return { r, g, b };
}

export class Renderer {
  constructor(sim) {
    this.sim = sim;
    this.canvas = document.getElementById('fieldCanvas');
    this.ctx = this.canvas.getContext('2d');
    this.cw = 0; this.ch = 0;
    this.time = 0;
    this.terrainCache = null;
    this.particles = [];
    this.hoveredEdge = null;
    this.hoveredZone = null;

    // Chart canvases
    this.mChart = document.getElementById('moistureChart');
    this.fChart = document.getElementById('flowChart');
    this.pChart = document.getElementById('pressureChart');

    this._resize();
    window.addEventListener('resize', () => { this.terrainCache = null; this._resize(); });
    this.canvas.addEventListener('mousemove', e => this._onMouseMove(e));
    this.canvas.addEventListener('click', e => this._onClick(e));
    this.canvas.addEventListener('mouseleave', () => { this.hoveredEdge = null; this.hoveredZone = null; this._hideTooltip(); });

    this._buildTopologyList();
    this._buildPulseRows();
  }

  _resize() {
    const cont = document.getElementById('canvasContainer');
    if (!cont) return;
    const r = cont.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.cw = r.width; this.ch = r.height;
    this.canvas.width = this.cw * dpr; this.canvas.height = this.ch * dpr;
    this.canvas.style.width = this.cw + 'px'; this.canvas.style.height = this.ch + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.terrainCache = null;
    // Charts
    [this.mChart, this.fChart, this.pChart].forEach(c => {
      if (!c) return;
      const cr = c.parentElement.getBoundingClientRect();
      c.width = cr.width * dpr; c.height = (cr.height - 28) * dpr;
      c.style.width = cr.width + 'px'; c.style.height = (cr.height - 28) + 'px';
      c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
    });
  }

  // ═══════════════════════════════════════
  //  TERRAIN BACKGROUND
  // ═══════════════════════════════════════
  _drawTerrain() {
    if (this.terrainCache) { this.ctx.drawImage(this.terrainCache, 0, 0, this.cw, this.ch); return; }
    const off = document.createElement('canvas');
    off.width = this.cw; off.height = this.ch;
    const c = off.getContext('2d');
    // Base
    const bg = c.createLinearGradient(0, 0, this.cw, this.ch);
    bg.addColorStop(0, '#0c1a0e'); bg.addColorStop(0.5, '#0e1612'); bg.addColorStop(1, '#0a120f');
    c.fillStyle = bg; c.fillRect(0, 0, this.cw, this.ch);
    // Noise texture
    const rng = mulberry32(42);
    for (let i = 0; i < 6000; i++) {
      const x = rng() * this.cw, y = rng() * this.ch, sz = 1 + rng() * 3;
      const gv = Math.floor(15 + rng() * 25), bv = Math.floor(10 + rng() * 15);
      c.fillStyle = `rgba(${bv},${gv},${bv * 0.6},${0.08 + rng() * 0.15})`;
      c.fillRect(x, y, sz, sz);
    }
    // Large terrain patches
    for (let i = 0; i < 40; i++) {
      const x = rng() * this.cw, y = rng() * this.ch, r = 20 + rng() * 60;
      const gd = c.createRadialGradient(x, y, 0, x, y, r);
      const gv = Math.floor(18 + rng() * 22);
      gd.addColorStop(0, `rgba(${gv + 5},${gv + 12},${gv},0.12)`); gd.addColorStop(1, 'transparent');
      c.fillStyle = gd; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // Field lines (subtle)
    c.strokeStyle = 'rgba(30,50,35,0.08)'; c.lineWidth = 0.5;
    for (let i = 0; i < 30; i++) {
      const y = rng() * this.ch;
      c.beginPath(); c.moveTo(0, y); c.lineTo(this.cw, y + (rng() - 0.5) * 20); c.stroke();
    }
    this.terrainCache = off;
    this.ctx.drawImage(off, 0, 0, this.cw, this.ch);
  }

  // ═══════════════════════════════════════
  //  ZONE POLYGONS (farm plots)
  // ═══════════════════════════════════════
  _drawZones() {
    const c = this.ctx;
    for (const z of this.sim.zones) {
      if (!z.polygon) continue;
      const pts = z.polygon.map(p => [p[0] * this.cw, p[1] * this.ch]);
      const mc = moistColor(z.moisture);
      const isHover = this.hoveredZone === z.id;
      const isCrit = z.moisture < this.sim.MOISTURE_CRITICAL;
      const isUnreachable = z.unreachable;

      c.save();
      c.beginPath();
      c.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1], cur = pts[i];
        const mx = (prev[0] + cur[0]) / 2, my = (prev[1] + cur[1]) / 2;
        c.quadraticCurveTo(prev[0], prev[1], mx, my);
      }
      c.closePath();

      // Fill
      const alpha = isHover ? 0.50 : 0.35;
      c.fillStyle = isUnreachable
        ? `rgba(200,30,30,${alpha})`
        : `rgba(${mc.r},${mc.g},${mc.b},${alpha})`;
      c.fill();

      // Border
      c.strokeStyle = isUnreachable
        ? `rgba(239,68,68,0.6)`
        : isHover ? `rgba(${mc.r},${mc.g},${mc.b},0.7)` : `rgba(${mc.r},${mc.g},${mc.b},0.35)`;
      c.lineWidth = isHover ? 2 : 1.2;
      c.stroke();

      // Critical pulse animation
      if (isCrit && !isUnreachable) {
        const pAlpha = 0.15 + Math.sin(this.time * 4) * 0.1;
        c.fillStyle = `rgba(239,68,68,${pAlpha})`;
        c.fill();
      }

      // Label
      const cx = z.x * this.cw, cy = z.y * this.ch;
      c.font = 'bold 11px Inter';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = isUnreachable ? 'rgba(239,68,68,0.9)' : 'rgba(255,255,255,0.85)';
      c.fillText(z.zoneNum, cx, cy - 7);
      c.font = '600 10px "JetBrains Mono"';
      c.fillStyle = isUnreachable ? 'rgba(239,68,68,0.7)' : `rgba(${mc.r},${mc.g},${mc.b},0.9)`;
      c.fillText(`${z.moisture.toFixed(0)}%`, cx, cy + 6);

      if (isUnreachable) {
        c.font = '8px Inter';
        c.fillStyle = 'rgba(239,68,68,0.6)';
        c.fillText('NO WATER', cx, cy + 18);
      }

      c.restore();
    }
  }

  // ═══════════════════════════════════════
  //  PIPES (curved network)
  // ═══════════════════════════════════════
  _drawPipes() {
    const c = this.ctx;
    for (const e of this.sim.topo.edges) {
      const fn = this.sim.topo.nodes.find(n => n.id === e.from);
      const tn = this.sim.topo.nodes.find(n => n.id === e.to);
      if (!fn || !tn) continue;
      const fx = fn.x * this.cw, fy = fn.y * this.ch;
      const tx = tn.x * this.cw, ty = tn.y * this.ch;
      const isHover = this.hoveredEdge === e.id;

      c.save();
      c.beginPath();
      c.moveTo(fx, fy);
      if (e.cp) {
        c.quadraticCurveTo(e.cp[0] * this.cw, e.cp[1] * this.ch, tx, ty);
      } else {
        c.lineTo(tx, ty);
      }

      if (e.clogged) {
        c.strokeStyle = 'rgba(239,68,68,0.8)';
        c.lineWidth = isHover ? 4 : 3;
        c.setLineDash([]);
      } else if (e.leaked) {
        c.strokeStyle = 'rgba(245,158,11,0.6)';
        c.lineWidth = 2;
        c.setLineDash([4, 4]);
      } else if (e.active) {
        c.strokeStyle = isHover ? 'rgba(0,229,255,0.9)' : 'rgba(0,229,255,0.55)';
        c.lineWidth = isHover ? 3 : 2;
        c.setLineDash([]);
        // Glow
        c.shadowColor = 'rgba(0,229,255,0.3)'; c.shadowBlur = 6;
      } else {
        c.strokeStyle = isHover ? 'rgba(100,140,100,0.7)' : 'rgba(80,120,80,0.35)';
        c.lineWidth = isHover ? 2 : 1.5;
        c.setLineDash([3, 5]);
      }
      c.stroke();
      c.restore();

      // Clog X marker
      if (e.clogged) {
        const mx = e.cp ? this._bezMid(fx, fy, e.cp[0] * this.cw, e.cp[1] * this.ch, tx, ty) : { x: (fx + tx) / 2, y: (fy + ty) / 2 };
        c.save();
        c.strokeStyle = '#ef4444'; c.lineWidth = 2.5;
        const s = 6;
        c.beginPath(); c.moveTo(mx.x - s, mx.y - s); c.lineTo(mx.x + s, mx.y + s); c.stroke();
        c.beginPath(); c.moveTo(mx.x + s, mx.y - s); c.lineTo(mx.x - s, mx.y + s); c.stroke();
        c.restore();
      }
    }
  }

  _bezMid(x0, y0, cx, cy, x1, y1) {
    const t = 0.5;
    return { x: (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1, y: (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1 };
  }

  // ═══════════════════════════════════════
  //  FLOW PARTICLES (directional)
  // ═══════════════════════════════════════
  _spawnParticles() {
    const active = this.sim.topo.edges.filter(e => e.active && !e.clogged);
    // Emit ~2 particles per active edge per second
    for (const e of active) {
      if (Math.random() > 0.06) continue;
      const fn = this.sim.topo.nodes.find(n => n.id === e.from);
      const tn = this.sim.topo.nodes.find(n => n.id === e.to);
      if (!fn || !tn) continue;
      // Direction: from pump side to zone side (flowDir)
      const startNode = e.flowDir >= 0 ? fn : tn;
      const endNode = e.flowDir >= 0 ? tn : fn;
      this.particles.push({
        sx: startNode.x, sy: startNode.y, ex: endNode.x, ey: endNode.y,
        cpx: e.cp ? e.cp[0] : null, cpy: e.cp ? e.cp[1] : null,
        t: 0, speed: 0.015 + Math.random() * 0.01, alpha: 0.7 + Math.random() * 0.3,
      });
    }
    if (this.particles.length > 400) this.particles.splice(0, this.particles.length - 400);
  }

  _drawParticles(dt) {
    const c = this.ctx;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.t += p.speed * dt * 60;
      if (p.t >= 1) { this.particles.splice(i, 1); continue; }
      let px, py;
      if (p.cpx !== null) {
        const t = p.t;
        px = (1 - t) * (1 - t) * p.sx + 2 * (1 - t) * t * p.cpx + t * t * p.ex;
        py = (1 - t) * (1 - t) * p.sy + 2 * (1 - t) * t * p.cpy + t * t * p.ey;
      } else {
        px = p.sx + (p.ex - p.sx) * p.t;
        py = p.sy + (p.ey - p.sy) * p.t;
      }
      const x = px * this.cw, y = py * this.ch;
      const fadeAlpha = p.alpha * (p.t < 0.1 ? p.t / 0.1 : p.t > 0.85 ? (1 - p.t) / 0.15 : 1);
      c.beginPath(); c.arc(x, y, 2, 0, Math.PI * 2);
      c.fillStyle = `rgba(0,229,255,${fadeAlpha})`;
      c.fill();
      // Tiny glow
      const gd = c.createRadialGradient(x, y, 0, x, y, 5);
      gd.addColorStop(0, `rgba(0,229,255,${fadeAlpha * 0.3})`); gd.addColorStop(1, 'transparent');
      c.fillStyle = gd; c.fillRect(x - 5, y - 5, 10, 10);
    }
  }

  // ═══════════════════════════════════════
  //  NODES (pump, junctions)
  // ═══════════════════════════════════════
  _drawNodes() {
    const c = this.ctx;
    for (const n of this.sim.topo.nodes) {
      const x = n.x * this.cw, y = n.y * this.ch;
      if (n.type === 'pump') {
        // Pump icon
        c.save();
        c.beginPath(); c.arc(x, y, 12, 0, Math.PI * 2);
        const pg = c.createRadialGradient(x, y, 0, x, y, 14);
        pg.addColorStop(0, 'rgba(16,185,129,0.9)'); pg.addColorStop(1, 'rgba(16,185,129,0.2)');
        c.fillStyle = pg; c.fill();
        c.strokeStyle = 'rgba(16,185,129,0.8)'; c.lineWidth = 1.5; c.stroke();
        // Pump triangle
        c.fillStyle = '#fff';
        c.beginPath(); c.moveTo(x, y - 5); c.lineTo(x - 4, y + 3); c.lineTo(x + 4, y + 3); c.closePath(); c.fill();
        c.font = '600 8px Inter'; c.textAlign = 'center'; c.fillStyle = '#fff';
        c.fillText('PUMP', x, y + 22);
        c.restore();
      } else if (n.type === 'junction') {
        // Small dot
        const hasFlow = this.sim.topo.edges.some(e => (e.from === n.id || e.to === n.id) && e.active);
        c.beginPath(); c.arc(x, y, 3, 0, Math.PI * 2);
        c.fillStyle = hasFlow ? 'rgba(16,185,129,0.7)' : 'rgba(80,110,80,0.4)';
        c.fill();
      }
    }
  }

  // ═══════════════════════════════════════
  //  WEATHER EFFECTS
  // ═══════════════════════════════════════
  _drawWeatherFx() {
    const c = this.ctx;
    if (this.sim.weather.condition === 'rain') {
      // Rain drops
      const rng = mulberry32(Math.floor(this.time * 10));
      c.strokeStyle = 'rgba(100,160,255,0.15)'; c.lineWidth = 0.8;
      for (let i = 0; i < 60; i++) {
        const x = rng() * this.cw, y = rng() * this.ch;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x - 2, y + 8); c.stroke();
      }
    } else if (this.sim.weather.condition === 'heatwave') {
      // Heat shimmer
      const shimmer = c.createLinearGradient(0, this.ch - 40, 0, this.ch);
      shimmer.addColorStop(0, 'transparent');
      shimmer.addColorStop(1, `rgba(255,120,0,${0.04 + Math.sin(this.time * 2) * 0.02})`);
      c.fillStyle = shimmer; c.fillRect(0, 0, this.cw, this.ch);
    }
  }

  // ═══════════════════════════════════════
  //  DASHBOARD PANELS
  // ═══════════════════════════════════════
  _updateDashboard() {
    const m = this.sim.getMetrics();
    const t = this.sim.time;
    const ts = `${String(Math.floor(t / 3600) % 24).padStart(2, '0')}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}:${String(Math.floor(t) % 60).padStart(2, '0')}`;

    this._setText('headerClock', ts);
    this._setText('headerTemp', `🌡 ${this.sim.weather.temp}°C`);
    this._setText('mMoist', `${m.avgMoisture.toFixed(0)}%`);
    this._setText('mFlow', `${m.flowRate.toFixed(1)} L/min`);
    this._setText('mPressure', `${m.pressure.toFixed(2)} bar`);
    this._setText('mEff', `${m.efficiency}%`);
    this._setText('mSaved', `${m.waterSaved}%`);
    this._setText('mEnergy', `${m.energy} W`);

    // Environment
    this._setText('envTemp', `${this.sim.weather.temp} °C`);
    this._setText('envHum', `${this.sim.weather.humidity} %`);
    this._setText('envWind', `${this.sim.weather.wind} km/h`);
    this._setText('envRain', `${this.sim.weather.rainChance}% (2h)`);
    this._setText('envSolar', `${this.sim.weather.solar} W/m²`);

    // System health
    this._setText('hValves', m.activeValves);
    this._setText('hSensors', m.sensorsOnline);
    const pEl = document.getElementById('hPressure');
    if (pEl) { pEl.textContent = m.clogged > 0 ? '⚠' : '✓'; pEl.className = `mono ${m.clogged > 0 ? 'warn' : 'ok'}`; }
    this._setText('hLeaks', m.leaked);
    this._setText('hBlocks', m.clogged);
    const hb = document.getElementById('healthBadge');
    if (hb) {
      const ok = m.clogged === 0 && m.leaked === 0 && m.unreachable === 0;
      hb.textContent = ok ? 'HEALTHY' : 'DEGRADED';
      hb.className = `health-badge${ok ? '' : ' degraded'}`;
    }

    // Weather button states
    document.querySelectorAll('.weather-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.weather === this.sim.weather.condition);
    });
  }

  _setText(id, val) { const el = document.getElementById(id); if (el) el.textContent = val; }

  // ── AI Feed ──
  _updateFeed() {
    const container = document.getElementById('aiFeed');
    if (!container) return;
    const logs = this.sim.eventLog.slice(0, 20);
    let html = '';
    for (const log of logs) {
      const mins = Math.floor(Math.max(0, log.time) / 60);
      const secs = Math.floor(Math.max(0, log.time)) % 60;
      const ts = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      html += `<div class="feed-entry ${log.type}"><span class="feed-time">${ts}</span><span class="feed-msg">${log.msg}</span></div>`;
    }
    if (container.innerHTML !== html) container.innerHTML = html;
  }

  // ── Pulse waveforms ──
  _buildPulseRows() {
    const container = document.getElementById('pulseList');
    if (!container) return;
    // Show first 5 irrigating zones or first 5 zones
    container.innerHTML = '';
  }

  _updatePulse() {
    const container = document.getElementById('pulseList');
    if (!container) return;
    const irrigating = this.sim.zones.filter(z => z.irrigating).slice(0, 5);
    if (irrigating.length === 0 && container.children.length === 0) {
      container.innerHTML = '<div style="font-size:10px;color:rgba(140,160,190,0.35);padding:4px;">No active irrigation</div>';
      return;
    }
    let html = '';
    for (const z of irrigating) {
      const soil = SOIL_TYPES[z.soil];
      const color = ZONE_PALETTE[(z.zoneNum - 1) % ZONE_PALETTE.length];
      const cycle = soil ? ((soil.pulseOn + soil.pulseOff) / 1000).toFixed(1) : '0';
      // Generate waveform SVG
      const pts = [];
      const steps = 40;
      const cycleTot = soil ? soil.pulseOn + soil.pulseOff : 400;
      for (let i = 0; i <= steps; i++) {
        const x = (i / steps) * 100;
        const tMs = ((z.pulsePhase * 1000 + i * cycleTot / steps) % cycleTot);
        const on = tMs < (soil ? soil.pulseOn : 200);
        pts.push(`${x},${on ? 3 : 15}`);
      }
      html += `<div class="pulse-row">
        <span class="pulse-zone">Zone ${z.zoneNum} (${soil?.name || '?'})</span>
        <div class="pulse-wave"><svg viewBox="0 0 100 18" preserveAspectRatio="none"><polyline points="${pts.join(' ')}" style="stroke:${color};"/></svg></div>
        <span class="pulse-cycle">${cycle}s</span>
      </div>`;
    }
    container.innerHTML = html;
  }

  // ── Topology List ──
  _buildTopologyList() {
    const container = document.getElementById('topoList');
    if (!container) return;
    container.innerHTML = '';
    for (const topo of TOPOLOGY_LIST) {
      const item = document.createElement('div');
      item.className = `topo-item${topo.key === this.sim.topoKey ? ' active' : ''}${!topo.available ? ' unavailable' : ''}`;
      item.dataset.key = topo.key;
      item.innerHTML = `<div class="topo-icon">${topo.icon}</div><div class="topo-info"><div class="topo-name">${topo.name}</div><div class="topo-status">${topo.key === this.sim.topoKey ? 'Active' : (topo.available ? 'Idle' : 'Coming Soon')}</div></div>`;
      if (topo.available) {
        item.addEventListener('click', () => {
          this.sim.switchTopology(topo.key);
          this.particles = [];
          this.terrainCache = null;
          this._buildTopologyList();
          this._buildPulseRows();
          document.getElementById('fieldTitle').textContent = `${topo.name.toUpperCase()} TOPOLOGY`;
        });
      }
      container.appendChild(item);
    }
  }

  // ═══════════════════════════════════════
  //  CHARTS
  // ═══════════════════════════════════════
  _drawMoistureChart() {
    const canvas = this.mChart;
    if (!canvas) return;
    const c = canvas.getContext('2d');
    const w = canvas.clientWidth, h = canvas.clientHeight;
    c.clearRect(0, 0, w, h);

    // Find a zone to chart (first irrigating or lowest moisture)
    let zone = this.sim.zones.find(z => z.irrigating) || this.sim.zones.reduce((a, b) => a.moisture < b.moisture ? a : b, this.sim.zones[0]);
    if (!zone) return;
    const title = document.getElementById('chartMoistTitle');
    if (title) title.textContent = `MOISTURE PREDICTION – ZONE ${zone.zoneNum} (${SOIL_TYPES[zone.soil]?.name?.toUpperCase() || '?'})`;

    const hist = this.sim.moistureHistory[zone.id];
    if (!hist || hist.length < 2) return;
    const pad = { l: 30, r: 10, t: 8, b: 18 };
    const gw = w - pad.l - pad.r, gh = h - pad.t - pad.b;

    // Grid
    c.strokeStyle = 'rgba(255,255,255,0.04)'; c.lineWidth = 0.5;
    for (let y = 0; y <= 100; y += 25) {
      const py = pad.t + gh * (1 - y / 100);
      c.beginPath(); c.moveTo(pad.l, py); c.lineTo(pad.l + gw, py); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.2)'; c.font = '8px JetBrains Mono'; c.textAlign = 'right';
      c.fillText(`${y}`, pad.l - 4, py + 3);
    }

    // Irrigation trigger line
    const trigY = pad.t + gh * (1 - this.sim.MOISTURE_LOW / 100);
    c.setLineDash([3, 3]); c.strokeStyle = 'rgba(239,68,68,0.3)'; c.beginPath();
    c.moveTo(pad.l, trigY); c.lineTo(pad.l + gw, trigY); c.stroke(); c.setLineDash([]);
    c.fillStyle = 'rgba(239,68,68,0.4)'; c.font = '7px Inter'; c.textAlign = 'left';
    c.fillText('← Irrigation Trigger', pad.l + gw - 80, trigY - 3);

    // History line
    const tMin = hist[0].t, tMax = hist[hist.length - 1].t;
    const tRange = Math.max(tMax - tMin, 1);
    c.strokeStyle = ZONE_PALETTE[(zone.zoneNum - 1) % ZONE_PALETTE.length]; c.lineWidth = 1.5;
    c.beginPath();
    hist.forEach((p, i) => {
      const px = pad.l + ((p.t - tMin) / tRange) * gw * 0.7;
      const py = pad.t + gh * (1 - p.v / 100);
      i === 0 ? c.moveTo(px, py) : c.lineTo(px, py);
    });
    c.stroke();

    // Prediction (dashed)
    const lastV = hist[hist.length - 1].v;
    c.setLineDash([3, 3]); c.strokeStyle = 'rgba(139,92,246,0.6)'; c.lineWidth = 1;
    c.beginPath();
    const predStart = pad.l + gw * 0.7;
    c.moveTo(predStart, pad.t + gh * (1 - lastV / 100));
    for (let s = 0; s <= 8; s++) {
      const predicted = this.sim.predictMoisture(zone, s * 10);
      const px = predStart + (s / 8) * gw * 0.3;
      const py = pad.t + gh * (1 - predicted / 100);
      c.lineTo(px, py);
    }
    c.stroke(); c.setLineDash([]);

    // NOW marker
    c.fillStyle = 'rgba(255,255,255,0.3)'; c.font = '7px Inter'; c.textAlign = 'center';
    c.fillText('NOW', predStart, h - 3);
    c.fillText('← Actual', pad.l + gw * 0.25, h - 3);
    c.fillText('Predicted →', predStart + gw * 0.15, h - 3);
  }

  _drawFlowChart() {
    const canvas = this.fChart;
    if (!canvas) return;
    const c = canvas.getContext('2d');
    const w = canvas.clientWidth, h = canvas.clientHeight;
    c.clearRect(0, 0, w, h);
    const fh = this.sim.flowHistory;
    if (fh.length < 2) return;
    const pad = { l: 35, r: 8, t: 8, b: 16 };
    const gw = w - pad.l - pad.r, gh = h - pad.t - pad.b;
    const maxFlow = Math.max(...fh.map(f => f.flow), 1);

    // Current flow text
    c.fillStyle = 'rgba(255,255,255,0.3)'; c.font = '8px Inter'; c.textAlign = 'right';
    c.fillText('L/min', pad.l - 4, pad.t + 3);
    c.fillText(`Current: ${fh[fh.length - 1].flow.toFixed(1)} L/min`, w - pad.r, pad.t + 3);

    // Bars
    const barW = Math.max(2, gw / fh.length - 1);
    for (let i = 0; i < fh.length; i++) {
      const bh = (fh[i].flow / maxFlow) * gh;
      const bx = pad.l + (i / fh.length) * gw;
      const by = pad.t + gh - bh;
      const grad = c.createLinearGradient(bx, by, bx, by + bh);
      grad.addColorStop(0, 'rgba(0,229,255,0.6)'); grad.addColorStop(1, 'rgba(0,229,255,0.1)');
      c.fillStyle = grad;
      c.fillRect(bx, by, barW, bh);
    }

    // Time labels
    c.fillStyle = 'rgba(255,255,255,0.2)'; c.font = '7px JetBrains Mono'; c.textAlign = 'center';
    const labels = ['-5m', '-4m', '-3m', '-2m', '-1m', 'Now'];
    labels.forEach((l, i) => {
      c.fillText(l, pad.l + (i / (labels.length - 1)) * gw, h - 3);
    });
  }

  _drawPressureChart() {
    const canvas = this.pChart;
    if (!canvas) return;
    const c = canvas.getContext('2d');
    const w = canvas.clientWidth, h = canvas.clientHeight;
    c.clearRect(0, 0, w, h);
    const pad = { l: 10, r: 40, t: 8, b: 10 };
    const gw = w - pad.l - pad.r, gh = h - pad.t - pad.b;

    // Pressure heatmap based on zone positions
    for (const z of this.sim.zones) {
      const x = pad.l + z.x * gw;
      const y = pad.t + z.y * gh;
      const pressure = z.unreachable ? 0 : (z.irrigating ? 1.5 + z.moisture * 0.02 : 0.8);
      const r = 20 + Math.random() * 5;
      const grad = c.createRadialGradient(x, y, 0, x, y, r);
      // Color based on pressure: low=blue/purple, high=red/yellow
      const t = Math.min(1, pressure / 2.5);
      const cr = Math.floor(50 + 200 * t);
      const cg = Math.floor(50 + 100 * (1 - Math.abs(t - 0.5) * 2));
      const cb = Math.floor(200 * (1 - t));
      grad.addColorStop(0, `rgba(${cr},${cg},${cb},0.5)`); grad.addColorStop(1, 'transparent');
      c.fillStyle = grad;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // Scale
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.font = '8px Inter'; c.textAlign = 'left';
    c.fillText('Pressure', w - 36, pad.t + 10);
    c.fillText('(bar)', w - 36, pad.t + 20);
    const scaleH = gh * 0.5;
    const scaleX = w - 20;
    const scaleY = pad.t + (gh - scaleH) / 2;
    const sg = c.createLinearGradient(scaleX, scaleY, scaleX, scaleY + scaleH);
    sg.addColorStop(0, 'rgba(250,100,50,0.7)'); sg.addColorStop(0.5, 'rgba(150,150,50,0.5)'); sg.addColorStop(1, 'rgba(50,50,200,0.5)');
    c.fillStyle = sg; c.fillRect(scaleX, scaleY, 8, scaleH);
    c.fillStyle = 'rgba(255,255,255,0.2)'; c.font = '7px JetBrains Mono';
    c.fillText('2.5', scaleX + 10, scaleY + 5);
    c.fillText('0.5', scaleX + 10, scaleY + scaleH);
  }

  // ═══════════════════════════════════════
  //  MOUSE INTERACTION
  // ═══════════════════════════════════════
  _onMouseMove(e) {
    const rect = this.canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    const nx = mx / this.cw, ny = my / this.ch;

    // Check zones
    this.hoveredZone = null;
    for (const z of this.sim.zones) {
      const dx = nx - z.x, dy = ny - z.y;
      if (Math.sqrt(dx * dx + dy * dy) < (z.radius || 0.06)) {
        this.hoveredZone = z.id;
        const soil = SOIL_TYPES[z.soil];
        this._showTooltip(e.clientX, e.clientY,
          `Zone ${z.zoneNum} — ${soil?.name || '?'}`,
          `Moisture: ${z.moisture.toFixed(1)}%\nIrrigating: ${z.irrigating ? 'Yes' : 'No'}${z.unreachable ? '\n❗ UNREACHABLE' : ''}`
        );
        return;
      }
    }

    // Check edges
    this.hoveredEdge = null;
    for (const edge of this.sim.topo.edges) {
      const fn = this.sim.topo.nodes.find(n => n.id === edge.from);
      const tn = this.sim.topo.nodes.find(n => n.id === edge.to);
      if (!fn || !tn) continue;
      if (this._distToEdge(nx, ny, fn.x, fn.y, tn.x, tn.y, edge.cp) < 0.015) {
        this.hoveredEdge = edge.id;
        this._showTooltip(e.clientX, e.clientY,
          `Pipe #${edge.id}`,
          `Status: ${edge.clogged ? '❌ CLOGGED' : edge.leaked ? '💧 LEAKING' : edge.active ? '✓ Active' : 'Idle'}\nClick to introduce clog`
        );
        return;
      }
    }
    this._hideTooltip();
  }

  _onClick(e) {
    if (this.hoveredEdge !== null) {
      this.sim.clogEdge(this.hoveredEdge);
      this.hoveredEdge = null;
      this._hideTooltip();
    }
  }

  _distToEdge(px, py, x1, y1, x2, y2, cp) {
    // Approximate: sample points along edge
    const steps = 10;
    let minD = Infinity;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      let ex, ey;
      if (cp) {
        ex = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * cp[0] + t * t * x2;
        ey = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * cp[1] + t * t * y2;
      } else {
        ex = x1 + (x2 - x1) * t;
        ey = y1 + (y2 - y1) * t;
      }
      const d = Math.sqrt((px - ex) ** 2 + (py - ey) ** 2);
      if (d < minD) minD = d;
    }
    return minD;
  }

  _showTooltip(x, y, title, body) {
    const tt = document.getElementById('tooltip');
    if (!tt) return;
    tt.querySelector('.tt-title').textContent = title;
    tt.querySelector('.tt-body').textContent = body;
    tt.style.left = (x + 12) + 'px'; tt.style.top = (y - 10) + 'px';
    tt.classList.add('visible');
  }

  _hideTooltip() {
    const tt = document.getElementById('tooltip');
    if (tt) tt.classList.remove('visible');
  }

  // ═══════════════════════════════════════
  //  RENDER LOOP
  // ═══════════════════════════════════════
  render(dt) {
    this.time += dt;
    const c = this.ctx;
    c.clearRect(0, 0, this.cw, this.ch);

    this._drawTerrain();
    this._drawZones();
    this._drawPipes();
    this._spawnParticles();
    this._drawParticles(dt);
    this._drawNodes();
    this._drawWeatherFx();

    // Dashboard (throttle to ~10fps for DOM)
    if (Math.floor(this.time * 10) !== Math.floor((this.time - dt) * 10)) {
      this._updateDashboard();
      this._updateFeed();
      this._updatePulse();
    }

    // Charts (~4fps)
    if (Math.floor(this.time * 4) !== Math.floor((this.time - dt) * 4)) {
      this._drawMoistureChart();
      this._drawFlowChart();
      this._drawPressureChart();
    }
  }
}
