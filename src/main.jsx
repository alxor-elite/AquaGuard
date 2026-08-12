import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import { SimulationProvider } from './store/SimulationContext'
import './index.css'

// HashRouter keeps deep links working when the built app is opened from the
// file system or served without a rewrite rule (common for a college demo).
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <SimulationProvider>
        <App />
      </SimulationProvider>
    </HashRouter>
  </React.StrictMode>,
)
