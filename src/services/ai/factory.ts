import type { AppSettings } from '../../types';
import { GeminiProvider } from './gemini';

export function createProvider(settings: AppSettings): GeminiProvider {
  return new GeminiProvider({
    apiKey: settings.geminiApiKey ?? '',
    model: settings.geminiModel || 'gemini-2.5-flash',
  });
}

export const GEMINI_MODELS = [
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (nhanh)' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro (chính xác)' },
];
