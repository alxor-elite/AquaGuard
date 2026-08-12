/**
 * ---------------------------------------------------------------------------
 * Sensor simulation engine
 * ---------------------------------------------------------------------------
 * Produces a realistic, continuously-drifting stream of readings for every
 * zone, plus 7 days of back-filled history so the analytics charts have
 * something to show from the first frame.
 *
 * >>> TO CONNECT REAL IoT HARDWARE <<<
 * Everything downstream of this module consumes the plain `zone` objects
 * returned by `tick()`. Replace `tick()` with a websocket / MQTT / REST poller
 * that emits the same shape and the entire application keeps working:
 *
 *   { id, name, flow, pressure, tankLevel, consumption, pumpStatus,
 *     valveStatus, quality: { ph, turbidity, tds, chlorine }, temperature }
 *
 * See `db/schema.sql` for the matching Supabase/PostgreSQL table layout.
 * ---------------------------------------------------------------------------
 */

import {
  ZONE_SEEDS,
  RESERVOIR,
  PUMP_STATION,
  THRESHOLDS,
} from '../data/mockData'
import { evaluateZone } from './anomalyDetection'
import { clamp, round, drift, noise, uid } from '../utils/format'

/** How often the live simulation advances (ms). */
export const TICK_MS = 3000

/** Max retained history points per zone (~keeps memory flat over a long demo). */
const MAX_HISTORY = 900

/* -------------------------------------------------------------------------- */
/* Condition model                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Each condition maps to *target* multipliers. Live values drift toward these
 * targets instead of snapping, which is what makes the readings look real.
 */
const CONDITIONS = {
  normal: {
    flow: 1.0,
    pressure: 1.0,
    consumption: 1.0,
    tank: 1.0,
    turbidity: 1.0,
    label: 'Normal operation',
  },
  leak: {
    flow: 1.44, // 500 -> ~720 L/min
    pressure: 0.47, // 4.5 -> ~2.1 bar
    consumption: 1.0,
    tank: 0.86,
    turbidity: 1.5,
    label: 'Pipeline leakage',
  },
  'major-leak': {
    flow: 1.7, // 500 -> ~850 L/min  (emergency simulation)
    pressure: 0.4, // 4.5 -> ~1.8 bar
    consumption: 1.02,
    tank: 0.6,
    turbidity: 2.6,
    label: 'Major pipeline rupture',
  },
  'high-consumption': {
    flow: 1.18,
    pressure: 0.9,
    consumption: 1.62,
    tank: 0.78,
    turbidity: 1.05,
    label: 'Unusually high demand',
  },
  'low-pressure': {
    flow: 0.84,
    pressure: 0.5, // ~2.2 bar — below the 2.5 bar warning floor
    consumption: 0.95,
    tank: 0.95,
    turbidity: 1.1,
    label: 'Low pipeline pressure',
  },
  'pump-degrading': {
    flow: 0.6, // pump running but under-delivering
    pressure: 0.76,
    consumption: 0.92,
    tank: 0.82,
    turbidity: 1.0,
    label: 'Pump efficiency loss',
  },
  'pump-fault': {
    flow: 0.22,
    pressure: 0.35,
    consumption: 0.85,
    tank: 0.55,
    turbidity: 1.2,
    label: 'Pump failure',
  },
  blockage: {
    flow: 0.42,
    pressure: 1.22,
    consumption: 0.8,
    tank: 0.9,
    turbidity: 1.4,
    label: 'Pipeline blockage',
  },
  'low-tank': {
    flow: 0.95,
    pressure: 0.85,
    consumption: 1.12,
    tank: 0.26,
    turbidity: 1.0,
    label: 'Reservoir depletion',
  },
  isolated: {
    flow: 0.04, // valve closed — segment isolated
    pressure: 0.95,
    consumption: 0.06,
    tank: 1.0,
    turbidity: 1.0,
    label: 'Isolated (valve closed)',
  },
  recovering: {
    flow: 1.0,
    pressure: 1.0,
    consumption: 1.0,
    tank: 1.0,
    turbidity: 1.0,
    label: 'Recovering after intervention',
  },
}

/** How long each seeded anomaly has supposedly been developing (minutes). */
const SEED_AGE_MIN = {
  leak: 38,
  'high-consumption': 190,
  'low-pressure': 95,
  'pump-degrading': 380,
  'pump-fault': 55,
  blockage: 120,
  'low-tank': 240,
  normal: 0,
}

