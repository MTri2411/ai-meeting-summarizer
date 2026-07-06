import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Terminal } from 'lucide-react';
import type { PipelineActivity } from '../../services/pipeline/logger';
import { cn } from '../../lib/utils';

const STAGE_STYLE: Record<string, string> = {
  pipeline: 'bg-slate-100 text-slate-600',
  init: 'bg-slate-100 text-slate-600',
  job: 'bg-slate-100 text-slate-600',
  audio: 'bg-sky-100 text-sky-700',
  preprocess: 'bg-blue-100 text-blue-700',
  chunk: 'bg-indigo-100 text-indigo-700',
  stt: 'bg-violet-100 text-violet-700',
  ffmpeg: 'bg-purple-100 text-purple-700',
  gemini: 'bg-cyan-100 text-cyan-700',
  analyze: 'bg-primary-100 text-primary-700',
  done: 'bg-emerald-100 text-emerald-700',
  fatal: 'bg-rose-100 text-rose-700',
};

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatData(data: unknown): string | null {
  if (data === undefined || data === null) return null;
  if (typeof data === 'string') return data;
  try {
    const s = JSON.stringify(data);
    return s.length > 100 ? `${s.slice(0, 97)}…` : s;
  } catch {
    return String(data);
  }
}

export function PipelineActivityFeed({
  entries,
  running,
  defaultExpanded = false,
}: {
  entries: PipelineActivity[];
  running: boolean;
  defaultExpanded?: boolean;
}) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(defaultExpanded || running);

  useEffect(() => {
    if (running) setExpanded(true);
  }, [running]);

  useEffect(() => {
    if (expanded) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [entries.length, entries[entries.length - 1]?.id, expanded]);

  const lastEntry = entries[entries.length - 1];

  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-slate-50/50">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-100/60"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-200/70 text-slate-600">
            <Terminal size={15} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-800">Nhật ký xử lý</p>
            {!expanded && lastEntry && (
              <p className="truncate text-xs text-slate-500">{lastEntry.message}</p>
            )}
            {!expanded && !lastEntry && (
              <p className="text-xs text-slate-400">Chờ bắt đầu…</p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {running && (
            <span className="flex items-center gap-1.5 text-xs font-medium text-primary-600">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary-400 opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-primary-500" />
              </span>
              Live
            </span>
          )}
          <span className="chip bg-slate-200/80 text-slate-600">{entries.length}</span>
          <ChevronDown
            size={16}
            className={cn(
              'text-slate-400 transition-transform duration-200',
              expanded && 'rotate-180',
            )}
          />
        </div>
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="max-h-72 overflow-y-auto border-t border-slate-200 bg-white px-3 py-2">
              {entries.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400">Chưa có hoạt động</p>
              ) : (
                <AnimatePresence initial={false}>
                  {entries.map((entry) => {
                    const dataStr = formatData(entry.data);
                    const badgeClass = STAGE_STYLE[entry.stage] ?? 'bg-slate-100 text-slate-600';
                    return (
                      <motion.div
                        key={entry.id}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.15 }}
                        className={cn(
                          'flex gap-2 border-b border-slate-100 py-2 last:border-0',
                          entry.level === 'error' && 'bg-rose-50/50',
                          entry.level === 'warn' && 'bg-amber-50/40',
                        )}
                      >
                        <span className="shrink-0 pt-0.5 font-mono text-[10px] tabular-nums text-slate-400">
                          {formatTime(entry.ts)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                'chip shrink-0 px-1.5 py-0 text-[10px] font-semibold uppercase',
                                badgeClass,
                              )}
                            >
                              {entry.stage}
                            </span>
                            <span
                              className={cn(
                                'text-xs leading-snug text-slate-700',
                                entry.level === 'error' && 'text-rose-700',
                                entry.level === 'warn' && 'text-amber-800',
                              )}
                            >
                              {entry.message}
                            </span>
                          </div>
                          {dataStr && (
                            <p className="mt-0.5 break-all font-mono text-[10px] text-slate-400">
                              {dataStr}
                            </p>
                          )}
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              )}
              <div ref={bottomRef} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
