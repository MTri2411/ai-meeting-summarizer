/** Console log có cấu trúc cho pipeline — mở DevTools (F12) → Console để theo dõi. */

import { uid } from '../../lib/utils';

const PREFIX = '[AI-Meeting Pipeline]';

function ts(): string {
  return new Date().toISOString().slice(11, 23);
}

export type PipelineActivityLevel = 'info' | 'warn' | 'error';

export interface PipelineActivity {
  id: string;
  ts: number;
  level: PipelineActivityLevel;
  stage: string;
  message: string;
  data?: unknown;
}

export interface PipelineLogger {
  log: (stage: string, message: string, data?: unknown) => void;
  warn: (stage: string, message: string, data?: unknown) => void;
  error: (stage: string, message: string, data?: unknown) => void;
}

export function createPipelineLogger(
  meetingId: string,
  onActivity?: (entry: PipelineActivity) => void,
): PipelineLogger {
  const id = meetingId.slice(0, 12);

  const push = (level: PipelineActivityLevel, stage: string, message: string, data?: unknown) => {
    onActivity?.({
      id: uid('act'),
      ts: Date.now(),
      level,
      stage,
      message,
      data,
    });
    const line = `${PREFIX} ${ts()} [${id}] ${stage} — ${message}`;
    if (level === 'warn') {
      data !== undefined ? console.warn(line, data) : console.warn(line);
    } else if (level === 'error') {
      data !== undefined ? console.error(line, data) : console.error(line);
    } else {
      data !== undefined ? console.log(line, data) : console.log(line);
    }
  };

  return {
    log: (stage, message, data) => push('info', stage, message, data),
    warn: (stage, message, data) => push('warn', stage, message, data),
    error: (stage, message, data) => push('error', stage, message, data),
  };
}

export function logPipelineBanner(meetingId: string, onActivity?: (entry: PipelineActivity) => void) {
  console.log(
    `%c${PREFIX} Bắt đầu phân tích — meetingId=${meetingId}`,
    'color:#2563eb;font-weight:bold',
  );
  onActivity?.({
    id: uid('act'),
    ts: Date.now(),
    level: 'info',
    stage: 'pipeline',
    message: 'Bắt đầu phân tích cuộc họp',
    data: { meetingId },
  });
}
