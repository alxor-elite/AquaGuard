import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  Activity,
  Map,
  BrainCircuit,
  BellRing,
  BarChart3,
  TrendingUp,
  SlidersHorizontal,
  Droplets,
  X,
  ShieldCheck,
  CircleDot,
} from 'lucide-react'
import { useSimulation } from '../store/SimulationContext'
import { statusStyle } from '../utils/format'

export const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/monitoring', label: 'Live Monitoring', icon: Activity },
  { to: '/map', label: 'Network Map', icon: Map },
  { to: '/ai-agent', label: 'AI Agent', icon: BrainCircuit },
  { to: '/alerts', label: 'Alerts', icon: BellRing, badge: 'alerts' },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/predictions', label: 'Predictions', icon: TrendingUp },
  { to: '/control', label: 'Control Center', icon: SlidersHorizontal },
]

function Logo() {
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] border-3 border-ink bg-milano shadow-nb">
        <Droplets size={21} className="text-chiffon" strokeWidth={2.8} />
      </span>
      <div className="min-w-0">
        <p className="display-title text-[19px] leading-none">
          Aqua<span className="text-milano dark:text-[#F0655A]">Guard</span>
        </p>
        <p className="muted mt-1 text-[9.5px] font-extrabold uppercase tracking-[0.22em]">
          Water Intelligence
        </p>
      </div>
    </div>
  )
}

export default function Sidebar({ open, onClose }) {
  const { summary, verdict, alerts, paused } = useSimulation()
  const activeAlerts = alerts.filter((a) => a.status === 'ACTIVE').length
  const vStyle = statusStyle(verdict?.tone ?? 'NORMAL')

  return (
    <>
      {/* Mobile scrim */}
      <div
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-ink/60 transition-opacity duration-200 lg:hidden ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col border-r-3 border-ink transition-transform duration-200 ease-out lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
        style={{ background: 'rgb(var(--surface))' }}
      >
        <div className="flex items-center justify-between gap-2 border-b-3 border-ink px-4 py-4">
          <Logo />
          <button
            onClick={onClose}
            className="btn-ghost -mr-1 !px-2 !py-2 lg:hidden"
            aria-label="Close navigation"
          >
            <X size={16} strokeWidth={3} />
          </button>
        </div>

        <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const badgeCount = item.badge === 'alerts' ? activeAlerts : 0
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onClose}
                className={({ isActive }) =>
                  `group flex items-center gap-2.5 rounded-[10px] border-3 px-3 py-2 text-[13px] font-extrabold uppercase tracking-wide transition-all duration-100 ${
                    isActive
                      ? 'border-ink bg-milano text-chiffon shadow-nb-sm'
                      : 'border-transparent muted hover:border-ink hover:bg-[rgb(var(--surface-2))] hover:text-[rgb(var(--ink))]'
                  }`
                }
              >
                <Icon size={17} strokeWidth={2.6} className="shrink-0" />
                <span className="flex-1 truncate">{item.label}</span>
                {badgeCount > 0 && (
                  <span className="grid h-5 min-w-[21px] place-items-center rounded-full border-2 border-ink bg-chiffon px-1 text-[10px] font-black text-ink">
                    {badgeCount}
                  </span>
                )}
              </NavLink>
            )
          })}
        </nav>

        {/* Footer: system + simulation status */}
        <div className="shrink-0 space-y-2 border-t-3 border-ink px-3 py-3">
          <div
            className="rounded-[10px] border-3 border-ink p-2.5 shadow-nb-sm"
            style={{ background: 'rgb(var(--surface-2))' }}
          >
            <p className="muted mb-1.5 text-[9.5px] font-black uppercase tracking-[0.16em]">
              System Status
            </p>
            <div className="flex items-center gap-2">
              <span
                className="h-3 w-3 shrink-0 rounded-full border-2 border-ink"
                style={{ background: vStyle.hex }}
              />
              <span className="text-[12px] font-extrabold leading-tight">
                {verdict?.text ?? 'Initialising…'}
              </span>
            </div>
            {summary && (
              <div className="muted mt-2 flex items-center gap-1.5 text-[11px] font-bold">
                <ShieldCheck size={12} strokeWidth={2.8} />
                Health {summary.health}/100
              </div>
            )}
          </div>

          <div className="nb-stripes flex items-center justify-between rounded-[10px] border-3 border-ink px-2.5 py-2 shadow-nb-sm">
            <div>
              <p className="text-[9.5px] font-black uppercase tracking-[0.14em]">Simulation Mode</p>
              <p className="muted text-[10px] font-bold">No real infrastructure</p>
            </div>
            <span className="chip bg-milano !px-2 text-chiffon">
              <CircleDot size={10} strokeWidth={3} className={paused ? '' : 'animate-pulse'} />
              {paused ? 'OFF' : 'ON'}
            </span>
          </div>

          <p className="muted text-center text-[9.5px] font-extrabold uppercase tracking-widest">
            v1.0 · Prototype
          </p>
        </div>
      </aside>
    </>
  )
}
