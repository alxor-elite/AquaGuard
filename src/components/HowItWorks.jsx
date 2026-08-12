import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Radio,
  BrainCircuit,
  BellRing,
  Wrench,
  X,
  Siren,
  ChevronRight,
  Info,
} from 'lucide-react'
import { useSimulation } from '../store/SimulationContext'

/**
 * "How this works" intro — the first thing a visitor (or a demo audience)
 * reads. Explains the four-step loop the whole app is built around, then
 * hands over to the emergency scenario so they can watch it happen live.
 *
 * Dismissed state is remembered in localStorage; the header of the Dashboard
 * keeps a small "How it works" button to bring it back.
 */

const STEPS = [
  {
    n: '01',
    icon: Radio,
    title: 'Sensors report',
    body: 'Every zone streams 8 channels — flow, pressure, tank level, consumption, pump, valve, water quality, temperature — refreshed every 3 seconds. Here they are simulated; real IoT meters drop into the same interface.',
    color: '#FFFBD4',
    ink: '#000000',
  },
  {
    n: '02',
    icon: BrainCircuit,
    title: 'The agent reasons',
    body: 'A rule engine compares each reading against that zone’s time-of-day baseline. Every rule combines at least two signals, so one noisy sensor can never raise a false alarm on its own.',
    color: '#A90E02',
    ink: '#FFFBD4',
  },
  {
    n: '03',
    icon: BellRing,
    title: 'It explains itself',
    body: 'Each detection carries what it saw, why that means what it means, an estimated water loss, a confidence score — and a recommended action. No black boxes.',
    color: '#E8A200',
    ink: '#000000',
  },
  {
    n: '04',
    icon: Wrench,
    title: 'You act',
    body: 'Close a valve or restart a pump from the Control Center. The network responds, the readings recover, and the agent clears its own alert once the condition is gone.',
    color: '#0B8A3D',
    ink: '#FFFBD4',
  },
]

const STORAGE_KEY = 'aquaguard-intro-dismissed'

export function useIntro() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    setOpen(localStorage.getItem(STORAGE_KEY) !== '1')
  }, [])

  const dismiss = () => {
    localStorage.setItem(STORAGE_KEY, '1')
    setOpen(false)
  }
  const show = () => setOpen(true)

  return { open, dismiss, show }
}

export default function HowItWorks({ onDismiss }) {
  const navigate = useNavigate()
  const { runEmergency, summary } = useSimulation()

  return (
    <section className="glass animate-stamp overflow-hidden !p-0">
      {/* Banner */}
      <div className="relative flex flex-wrap items-center gap-3 border-b-3 border-ink bg-milano px-4 py-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] border-3 border-ink bg-chiffon">
          <Info size={20} strokeWidth={3} className="text-ink" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="display-title text-[19px] leading-none text-chiffon">
            How AquaGuard AI works
          </h2>
          <p className="mt-1 text-[12px] font-bold text-chiffon/85">
            An AI agent watching {summary?.totalZones ?? 12} water zones · read this in 30 seconds
          </p>
        </div>
        <button
          onClick={onDismiss}
          className="btn-ghost !px-2 !py-2"
          aria-label="Dismiss introduction"
          title="Dismiss"
        >
          <X size={16} strokeWidth={3} />
        </button>
      </div>

      {/* Steps */}
      <div className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-4">
        {STEPS.map((s) => {
          const Icon = s.icon
          return (
            <div
              key={s.n}
              className="card-hover flex flex-col rounded-[12px] border-3 border-ink p-3.5 shadow-nb-sm"
              style={{ background: s.color, color: s.ink }}
            >
              <div className="flex items-center gap-2">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] border-3 border-ink bg-chiffon text-ink">
                  <Icon size={17} strokeWidth={2.8} />
                </span>
                <span className="num text-[24px] font-black leading-none opacity-45">{s.n}</span>
              </div>
              <h3 className="display-title mt-2.5 text-[15px] leading-tight">{s.title}</h3>
              <p className="mt-1.5 text-[12px] font-semibold leading-relaxed opacity-90">{s.body}</p>
            </div>
          )
        })}
      </div>

      {/* Call to action */}
      <div
        className="flex flex-wrap items-center gap-2.5 border-t-3 border-ink px-4 py-3"
        style={{ background: 'rgb(var(--surface-2))' }}
      >
        <p className="mr-auto text-[12px] font-bold">
          <strong className="font-black uppercase">Try it:</strong> break the network on purpose and
          watch the agent catch it.
        </p>
        <button
          onClick={() => {
            runEmergency('B')
            navigate('/ai-agent')
          }}
          className="btn-danger !py-2 !text-[12px]"
        >
          <Siren size={14} strokeWidth={3} />
          Run Emergency Simulation
        </button>
        <button onClick={() => navigate('/monitoring')} className="btn-ghost !py-2 !text-[12px]">
          See live sensors
          <ChevronRight size={14} strokeWidth={3} />
        </button>
      </div>
    </section>
  )
}
