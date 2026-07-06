import type { AIProvider, SummaryResult } from '../ai/provider';
import { buildSummaryUserPrompt, parseSummaryResponse } from '../ai/summaryShared';
import { buildReduceUserPrompt, buildIntermediateReducePrompt } from '../ai/mapPrompt';
import type { PipelineJob } from '../../types';
import { PIPELINE_CONFIG } from './config';
import { estimateTokens } from '../../lib/tokens';
import { withRetry } from '../../lib/retry';
import { savePipelineJob } from '../../db/database';

export interface ReducePartialOptions {
  provider: AIProvider;
  contextPrompt: string;
  contextPromptCompact: string;
  partialSummaries: Record<number, string>;
  job?: PipelineJob;
  signal?: AbortSignal;
  onProgress?: (detail: string) => void;
}

/** Gộp các tóm tắt trung gian (từ audio) thành biên bản đầy đủ. */
export async function reduceFromPartialSummaries(opts: ReducePartialOptions): Promise<SummaryResult> {
  const { provider, contextPrompt, contextPromptCompact, partialSummaries, job, signal, onProgress } =
    opts;

  const indices = Object.keys(partialSummaries)
    .map(Number)
    .filter((i) => partialSummaries[i]?.trim())
    .sort((a, b) => a - b);

  if (indices.length === 0) {
    throw new Error('Không có nội dung tóm tắt trung gian để gộp.');
  }

  const partialArray = indices.map((i) => partialSummaries[i]);
  let combined = partialArray
    .map((s, i) => `--- Phần ${i + 1} ---\n${s}`)
    .join('\n\n');

  const working = [...partialArray];

  while (estimateTokens(combined) > PIPELINE_CONFIG.llm.reduceTokenThreshold) {
    onProgress?.('Gộp tóm tắt trung gian…');
    const groupSize = 4;
    const groups: string[] = [];
    for (let g = 0; g < working.length; g += groupSize) {
      const slice = working.slice(g, g + groupSize);
      const groupText = slice.map((s, j) => `Phần ${g + j + 1}: ${s}`).join('\n');
      const reduced = await withRetry(
        () =>
          provider.summarizeRaw({
            systemPrompt: contextPromptCompact,
            userPrompt: buildIntermediateReducePrompt(groupText, g / groupSize),
            signal,
            jsonMode: true,
          }),
        { signal },
      );
      groups.push(reduced);
    }
    working.length = 0;
    working.push(...groups);
    combined = working.map((s, i) => `--- Nhóm ${i + 1} ---\n${s}`).join('\n\n');
  }

  if (job) {
    job.stage = 'reduce';
    await savePipelineJob(job);
  }

  onProgress?.('Tạo biên bản cuộc họp…');

  const reduceUserPrompt =
    buildReduceUserPrompt(combined) +
    '\n\nSchema JSON đầy đủ (summary 5 mục + actionItems + suggestions):\n' +
    buildSummaryUserPrompt('(nội dung đã gộp ở trên)');

  const finalRaw = await withRetry(
    () =>
      provider.summarizeRaw({
        systemPrompt: contextPrompt,
        userPrompt: reduceUserPrompt,
        signal,
        jsonMode: true,
      }),
    { signal },
  );

  return parseSummaryResponse(finalRaw);
}