const SEED_TO_CONDITION = {
  normal: 'normal',
  leak: 'leak',
  'high-consumption': 'high-consumption',
  'low-pressure': 'low-pressure',
  'pump-fault': 'pump-degrading', // seeded as a *developing* pump problem
  blockage: 'blockage',
  'low-tank': 'low-tank',
}

/* -------------------------------------------------------------------------- */
/* Demand curve                                                               */
/* -------------------------------------------------------------------------- */

/** Diurnal demand multiplier — twin peaks at ~07:00 and ~19:00. */
export function demandFactor(date = new Date()) {
  const h = date.getHours() + date.getMinutes() / 60
  const morning = Math.exp(-((h - 7.5) ** 2) / 4.5)
  const evening = Math.exp(-((h - 19) ** 2) / 5.5)
  const night = h < 5 || h > 23 ? -0.22 : 0
  return clamp(0.82 + 0.42 * morning + 0.38 * evening + night, 0.55, 1.45)
}

/** Ambient water temperature follows the day slightly. */
const tempFor = (date = new Date()) => 24.5 + 3.6 * Math.sin(((date.getHours() - 9) / 24) * 2 * Math.PI)

/* -------------------------------------------------------------------------- */
/* Zone construction                                                          */
/* -------------------------------------------------------------------------- */

function baseQuality(seed) {
  return {
    ph: round(7.1 + noise() * 0.25, 2),
    turbidity: round(clamp(1.1 + Math.random() * 0.8, 0.2, 4.4), 2),
    tds: round(210 + Math.random() * 90),
    chlorine: round(clamp(0.85 + noise() * 0.2, 0.25, 3.4), 2),
    _seed: seed,
  }
}

function makeZone(seedDef, now) {
  const condition = SEED_TO_CONDITION[seedDef.seed] ?? 'normal'
  const c = CONDITIONS[condition]
  const df = demandFactor(new Date(now))

  return {
    // --- static identity (from data/mockData.js) ---
    id: seedDef.id,
    name: seedDef.name,
    shortName: `Zone ${seedDef.id}`,
    households: seedDef.households,
    position: seedDef.position,
    valves: seedDef.valves,
    pump: seedDef.pump,
    junction: seedDef.junction,
    normalFlow: seedDef.normalFlow,
    normalPressure: seedDef.normalPressure,
    avgConsumption: seedDef.avgConsumption,
    baseTank: seedDef.baseTank,
    seed: seedDef.seed,

    // --- live readings ---
    condition,
    conditionSince: now - (SEED_AGE_MIN[seedDef.seed] ?? 0) * 60_000,
    flow: round(seedDef.normalFlow * c.flow * df, 1),
    pressure: round(seedDef.normalPressure * c.pressure, 2),
    tankLevel: round(clamp(seedDef.baseTank * c.tank, 4, 99), 1),
    consumption: round(seedDef.avgConsumption * c.consumption * df, 1),
    // Time-of-day baselines the anomaly engine compares against.
    expectedFlow: round(seedDef.normalFlow * df, 1),
    expectedConsumption: round(seedDef.avgConsumption * df, 1),
    pumpStatus: 'RUNNING',
    valveStatus: 'OPEN',
    quality: baseQuality(seedDef.seed),
    temperature: round(tempFor(new Date(now)), 1),

    // --- derived by the anomaly engine ---
    status: 'NORMAL',
    issues: [],
    estimatedLossLpm: 0,
    updatedAt: now,
  }
}

/* -------------------------------------------------------------------------- */
/* History back-fill                                                          */
/* -------------------------------------------------------------------------- */

/**
 * Build 7 days of plausible history for a zone. Anomalous zones ramp into
 * their condition `SEED_AGE_MIN` minutes ago, so the analytics charts actually
 * show the incident developing rather than a flat line.
 */
