/**
 * ---------------------------------------------------------------------------
 * Predictive engine
 * ---------------------------------------------------------------------------
 * Extrapolates the simulated history to forecast problems before they trip a
 * rule. Everything here is deliberately simple and explainable — least-squares
 * trends, drain-rate arithmetic and day-over-day demand comparison — because a
 * demo needs to be able to justify every number on screen.
 * ---------------------------------------------------------------------------
 */

import { linearSlope, mean, round, horizon, clamp, nFmt, uid } from '../utils/format'
import { TICK_MS } from './simulation'

/** Convert a per-sample slope into a per-hour slope. */
const perHour = (slope, sampleMs) => (slope * 3_600_000) / sampleMs

/** Average spacing between the last N history samples. */
function sampleSpacing(points) {
  if (points.length < 2) return TICK_MS
  const span = points[points.length - 1].t - points[0].t
  return span / (points.length - 1) || TICK_MS
}

/**
 * Trend window. Slopes must be measured over a meaningful stretch of TIME, not
 * a fixed sample count: at a 3s tick the last 40 samples are only two minutes,
 * and extrapolating that much noise produces wild "empty in 3 hours" forecasts.
 * Falls back to the last 40 samples until an hour of history exists.
 */
const TREND_WINDOW_MS = 60 * 60_000

function trendWindow(hist) {
  if (!hist.length) return []
  const cutoff = hist[hist.length - 1].t - TREND_WINDOW_MS
  const windowed = hist.filter((p) => p.t >= cutoff)
  return windowed.length >= 8 ? windowed : hist.slice(-40)
}

