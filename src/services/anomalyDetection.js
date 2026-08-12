/**
 * ---------------------------------------------------------------------------
 * Rule-based anomaly detection engine
 * ---------------------------------------------------------------------------
 * Pure functions — no React, no side effects. Given a zone's live reading and
 * its recent history, produce a list of diagnosed issues, each carrying the
 * evidence ("observation"), the reasoning ("analysis"), an estimated water
 * loss, a severity, a confidence score and a recommended operator action.
 *
 * Design principle from the brief: every rule COMBINES at least two sensor
 * signals wherever physically meaningful, so a single noisy sensor cannot by
 * itself raise a critical alarm. Confidence scales with how far the readings
 * exceed the thresholds and how many corroborating signals agree.
 * ---------------------------------------------------------------------------
 */

import { THRESHOLDS, QUALITY_LIMITS, SEVERITY_ORDER } from '../data/mockData'
import { clamp, round, linearSlope, nFmt } from '../utils/format'

/** Confidence helper: maps "how far past the threshold" onto a 55–98 band. */
const confidenceFrom = (ratios, base = 58) => {
  const excess = ratios.reduce((acc, r) => acc + clamp(r, 0, 1), 0) / ratios.length
  return Math.round(clamp(base + excess * 40, 50, 98))
}

const issue = (o) => ({
  estimatedLossLpm: 0,
  actions: [],
  ...o,
})

/**
 * Detect anomalies for one zone.
 *
 * @param {object} zone     live reading (see services/simulation.js)
 * @param {object[]} history recent readings, oldest → newest
 * @param {object} ctx      { reservoirLevel, pumps }
 * @returns {object[]} issues, most severe first
 */