function backfillHistory(zone, now) {
  const points = []
  const stamps = []

  // Coarse: 7 days at 30-minute resolution.
  for (let t = now - 7 * 24 * 60 * 60_000; t < now - 3 * 60 * 60_000; t += 30 * 60_000) {
    stamps.push(t)
  }
  // Fine: last 3 hours at 2-minute resolution (so "Last 1 hour" looks live).
  for (let t = now - 3 * 60 * 60_000; t <= now; t += 2 * 60_000) {
    stamps.push(t)
  }

  const target = CONDITIONS[zone.condition]
  const ageMs = (SEED_AGE_MIN[zone.seed] ?? 0) * 60_000
  const anomalyStart = now - ageMs

  stamps.forEach((t) => {
    const d = new Date(t)
    const df = demandFactor(d)
    const weekend = d.getDay() === 0 || d.getDay() === 6
    const dow = weekend ? 0.93 : 1

    // Ramp factor: 0 before the anomaly began, 1 once fully developed.
    const ramp = ageMs === 0 ? 0 : clamp((t - anomalyStart) / (ageMs * 0.45), 0, 1)
    const mix = (normal, anomalous) => normal + (anomalous - normal) * ramp

    const flow = zone.normalFlow * df * dow * mix(1, target.flow) * (1 + noise() * 0.035)
    const pressure = zone.normalPressure * mix(1, target.pressure) * (1 + noise() * 0.03)
    const consumption =
      zone.avgConsumption * df * dow * mix(1, target.consumption) * (1 + noise() * 0.05)

    // Tank level oscillates around its baseline: refilled overnight, drawn
    // down through the day. Modelled as a bounded diurnal curve rather than a
    // running integrator, so a week of back-fill cannot drift to either rail.
    const hourOfDay = d.getHours() + d.getMinutes() / 60
    const diurnal = 6 * Math.cos(((hourOfDay - 5) / 24) * 2 * Math.PI) // peak ~05:00
    const tankPoint = clamp(zone.baseTank * mix(1, target.tank) + diurnal + noise() * 1.2, 5, 99)

    points.push({
      t,
      flow: round(flow, 1),
      pressure: round(pressure, 2),
      tankLevel: round(tankPoint, 1),
      consumption: round(consumption, 1),
      loss: round(Math.max(0, flow - consumption), 1),
      temperature: round(tempFor(d) + noise() * 0.4, 1),
    })
  })

  return points
}

/* -------------------------------------------------------------------------- */
/* Initial state                                                              */
/* -------------------------------------------------------------------------- */

export function createInitialState() {
  const now = Date.now()
  const zones = ZONE_SEEDS.map((s) => makeZone(s, now))
  const history = {}

  zones.forEach((z) => {
    history[z.id] = backfillHistory(z, now)
    // Align the live reading with the tail of its own history.
    const last = history[z.id][history[z.id].length - 1]
    z.flow = last.flow
    z.pressure = last.pressure
    z.tankLevel = last.tankLevel
    z.consumption = last.consumption
  })

  const pumps = PUMP_STATION.pumps.map((name, i) => ({
    id: `P${i + 1}`,
    name,
    status: 'RUNNING',
    speedPct: 82 + i * 3,
    efficiencyPct: name === 'Pump 2' ? 63 : 88 + i,
    vibrationMm: name === 'Pump 2' ? 6.8 : 2.1 + i * 0.3,
    motorTempC: name === 'Pump 2' ? 78 : 54 + i * 2,
    runtimeHours: 12_480 + i * 2100,
    lastServiceDays: name === 'Pump 2' ? 412 : 96 + i * 40,
    zones: zones.filter((z) => z.pump === name).map((z) => z.id),
  }))

  const reservoir = {
    ...RESERVOIR,
    level: RESERVOIR.baseLevel,
    inflowLpm: 5400,
    outflowLpm: zones.reduce((s, z) => s + z.flow, 0),
    temperature: round(tempFor(new Date(now)), 1),
    quality: { ph: 7.2, turbidity: 0.8, tds: 240, chlorine: 1.4 },
  }

  const state = {
    startedAt: now,
    now,
    tickCount: 0,
    running: true,
    simulationMode: true,
    emergency: null,
    zones,
    history,
    pumps,
    reservoir,
    alerts: [],
    actionLog: [
      {
        id: uid('act'),
        ts: now - 1000 * 60 * 22,
        label: 'System initialised',
        detail: `${zones.length} zones registered · telemetry stream online`,
        kind: 'system',
      },
    ],
    notice: null,
  }

  // First evaluation so the UI never renders an unclassified network.
  return evaluateAll(state, { seedAlerts: true })
}

/* -------------------------------------------------------------------------- */
/* Evaluation + alert lifecycle                                               */
/* -------------------------------------------------------------------------- */

