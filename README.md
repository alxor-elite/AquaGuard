# 💧 AquaGuard AI — AI Agent for Water Distribution Monitoring

A working prototype of an autonomous agent that watches a municipal water
distribution network, detects abnormal conditions from live sensor telemetry,
**explains why** it reached each conclusion, and recommends the action an
operator should take.

Built as a college / hackathon project. It runs entirely on simulated sensor
data, so there is **no hardware and no API key required** — clone, install, run.

---

## Quick start

```bash
npm install
npm run dev
```

Open <https://aqua-guard-snowy.vercel.app/#/>. That's it — no `.env`, no database, no API key.

```bash
npm run build     # production build into dist/
npm run preview   # serve the production build
npm run server    # OPTIONAL Express AI proxy (see "AI integration")
```

Requires Node 18+ (developed on Node 24).

---

## The 5-minute demo script

1. **Dashboard** — 12 zones, 8 normal / 3 warning / 1 critical, live stat cards.
2. **Live Monitoring** — sensor table updating every 3 seconds; values drift
   naturally rather than jumping.
3. Hit **`Run Emergency Simulation`** in the header (or Control Center).
4. Zone B flow climbs ~500 → ~850 L/min while pressure collapses 4.5 → ~1.8 bar.
5. The **AI Agent** panel detects it, shows its reasoning trace, and reports
   *Possible Pipeline Leakage · HIGH · ~98% confidence*.
6. **Network Map** — Zone B's marker turns red and pulses.
7. The agent recommends inspecting the B2–B3 segment. Click **`Close Valve B3`**.
8. The segment is isolated: water loss stops, pressure recovers, the marker
   goes green, and the leak alert **auto-resolves**.
9. **Analytics** — the incident is visible in the flow, pressure and loss charts.
10. **Predictions** — forward-looking risks (reservoir depletion, pump failure).
11. Open the **AI chat** (bottom right) and ask *"Is Zone B leaking?"*.
12. **`Reset Simulation`** (Control Center) restores the baseline instantly.

---

## How the AI agent works

There are **three independent engines**, all pure functions with no React and no
network calls. Every number shown in the UI is derived from live simulated
telemetry — nothing is hard-coded.

### 1. Anomaly detection — `src/services/anomalyDetection.js`

A rule engine evaluating **9 rules** across **8 sensor channels per zone**
(flow, pressure, tank level, consumption, pump, valve, water quality,
temperature) on every 3-second sweep.

The core design rule from the brief: **each rule combines at least two sensor
signals**, so a single noisy sensor can never raise a critical alarm on its own.

| Rule | Logic | Result |
|---|---|---|
| Pipeline leakage | `flow > expected × 1.3` **AND** `pressure < normal × 0.7` | CRITICAL |
| Abnormal pressure | `pressure < 2.5 bar` (CRITICAL below 1.8) | WARNING |
| Over-pressure | `pressure > normal × 1.25` | WARNING |
| Unusual consumption | `consumption > expected × 1.5` | WARNING |
| Pump failure | `pump = RUNNING` **AND** `flow < expected × 0.4` | CRITICAL |
| Pump efficiency loss | `pump = RUNNING` **AND** `flow 40–72% of rated` **AND** `pressure < 90%` | WARNING |
| Pipeline blockage | `flow < expected × 0.55` **AND** `pressure > normal × 1.15` | WARNING |
| Water shortage | `tank < 25%` **AND** `consumption > expected` | CRITICAL |
| Water wastage | `flow > consumption × 1.15`, sustained | WARNING |
| Quality abnormality | pH ∉ [6.5, 8.5] · turbidity > 5 NTU · chlorine ∉ [0.2, 4] · TDS ∉ [50, 500] | CRITICAL |

Two details that make the detection actually hold up:

- **Time-of-day baselines.** Ratios are taken against `expectedFlow` /
  `expectedConsumption` (the nominal value scaled by the diurnal demand curve),
  not a fixed nominal. Demand swings ±40% between the 03:00 trough and the
  07:00 peak — a fixed baseline would hide a real leak overnight and cry leak
  every morning.
- **Confidence is computed, not assigned.** Each rule scores how far past its
  threshold the readings are, plus whether corroborating channels agree
  (e.g. is pressure still trending down?), mapped onto a 50–98 band.

Each detection carries: `observation` (the evidence), `analysis` (the physical
reasoning), `estimatedLossLpm`, `severity`, `confidence` and a
`recommendation` with executable actions.

### 2. Narration — `src/services/aiAgent.js`

Ranks open detections, picks the zone the operator should care about most, and
assembles the briefing shown in the AI Agent panel: reasoning trace, sensor
evidence grid with deltas vs. baseline, water-loss estimate and action buttons.

