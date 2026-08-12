/**
 * Single source of truth for live network state.
 *
 * Owns the simulation clock, exposes derived selectors, and funnels every
 * operator action through `applyAction` so the UI never mutates state directly.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  createInitialState,
  tick,
  applyAction,
  triggerEmergency,
  resetSimulation,
  networkSummary,
  TICK_MS,
} from '../services/simulation'
import { generatePredictions } from '../services/predictions'
import { buildBriefing, networkVerdict } from '../services/aiAgent'
import { uid } from '../utils/format'

const SimulationContext = createContext(null)

export function SimulationProvider({ children }) {
  const [state, setState] = useState(null)
  const [booting, setBooting] = useState(true)
  const [paused, setPaused] = useState(false)
  const [toasts, setToasts] = useState([])
  const [focusedZoneId, setFocusedZoneId] = useState(null)
  const timer = useRef(null)

  /* --- boot ------------------------------------------------------------- */
  useEffect(() => {
    // Deferred a frame so the loading state is actually visible and the
    // 7-day history back-fill never blocks first paint.
    const id = setTimeout(() => {
      setState(createInitialState())
      setBooting(false)
    }, 650)
    return () => clearTimeout(id)
  }, [])

  /* --- simulation clock -------------------------------------------------- */
  useEffect(() => {
    if (booting || paused) return undefined
    timer.current = setInterval(() => setState((s) => (s ? tick(s) : s)), TICK_MS)
    return () => clearInterval(timer.current)
  }, [booting, paused])

  /* --- toasts ------------------------------------------------------------ */
  const pushToast = useCallback((notice) => {
    if (!notice) return
    const toast = { ...notice, id: uid('toast') }
    setToasts((t) => [...t, toast].slice(-4))
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== toast.id)), 6000)
  }, [])

  const dismissToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), [])

  /* --- actions ----------------------------------------------------------- */
  const dispatchAction = useCallback(
    (action) => {
      setState((s) => {
        if (!s) return s
        const next = applyAction(s, action)
        if (next.notice) pushToast(next.notice)
        return { ...next, notice: null }
      })
    },
    [pushToast],
  )

  const runEmergency = useCallback(
    (zoneId = 'B') => {
      setState((s) => {
        if (!s) return s
        const next = triggerEmergency(s, zoneId)
        if (next.notice) pushToast(next.notice)
        return { ...next, notice: null }
      })
      setFocusedZoneId(zoneId)
    },
    [pushToast],
  )

  const reset = useCallback(() => {
    setState((s) => {
      if (!s) return s
      const next = resetSimulation(s)
      if (next.notice) pushToast(next.notice)
      return { ...next, notice: null }
    })
    setFocusedZoneId(null)
  }, [pushToast])

  /* --- derived ----------------------------------------------------------- */
  const summary = useMemo(() => (state ? networkSummary(state) : null), [state])
  const verdict = useMemo(() => (state ? networkVerdict(state) : null), [state])
  const briefing = useMemo(
    () => (state ? buildBriefing(state, focusedZoneId) : null),
    [state, focusedZoneId],
  )

  // Predictions are the most expensive derivation — recompute every ~10th tick.
  const predictionKey = state ? Math.floor(state.tickCount / 10) : 0
  const predictions = useMemo(
    () => (state ? generatePredictions(state) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [predictionKey, state?.zones.map((z) => z.status).join(''), state?.pumps.map((p) => p.status).join('')],
  )

  const value = useMemo(
    () => ({
      state,
      booting,
      paused,
      setPaused,
      summary,
      verdict,
      briefing,
      predictions,
      toasts,
      pushToast,
      dismissToast,
      dispatchAction,
      runEmergency,
      reset,
      focusedZoneId,
      setFocusedZoneId,
      zones: state?.zones ?? [],
      alerts: state?.alerts ?? [],
      pumps: state?.pumps ?? [],
      emergency: state?.emergency ?? null,
    }),
    [
      state,
      booting,
      paused,
      summary,
      verdict,
      briefing,
      predictions,
      toasts,
      pushToast,
      dismissToast,
      dispatchAction,
      runEmergency,
      reset,
      focusedZoneId,
    ],
  )

  return <SimulationContext.Provider value={value}>{children}</SimulationContext.Provider>
}

export function useSimulation() {
  const ctx = useContext(SimulationContext)
  if (!ctx) throw new Error('useSimulation must be used inside <SimulationProvider>')
  return ctx
}

/** Convenience selector for a single zone. */
export function useZone(zoneId) {
  const { zones } = useSimulation()
  return zones.find((z) => z.id === zoneId) ?? null
}