function evaluateAll(state, { seedAlerts = false } = {}) {
  const ctx = { reservoirLevel: state.reservoir.level, pumps: state.pumps }

  const zones = state.zones.map((z) => {
    const verdict = evaluateZone(z, state.history[z.id] ?? [], ctx)
    return { ...z, ...verdict }
  })

  const alerts = reconcileAlerts(state.alerts, zones, state.now, seedAlerts)
  return { ...state, zones, alerts }
}

/**
 * Alerts mirror live issues:
 *  - a new issue code for a zone opens an ACTIVE alert
 *  - an issue that disappears auto-resolves its alert (the AI clears it)
 *  - manually resolved alerts stay resolved unless the issue returns
 */
function reconcileAlerts(prevAlerts, zones, now, seed) {
  const alerts = [...prevAlerts]
  const liveKeys = new Set()

  zones.forEach((zone) => {
    zone.issues.forEach((iss) => {
      const key = `${zone.id}:${iss.code}`
      liveKeys.add(key)

      const existing = alerts.find((a) => a.key === key && a.status !== 'RESOLVED')
      if (existing) {
        existing.confidence = iss.confidence
        existing.observation = iss.observation
        existing.estimatedLossLpm = iss.estimatedLossLpm
        existing.severity = iss.severity
        existing.updatedAt = now
        return
      }

      // Don't immediately re-open an alert an operator just resolved by hand.
      const recentlyResolved = alerts.find(
        (a) => a.key === key && a.status === 'RESOLVED' && now - (a.resolvedAt ?? 0) < 45_000,
      )
      if (recentlyResolved) return

      alerts.unshift({
        id: uid('alert'),
        key,
        ts: seed ? now - Math.round(Math.random() * 20 * 60_000) : now,
        updatedAt: now,
        zoneId: zone.id,
        zoneName: zone.shortName,
        code: iss.code,
        title: iss.title,
        severity: iss.severity,
        confidence: iss.confidence,
        observation: iss.observation,
        analysis: iss.analysis,
        recommendation: iss.recommendation,
        estimatedLossLpm: iss.estimatedLossLpm,
        actions: iss.actions,
        status: 'ACTIVE',
        resolvedAt: null,
        resolvedBy: null,
        isNew: !seed,
      })
    })
  })

  // Auto-resolve alerts whose underlying condition has cleared.
  alerts.forEach((a) => {
    if (a.status === 'ACTIVE' && !liveKeys.has(a.key)) {
      a.status = 'RESOLVED'
      a.resolvedAt = now
      a.resolvedBy = 'AquaGuard AI · condition cleared'
    }
    if (a.isNew && now - a.ts > 12_000) a.isNew = false
  })

  return alerts.sort((a, b) => b.ts - a.ts).slice(0, 120)
}

/* -------------------------------------------------------------------------- */
/* Live tick                                                                  */
/* -------------------------------------------------------------------------- */