export function generatePredictions(state) {
  const out = []
  const now = state.now

  state.zones.forEach((zone) => {
    const hist = state.history[zone.id] ?? []
    const recent = trendWindow(hist)
    if (recent.length < 8) return

    const spacing = sampleSpacing(recent)

    /* ---- 1. Tank / reservoir depletion ---- */
    const tankSlopeHr = perHour(
      linearSlope(recent.map((p) => p.tankLevel)),
      spacing,
    )
    if (tankSlopeHr < -0.4) {
      const hoursTo30 = (zone.tankLevel - 30) / Math.abs(tankSlopeHr)
      if (hoursTo30 > 0 && hoursTo30 < 72) {
        out.push({
          id: `pred-tank-${zone.id}`,
          zoneId: zone.id,
          zoneName: zone.shortName,
          type: 'Reservoir depletion',
          icon: 'droplet',
          prediction: `${zone.shortName} service tank is expected to fall below 30% within approximately ${horizon(
            hoursTo30,
          )}.`,
          probability: clamp(round(58 + Math.abs(tankSlopeHr) * 9), 55, 96),
          expectedAt: now + hoursTo30 * 3_600_000,
          horizonText: horizon(hoursTo30),
          severity: hoursTo30 < 6 ? 'HIGH' : hoursTo30 < 18 ? 'MEDIUM' : 'LOW',
          reason:
            `Level is dropping ${round(Math.abs(tankSlopeHr), 2)}% per hour against an inflow that ` +
            `has not increased. Current level ${round(zone.tankLevel)}%.`,
          action: 'Increase refill priority from the main reservoir and stagger non-essential demand in this zone.',
        })
      }
    }

    /* ---- 2. Pressure decay → developing leak ---- */
    const pressureSlopeHr = perHour(linearSlope(recent.map((p) => p.pressure)), spacing)
    const flowSlopeHr = perHour(linearSlope(recent.map((p) => p.flow)), spacing)
    if (pressureSlopeHr < -0.08 && flowSlopeHr > 2 && zone.status !== 'CRITICAL') {
      const hoursToThreshold = (zone.pressure - 2.5) / Math.abs(pressureSlopeHr)
      out.push({
        id: `pred-leak-${zone.id}`,
        zoneId: zone.id,
        zoneName: zone.shortName,
        type: 'Developing leak',
        icon: 'alert',
        prediction: `${zone.shortName} shows the early signature of a developing pipeline leak.`,
        probability: clamp(round(52 + Math.abs(pressureSlopeHr) * 120 + flowSlopeHr * 1.5), 50, 94),
        expectedAt: now + clamp(hoursToThreshold, 0.5, 48) * 3_600_000,
        horizonText: horizon(clamp(hoursToThreshold, 0.5, 48)),
        severity: hoursToThreshold < 4 ? 'HIGH' : 'MEDIUM',
        reason:
          `Pressure is trending down ${round(Math.abs(pressureSlopeHr), 2)} bar/hr while flow rises ` +
          `${round(flowSlopeHr)} L/min per hour — divergence that normally precedes a burst.`,
        action: `Pre-position a crew near ${zone.valves[0]} and schedule a night-flow test tonight.`,
      })
    }

    /* ---- 3. Abnormal consumption tomorrow ---- */
    const dayAgo = hist.filter((p) => now - p.t > 23 * 3_600_000 && now - p.t < 25 * 3_600_000)
    const today = recent.map((p) => p.consumption)
    if (dayAgo.length > 3) {
      const growth = mean(today) / Math.max(mean(dayAgo.map((p) => p.consumption)), 1)
      if (growth > 1.18) {
        out.push({
          id: `pred-cons-${zone.id}`,
          zoneId: zone.id,
          zoneName: zone.shortName,
          type: 'Abnormal consumption',
          icon: 'trend',
          prediction: `${zone.shortName} has a high probability of abnormal consumption tomorrow.`,
          probability: clamp(round(48 + (growth - 1) * 190), 50, 93),
          expectedAt: now + 24 * 3_600_000,
          horizonText: '~24 hours',
          severity: growth > 1.4 ? 'HIGH' : 'MEDIUM',
          reason:
            `Demand is running ${round((growth - 1) * 100)}% above the same window yesterday ` +
            `(${nFmt(mean(today))} vs ${nFmt(mean(dayAgo.map((p) => p.consumption)))} L/min).`,
          action: 'Pre-fill the zone tank overnight and verify no unmetered connection has come online.',
        })
      }
    }
  })

  /* ---- 4. Pump health ---- */
  state.pumps.forEach((pump) => {
    const risk =
      (100 - pump.efficiencyPct) * 0.9 +
      pump.vibrationMm * 4.2 +
      Math.max(0, pump.motorTempC - 60) * 0.8 +
      Math.max(0, pump.lastServiceDays - 180) * 0.05

    if (risk > 45) {
      const daysToFailure = clamp(round(1400 / risk), 1, 120)
      out.push({
        id: `pred-pump-${pump.id}`,
        zoneId: pump.zones[0] ?? null,
        zoneName: pump.name,
        type: 'Pump failure risk',
        icon: 'pump',
        prediction: `${pump.name} shows signs of possible failure.`,
        probability: clamp(round(risk), 50, 95),
        expectedAt: now + daysToFailure * 24 * 3_600_000,
        horizonText: `${daysToFailure} day${daysToFailure > 1 ? 's' : ''}`,
        severity: risk > 70 ? 'HIGH' : 'MEDIUM',
        reason:
          `Efficiency has fallen to ${round(pump.efficiencyPct)}%, vibration is ` +
          `${round(pump.vibrationMm, 1)} mm/s (ISO limit 4.5) and motor temperature is ` +
          `${round(pump.motorTempC)}°C. Last serviced ${pump.lastServiceDays} days ago.`,
        action: `Book ${pump.name} for bearing and impeller inspection; run the standby unit meanwhile.`,
      })
    }
  })

  /* ---- 5. Network-wide water loss projection ---- */
  const totalLoss = state.zones.reduce((s, z) => s + (z.estimatedLossLpm || 0), 0)
  if (totalLoss > 40) {
    const perDay = totalLoss * 60 * 24
    out.push({
      id: 'pred-loss-network',
      zoneId: null,
      zoneName: 'Network',
      type: 'Non-revenue water',
      icon: 'loss',
      prediction: `At the current rate the network will lose about ${nFmt(perDay / 1000)} kL over the next 24 hours.`,
      probability: 88,
      expectedAt: now + 24 * 3_600_000,
      horizonText: '24 hours',
      severity: perDay > 200_000 ? 'HIGH' : 'MEDIUM',
      reason: `Unaccounted-for flow is currently ${nFmt(totalLoss)} L/min across all zones with open valves.`,
      action: 'Close out the active leak alerts first — they account for the majority of the projected loss.',
    })
  }

  /* ---- 6. Main reservoir horizon ---- */
  const res = state.reservoir
  const netLpm = res.inflowLpm - res.outflowLpm
  if (netLpm < -50) {
    const hoursTo30 = ((res.level - 30) / 100) * (res.capacityLitres / Math.abs(netLpm)) / 60
    if (hoursTo30 > 0 && hoursTo30 < 240) {
      out.push({
        id: 'pred-reservoir',
        zoneId: null,
        zoneName: res.name,
        type: 'Main reservoir',
        icon: 'droplet',
        prediction: `Reservoir level is expected to fall below 30% within approximately ${horizon(hoursTo30)}.`,
        probability: clamp(round(62 + Math.abs(netLpm) / 60), 55, 94),
        expectedAt: now + hoursTo30 * 3_600_000,
        horizonText: horizon(hoursTo30),
        severity: hoursTo30 < 12 ? 'HIGH' : 'MEDIUM',
        reason:
          `Outflow (${nFmt(res.outflowLpm)} L/min) exceeds inflow (${nFmt(res.inflowLpm)} L/min) by ` +
          `${nFmt(Math.abs(netLpm))} L/min. Level is ${round(res.level)}%.`,
        action: 'Request additional raw-water allocation and reduce night-time distribution pressure.',
      })
    }
  }

  const rank = { HIGH: 3, MEDIUM: 2, LOW: 1 }
  return out.sort((a, b) => rank[b.severity] - rank[a.severity] || b.probability - a.probability)
}

/** 12-hour forward projection of reservoir level, for the predictions chart. */
export function projectReservoir(state, hours = 12) {
  const res = state.reservoir
  const netPctPerHour = ((res.inflowLpm - res.outflowLpm) * 60) / res.capacityLitres * 100
  const points = []
  for (let h = 0; h <= hours; h += 1) {
    points.push({
      t: state.now + h * 3_600_000,
      hour: h,
      projected: round(clamp(res.level + netPctPerHour * h, 0, 100), 1),
      critical: 30,
    })
  }
  return points
}