### 3. Prediction — `src/services/predictions.js`

Extrapolates the simulated history — deliberately simple and explainable:

- **Trend extrapolation** — least-squares slope over a **60-minute window**
  projects tank level and pressure forward to their threshold crossings.
- **Day-over-day comparison** — consumption vs. the same window 24h ago, to
  catch demand that is *growing* rather than merely high.
- **Condition monitoring** — pump risk from efficiency loss, ISO 10816
  vibration, motor temperature and time since service.

### 4. Chat assistant — `src/services/chatEngine.js`

An intent-matching engine that answers from the same live state (worst zone,
water loss, per-zone diagnosis, pump health, reservoir, predictions, alerts,
water quality…). It quotes real current readings. If an external AI API is
configured it routes there instead, and **falls back to the local engine if
that call fails** — the demo never breaks.

---

## Environment variables

**All optional.** The app is fully functional with no `.env` file. Copy
`.env.example` → `.env` only if you want the optional integrations.

| Variable | Where it runs | Purpose |
|---|---|---|
| `VITE_AI_API_URL` | browser | Endpoint for the chat assistant. Blank ⇒ local rule-based engine. |
| `VITE_AI_API_KEY` | browser | Optional bearer token for the above. ⚠️ See the warning below. |
| `ANTHROPIC_API_KEY` | **server only** | Used by `npm run server`. Never reaches the browser. |
| `AI_MODEL` | server only | Model id for the proxy (default `claude-sonnet-4-5`). |
| `PORT` | server only | Proxy port (default `4000`). |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` | browser | For persisting real sensor data (see `db/schema.sql`). |

> ⚠️ **Never put a real provider API key in a `VITE_*` variable.** Vite inlines
> those into the JavaScript bundle, where anyone can read them in devtools. Use
> the server proxy, which keeps the key server-side. `.env` is gitignored;
> only `.env.example` is committed.

### Enabling a real AI model (optional)

```bash
cp .env.example .env          # set ANTHROPIC_API_KEY=sk-ant-...
                              # and VITE_AI_API_URL=/api/ai/chat
npm run server                # terminal 1 — proxy on :4000
npm run dev                   # terminal 2 — Vite proxies /api to it
```

The chat header switches from *"On-device engine"* to *"External AI model"*.

---

## Where to modify the simulated sensor data

Almost everything you'd want to tune lives in **two files**:

### `src/data/mockData.js` — the network definition

- **`ZONE_SEEDS`** — add, remove or edit zones. Each entry sets the zone's
  name, household count, map coordinates, valves, pump, and its baselines
  (`normalFlow`, `normalPressure`, `avgConsumption`, `baseTank`).
- **`seed`** on each zone picks its starting condition:
  `'normal' | 'leak' | 'high-consumption' | 'low-pressure' | 'pump-fault' | 'blockage' | 'low-tank'`
  — this is how Zone B starts leaking and Zone C starts over-consuming.
- **`THRESHOLDS`** — every number the rule engine compares against. Lower
  `leakFlowRatio` to make the AI more trigger-happy.
- **`QUALITY_LIMITS`** — the potable-water envelope.
- **`RESERVOIR`, `PUMP_STATION`, `JUNCTIONS`** — the map's infrastructure nodes.

### `src/services/simulation.js` — the physics

- **`CONDITIONS`** — the target multipliers each condition drives readings
  toward (e.g. `leak: { flow: 1.44, pressure: 0.47 }`). Tune these to change
  how dramatic each fault looks.
- **`TICK_MS`** — simulation interval (default 3000 ms).
- **`demandFactor()`** — the diurnal demand curve (twin peaks ~07:00 / ~19:00).
- **`triggerEmergency()`** / **`resetSimulation()`** — the demo-mode scenario.
- **`backfillHistory()`** — generates the 7 days of history the charts show.

---

## Connecting real IoT sensors later

The architecture is built for this swap. Everything downstream consumes one
plain object shape produced by `simulation.js`:

```js
{ id, name, flow, pressure, tankLevel, consumption, pumpStatus, valveStatus,
  quality: { ph, turbidity, tds, chlorine }, temperature }