export function tick(state) {
  const now = Date.now()
  const date = new Date(now)
  const df = demandFactor(date)
  const ambient = tempFor(date)

  const history = { ...state.history }

  const zones = state.zones.map((z) => {
    const pump = state.pumps.find((p) => p.name === z.pump)
    let condition = z.condition

    // A stopped/faulted pump overrides the zone's own condition.
    if (pump && pump.status === 'STOPPED') condition = 'isolated'
    else if (pump && pump.status === 'FAULT') condition = 'pump-fault'
    else if (z.valveStatus === 'CLOSED') condition = 'isolated'

    const c = CONDITIONS[condition] ?? CONDITIONS.normal

    // Recovery decays back to normal targets over ~1 minute.
    const recovering = z.condition === 'recovering'
    const target = {
      flow: z.normalFlow * c.flow * df,
      pressure: z.normalPressure * c.pressure,
      consumption: z.avgConsumption * c.consumption * df,
    }

    const rate = recovering ? 0.22 : 0.14
    const flow = clamp(drift(z.flow, target.flow, rate, z.normalFlow * 0.012), 0, z.normalFlow * 2.6)
    const pressure = clamp(drift(z.pressure, target.pressure, rate, 0.035), 0.1, 9)
    const consumption = clamp(
      drift(z.consumption, target.consumption, rate * 0.8, z.avgConsumption * 0.014),
      0,
      z.avgConsumption * 2.4,
    )

    // Tank integrates supply vs. demand (scaled so a demo shows movement),
    // around the same diurnal baseline the history back-fill uses.
    const netLpm = flow - consumption * 1.02
    const hourOfDay = date.getHours() + date.getMinutes() / 60
    const diurnal = 6 * Math.cos(((hourOfDay - 5) / 24) * 2 * Math.PI)
    const tankTarget = clamp(z.baseTank * c.tank + diurnal, 4, 99)
    const tankLevel = clamp(
      drift(z.tankLevel, tankTarget, 0.045, 0.12) + clamp(netLpm / 4000, -0.35, 0.35),
      3,
      99.5,
    )

    // Water quality degrades with leakage (ingress) and warmth (Cl decay).
    const q = z.quality
    const turbTarget = clamp(1.2 * c.turbidity, 0.3, 9)
    const quality = {
      ph: round(clamp(drift(q.ph, 7.15, 0.06, 0.012), 6.0, 8.9), 2),
      turbidity: round(clamp(drift(q.turbidity, turbTarget, 0.09, 0.05), 0.2, 9.5), 2),
      tds: round(clamp(drift(q.tds, 250 * (c.turbidity > 1.4 ? 1.35 : 1), 0.05, 2), 60, 900)),
      chlorine: round(
        clamp(drift(q.chlorine, c.turbidity > 1.4 ? 0.32 : 0.95, 0.07, 0.02), 0.05, 3.6),
        2,
      ),
    }

    const temperature = round(clamp(drift(z.temperature, ambient, 0.08, 0.06), 12, 42), 1)

    const next = {
      ...z,
      condition,
      pumpStatus: pump ? pump.status : z.pumpStatus,
      flow: round(flow, 1),
      pressure: round(pressure, 2),
      consumption: round(consumption, 1),
      tankLevel: round(tankLevel, 1),
      expectedFlow: round(z.normalFlow * df, 1),
      expectedConsumption: round(z.avgConsumption * df, 1),
      quality,
      temperature,
      updatedAt: now,
    }

    // Once a recovering zone has settled, mark it plainly normal again.
    if (recovering && Math.abs(next.pressure - z.normalPressure) < 0.2) {
      next.condition = 'normal'
    }

    history[z.id] = [
      ...(history[z.id] ?? []),
      {
        t: now,
        flow: next.flow,
        pressure: next.pressure,
        tankLevel: next.tankLevel,
        consumption: next.consumption,
        loss: round(Math.max(0, next.flow - next.consumption), 1),
        temperature: next.temperature,
      },
    ].slice(-MAX_HISTORY)

    return next
  })

  const totalOut = zones.reduce((s, z) => s + z.flow, 0)
  const reservoirLevel = clamp(
    drift(state.reservoir.level, state.reservoir.baseLevel, 0.02, 0.08) +
      clamp((state.reservoir.inflowLpm - totalOut) / 26_000, -0.4, 0.4),
    5,
    99,
  )

  // Pumps age slowly; the degraded unit keeps trending the wrong way.
  const pumps = state.pumps.map((p) => {
    if (p.status !== 'RUNNING') return p
    const degrading = p.name === 'Pump 2'
    return {
      ...p,
      efficiencyPct: round(
        clamp(drift(p.efficiencyPct, degrading ? 58 : 90, 0.01, 0.25), 40, 99),
        1,
      ),
      vibrationMm: round(clamp(drift(p.vibrationMm, degrading ? 8.2 : 2.2, 0.015, 0.06), 0.5, 14), 2),
      motorTempC: round(clamp(drift(p.motorTempC, degrading ? 86 : 56, 0.02, 0.3), 30, 120), 1),
      runtimeHours: round(p.runtimeHours + TICK_MS / 3_600_000, 3),
    }
  })

  const next = {
    ...state,
    now,
    tickCount: state.tickCount + 1,
    zones,
    history,
    pumps,
    reservoir: {
      ...state.reservoir,
      level: round(reservoirLevel, 1),
      outflowLpm: round(totalOut),
      temperature: round(ambient, 1),
    },
  }

  return evaluateAll(next)
}

/* -------------------------------------------------------------------------- */
/* Network-level aggregates                                                   */
/* -------------------------------------------------------------------------- */

