import { AIError } from '../services/ai/provider';
import { PIPELINE_CONFIG, isRetryableErrorCode } from '../services/pipeline/config';

export interface RetryOptions {
  signal?: AbortSignal;
  maxRetries?: number;
  backoffBaseMs?: number;
  backoffMaxMs?: number;
  isRetryable?: (error: unknown) => boolean;
  onRetry?: (attempt: number, error: unknown) => void;
}

function defaultIsRetryable(error: unknown): boolean {
  if (error instanceof AIError) return isRetryableErrorCode(error.code);
  return false;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Đã hủy xử lý.', 'AbortError'));
      return;
    }
    const t = window.setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        window.clearTimeout(t);
        reject(new DOMException('Đã hủy xử lý.', 'AbortError'));
      },
      { once: true },
    );
  });
}

export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const maxRetries = opts.maxRetries ?? PIPELINE_CONFIG.retry.maxRetries;
  const backoffBase = opts.backoffBaseMs ?? PIPELINE_CONFIG.retry.backoffBaseMs;
  const backoffMax = opts.backoffMaxMs ?? PIPELINE_CONFIG.retry.backoffMaxMs;
  const isRetryable = opts.isRetryable ?? defaultIsRetryable;

  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (e) {
      if (opts.signal?.aborted || (e instanceof DOMException && e.name === 'AbortError')) throw e;
      if (attempt >= maxRetries || !isRetryable(e)) throw e;
      attempt++;
      const delay = Math.min(backoffBase * 2 ** (attempt - 1), backoffMax);
      opts.onRetry?.(attempt, e);
      await sleep(delay, opts.signal);
    }
  }
}
