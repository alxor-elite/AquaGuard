import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Menu,
  Search,
  Bell,
  Sun,
  Moon,
  BrainCircuit,
  Pause,
  Play,
  RotateCcw,
  Siren,
  User,
  X,
  ChevronRight,
} from 'lucide-react'
import { RotatingText, ShinyText, StarBorder, Magnet } from './reactbits'
import { LivePill, StatusChip } from './ui/Primitives'
import { useSimulation } from '../store/SimulationContext'
import { statusStyle, timeAgo, nFmt } from '../utils/format'

/** Global search across zones, alerts and pumps. */
function useSearchIndex(zones, alerts, pumps) {
  return useMemo(() => {
    const idx = []
    zones.forEach((z) =>
      idx.push({
        kind: 'Zone',
        id: z.id,
        title: z.name,
        sub: `${z.status} · ${nFmt(z.flow)} L/min · ${z.pressure} bar`,
        to: `/monitoring?zone=${z.id}`,
      }),
    )
    alerts
      .filter((a) => a.status !== 'RESOLVED')
      .forEach((a) =>
        idx.push({
          kind: 'Alert',
          id: a.id,
          title: a.title,
          sub: `${a.zoneName} · ${a.severity} · ${a.confidence}% confidence`,
          to: '/alerts',
        }),
      )
    pumps.forEach((p) =>
      idx.push({
        kind: 'Pump',
        id: p.id,
        title: p.name,
        sub: `${p.status} · ${Math.round(p.efficiencyPct)}% efficiency`,
        to: '/control',
      }),
    )
    return idx
  }, [zones, alerts, pumps])
}