export function networkSummary(state) {
  const zones = state.zones
  const counts = { NORMAL: 0, WARNING: 0, CRITICAL: 0 }
  zones.forEach((z) => {
    counts[z.status] += 1
  })

  const totalFlow = zones.reduce((s, z) => s + z.flow, 0)
  const totalConsumption = zones.reduce((s, z) => s + z.consumption, 0)
  const lossLpm = zones.reduce((s, z) => s + (z.estimatedLossLpm || 0), 0)
  const activeAlerts = state.alerts.filter((a) => a.status === 'ACTIVE')

  return {
    totalZones: zones.length,
    normal: counts.NORMAL,
    warning: counts.WARNING,
    critical: counts.CRITICAL,
    reservoirLevel: state.reservoir.level,
    totalFlowLpm: round(totalFlow),
    totalConsumptionLpm: round(totalConsumption),
    lossLpm: round(lossLpm),
    lossLph: round(lossLpm * 60),
    lossPct: totalFlow > 0 ? round((lossLpm / totalFlow) * 100, 1) : 0,
    activeAlerts: activeAlerts.length,
    criticalAlerts: activeAlerts.filter((a) => a.severity === 'CRITICAL').length,
    households: zones.reduce((s, z) => s + z.households, 0),
    avgPressure: round(zones.reduce((s, z) => s + z.pressure, 0) / zones.length, 2),
    health: round(
      clamp(100 - counts.CRITICAL * 18 - counts.WARNING * 6 - (lossLpm / Math.max(totalFlow, 1)) * 60, 0, 100),
    ),
  }
}

/* -------------------------------------------------------------------------- */
/* Operator actions (SIMULATION ONLY)                                         */
/* -------------------------------------------------------------------------- */

/**
 * Apply a simulated control action. Returns { state, notice }.
 * No action here touches real infrastructure — this is a demo harness.
 */
