import { motion } from 'framer-motion';
import { Check, Loader2, X, Circle } from 'lucide-react';
import type { PipelineStep } from '../../types';
import { cn } from '../../lib/utils';

function StepIcon({ status }: { status: PipelineStep['status'] }) {
  if (status === 'done') {
    return (
      <span className="grid h-7 w-7 place-items-center rounded-full bg-accent-400/20 text-accent-600 ring-2 ring-accent-300/60">
        <Check size={14} strokeWidth={2.5} />
      </span>
    );
  }
  if (status === 'running') {
    return (
      <span className="relative grid h-7 w-7 place-items-center rounded-full bg-primary-500/15 text-primary-600 ring-2 ring-primary-400/50">
        <span className="absolute inset-0 animate-ping rounded-full bg-primary-400/30" />
        <Loader2 size={14} className="relative animate-spin" />
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className="grid h-7 w-7 place-items-center rounded-full bg-rose-500/15 text-rose-500 ring-2 ring-rose-300/60">
        <X size={14} strokeWidth={2.5} />
      </span>
    );
  }
  return (
    <span className="grid h-7 w-7 place-items-center rounded-full bg-slate-100 text-slate-400 ring-2 ring-slate-200">
      <Circle size={10} />
    </span>
  );
}

function TimelineStep({
  step,
  prevDone,
  idx,
  total,
}: {
  step: PipelineStep;
  prevDone: boolean;
  idx: number;
  total: number;
}) {
  const isLast = idx === total - 1;

  return (
    <li className="flex min-w-0 flex-1 flex-col items-center">
      <div className="flex w-full items-center">
        {idx > 0 && (
          <div
            className={cn(
              'h-0.5 flex-1 rounded-full transition-colors duration-500',
              prevDone ? 'bg-accent-400' : 'bg-slate-200',
            )}
          />
        )}
        <div className="relative shrink-0 px-1">
          <StepIcon status={step.status} />
        </div>
        {!isLast && (
          <div
            className={cn(
              'h-0.5 flex-1 rounded-full transition-colors duration-500',
              step.status === 'done' ? 'bg-accent-400' : 'bg-slate-200',
            )}
          />
        )}
      </div>
      <p
        className={cn(
          'mt-2 hidden max-w-[5.5rem] text-center text-[10px] font-medium leading-tight sm:block lg:max-w-[6.5rem] lg:text-[11px]',
          step.status === 'running' && 'text-primary-600',
          step.status === 'done' && 'text-accent-700',
          step.status === 'error' && 'text-rose-600',
          step.status === 'pending' && 'text-slate-400',
        )}
      >
        {step.label}
      </p>
    </li>
  );
}

function ActiveStepCard({ step }: { step: PipelineStep }) {
  return (
    <motion.div
      key={step.key}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        'rounded-xl border p-4',
        step.status === 'running' && 'border-primary-200 bg-gradient-to-br from-primary-50/80 to-white',
        step.status === 'error' && 'border-rose-200 bg-rose-50/50',
        step.status === 'done' && 'border-accent-200 bg-accent-50/40',
      )}
    >
      <div className="flex items-start gap-3">
        <StepIcon status={step.status} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-800">{step.label}</p>
            {typeof step.progress === 'number' && step.status === 'running' && (
              <span className="text-xs tabular-nums font-medium text-primary-600">
                {Math.round(step.progress)}%
              </span>
            )}
          </div>
          {step.detail && (
            <p className="mt-1 text-xs leading-relaxed text-slate-500">{step.detail}</p>
          )}
          {step.subProgress && step.status === 'running' && (
            <p className="mt-1.5 text-xs font-medium text-primary-600">
              {step.subProgress.label}{' '}
              <span className="tabular-nums">
                {step.subProgress.current}/{step.subProgress.total}
              </span>
            </p>
          )}
          {typeof step.progress === 'number' && step.status === 'running' && (
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200/80">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-primary-400 to-primary-600"
                animate={{ width: `${step.progress}%` }}
                transition={{ ease: 'easeOut', duration: 0.4 }}
              />
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

export function ProgressSteps({
  steps,
  variant = 'auto',
}: {
  steps: PipelineStep[];
  variant?: 'auto' | 'timeline' | 'list';
}) {
  const doneSteps = steps.filter((s) => s.status === 'done');
  const activeStep =
    steps.find((s) => s.status === 'running') ??
    steps.find((s) => s.status === 'error') ??
    doneSteps[doneSteps.length - 1];

  const doneCount = steps.filter((s) => s.status === 'done').length;

  return (
    <div className="space-y-4">
      {/* Timeline — desktop */}
      {(variant === 'auto' || variant === 'timeline') && (
        <ol className="hidden items-start sm:flex">
          {steps.map((step, idx) => (
            <TimelineStep
              key={step.key}
              step={step}
              prevDone={idx > 0 && steps[idx - 1]!.status === 'done'}
              idx={idx}
              total={steps.length}
            />
          ))}
        </ol>
      )}

      {/* Mobile step counter */}
      {(variant === 'auto' || variant === 'timeline') && (
        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 sm:hidden">
          <p className="text-xs text-slate-500">
            Bước {Math.min(doneCount + (activeStep?.status === 'running' ? 1 : 0), steps.length)}/
            {steps.length}
          </p>
          {activeStep && (
            <p className="truncate text-xs font-medium text-primary-600">{activeStep.label}</p>
          )}
        </div>
      )}

      {/* Active step detail */}
      {activeStep && (variant === 'auto' || variant === 'timeline') && (
        <ActiveStepCard step={activeStep} />
      )}

      {/* Full list — mobile or explicit list variant */}
      {(variant === 'auto' || variant === 'list') && (
        <ol className={cn('space-y-2', variant === 'auto' && 'sm:hidden')}>
          {steps.map((step, idx) => (
            <motion.li
              key={step.key}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: idx * 0.04 }}
              className={cn(
                'flex items-start gap-3 rounded-xl border p-3 transition-colors',
                step.status === 'running' && 'border-primary-200 bg-primary-50/60',
                step.status === 'done' && 'border-accent-200/80 bg-accent-50/30',
                step.status === 'error' && 'border-rose-200 bg-rose-50/50',
                step.status === 'pending' && 'border-slate-100 bg-slate-50/50',
              )}
            >
              <div className="mt-0.5">
                <StepIcon status={step.status} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p
                    className={cn(
                      'text-sm font-medium',
                      step.status === 'pending' ? 'text-slate-500' : 'text-slate-800',
                    )}
                  >
                    {step.label}
                  </p>
                  {typeof step.progress === 'number' && step.status === 'running' && (
                    <span className="text-xs tabular-nums text-primary-600">
                      {Math.round(step.progress)}%
                    </span>
                  )}
                </div>
                {step.detail && (
                  <p className="mt-0.5 text-xs text-slate-500">{step.detail}</p>
                )}
              </div>
            </motion.li>
          ))}
        </ol>
      )}
    </div>
  );
}
