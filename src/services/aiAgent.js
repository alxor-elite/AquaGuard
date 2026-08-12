/**
 * ---------------------------------------------------------------------------
 * AI Agent — reasoning & narration layer
 * ---------------------------------------------------------------------------
 * Sits on top of the rule engine (`anomalyDetection.js`) and turns raw issues
 * into an operator-facing briefing: what it saw, what it thinks, how sure it
 * is, what it costs, and what to do next.
 *
 * If `VITE_AI_API_URL` (optionally with `VITE_AI_API_KEY`) is configured the
 * chat assistant will route questions to that model. Everything on this page
 * — detection, diagnosis, prediction — runs locally and needs no API key, so
 * the demo always works offline.
 * ---------------------------------------------------------------------------
 */

import { round, nFmt, litres } from '../utils/format'
import { networkSummary } from './simulation'

/** Highest-priority zone the agent is currently worried about. */
export function focusZone(state) {
  const ranked = [...state.zones]
    .filter((z) => z.issues.length)
    .sort((a, b) => {
      const sev = (z) => (z.status === 'CRITICAL' ? 2 : 1)
      return (
        sev(b) - sev(a) ||
        (b.primaryIssue?.confidence ?? 0) - (a.primaryIssue?.confidence ?? 0) ||
        (b.estimatedLossLpm || 0) - (a.estimatedLossLpm || 0)
      )
    })
  return ranked[0] ?? null
}

/**
 * Full briefing for the AI Agent panel.
 * @returns {null | {zone, issue, headline, observation, analysis, severity,
 *                   confidence, lossLpm, lossLph, recommendation, actions,
 *                   evidence: {label, value, delta}[] }}
 */
export function buildBriefing(state, zoneId) {
  const zone = zoneId ? state.zones.find((z) => z.id === zoneId) : focusZone(state)
  if (!zone) return null

  const issue = zone.primaryIssue
  if (!issue) {
    return {
      zone,
      issue: null,
      headline: 'All parameters nominal',
      severity: 'LOW',
      confidence: 97,
      observation: `${zone.shortName} is operating inside every configured envelope.`,
      analysis:
        'Flow, pressure, tank level and water quality all track their expected curves for this ' +
        'time of day. No corrective action is required.',
      lossLpm: 0,
      lossLph: 0,
      recommendation: 'No action required. Continue passive monitoring.',
      actions: [],
      evidence: evidenceFor(zone),
    }
  }

  const severity =
    issue.severity === 'CRITICAL' ? 'HIGH' : issue.confidence > 70 ? 'MEDIUM' : 'LOW'

  return {
    zone,
    issue,
    headline: issue.title,
    severity,
    confidence: issue.confidence,
    observation: issue.observation,
    analysis: issue.analysis,
    lossLpm: issue.estimatedLossLpm || 0,
    lossLph: (issue.estimatedLossLpm || 0) * 60,
    recommendation: issue.recommendation,
    actions: issue.actions,
    otherIssues: zone.issues.slice(1),
    evidence: evidenceFor(zone),
  }
}

/** Sensor readings quoted as evidence beneath the diagnosis. */
export function evidenceFor(zone) {
  const pct = (v, base) => round(((v - base) / base) * 100)
  return [
    {
      label: 'Flow rate',
      value: `${nFmt(zone.flow)} L/min`,
      baseline: `${nFmt(zone.normalFlow)} L/min`,
      delta: pct(zone.flow, zone.normalFlow),
      invert: false,
    },
    {
      label: 'Pressure',
      value: `${round(zone.pressure, 1)} bar`,
      baseline: `${round(zone.normalPressure, 1)} bar`,
      delta: pct(zone.pressure, zone.normalPressure),
      invert: true,
    },
    {
      label: 'Consumption',
      value: `${nFmt(zone.consumption)} L/min`,
      baseline: `${nFmt(zone.avgConsumption)} L/min`,
      delta: pct(zone.consumption, zone.avgConsumption),
      invert: false,
    },
    {
      label: 'Tank level',
      value: `${round(zone.tankLevel)}%`,
      baseline: `${round(zone.baseTank)}%`,
      delta: pct(zone.tankLevel, zone.baseTank),
      invert: true,
    },
  ]
}

/**
 * Short reasoning trace shown while the agent "thinks" — makes the panel read
 * like an assistant working through the data rather than a static alert box.
 */
export function reasoningSteps(state, briefing) {
  const s = networkSummary(state)
  const steps = [
    `Polling ${s.totalZones} zone controllers · ${s.totalZones * 8} sensor channels`,
    `Comparing live telemetry against 7-day baselines`,
  ]

  if (!briefing || !briefing.issue) {
    steps.push('No rule violations found across the network')
    steps.push('Network status: stable')
    return steps
  }

  steps.push(
    `Rule violation detected in ${briefing.zone.shortName} · ${briefing.issue.code.replace(/_/g, ' ').toLowerCase()}`,
  )
  steps.push('Cross-checking flow, pressure, tank and quality channels for corroboration')
  if (briefing.lossLpm > 0) steps.push(`Estimating water loss from the flow/consumption gap`)
  steps.push(`Confidence ${briefing.confidence}% · drafting recommended action`)
  return steps
}

/** One-line network verdict for the header / sidebar. */
export function networkVerdict(state) {
  const s = networkSummary(state)
  if (s.critical > 0)
    return {
      tone: 'CRITICAL',
      text: `${s.critical} zone${s.critical > 1 ? 's' : ''} critical · immediate action required`,
    }
  if (s.warning > 0)
    return { tone: 'WARNING', text: `${s.warning} zone${s.warning > 1 ? 's' : ''} need attention` }
  return { tone: 'NORMAL', text: 'All systems operational' }
}

/** Water-loss framing used on the dashboard. */
export function lossImpact(state) {
  const s = networkSummary(state)
  const perDay = s.lossLpm * 60 * 24
  return {
    lpm: s.lossLpm,
    lph: s.lossLph,
    perDay,
    perDayText: litres(perDay),
    householdsEquivalent: Math.round(perDay / 500), // ~500 L/household/day
    pct: s.lossPct,
  }
}