export function applyAction(state, action) {
  const now = Date.now()
  const log = (label, detail, kind = 'operator') => ({
    id: uid('act'),
    ts: now,
    label,
    detail,
    kind,
  })

  let notice = null
  let zones = state.zones
  let pumps = state.pumps
  let alerts = state.alerts
  let actionLog = state.actionLog
  let emergency = state.emergency

  const zone = state.zones.find((z) => z.id === action.zoneId)

  switch (action.type) {
    case 'CLOSE_VALVE': {
      if (!zone) break
      const valve = action.valve ?? zone.valves[zone.valves.length - 1]
      const wasLeaking = ['leak', 'major-leak'].includes(zone.condition)
      zones = state.zones.map((z) =>
        z.id === zone.id
          ? {
              ...z,
              valveStatus: 'CLOSED',
              condition: 'isolated',
              // Isolating a leak counts as the repair for demo purposes.
              repairedLeak: wasLeaking || z.repairedLeak,
            }
          : z,
      )
      if (wasLeaking) emergency = null
      notice = {
        tone: 'success',
        title: `Valve ${valve} closed`,
        message: wasLeaking
          ? 'Leaking segment isolated. Downstream pressure is recovering and water loss has stopped.'
          : `${zone.shortName} isolated from the distribution main.`,
      }
      actionLog = [
        log(`Valve ${valve} closed`, `${zone.shortName} — ${notice.message}`),
        ...state.actionLog,
      ]
      break
    }

    case 'OPEN_VALVE': {
      if (!zone) break
      const valve = action.valve ?? zone.valves[zone.valves.length - 1]
      zones = state.zones.map((z) =>
        z.id === zone.id
          ? {
              ...z,
              valveStatus: 'OPEN',
              // If the leak was isolated (repaired), the zone comes back healthy.
              condition: z.repairedLeak ? 'recovering' : z.condition === 'isolated' ? 'normal' : z.condition,
              repairedLeak: false,
            }
          : z,
      )
      notice = {
        tone: 'info',
        title: `Valve ${valve} opened`,
        message: `${zone.shortName} restored to the distribution main. Flow is ramping back up.`,
      }
      actionLog = [log(`Valve ${valve} opened`, `${zone.shortName} — supply restored`), ...state.actionLog]
      break
    }

    case 'RESTART_PUMP': {
      const name = action.pump ?? zone?.pump
      pumps = state.pumps.map((p) =>
        p.name === name
          ? { ...p, status: 'RUNNING', efficiencyPct: Math.max(p.efficiencyPct, 72), motorTempC: 52 }
          : p,
      )
      zones = state.zones.map((z) =>
        z.pump === name && ['pump-fault', 'pump-degrading', 'isolated'].includes(z.condition)
          ? { ...z, condition: 'recovering', pumpStatus: 'RUNNING' }
          : z.pump === name
            ? { ...z, pumpStatus: 'RUNNING' }
            : z,
      )
      notice = {
        tone: 'success',
        title: `${name} restarted`,
        message: 'Motor re-energised. Discharge pressure is stabilising across the served zones.',
      }
      actionLog = [log(`${name} restarted`, 'Controller reset · discharge pressure recovering'), ...state.actionLog]
      break
    }

    case 'STOP_PUMP': {
      const name = action.pump ?? zone?.pump
      pumps = state.pumps.map((p) => (p.name === name ? { ...p, status: 'STOPPED' } : p))
      zones = state.zones.map((z) => (z.pump === name ? { ...z, pumpStatus: 'STOPPED' } : z))
      notice = {
        tone: 'warning',
        title: `${name} stopped`,
        message: 'Zones served by this pump now run on stored tank volume only.',
      }
      actionLog = [log(`${name} stopped`, 'Manual stop · served zones on tank reserve'), ...state.actionLog]
      break
    }

    case 'START_PUMP': {
      const name = action.pump ?? zone?.pump
      pumps = state.pumps.map((p) => (p.name === name ? { ...p, status: 'RUNNING' } : p))
      zones = state.zones.map((z) =>
        z.pump === name
          ? { ...z, pumpStatus: 'RUNNING', condition: z.condition === 'isolated' ? 'recovering' : z.condition }
          : z,
      )
      notice = { tone: 'success', title: `${name} started`, message: 'Pump online and pressurising the network.' }
      actionLog = [log(`${name} started`, 'Manual start'), ...state.actionLog]
      break
    }

    case 'RESOLVE_ALERT': {
      alerts = state.alerts.map((a) =>
        a.id === action.alertId
          ? { ...a, status: 'RESOLVED', resolvedAt: now, resolvedBy: 'Operator', isNew: false }
          : a,
      )
      const target = state.alerts.find((a) => a.id === action.alertId)
      notice = {
        tone: 'success',
        title: 'Alert resolved',
        message: target ? `${target.zoneName} — ${target.title}` : 'Alert marked as resolved.',
      }
      actionLog = [log('Alert resolved', target ? `${target.zoneName} · ${target.title}` : '—'), ...state.actionLog]
      break
    }

    case 'ACK_ALERT': {
      alerts = state.alerts.map((a) =>
        a.id === action.alertId ? { ...a, status: 'ACKNOWLEDGED', isNew: false } : a,
      )
      notice = { tone: 'info', title: 'Alert acknowledged', message: 'A crew has been notified.' }
      break
    }

    case 'RESOLVE_ALL': {
      alerts = state.alerts.map((a) =>
        a.status === 'ACTIVE' ? { ...a, status: 'RESOLVED', resolvedAt: now, resolvedBy: 'Operator', isNew: false } : a,
      )
      notice = { tone: 'success', title: 'All alerts cleared', message: 'Active alert queue emptied.' }
      actionLog = [log('All alerts cleared', 'Operator bulk-resolved the active queue'), ...state.actionLog]
      break
    }

    case 'INSPECT': {
      if (!zone) break
      notice = {
        tone: 'info',
        title: `Inspection dispatched — ${zone.shortName}`,
        message: `Field crew assigned to survey the ${zone.valves[0]}–${zone.valves[zone.valves.length - 1]} segment. ETA 25 minutes.`,
      }
      actionLog = [log(`Inspection dispatched`, `${zone.shortName} · crew ETA 25 min`), ...state.actionLog]
      break
    }

    case 'FLUSH_LINE': {
      if (!zone) break
      zones = state.zones.map((z) =>
        z.id === zone.id && z.condition === 'blockage' ? { ...z, condition: 'recovering' } : z,
      )
      notice = {
        tone: 'success',
        title: `Scour flush started — ${zone.shortName}`,
        message: 'Line flushing initiated. Turbidity should fall within 10 minutes.',
      }
      actionLog = [log('Line flush started', `${zone.shortName} · scour valve open`), ...state.actionLog]
      break
    }

    default:
      break
  }

  const next = { ...state, zones, pumps, alerts, actionLog: actionLog.slice(0, 60), emergency, notice }
  return evaluateAll(next)
}

