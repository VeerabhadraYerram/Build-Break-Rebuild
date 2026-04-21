/* ============================================
   HYDRA MESH v2 — Main Entry
   Initializes simulation, renderer, controls
   ============================================ */
import './style.css';
import { SimulationEngine } from './simulation.js';
import { Renderer } from './renderer.js';

// ── Initialize ──
const sim = new SimulationEngine();
const renderer = new Renderer(sim);

// ── Animation loop ──
let lastTime = performance.now();
function loop(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;
  sim.tick(dt);
  renderer.render(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ═══ CONTROLS ═══

// Speed buttons
document.getElementById('speedGroup')?.addEventListener('click', e => {
  const btn = e.target.closest('.speed-btn');
  if (!btn) return;
  const speed = parseInt(btn.dataset.speed);
  sim.timeScale = speed;
  document.querySelectorAll('.speed-btn').forEach(b => b.classList.toggle('active', b === btn));
});

// Clog button
document.getElementById('clogBtn')?.addEventListener('click', () => sim.clogRandom());

// Leak button
document.getElementById('leakBtn')?.addEventListener('click', () => sim.addLeak());

// Weather buttons
document.getElementById('rainBtn')?.addEventListener('click', () => sim.setWeather('rain'));
document.getElementById('heatBtn')?.addEventListener('click', () => sim.setWeather('heatwave'));

// Reset
document.getElementById('resetBtn')?.addEventListener('click', () => {
  sim.reset();
  renderer.particles = [];
  renderer.terrainCache = null;
  renderer._buildTopologyList();
  renderer._buildPulseRows();
});

// Import button (placeholder)
document.getElementById('importBtn')?.addEventListener('click', () => {
  sim.addLog('info', '📁 Custom topology import — coming soon');
});

console.log('🧬 HYDRA MESH v2 — Digital Twin Initialized');