export default function Header({ onMenu, theme, onToggleTheme }) {
  const navigate = useNavigate()
  const { zones, alerts, pumps, summary, verdict, paused, setPaused, runEmergency, reset, emergency } =
    useSimulation()

  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const searchRef = useRef(null)
  const notifRef = useRef(null)

  const index = useSearchIndex(zones, alerts, pumps)
  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return index.filter((i) => `${i.kind} ${i.title} ${i.sub}`.toLowerCase().includes(q)).slice(0, 7)
  }, [query, index])

  const activeAlerts = alerts.filter((a) => a.status === 'ACTIVE')

  useEffect(() => {
    const onDown = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) setSearchOpen(false)
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setSearchOpen(false)
        setNotifOpen(false)
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchRef.current?.querySelector('input')?.focus()
        setSearchOpen(true)
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  const go = (to) => {
    navigate(to)
    setSearchOpen(false)
    setNotifOpen(false)
    setQuery('')
  }

  return (
    <header
      className="sticky top-0 z-30 border-b-3 border-ink"
      style={{ background: 'rgb(var(--surface))' }}
    >
      <div className="flex items-center gap-2 px-3 py-3 sm:gap-2.5 sm:px-5">
        <button onClick={onMenu} className="btn-ghost !px-2.5 !py-2 lg:hidden" aria-label="Open navigation">
          <Menu size={18} strokeWidth={3} />
        </button>

        {/* ---- Search ---- */}
        <div ref={searchRef} className="relative w-full min-w-[140px] max-w-[300px] shrink">
          <Search
            size={16}
            strokeWidth={3}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
          />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setSearchOpen(true)
            }}
            onFocus={() => setSearchOpen(true)}
            placeholder="SEARCH ZONES, ALERTS…"
            className="nb-input w-full py-2 pl-10 pr-3 text-[12px] uppercase tracking-wide outline-none 2xl:pr-16"
            aria-label="Search"
          />
          <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 whitespace-nowrap rounded-md border-2 border-ink bg-chiffon px-1.5 py-0.5 text-[10px] font-black text-ink 2xl:block">
            CTRL K
          </kbd>

          {searchOpen && query.trim() && (
            <div className="glass absolute left-0 right-0 top-full z-50 mt-2 max-h-80 animate-fade-up overflow-y-auto p-1.5">
              {results.length === 0 ? (
                <p className="muted px-3 py-6 text-center text-[12.5px] font-bold">
                  No matches for “{query}”.
                </p>
              ) : (
                results.map((r) => (
                  <button
                    key={`${r.kind}-${r.id}`}
                    onClick={() => go(r.to)}
                    className="flex w-full items-center gap-2.5 rounded-[8px] border-2 border-transparent px-2.5 py-2 text-left transition-colors hover:border-ink hover:bg-[rgb(var(--surface-2))]"
                  >
                    <span className="chip !px-2 !text-[9px]">{r.kind}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-extrabold">{r.title}</span>
                      <span className="muted block truncate text-[11px] font-semibold">{r.sub}</span>
                    </span>
                    <ChevronRight size={14} strokeWidth={3} className="shrink-0" />
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div className="ml-auto" />

        {/* ---- AI agent status ---- */}
        <div
          className="hidden shrink-0 items-center gap-2 rounded-[10px] border-3 border-ink px-2.5 py-1.5 shadow-nb-sm 2xl:flex"
          style={{ background: 'rgb(var(--surface-2))' }}
        >
          <BrainCircuit size={16} strokeWidth={2.8} className="text-milano dark:text-[#F0655A]" />
          <div className="leading-tight">
            <p className="text-[9.5px] font-black uppercase tracking-[0.14em]">AI Agent</p>
            <RotatingText
              texts={
                summary?.critical
                  ? ['CRITICAL ANOMALY FOUND', 'DRAFTING ACTION…', 'WATCHING 12 ZONES']
                  : ['ANALYSING TELEMETRY…', 'ALL RULES EVALUATED', 'WATCHING 12 ZONES']
              }
              rotationInterval={2800}
              splitBy="words"
              staggerDuration={0.015}
              mainClassName="text-[10px] font-extrabold uppercase tracking-wide"
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            />
          </div>
        </div>

        {/* ---- System status ---- */}
        <div className="hidden shrink-0 items-center gap-2 md:flex">
          <StatusChip status={verdict?.tone ?? 'NORMAL'} />
          <LivePill paused={paused} />
        </div>

        {/* ---- Demo controls ---- */}
        <div className="hidden shrink-0 items-center gap-2 sm:flex">
          {emergency ? (
            <button onClick={reset} className="btn-ghost !py-2" title="Reset simulation">
              <RotateCcw size={14} strokeWidth={3} />
              <span className="hidden lg:inline">Reset</span>
            </button>
          ) : (
            <Magnet padding={40} magnetStrength={6}>
              <StarBorder
                as="button"
                onClick={() => runEmergency('B')}
                color="#FFFBD4"
                speed="4s"
                className="!rounded-[12px]"
                innerClassName="bg-milano text-chiffon text-[11.5px] font-black uppercase tracking-wide border-3 border-ink py-2 px-3 rounded-[10px] flex items-center gap-1.5 whitespace-nowrap shadow-nb-sm"
                title="Simulate a major pipeline leak in Zone B"
              >
                <Siren size={14} strokeWidth={3} />
                <span className="hidden lg:inline">Run Emergency Sim</span>
                <span className="lg:hidden">Emergency</span>
              </StarBorder>
            </Magnet>
          )}
        </div>

        <button
          onClick={() => setPaused((p) => !p)}
          className="btn-ghost !px-2.5 !py-2"
          title={paused ? 'Resume live simulation' : 'Pause live simulation'}
          aria-label={paused ? 'Resume simulation' : 'Pause simulation'}
        >
          {paused ? <Play size={16} strokeWidth={3} /> : <Pause size={16} strokeWidth={3} />}
        </button>

        {/* ---- Notifications ---- */}
        <div ref={notifRef} className="relative shrink-0">
          <button
            onClick={() => setNotifOpen((o) => !o)}
            className="btn-ghost relative !px-2.5 !py-2"
            aria-label={`Notifications (${activeAlerts.length} active)`}
          >
            <Bell size={16} strokeWidth={3} />
            {activeAlerts.length > 0 && (
              <span className="absolute -right-2 -top-2 grid h-5 min-w-[20px] place-items-center rounded-full border-2 border-ink bg-milano px-1 text-[10px] font-black text-chiffon">
                {activeAlerts.length}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="glass absolute right-0 top-full z-50 mt-2 w-[min(92vw,360px)] animate-fade-up overflow-hidden !p-0">
              <div className="flex items-center justify-between border-b-3 border-ink px-4 py-2.5">
                <p className="display-title text-[13px]">Notifications</p>
                <button onClick={() => setNotifOpen(false)} aria-label="Close">
                  <X size={15} strokeWidth={3} />
                </button>
              </div>
              <div className="max-h-[340px] overflow-y-auto">
                {activeAlerts.length === 0 ? (
                  <p className="muted px-4 py-10 text-center text-[12.5px] font-bold">
                    No active alerts. The network is quiet.
                  </p>
                ) : (
                  activeAlerts.slice(0, 8).map((a) => {
                    const st = statusStyle(a.severity === 'CRITICAL' ? 'CRITICAL' : 'WARNING')
                    return (
                      <button
                        key={a.id}
                        onClick={() => go('/alerts')}
                        className="flex w-full gap-3 border-b-2 border-ink/20 px-4 py-3 text-left transition-colors last:border-0 hover:bg-[rgb(var(--surface-2))]"
                      >
                        <span
                          className="mt-1 h-3 w-3 shrink-0 rounded-full border-2 border-ink"
                          style={{ background: st.hex }}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12.5px] font-extrabold">{a.title}</span>
                          <span className="muted block truncate text-[11px] font-semibold">
                            {a.zoneName} · {a.confidence}% · {timeAgo(a.ts)}
                          </span>
                        </span>
                      </button>
                    )
                  })
                )}
              </div>
              <button
                onClick={() => go('/alerts')}
                className="w-full border-t-3 border-ink bg-milano px-4 py-2.5 text-[11.5px] font-black uppercase tracking-wide text-chiffon"
              >
                View all alerts
              </button>
            </div>
          )}
        </div>

        <button
          onClick={onToggleTheme}
          className="btn-ghost !px-2.5 !py-2"
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
        >
          {theme === 'dark' ? <Sun size={16} strokeWidth={3} /> : <Moon size={16} strokeWidth={3} />}
        </button>

        {/* ---- Profile ---- */}
        <div
          className="flex shrink-0 items-center gap-2 rounded-[10px] border-3 border-ink py-1 pl-1 pr-1 shadow-nb-sm sm:pr-3"
          style={{ background: 'rgb(var(--surface-2))' }}
        >
          <span className="grid h-8 w-8 place-items-center rounded-[7px] border-2 border-ink bg-milano text-chiffon">
            <User size={15} strokeWidth={2.8} />
          </span>
          <span className="hidden leading-tight sm:block">
            <span className="block text-[12px] font-black uppercase">Operator</span>
            <span className="muted block text-[9.5px] font-bold uppercase tracking-wide">Shift A</span>
          </span>
        </div>
      </div>

      {/* Emergency banner */}
      {emergency && (
        <div className="flex animate-slide-in items-center gap-2 border-t-3 border-ink bg-milano px-5 py-2 text-[12px] font-black uppercase tracking-wide text-chiffon">
          <Siren size={15} strokeWidth={3} className="animate-pulse" />
          <ShinyText
            text={`Emergency simulation active — major pipeline rupture in Zone ${emergency.zoneId}`}
            speed={2.4}
            color="#FFFBD4"
            shineColor="#FFFFFF"
          />
          <button onClick={reset} className="ml-auto underline underline-offset-2 hover:no-underline">
            Reset
          </button>
        </div>
      )}
    </header>
  )
}
