import { Link } from 'react-router-dom'
import { Droplets, ArrowLeft } from 'lucide-react'
import { GradientText } from '../components/reactbits'

export default function NotFound() {
  return (
    <div className="grid min-h-[60vh] place-items-center px-6 text-center">
      <div>
        <span className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-[16px] border-3 border-ink bg-milano shadow-nb text-white">
          <Droplets size={28} />
        </span>
        <GradientText
          colors={['#67e8f9', '#0ea5e9', '#22d3ee']}
          animationSpeed={6}
          className="text-4xl font-extrabold tracking-tight"
        >
          404
        </GradientText>
        <p className="muted mt-3 max-w-sm text-sm">
          That page is not part of the AquaGuard network. Every monitored zone lives on the dashboard.
        </p>
        <Link to="/" className="btn-primary mx-auto mt-5 !py-2">
          <ArrowLeft size={15} /> Back to dashboard
        </Link>
      </div>
    </div>
  )
}
