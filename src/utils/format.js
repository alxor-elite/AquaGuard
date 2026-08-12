/** Small formatting / math helpers shared across the UI. */

export const clamp = (v, min, max) => Math.min(max, Math.max(min, v))

export const round = (v, decimals = 0) => {
  const f = 10 ** decimals
  return Math.round(v * f) / f
}

/** Gaussian-ish noise in [-1, 1], smoother than a flat Math.random(). */
export const noise = () => (Math.random() + Math.random() + Math.random()) / 1.5 - 1

/**
 * Moves `current` a fraction of the way toward `target` and adds a little
 * jitter. This is what makes readings drift naturally instead of jumping.
 */
export const drift = (current, target, rate = 0.12, jitter = 0) =>
  current + (target - current) * rate + noise() * jitter

export const nFmt = (v, decimals = 0) =>
  Number(v).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })

export const litres = (v) => {
  if (Math.abs(v) >= 1_000_000) return `${nFmt(v / 1_000_000, 2)}M L`
  if (Math.abs(v) >= 1000) return `${nFmt(v / 1000, 1)}K L`
  return `${nFmt(v)} L`
}

export const timeAgo = (ts) => {
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  if (s < 10) return 'just now'
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

export const clockTime = (ts) =>
  new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

export const shortTime = (ts) =>
  new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

export const dateTime = (ts) =>
  new Date(ts).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })

/** Human phrasing for "in N hours" style prediction horizons. */
export const horizon = (hours) => {
  if (hours < 1) return `${Math.round(hours * 60)} minutes`
  if (hours < 24) return `${round(hours, 1)} hours`
  return `${round(hours / 24, 1)} days`
}

/**
 * Status tokens — one source of truth for every badge, marker, border and bar.
 *
 * Neobrutalist rule: status is a FLAT fill behind BLACK ink, never a tint of
 * text colour. `hex` is the fill; text on top is always ink or paper, so
 * contrast never depends on the status hue. Every chip also carries its label,
 * so status is never communicated by colour alone.
 */
export const STATUS_STYLES = {
  NORMAL: {
    label: 'Normal',
    hex: '#0B8A3D',
    on: '#FFFBD4',
    text: 'text-[#0B8A3D] dark:text-[#3BC46F]',
    bg: 'bg-[#0B8A3D]',
    chip: 'bg-[#0B8A3D] text-[#FFFBD4]',
  },
  WARNING: {
    label: 'Warning',
    hex: '#E8A200',
    on: '#000000',
    text: 'text-[#8A6200] dark:text-[#F5BE3D]',
    bg: 'bg-[#E8A200]',
    chip: 'bg-[#E8A200] text-black',
  },
  CRITICAL: {
    label: 'Critical',
    hex: '#A90E02',
    on: '#FFFBD4',
    text: 'text-[#A90E02] dark:text-[#F0655A]',
    bg: 'bg-[#A90E02]',
    chip: 'bg-[#A90E02] text-[#FFFBD4]',
  },
}

export const statusStyle = (s) => STATUS_STYLES[s] ?? STATUS_STYLES.NORMAL

export const SEVERITY_STYLES = {
  HIGH: 'bg-[#A90E02] text-[#FFFBD4]',
  MEDIUM: 'bg-[#E8A200] text-black',
  LOW: 'bg-[#FFFBD4] text-black dark:bg-[#2D281D] dark:text-[#FFFBD4]',
}

export const uid = (prefix = 'id') =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`

/** Least-squares slope of a numeric series (used by the prediction engine). */
export const linearSlope = (values) => {
  const n = values.length
  if (n < 2) return 0
  const meanX = (n - 1) / 2
  const meanY = values.reduce((a, b) => a + b, 0) / n
  let num = 0
  let den = 0
  for (let i = 0; i < n; i += 1) {
    num += (i - meanX) * (values[i] - meanY)
    den += (i - meanX) ** 2
  }
  return den === 0 ? 0 : num / den
}

export const mean = (values) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0

export const stdDev = (values) => {
  if (values.length < 2) return 0
  const m = mean(values)
  return Math.sqrt(mean(values.map((v) => (v - m) ** 2)))
}
