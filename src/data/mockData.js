/**
 * ---------------------------------------------------------------------------
 * AquaGuard AI — static network definition & sensor baselines
 * ---------------------------------------------------------------------------
 * THIS IS THE FILE TO EDIT if you want to change the simulated network:
 * add/remove zones, move markers on the map, or tune the "normal" ranges the
 * anomaly engine compares live readings against.
 *
 * When real IoT hardware is connected later, this file becomes the device
 * registry (zone id -> sensor endpoint) and `services/simulation.js` is swapped
 * for a websocket/MQTT feed. Nothing else in the app needs to change, because
 * every consumer reads the same normalised `Zone` shape produced here.
 *
 * Zone shape produced downstream (see services/simulation.js):
 *   { id, name, flow, pressure, tankLevel, consumption, pumpStatus,
 *     valveStatus, quality:{ ph, turbidity, tds, chlorine }, temperature,
 *     status, issues[], ... }
 * ---------------------------------------------------------------------------
 */

/** Map centre for the simulated distribution grid (fictional "Vidyanagar" city). */
export const CITY_CENTER = [12.9716, 77.5946]

/** Reservoir / source node. */
export const RESERVOIR = {
  id: 'RES-1',
  name: 'Kaveri Main Reservoir',
  position: [12.9905, 77.5735],
  capacityLitres: 4_200_000,
  baseLevel: 78, // %
}

/** Main pumping station that feeds the trunk mains. */
export const PUMP_STATION = {
  id: 'PS-1',
  name: 'Central Pump Station',
  position: [12.9832, 77.5828],
  pumps: ['Pump 1', 'Pump 2', 'Pump 3'],
}

/** Trunk-main junction nodes (reservoir -> junction -> zones). */
export const JUNCTIONS = [
  { id: 'J-N', name: 'North Trunk Junction', position: [12.9812, 77.6006] },
  { id: 'J-S', name: 'South Trunk Junction', position: [12.9628, 77.5808] },
]

/**
 * Seed profiles for every monitored zone.
 *
 *  normalFlow        — expected flow in L/min under healthy conditions
 *  normalPressure    — expected pipeline pressure in bar
 *  avgConsumption    — historical average consumption in L/min
 *  seed              — initial condition used by the simulator:
 *                      'normal' | 'leak' | 'high-consumption' |
 *                      'low-pressure' | 'pump-fault' | 'low-tank'
 */
