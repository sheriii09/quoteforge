import type { QuoteForgeAPI } from '../../main/preload';

declare global {
  interface Window {
    quoteforge: QuoteForgeAPI;
  }
}

export const api = window.quoteforge;

export function assetUrl(filePath: string | null | undefined): string {
  if (!filePath) return '';
  if (filePath.startsWith('data:') || filePath.startsWith('http') || filePath.startsWith('qf-asset://')) {
    return filePath;
  }
  const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
  return `qf-asset://local/${encodeURIComponent(normalized)}`;
}
