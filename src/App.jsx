import { useEffect, useState } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import { Droplets } from 'lucide-react'

import Sidebar from './components/Sidebar'
import Header from './components/Header'
import ChatAssistant from './components/ChatAssistant'
import Toasts from './components/Toasts'
import { Waves, ClickSpark } from './components/reactbits'
import { useSimulation } from './store/SimulationContext'

import Dashboard from './pages/Dashboard'
import Monitoring from './pages/Monitoring'
import NetworkMapPage from './pages/NetworkMapPage'
import AIAgentPage from './pages/AIAgentPage'
import Alerts from './pages/Alerts'
import Analytics from './pages/Analytics'
import Predictions from './pages/Predictions'
import ControlCenter from './pages/ControlCenter'
import NotFound from './pages/NotFound'

/** Persisted light/dark preference. */
function useTheme() {
  const [theme, setTheme] = useState(() => localStorage.getItem('aquaguard-theme') ?? 'dark')

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    localStorage.setItem('aquaguard-theme', theme)
  }, [theme])

  return [theme, () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))]
}

/** Full-screen boot state while the 7-day history back-fill is generated. */
function BootScreen() {
  return (
    <div className="grid min-h-screen place-items-center px-6">
      <div className="glass animate-stamp px-8 py-10 text-center !shadow-nb-xl">
        <span className="mx-auto mb-5 grid h-20 w-20 place-items-center rounded-[16px] border-3 border-ink bg-milano shadow-nb">
          <Droplets size={36} className="text-chiffon" strokeWidth={2.6} />
        </span>
        <h1 className="display-title text-4xl">
          Aqua<span className="text-milano dark:text-[#F0655A]">Guard</span> AI
        </h1>
        <p className="muted mx-auto mt-3 max-w-xs text-[13px] font-bold">
          Initialising sensor network · back-filling 7 days of telemetry…
        </p>
        <div
          className="mx-auto mt-5 h-3 w-56 overflow-hidden rounded-full border-3 border-ink"
          style={{ background: 'rgb(var(--surface-2))' }}
        >
          <div className="h-full w-1/3 animate-shimmer bg-milano" />
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const [theme, toggleTheme] = useTheme()
  const [navOpen, setNavOpen] = useState(false)
  const { booting } = useSimulation()
  const location = useLocation()

  // Close the mobile drawer and scroll to top on navigation.
  useEffect(() => {
    setNavOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [location.pathname])

  if (booting) return <BootScreen />

  return (
    <ClickSpark
      sparkColor={theme === 'dark' ? '#FFFBD4' : '#A90E02'}
      sparkSize={11}
      sparkRadius={18}
      sparkCount={7}
      duration={430}
    >
      <div className="relative min-h-screen">
        {/* Ambient water backdrop (react-bits Waves) — ink line-art, no glow */}
        <div className="pointer-events-none fixed inset-0 z-0 opacity-[0.18] dark:opacity-[0.16]">
          <Waves
            lineColor={theme === 'dark' ? 'rgba(255,251,212,0.7)' : 'rgba(0,0,0,0.7)'}
            backgroundColor="transparent"
            waveSpeedX={0.008}
            waveSpeedY={0.004}
            waveAmpX={26}
            waveAmpY={12}
            xGap={16}
            yGap={44}
          />
        </div>

        <Sidebar open={navOpen} onClose={() => setNavOpen(false)} />

        <div className="relative z-10 lg:pl-[264px]">
          <Header onMenu={() => setNavOpen(true)} theme={theme} onToggleTheme={toggleTheme} />

          <main key={location.pathname} className="animate-fade-up px-3 py-4 sm:px-5 sm:py-6">
            <Routes location={location}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/monitoring" element={<Monitoring />} />
              <Route path="/map" element={<NetworkMapPage />} />
              <Route path="/ai-agent" element={<AIAgentPage />} />
              <Route path="/alerts" element={<Alerts />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/predictions" element={<Predictions />} />
              <Route path="/control" element={<ControlCenter />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </main>

          <footer className="muted px-5 pb-24 pt-6 text-center text-[10.5px] font-bold uppercase tracking-wide lg:pb-8">
            AquaGuard AI · College prototype · Simulated telemetry only — not connected to real
            infrastructure. UI components from{' '}
            <a
              href="https://github.com/DavidHDev/react-bits"
              target="_blank"
              rel="noreferrer"
              className="font-black text-milano underline dark:text-[#F0655A]"
            >
              react-bits
            </a>
            .
          </footer>
        </div>

        <ChatAssistant />
        <Toasts />
      </div>
    </ClickSpark>
  )
}