```

To go live: replace `tick()` with a websocket / MQTT / REST poller that emits
that same shape. The rule engine, charts, map, alerts, predictions and chat all
keep working untouched.

- `db/schema.sql` — Supabase/PostgreSQL tables matching those field names
  (`zones`, `sensor_readings`, `pumps`, `pump_readings`, `alerts`,
  `predictions`, `control_actions`, plus a `latest_readings` view).
- `server/index.js` — a sketched `POST /api/readings` ingest endpoint for a
  field gateway.

---

## Project structure

```
src/
├── components/
│   ├── reactbits/          Vendored UI primitives from react-bits (see below)
│   ├── ui/Primitives.jsx   Panel, StatusChip, Meter, RadialGauge, Sparkline…
│   ├── Sidebar.jsx         Nav + system status + simulation-mode badge
│   ├── Header.jsx          Search, notifications, AI status, demo controls
│   ├── StatCard.jsx        Animated headline statistic tile
│   ├── SensorCard.jsx      Per-zone live readings card
│   ├── NetworkMap.jsx      Leaflet map: reservoir → pump → zones → households
│   ├── AIAgent.jsx         ★ The agent briefing panel
│   ├── AlertCard.jsx       Alert with evidence, confidence and actions
│   ├── Charts.jsx          Recharts library + time-range slicing
│   ├── ChatAssistant.jsx   Floating AI chat
│   ├── ControlPanel.jsx    Valve / pump / network controls
│   └── Toasts.jsx          Action feedback
├── pages/                  Dashboard, Monitoring, NetworkMapPage, AIAgentPage,
│                           Alerts, Analytics, Predictions, ControlCenter
├── services/               simulation · anomalyDetection · aiAgent ·
│                           predictions · chatEngine   ← all logic lives here
├── store/                  SimulationContext (clock, actions, selectors)
├── data/mockData.js        ← edit the network here
└── utils/format.js         Formatting + math helpers
server/index.js             Optional Express AI proxy + ingest sketch
db/schema.sql               Supabase / PostgreSQL schema
```

Logic is kept strictly out of the components: `App.jsx` only composes the shell
and routes.

---

## Design notes

**Neobrutalism, Combo 04.** Milano Red `#A90E02` on Lemon Chiffon `#FFFBD4`,
with black ink. The rules the whole UI obeys:

- **Flat fills only** — no gradients, no glassmorphism, no soft glows.
- **3px ink outlines** on every card, button, chip, input and map marker.
- **Hard offset shadows** (`4px 4px 0`), zero blur. Buttons physically press
  down: hover lifts and grows the shadow, active slams it to `0 0`.
- **Heavy uppercase display type** (Space Grotesk) for headings; every number
  is monospace so columns line up.
- Status is a **flat fill behind black or cream ink**, never a tint of the text
  colour — so contrast never depends on the status hue, and every chip carries
  its label as well as its colour.

On the charts specifically:

- **Palette validated, not eyeballed.** The categorical series colours
  (`#0891b2 · #7c3aed · #db2777` light, `#0891b2 · #8b5cf6 · #ec4899` dark) were
  re-run through the colour-blindness / contrast / lightness-band checks against
  the *new* surfaces (Lemon Chiffon and `#211D16`) and pass all six.
- Those are deliberately **not** the brand red: Milano Red is both the primary
  chrome colour and the CRITICAL status, so using it for a data series would
  make a chart line indistinguishable from a status signal.
- **One y-axis per chart.** Measures with different units get their own chart,
  never a second axis. Every multi-series chart has a legend, and each chart has
  a table view toggle so the data is never colour-only.

Dark and light themes are both first-class (toggle in the header); the dark
theme inverts to warm near-black paper with cream ink and cream shadows rather
than simply dimming the light one. `prefers-reduced-motion` is honoured — all
animation is disabled for users who ask for it.

### The "How it works" intro

`src/components/HowItWorks.jsx` renders a four-step explainer at the top of the
Dashboard — sensors report → the agent reasons → it explains itself → you act —
ending in a button that runs the emergency scenario so a visitor can watch the
loop happen. It is dismissible (remembered in `localStorage`) and can be brought
back with the **How it works** button in the Dashboard header.

---

## Simulation mode

Every control is clearly labelled **SIMULATION MODE**. Nothing in this project
communicates with real infrastructure. In a production deployment these
commands would sit behind SCADA authentication, two-person approval and a
physical local/remote interlock at the pump house.

---

## Tech stack

React 18 · Vite 5 · Tailwind CSS 3 · Recharts · Leaflet + react-leaflet ·
lucide-react · motion · GSAP · React Router · Express (optional)

## Credits

Animated UI components are vendored from
**[react-bits](https://github.com/DavidHDev/react-bits)** by David Haz (MIT) —
`Waves`, `SpotlightCard`, `CountUp`, `ShinyText`, `GradientText`,
`DecryptedText`, `TextType`, `RotatingText`, `BlurText`, `ElectricBorder`,
`GlareHover`, `StarBorder`, `Magnet`, `ClickSpark`, `AnimatedContent`,
`FadeContent`. They live in `src/components/reactbits/`; the two files with
local adaptations (`SpotlightCard`, `StarBorder`) say so in a header comment.

Map tiles © [OpenStreetMap](https://www.openstreetmap.org/copyright)
contributors, styled by CARTO.
"# AquaGuard" 
