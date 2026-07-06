import { PIPELINE_CONFIG } from './config';
import type { PipelineStep } from '../../types';

export type PhaseKey = 'preprocess' | 'chunk' | 'analyze' | 'reduce';

export function computeOverallProgress(
  phase: PhaseKey,
  phaseProgress: number, // 0-100 within phase
): number {
  const weights = PIPELINE_CONFIG.progressWeights;
  const order: PhaseKey[] = ['preprocess', 'chunk', 'analyze', 'reduce'];
  let done = 0;
  for (const p of order) {
    if (p === phase) {
      done += (weights[p] * phaseProgress) / 100;
      break;
    }
    done += weights[p];
  }
  return Math.min(100, Math.round(done * 100));
}

export interface StepUpdater {
  (key: string, patch: Partial<PipelineStep> & { overallProgress?: number }): void;
}