export function detectAnomalies(zone, history = [], ctx = {}) {
  const issues = []
  const {
    normalFlow,
    normalPressure,
    avgConsumption,
    flow,
    pressure,
    tankLevel,
    consumption,
    pumpStatus,
    valveStatus,
    quality,
    temperature,
  } = zone

  const recent = history.slice(-20)
  const pressureSlope = linearSlope(recent.map((h) => h.pressure))
  const flowSlope = linearSlope(recent.map((h) => h.flow))
  const tankSlope = linearSlope(recent.map((h) => h.tankLevel))

  /*
   * Ratios are taken against the TIME-OF-DAY EXPECTED values, not the nominal
   * design point. Demand swings ~±40% between the 03:00 trough and the 07:00
   * peak, so a fixed nominal baseline would hide a real leak overnight and
   * cry leak every morning. The simulator publishes `expectedFlow` /
   * `expectedConsumption` per tick; real SCADA does the same with a learned
   * diurnal profile. Displayed text still quotes the nominal figures, which
   * is what operators recognise.
   */
  const expectedFlow = zone.expectedFlow ?? normalFlow
  const expectedConsumption = zone.expectedConsumption ?? avgConsumption

  const flowRatio = flow / expectedFlow
  const pressureRatio = pressure / normalPressure
  const consumptionRatio = consumption / expectedConsumption

  /* ------------------------------------------------------------------ *
   * 1. PIPELINE LEAK — high flow AND collapsed pressure
   *    A leak pulls extra water through the main (flow ↑) while the
   *    escaping volume drops the head downstream (pressure ↓). Neither
   *    signal alone is conclusive; together they are near-diagnostic.
   * ------------------------------------------------------------------ */
  if (
    valveStatus === 'OPEN' &&
    flowRatio > THRESHOLDS.leakFlowRatio &&
    pressureRatio < THRESHOLDS.leakPressureRatio
  ) {
    const lossLpm = Math.max(0, flow - consumption)
    // Scored against the zone's NORMAL envelope, not the recent window: by the
    // time a leak is established the recent window is itself abnormal.
    const conf = confidenceFrom(
      [
        (flowRatio - 1) / 0.5,
        (1 - pressureRatio) / 0.5,
        pressureSlope < 0 || flowSlope > 0 ? 0.7 : 0.3,
      ],
      62,
    )
    issues.push(
      issue({
        code: 'LEAK',
        title: 'Possible Pipeline Leakage',
        severity: 'CRITICAL',
        confidence: conf,
        observation:
          `Flow increased from ${nFmt(normalFlow)} L/min to ${nFmt(flow)} L/min ` +
          `while pressure dropped from ${round(normalPressure, 1)} bar to ${round(pressure, 1)} bar ` +
          `(${round((1 - pressureRatio) * 100)}% below the design point).`,
        analysis:
          'The combination of unusually high flow and sudden pressure loss strongly indicates ' +
          'a possible pipeline leak. Under normal demand a flow rise is accompanied by only a ' +
          'small pressure dip; here the head loss is disproportionate, which means water is ' +
          'escaping the main rather than reaching metered consumers.',
        estimatedLossLpm: round(lossLpm),
        recommendation: `Inspect the pipeline between Valve ${zone.valves[1] ?? zone.valves[0]} and Valve ${
          zone.valves[2] ?? zone.valves[zone.valves.length - 1]
        }. Isolate the segment and dispatch a field crew.`,
        actions: [
          { label: 'Inspect Zone', type: 'INSPECT' },
          { label: `Close Valve ${zone.valves[zone.valves.length - 1]}`, type: 'CLOSE_VALVE' },
        ],
      }),
    )
  }

  /* ------------------------------------------------------------------ *
   * 2. ABNORMAL PRESSURE — low (supply risk) or high (burst risk)
   * ------------------------------------------------------------------ */
  const alreadyLeak = issues.some((i) => i.code === 'LEAK')
  if (!alreadyLeak && pressure < THRESHOLDS.lowPressureBar && valveStatus === 'OPEN') {
    const isCritical = pressure < THRESHOLDS.criticalPressureBar
    issues.push(
      issue({
        code: 'LOW_PRESSURE',
        title: isCritical ? 'Critically Low Pipeline Pressure' : 'Abnormally Low Pressure',
        severity: isCritical ? 'CRITICAL' : 'WARNING',
        confidence: confidenceFrom([
          (THRESHOLDS.lowPressureBar - pressure) / 1.2,
          pressureSlope < -0.01 ? 0.65 : 0.2,
        ]),
        observation:
          `Pipeline pressure is ${round(pressure, 1)} bar against a normal of ` +
          `${round(normalPressure, 1)} bar (${round((1 - pressureRatio) * 100)}% below baseline).`,
        analysis:
          'Sustained low pressure reduces supply to elevated households and can draw ' +
          'contaminants in through joints if it falls further. Flow is ' +
          `${flowRatio < 0.9 ? 'also below normal, pointing upstream to the pump or a partial blockage' : 'near normal, so the restriction is most likely local to this zone'}.`,
        estimatedLossLpm: 0,
        recommendation: isCritical
          ? 'Raise pump discharge pressure and verify no upstream valve is throttled. Notify affected households.'
          : 'Monitor for 15 minutes; if pressure keeps falling, increase pump speed for this district.',
        actions: [{ label: 'Restart Pump', type: 'RESTART_PUMP' }],
      }),
    )
  }

  if (pressureRatio > THRESHOLDS.highPressureRatio) {
    issues.push(
      issue({
        code: 'HIGH_PRESSURE',
        title: 'Over-Pressure Risk',
        severity: 'WARNING',
        confidence: confidenceFrom([(pressureRatio - THRESHOLDS.highPressureRatio) / 0.3]),
        observation: `Pressure is ${round(pressure, 1)} bar, ${round((pressureRatio - 1) * 100)}% above the ${round(
          normalPressure,
          1,
        )} bar design point.`,
        analysis:
          'Excess pressure accelerates fatigue on ageing joints and is a leading precursor of ' +
          'main bursts. Old-town cast iron sections are the most vulnerable.',
        recommendation: 'Throttle the district pressure-reducing valve to bring the zone back to design pressure.',
        actions: [{ label: 'Inspect Zone', type: 'INSPECT' }],
      }),
    )
  }

  /* ------------------------------------------------------------------ *
   * 3. UNUSUAL WATER CONSUMPTION
   * ------------------------------------------------------------------ */
  if (consumptionRatio > THRESHOLDS.highConsumptionRatio) {
    issues.push(
      issue({
        code: 'HIGH_CONSUMPTION',
        title: 'Unusual Water Consumption',
        severity: 'WARNING',
        confidence: confidenceFrom([
          (consumptionRatio - THRESHOLDS.highConsumptionRatio) / 0.5,
          flowSlope > 0 ? 0.5 : 0.2,
        ]),
        observation:
          `Consumption is ${nFmt(consumption)} L/min versus a historical average of ` +
          `${nFmt(avgConsumption)} L/min (+${round((consumptionRatio - 1) * 100)}%).`,
        analysis:
          'Demand is far outside this zone’s normal band while pressure remains healthy, so ' +
          'this reads as genuine draw rather than a leak — typically an industrial shift change, ' +
          'tanker filling, or unauthorised extraction.',
        recommendation:
          'Cross-check the district meter against billed connections and verify no unauthorised tanker filling point is active.',
        actions: [{ label: 'Inspect Zone', type: 'INSPECT' }],
      }),
    )
  } else if (consumptionRatio > THRESHOLDS.elevatedConsumptionRatio) {
    issues.push(
      issue({
        code: 'ELEVATED_CONSUMPTION',
        title: 'Elevated Consumption Trend',
        severity: 'WARNING',
        confidence: confidenceFrom([(consumptionRatio - THRESHOLDS.elevatedConsumptionRatio) / 0.25], 52),
        observation: `Consumption is running ${round((consumptionRatio - 1) * 100)}% above the zone average.`,
        analysis:
          'A moderate but persistent rise in demand. Not yet an anomaly, but it draws down the ' +
          'service tank faster than the refill schedule assumes.',
        recommendation: 'Keep under observation and pre-emptively schedule an extra tank refill cycle.',
        actions: [],
      }),
    )
  }

  /* ------------------------------------------------------------------ *
   * 4. PUMP FAILURE — pump reports RUNNING but delivers no flow
   * ------------------------------------------------------------------ */
  // `valveStatus === 'OPEN'` guard: a deliberately isolated zone has almost no
  // flow by design, which must not be read as a failed pump.
  if (
    valveStatus === 'OPEN' &&
    pumpStatus === 'RUNNING' &&
    flow < expectedFlow * THRESHOLDS.pumpFailureFlowRatio
  ) {
    issues.push(
      issue({
        code: 'PUMP_FAILURE',
        title: 'Possible Pump Failure',
        severity: 'CRITICAL',
        confidence: confidenceFrom([
          (THRESHOLDS.pumpFailureFlowRatio - flowRatio) / 0.35,
          pressureRatio < 0.8 ? 0.7 : 0.3,
        ]),
        observation:
          `${zone.pump} reports RUNNING but delivers only ${nFmt(flow)} L/min against an ` +
          `expected ${nFmt(normalFlow)} L/min (${round(flowRatio * 100)}% of design output).`,
        analysis:
          'A pump drawing power while producing almost no flow indicates impeller damage, a ' +
          'closed suction valve, or cavitation from a dry suction well. Continued dry running ' +
          'will destroy the mechanical seal.',
        recommendation: `Stop ${zone.pump} to protect the seal, switch the zone to the standby pump, and dispatch maintenance.`,
        actions: [
          { label: 'Restart Pump', type: 'RESTART_PUMP' },
          { label: 'Stop Pump', type: 'STOP_PUMP' },
        ],
      }),
    )
  }

  /* --- 4b. PUMP EFFICIENCY LOSS — the early-warning form of the above --- */
  if (
    valveStatus === 'OPEN' &&
    pumpStatus === 'RUNNING' &&
    flowRatio >= THRESHOLDS.pumpFailureFlowRatio &&
    flowRatio < 0.72 &&
    pressureRatio < 0.9
  ) {
    issues.push(
      issue({
        code: 'PUMP_DEGRADED',
        title: 'Pump Efficiency Degradation',
        severity: 'WARNING',
        confidence: confidenceFrom([(0.72 - flowRatio) / 0.3, (0.9 - pressureRatio) / 0.2], 60),
        observation:
          `${zone.pump} is delivering ${nFmt(flow)} L/min at ${round(pressure, 1)} bar — ` +
          `${round((1 - flowRatio) * 100)}% below rated flow and ${round((1 - pressureRatio) * 100)}% below rated head.`,
        analysis:
          'Flow and head are both down while the motor keeps running, which points to impeller ' +
          'wear or a partially clogged suction strainer rather than a network fault. Efficiency ' +
          'loss of this size typically precedes a hard failure by a few weeks.',
        recommendation: `Schedule maintenance for ${zone.pump}: inspect the impeller and clean the suction strainer. Run the standby unit during service.`,
        actions: [{ label: 'Restart Pump', type: 'RESTART_PUMP' }],
      }),
    )
  }

  if (pumpStatus === 'FAULT') {
    issues.push(
      issue({
        code: 'PUMP_FAULT',
        title: 'Pump Fault Reported',
        severity: 'CRITICAL',
        confidence: 96,
        observation: `${zone.pump} has raised a hardware fault flag and is no longer pressurising the zone.`,
        analysis:
          'The controller has tripped the pump. Until it is reset the zone runs on stored tank ' +
          'volume only, which typically lasts a few hours at current demand.',
        recommendation: `Reset and restart ${zone.pump}; if the fault repeats, isolate it and run the standby unit.`,
        actions: [{ label: 'Restart Pump', type: 'RESTART_PUMP' }],
      }),
    )
  }

  /* ------------------------------------------------------------------ *
   * 5. BLOCKED PIPELINE — low flow WITH elevated upstream pressure
   *    The inverse signature of a leak: an obstruction stops water moving
   *    but pressure backs up behind it.
   * ------------------------------------------------------------------ */
  if (
    valveStatus === 'OPEN' &&
    pumpStatus === 'RUNNING' &&
    flowRatio < THRESHOLDS.blockageFlowRatio &&
    pressureRatio > THRESHOLDS.blockagePressureRatio
  ) {
    issues.push(
      issue({
        code: 'BLOCKAGE',
        title: 'Suspected Pipeline Blockage',
        severity: 'WARNING',
        confidence: confidenceFrom([
          (THRESHOLDS.blockageFlowRatio - flowRatio) / 0.3,
          (pressureRatio - THRESHOLDS.blockagePressureRatio) / 0.25,
        ]),
        observation:
          `Flow has fallen to ${nFmt(flow)} L/min (${round(flowRatio * 100)}% of normal) while ` +
          `pressure has risen to ${round(pressure, 1)} bar.`,
        analysis:
          'Pressure building up while flow collapses is the classic signature of an obstruction — ' +
          'sediment build-up, a partially seized valve, or debris lodged at a bend. Water is being ' +
          'pushed against a restriction instead of through the network.',
        recommendation: `Flush the main via the ${zone.valves[0]} scour valve and inspect the downstream isolation valve for partial closure.`,
        actions: [{ label: 'Inspect Zone', type: 'INSPECT' }],
      }),
    )
  }

  /* ------------------------------------------------------------------ *
   * 6. LOW RESERVOIR / SERVICE TANK LEVEL
   * ------------------------------------------------------------------ */
  if (tankLevel < THRESHOLDS.lowTankPercent && consumption > expectedConsumption) {
    issues.push(
      issue({
        code: 'WATER_SHORTAGE',
        title: 'Water Shortage Risk',
        severity: 'CRITICAL',
        confidence: confidenceFrom([
          (THRESHOLDS.lowTankPercent - tankLevel) / 20,
          (consumptionRatio - 1) / 0.4,
        ]),
        observation:
          `Service tank is at ${round(tankLevel)}% while consumption (${nFmt(consumption)} L/min) ` +
          `runs above the ${nFmt(avgConsumption)} L/min average.`,
        analysis:
          'The tank is draining faster than it refills. At the current draw-down rate the zone ' +
          'will lose positive head and supply will be interrupted for higher-elevation households first.',
        recommendation: 'Prioritise refill from the main reservoir and issue a demand-reduction advisory for this zone.',
        actions: [{ label: 'Restart Pump', type: 'RESTART_PUMP' }],
      }),
    )
  } else if (tankLevel < THRESHOLDS.warnTankPercent) {
    issues.push(
      issue({
        code: 'LOW_TANK',
        title: 'Low Reservoir Level',
        severity: 'WARNING',
        confidence: confidenceFrom([(THRESHOLDS.warnTankPercent - tankLevel) / 15], 55),
        observation: `Service tank level is ${round(tankLevel)}% and ${
          tankSlope < 0 ? 'still falling' : 'stabilising'
        }.`,
        analysis:
          'Level is below the operational comfort band. There is still buffer, but a refill should ' +
          'be scheduled before demand peaks.',
        recommendation: 'Schedule an additional refill cycle from the main reservoir within the next 2 hours.',
        actions: [],
      }),
    )
  }

  /* ------------------------------------------------------------------ *
   * 7. WATER WASTAGE — supplied volume persistently exceeds metered use
   *    (Non-revenue water: too small to be a burst, too big to ignore.)
   * ------------------------------------------------------------------ */
  const gap = flow - consumption
  if (!alreadyLeak && valveStatus === 'OPEN' && flow > consumption * THRESHOLDS.wastageRatio && gap > 25) {
    issues.push(
      issue({
        code: 'WASTAGE',
        title: 'Possible Water Wastage',
        severity: 'WARNING',
        confidence: confidenceFrom([gap / (consumption * 0.35)], 54),
        observation:
          `The zone is supplied ${nFmt(flow)} L/min but only ${nFmt(consumption)} L/min is metered — ` +
          `an unaccounted ${nFmt(gap)} L/min.`,
        analysis:
          'A persistent gap between supplied and consumed volume is non-revenue water: background ' +
          'seepage, an overflowing rooftop tank, or an open standpost. Too gradual to be a burst, ' +
          'but it compounds to a large daily loss.',
        estimatedLossLpm: round(gap),
        recommendation: 'Run a night-flow test between 02:00–04:00 to localise the background seepage.',
        actions: [{ label: 'Inspect Zone', type: 'INSPECT' }],
      }),
    )
  }

  /* ------------------------------------------------------------------ *
   * 8. WATER QUALITY ABNORMALITY
   * ------------------------------------------------------------------ */
  const qualityFaults = []
  Object.entries(QUALITY_LIMITS).forEach(([key, lim]) => {
    const value = quality?.[key]
    if (value == null) return
    if (value < lim.min) qualityFaults.push({ key, lim, value, dir: 'below' })
    else if (value > lim.max) qualityFaults.push({ key, lim, value, dir: 'above' })
  })

  if (qualityFaults.length) {
    const severe = qualityFaults.some(
      (f) => f.key === 'turbidity' || (f.key === 'chlorine' && f.dir === 'below'),
    )
    issues.push(
      issue({
        code: 'QUALITY',
        title: 'Water Quality Abnormality',
        severity: severe ? 'CRITICAL' : 'WARNING',
        confidence: confidenceFrom([qualityFaults.length / 2], 62),
        observation: qualityFaults
          .map(
            (f) =>
              `${f.lim.label} is ${round(f.value, 2)}${f.lim.unit ? ` ${f.lim.unit}` : ''}, ${f.dir} the safe range ` +
              `(${f.lim.min}–${f.lim.max}).`,
          )
          .join(' '),
        analysis:
          severe
            ? 'Turbidity spikes and chlorine depletion together indicate ingress of untreated water — ' +
              'usually through the same defect that causes pressure loss. Water in this zone should be ' +
              'treated as non-potable until cleared.'
            : 'Quality parameters have drifted outside the potable envelope. Not yet a health hazard, ' +
              'but the dosing setpoint needs correction.',
        recommendation: severe
          ? 'Issue a boil-water advisory for the zone, re-chlorinate at the inlet, and sample at three hydrants.'
          : 'Adjust the chlorine dosing setpoint at the zone inlet and re-sample in 30 minutes.',
        actions: [{ label: 'Inspect Zone', type: 'INSPECT' }],
      }),
    )
  }

  /* Contextual: unusually warm water accelerates chlorine decay. */
  if (temperature > 32 && (quality?.chlorine ?? 1) < 0.6) {
    issues.push(
      issue({
        code: 'TEMP_RISK',
        title: 'Chlorine Decay Risk (High Temperature)',
        severity: 'WARNING',
        confidence: 68,
        observation: `Water temperature is ${round(temperature, 1)}°C with residual chlorine at ${round(
          quality.chlorine,
          2,
        )} mg/L.`,
        analysis:
          'Chlorine decays roughly twice as fast for every 10°C rise. At this temperature the residual ' +
          'will fall below the safe floor before water reaches the far end of the zone.',
        recommendation: 'Increase inlet dosing by 0.2 mg/L for the duration of the heat period.',
        actions: [],
      }),
    )
  }

  return issues.sort(
    (a, b) =>
      SEVERITY_ORDER[b.severity] - SEVERITY_ORDER[a.severity] || b.confidence - a.confidence,
  )
}

/** Roll a zone's issues up into a single status + headline diagnosis. */
export function evaluateZone(zone, history, ctx) {
  const issues = detectAnomalies(zone, history, ctx)
  const status = issues.some((i) => i.severity === 'CRITICAL')
    ? 'CRITICAL'
    : issues.length
      ? 'WARNING'
      : 'NORMAL'

  return {
    status,
    issues,
    primaryIssue: issues[0] ?? null,
    estimatedLossLpm: issues.reduce((sum, i) => sum + (i.estimatedLossLpm || 0), 0),
  }
}

/** Human-readable one-liner used in map popups and compact cards. */
export function diagnosisText(zone) {
  if (!zone.issues?.length) return 'All parameters within normal operating range.'
  return zone.issues.map((i) => i.title).join(' · ')
}
