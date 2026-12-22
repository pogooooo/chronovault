'use client';
import { motion } from 'framer-motion';

interface ProgressStep { label: string; sublabel?: string; status: 'pending' | 'active' | 'done'; }
interface ProgressBarProps { steps: ProgressStep[]; }

export function ProgressBar({ steps }: ProgressBarProps) {
  const done = steps.filter(s => s.status === 'done').length;
  const pct  = (done / steps.length) * 100;

  return (
    <div className="space-y-5">
      {/* Bar */}
      <div className="relative h-px bg-white/8 overflow-hidden">
        <motion.div
          className="absolute inset-y-0 left-0 bg-neon-cyan"
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
        />
      </div>

      {/* Steps */}
      <div className="space-y-3">
        {steps.map((step, i) => (
          <div key={i} className="flex items-center gap-3">
            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs shrink-0 transition-all ${
              step.status === 'done'   ? 'bg-neon-cyan/15 border border-neon-cyan/50 text-neon-cyan' :
              step.status === 'active' ? 'bg-white/8 border border-white/30 text-white' :
                                         'bg-white/[0.03] border border-white/8 text-slate-700'
            }`}>
              {step.status === 'done' ? '✓' :
               step.status === 'active' ? <span className="w-2 h-2 rounded-full bg-white animate-pulse" /> :
               <span className="w-1.5 h-1.5 rounded-full bg-white/10" />}
            </div>
            <div>
              <p className={`font-sans text-sm font-medium ${
                step.status === 'done' ? 'text-white/60' : step.status === 'active' ? 'text-white' : 'text-slate-700'
              }`}>{step.label}</p>
              {step.sublabel && step.status === 'active' && (
                <p className="text-slate-600 font-sans text-xs mt-0.5">{step.sublabel}</p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
