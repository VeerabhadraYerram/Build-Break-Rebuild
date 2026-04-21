# 💧 HYDRA MESH - Self-Healing Adaptive Irrigation Intelligence

HYDRA MESH is a high-fidelity, production-grade digital twin of an adaptive agricultural irrigation system. Moving beyond abstract graph visualizations, this project presents a full geographic and physics-based simulation of a smart irrigation network that responds intelligently to environmental changes and system failures.

## 🌟 Key Features

### 🗺️ Geographic Digital Twin
- **Realistic Field Rendering:** A beautiful, dark-themed satellite map style background.
- **Organic Zones:** Realistically shaped farm plots (not simple geometric circles) colored via a dynamic moisture heatmap gradient (green → red).
- **Physical Flow Network:** Curved pipe paths connecting a central water pump to various delivery junctions and field zones.
- **Directional Flow Animation:** Visual water particles flowing through the network tracing active flow paths.

### 🧠 AI & Intelligent Simulation
- **Predictive Moisture Modeling:** Considers zone-specific soil types, baseline absorption, and environment variables to project dry-out timeframes and proactively schedule irrigation.
- **Pulse-Modulation Delivery:** Tailored watering patterns based on soil type profiles (e.g. Clay vs. Sandy Loam) visible through live waveform charts.
- **Dijkstra-Powered Pathfinding:** Implements physical flow constraints. Water originates securely from the pump—if a path is severed, the system relies on flow logic to guarantee delivery.
- **Self-Healing Mechanics:** Actively monitored pipes will automatically trigger a reroute computation if a blockage (clog) occurs, ensuring the crops are not left dry while showing live logs in the AI Decision Feed.

### 📊 Production-Grade Monitoring Dashboard
- **Telemetry & Metrics:** Live tracking of Average Moisture, Flow Rate (L/min), System Pressure (bar), Efficiency, and Energy Use.
- **AI Decision Feed:** Real-time log monitor detailing route optimization, soil profile detections, and health warnings.
- **Live Analytical Charts:** High-performance, custom HTML canvas scatter/line charts depicting upcoming moisture targets and system-wide pressure heatmaps.
- **System Health Monitor:** Instant visibility into active valves, sensor count, node blockages, and pipe leaks.
- **Topology Switching:** Instantly swap between multiple farm layouts (Northern Field, Eastern Orchard, etc.), complete with deterministic seeded PRNG polygon generation.

### 🌤️ Weather Simulation Controls
- Introduce live atmospheric changes such as **Heavy Rain** (accelerated moisture scaling and suppressed decay rates) and **Heatwaves** (aggressive evaporation) dynamically.
- Interactive Clog & Leak injectors to instantly challenge the AI routing engine and watch the self-healing algorithm kick in.

## 🚀 Tech Stack

- **Core**: Vanilla JavaScript (ES6+), HTML5, Canvas API.
- **Styling**: Pure CSS3 with modern glassmorphism design parameters and flexible grids.
- **Build Tool**: Vite (Lightning fast dev server).

## 🛠️ Running Locally

1. Clone the repository:
   ```bash
   git clone https://github.com/VeerabhadraYerram/Build-Break-Rebuild.git
   ```
2. Navigate to the app directory:
   ```bash
   cd Build-Break-Rebuild/hydra-mesh
   ```
3. Install dependencies:
   ```bash
   npm install
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```
5. Open your browser at `http://localhost:3000` to interact with the simulation.

## 🎮 How to use the Demo
- **Observe:** Let the dashboard run naturally. The AI will observe moisture drops and independently dispatch water using optimal pipe paths.
- **Introduce Clogs:** Click "Introduce Clog" and hover over an active bright blue pipe to break it. Watch the AI immediately halt, recalculate, and push a self-heal alternate route if one exists.
- **Toggle Weather:** Activate "☀️ Heatwave" or "🌧️ Heavy Rain" to stress test the simulation's dynamic response limits.
- **Speed Up:** Click the "3x" or "10x" time acceleration buttons to quickly see the system run through irrigation cycles.

## 📁 Repository Structure
- `/src/main.js` - Application entry point linking the engine to UI listeners.
- `/src/simulation.js` - Core computational engine (Moisture decay algorithms, Dijkstra mapping, Weather impacts).
- `/src/renderer.js` - Visual heavy-lifter executing Canvas drawing for polygons, UI charts, curve mapping, and particle paths.
- `/src/topologies.js` - Farm layouts, PRNG logic, and coordinate data generation.
- `/src/style.css` - Custom styling handling the robust dark monitoring visuals.

---
*Built as a state-of-the-art interactive digital twin.*