export const ZONE_SEEDS = [
  {
    id: 'A',
    name: 'Zone A · Civic Center',
    households: 1240,
    position: [12.9788, 77.5902],
    valves: ['A1', 'A2', 'A3'],
    pump: 'Pump 1',
    junction: 'J-N',
    normalFlow: 502,
    normalPressure: 4.5,
    avgConsumption: 468,
    baseTank: 82,
    seed: 'normal',
  },
  {
    id: 'B',
    name: 'Zone B · Riverside',
    households: 1610,
    position: [12.9871, 77.6031],
    valves: ['B1', 'B2', 'B3'],
    pump: 'Pump 1',
    junction: 'J-N',
    normalFlow: 500,
    normalPressure: 4.5,
    avgConsumption: 472,
    baseTank: 64,
    seed: 'leak', // ← the headline demo anomaly
  },
  {
    id: 'C',
    name: 'Zone C · Textile Park',
    households: 940,
    position: [12.9755, 77.6118],
    valves: ['C1', 'C2'],
    pump: 'Pump 2',
    junction: 'J-N',
    normalFlow: 610,
    normalPressure: 4.2,
    avgConsumption: 590,
    baseTank: 58,
    seed: 'high-consumption',
  },
  {
    id: 'D',
    name: 'Zone D · Green Meadows',
    households: 1080,
    position: [12.9683, 77.6042],
    valves: ['D1', 'D2', 'D3'],
    pump: 'Pump 2',
    junction: 'J-S',
    normalFlow: 455,
    normalPressure: 4.6,
    avgConsumption: 430,
    baseTank: 88,
    seed: 'normal',
  },
  {
    id: 'E',
    name: 'Zone E · Hillcrest',
    households: 760,
    position: [12.9601, 77.5931],
    valves: ['E1', 'E2'],
    pump: 'Pump 3',
    junction: 'J-S',
    normalFlow: 380,
    normalPressure: 4.4,
    avgConsumption: 362,
    baseTank: 71,
    seed: 'low-pressure',
  },
  {
    id: 'F',
    name: 'Zone F · Lakeview',
    households: 1320,
    position: [12.9558, 77.5762],
    valves: ['F1', 'F2', 'F3'],
    pump: 'Pump 3',
    junction: 'J-S',
    normalFlow: 528,
    normalPressure: 4.3,
    avgConsumption: 505,
    baseTank: 79,
    seed: 'normal',
  },
  {
    id: 'G',
    name: 'Zone G · Industrial East',
    households: 480,
    position: [12.9662, 77.6185],
    valves: ['G1', 'G2'],
    pump: 'Pump 2',
    junction: 'J-N',
    normalFlow: 720,
    normalPressure: 4.8,
    avgConsumption: 690,
    baseTank: 52,
    seed: 'pump-fault',
  },
  {
    id: 'H',
    name: 'Zone H · Old Town',
    households: 1450,
    position: [12.9739, 77.5748],
    valves: ['H1', 'H2', 'H3'],
    pump: 'Pump 1',
    junction: 'J-S',
    normalFlow: 490,
    normalPressure: 4.1,
    avgConsumption: 466,
    baseTank: 74,
    seed: 'normal',
  },
  {
    id: 'I',
    name: 'Zone I · University Campus',
    households: 620,
    position: [12.9895, 77.5892],
    valves: ['I1', 'I2'],
    pump: 'Pump 1',
    junction: 'J-N',
    normalFlow: 430,
    normalPressure: 4.4,
    avgConsumption: 402,
    baseTank: 86,
    seed: 'normal',
  },
  {
    id: 'J',
    name: 'Zone J · Harbour Road',
    households: 890,
    position: [12.9585, 77.6098],
    valves: ['J1', 'J2'],
    pump: 'Pump 3',
    junction: 'J-S',
    normalFlow: 465,
    normalPressure: 4.2,
    avgConsumption: 441,
    baseTank: 69,
    seed: 'normal',
  },
  {
    id: 'K',
    name: 'Zone K · Sunrise Colony',
    households: 1150,
    position: [12.9822, 77.5641],
    valves: ['K1', 'K2', 'K3'],
    pump: 'Pump 1',
    junction: 'J-N',
    normalFlow: 512,
    normalPressure: 4.5,
    avgConsumption: 489,
    baseTank: 81,
    seed: 'normal',
  },
  {
    id: 'L',
    name: 'Zone L · Airport Link',
    households: 540,
    position: [12.9512, 77.5895],
    valves: ['L1', 'L2'],
    pump: 'Pump 3',
    junction: 'J-S',
    normalFlow: 398,
    normalPressure: 4.3,
    avgConsumption: 375,
    baseTank: 77,
    seed: 'normal',
  },
]

/**
 * Household / building clusters drawn as small nodes hanging off each zone.
 * Purely cosmetic — they give the map its reservoir → pump → zone → household
 * hierarchy without needing per-building telemetry.
 */
export const HOUSEHOLD_OFFSETS = [
  [0.0026, -0.0031],
  [-0.0022, 0.0035],
  [0.0031, 0.0028],
]

/** Healthy operating envelopes for potable water quality. */
export const QUALITY_LIMITS = {
  ph: { min: 6.5, max: 8.5, label: 'pH' },
  turbidity: { min: 0, max: 5, label: 'Turbidity', unit: 'NTU' },
  tds: { min: 50, max: 500, label: 'TDS', unit: 'ppm' },
  chlorine: { min: 0.2, max: 4, label: 'Chlorine', unit: 'mg/L' },
}

/** Thresholds used by the rule engine. Tune these to change AI sensitivity. */
export const THRESHOLDS = {
  leakFlowRatio: 1.3, // flow > normalFlow * 1.3
  leakPressureRatio: 0.7, // AND pressure < normalPressure * 0.7
  lowPressureBar: 2.5,
  criticalPressureBar: 1.8,
  highPressureRatio: 1.25,
  lowTankPercent: 25,
  warnTankPercent: 35,
  highConsumptionRatio: 1.5,
  elevatedConsumptionRatio: 1.25,
  pumpFailureFlowRatio: 0.4,
  blockageFlowRatio: 0.55, // low flow + high upstream pressure
  blockagePressureRatio: 1.15,
  wastageRatio: 1.15, // sustained flow above consumption
}

export const SEVERITY_ORDER = { CRITICAL: 3, WARNING: 2, NORMAL: 1 }
