import { useMemo, useState } from 'react'
import { BellRing, Siren, AlertTriangle, CheckCircle2, Inbox, BellOff, Filter } from 'lucide-react'
import AlertCard from '../components/AlertCard'
import StatCard from '../components/StatCard'
import { Panel, SectionTitle, EmptyState, LivePill } from '../components/ui/Primitives'
import { BlurText } from '../components/reactbits'
import { useSimulation } from '../store/SimulationContext'
import { nFmt } from '../utils/format'

const TABS = [
  { value: 'ACTIVE', label: 'Active', icon: Siren },
  { value: 'ACKNOWLEDGED', label: 'Acknowledged', icon: AlertTriangle },
  { value: 'RESOLVED', label: 'Resolved', icon: CheckCircle2 },
  { value: 'ALL', label: 'All', icon: Inbox },
]

export default function Alerts() {
  const { alerts, dispatchAction, paused, zones } = useSimulation()
  const [tab, setTab] = useState('ACTIVE')
  const [severity, setSeverity] = useState('ALL')
  const [zoneFilter, setZoneFilter] = useState('ALL')

  const counts = useMemo(
    () => ({
      ACTIVE: alerts.filter((a) => a.status === 'ACTIVE').length,
      ACKNOWLEDGED: alerts.filter((a) => a.status === 'ACKNOWLEDGED').length,
      RESOLVED: alerts.filter((a) => a.status === 'RESOLVED').length,
      ALL: alerts.length,
      critical: alerts.filter((a) => a.status === 'ACTIVE' && a.severity === 'CRITICAL').length,
      warning: alerts.filter((a) => a.status === 'ACTIVE' && a.severity === 'WARNING').length,
      loss: alerts
        .filter((a) => a.status === 'ACTIVE')
        .reduce((s, a) => s + (a.estimatedLossLpm || 0), 0),
    }),
    [alerts],
  )

  const visible = useMemo(() => {
    let list = tab === 'ALL' ? alerts : alerts.filter((a) => a.status === tab)
    if (severity !== 'ALL') list = list.filter((a) => a.severity === severity)
    if (zoneFilter !== 'ALL') list = list.filter((a) => a.zoneId === zoneFilter)
    return list
  }, [alerts, tab, severity, zoneFilter])

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <BlurText
            text="Alerts"
            delay={40}
            animateBy="words"
            direction="top"
            className="display-title text-[26px] sm:text-[32px]"
          />
          <p className="muted mt-1 text-[13px]">
            Every detection the agent has raised, with its evidence and recommended action.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <LivePill paused={paused} />
          <button
            onClick={() => dispatchAction({ type: 'RESOLVE_ALL' })}
            disabled={counts.ACTIVE === 0}
            className="btn-ghost !py-2 !text-[12px]"
          >
            <BellOff size={13} /> Resolve all
          </button>
        </div>
      </div>

      {/* Summary tiles */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Active Alerts" value={counts.ACTIVE} icon={BellRing} tone="#A90E02" footnote="awaiting action" />
        <StatCard label="Critical" value={counts.critical} icon={Siren} tone="#A90E02" footnote="immediate response" />
        <StatCard label="Warnings" value={counts.warning} icon={AlertTriangle} tone="#E8A200" footnote="review this shift" />
        <StatCard
          label="Resolved"
          value={counts.RESOLVED}
          icon={CheckCircle2}
          tone="#0B8A3D"
          footnote={counts.loss > 0 ? `${nFmt(counts.loss)} L/min still leaking` : 'no open loss'}
        />
      </div>

      {/* Filters */}
      <Panel padding="p-3" spotlight={false}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1.5">
            {TABS.map((t) => {
              const Icon = t.icon
              const active = tab === t.value
              return (
                <button
                  key={t.value}
                  onClick={() => setTab(t.value)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-bold transition-all duration-200 ${
                    active
                      ? 'bg-milano text-white shadow-[0_8px_20px_-10px_rgba(6,182,212,.9)]'
                      : 'muted hover:bg-[rgb(var(--surface-2))]'
                  }`}
                >
                  <Icon size={13} />
                  {t.label}
                  <span className={`num rounded-full px-1.5 text-[10px] ${active ? 'bg-chiffon text-ink' : ''}`}>
                    {counts[t.value]}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Filter size={13} className="muted" />
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              className="rounded-[10px] border-3 border-ink px-2.5 py-2 text-[12px] font-semibold outline-none focus:border-ink"
              style={{ background: 'rgb(var(--surface-2))' }}
              aria-label="Filter by severity"
            >
              <option value="ALL">All severities</option>
              <option value="CRITICAL">Critical only</option>
              <option value="WARNING">Warning only</option>
            </select>
            <select
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              className="rounded-[10px] border-3 border-ink px-2.5 py-2 text-[12px] font-semibold outline-none focus:border-ink"
              style={{ background: 'rgb(var(--surface-2))' }}
              aria-label="Filter by zone"
            >
              <option value="ALL">All zones</option>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.shortName}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Panel>

      {/* List */}
      {visible.length === 0 ? (
        <EmptyState
          icon={tab === 'ACTIVE' ? CheckCircle2 : Inbox}
          title={tab === 'ACTIVE' ? 'No active alerts' : 'Nothing here'}
          message={
            tab === 'ACTIVE'
              ? 'The network is inside every configured envelope. Run the emergency simulation from the header to see the agent detect a leak in real time.'
              : 'No alerts match the current filters.'
          }
        />
      ) : (
        <div className="space-y-3">
          <SectionTitle
            icon={BellRing}
            title={`${visible.length} alert${visible.length === 1 ? '' : 's'}`}
            subtitle="Newest first"
            className="!mb-2"
          />
          {visible.map((a, i) => (
            <AlertCard
              key={a.id}
              alert={a}
              index={i}
              onResolve={(al) => dispatchAction({ type: 'RESOLVE_ALERT', alertId: al.id })}
              onAcknowledge={(al) => dispatchAction({ type: 'ACK_ALERT', alertId: al.id })}
              onAction={dispatchAction}
            />
          ))}
        </div>
      )}
    </div>
  )
}