/* -------------------------------------------------------------------------- */
/* Demo mode                                                                  */
/* -------------------------------------------------------------------------- */

/** Trigger a major pipeline rupture in one zone (default: Zone B). */
export function triggerEmergency(state, zoneId = 'B') {
  const now = Date.now()
  const zone = state.zones.find((z) => z.id === zoneId)
  if (!zone) return state

  const zones = state.zones.map((z) =>
    z.id === zoneId
      ? {
          ...z,
          condition: 'major-leak',
          conditionSince: now,
          valveStatus: 'OPEN',
          repairedLeak: false,
          // Jump part-way immediately, then let drift carry it the rest of the
          // way — a burst is fast but not instantaneous.
          flow: round(z.normalFlow * 1.42, 1),
          pressure: round(z.normalPressure * 0.55, 2),
        }
      : z,
  )

  const next = {
    ...state,
    zones,
    emergency: { active: true, zoneId, startedAt: now },
    actionLog: [
      {
        id: uid('act'),
        ts: now,
        label: '🚨 Emergency simulation started',
        detail: `Major pipeline rupture injected into ${zone.shortName}`,
        kind: 'demo',
      },
      ...state.actionLog,
    ],
    notice: {
      tone: 'critical',
      title: 'Emergency simulation running',
      message: `Major pipeline rupture injected into ${zone.shortName}. The AI agent is analysing the telemetry…`,
    },
  }

  return evaluateAll(next)
}

/** Restore every zone to its original seeded condition. */
export function resetSimulation(state) {
  const now = Date.now()
  const date = new Date(now)
  const df = demandFactor(date)
  const hourOfDay = date.getHours() + date.getMinutes() / 60
  const diurnal = 6 * Math.cos(((hourOfDay - 5) / 24) * 2 * Math.PI)

  const zones = state.zones.map((z) => {
    const seedDef = ZONE_SEEDS.find((s) => s.id === z.id)
    const condition = SEED_TO_CONDITION[seedDef.seed] ?? 'normal'
    const c = CONDITIONS[condition]

    // Snap straight to the seeded steady state instead of drifting there: an
    // isolated zone relaxing toward a leak would otherwise pass through a
    // misleading "low pressure / wastage" transient for ~a minute.
    return {
      ...z,
      condition,
      conditionSince: now - (SEED_AGE_MIN[seedDef.seed] ?? 0) * 60_000,
      valveStatus: 'OPEN',
      pumpStatus: 'RUNNING',
      repairedLeak: false,
      flow: round(z.normalFlow * c.flow * df, 1),
      pressure: round(z.normalPressure * c.pressure, 2),
      consumption: round(z.avgConsumption * c.consumption * df, 1),
      tankLevel: round(clamp(z.baseTank * c.tank + diurnal, 5, 99), 1),
      expectedFlow: round(z.normalFlow * df, 1),
      expectedConsumption: round(z.avgConsumption * df, 1),
      quality: {
        ...z.quality,
        turbidity: round(clamp(1.2 * c.turbidity, 0.3, 9), 2),
        chlorine: c.turbidity > 1.4 ? 0.32 : 0.95,
      },
    }
  })

  const pumps = state.pumps.map((p) => ({ ...p, status: 'RUNNING' }))

  const next = {
    ...state,
    zones,
    pumps,
    // Clear the queue outright rather than resolving in place: a resolved alert
    // is suppressed from re-opening for 45s, which would otherwise leave the
    // dashboard showing "1 zone critical · 0 alerts" straight after a reset.
    alerts: [],
    emergency: null,
    actionLog: [
      {
        id: uid('act'),
        ts: now,
        label: 'Simulation reset',
        detail: 'All zones, pumps and valves restored to baseline conditions',
        kind: 'demo',
      },
      ...state.actionLog,
    ],
    notice: {
      tone: 'info',
      title: 'Simulation reset',
      message: 'Network restored to baseline. Live telemetry continues.',
    },
  }

  // seedAlerts re-raises the baseline anomalies immediately with staggered
  // timestamps, so the alert queue matches the restored network state.
  return evaluateAll(next, { seedAlerts: true })
}

export { CONDITIONS }
