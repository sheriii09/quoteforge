import { HighlightGroup } from './types';

/**
 * Detects whether a string contains RTL characters (Urdu, Arabic, Persian, Hebrew).
 */
export function containsRTL(text: string): boolean {
  const rtlRegex = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u0590-\u05FF]/;
  return rtlRegex.test(text);
}

/**
 * Resolves effective text direction.
 */
export function resolveDirection(text: string, mode: 'auto' | 'rtl' | 'ltr'): 'rtl' | 'ltr' {
  if (mode === 'rtl') return 'rtl';
  if (mode === 'ltr') return 'ltr';
  return containsRTL(text) ? 'rtl' : 'ltr';
}

export interface TextToken {
  text: string;
  start: number;
  end: number;
  isWhitespace: boolean;
}

/**
 * Tokenizes text into words and whitespace tokens with exact character offsets.
 */
export function tokenizeText(text: string): TextToken[] {
  const tokens: TextToken[] = [];
  const regex = /(\s+|\S+)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    tokens.push({
      text: match[0],
      start: match.index,
      end: match.index + match[0].length,
      isWhitespace: /^\s+$/.test(match[0]),
    });
  }
  return tokens;
}

export interface StyledSegment {
  text: string;
  start: number;
  end: number;
  highlight: HighlightGroup | null;
}

/**
 * Splits a line or full text into segments according to HighlightGroup character ranges.
 * Handles overlapping or adjacent highlight groups cleanly by normalizing boundaries.
 */
export function parseHighlightedSegments(
  text: string,
  highlights: HighlightGroup[],
  baseOffset = 0
): StyledSegment[] {
  if (!text) return [];
  if (!highlights || highlights.length === 0) {
    return [{ text, start: baseOffset, end: baseOffset + text.length, highlight: null }];
  }

  const endOffset = baseOffset + text.length;
  const boundaries = new Set<number>([baseOffset, endOffset]);

  for (const h of highlights) {
    const s = Math.max(baseOffset, Math.min(endOffset, h.start));
    const e = Math.max(baseOffset, Math.min(endOffset, h.end));
    if (s < e) {
      boundaries.add(s);
      boundaries.add(e);
    }
  }

  const sorted = Array.from(boundaries).sort((a, b) => a - b);
  const segments: StyledSegment[] = [];

  for (let i = 0; i < sorted.length - 1; i++) {
    const segStart = sorted[i];
    const segEnd = sorted[i + 1];
    if (segStart >= segEnd) continue;

    // Last matching highlight wins if overlapping
    let activeHighlight: HighlightGroup | null = null;
    for (const h of highlights) {
      if (h.start <= segStart && h.end >= segEnd) {
        activeHighlight = h;
      }
    }

    segments.push({
      text: text.slice(segStart - baseOffset, segEnd - baseOffset),
      start: segStart,
      end: segEnd,
      highlight: activeHighlight,
    });
  }

  return segments;
}

/**
 * Balances line breaks so lines have roughly equal visual width (smart line break)
 * without orphan single words when avoidable.
 */
export function smartLineBreak(text: string, maxCharsPerLine: number): string[] {
  const paragraphs = text.split(/\r?\n/);
  const result: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      result.push('');
      continue;
    }

    if (trimmed.length <= maxCharsPerLine) {
      result.push(trimmed);
      continue;
    }

    const words = trimmed.split(/\s+/);
    const totalLen = trimmed.length;
    const lineCount = Math.max(2, Math.ceil(totalLen / maxCharsPerLine));
    const targetLen = Math.ceil(totalLen / lineCount);

    const lines: string[] = [];
    let current = '';

    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= Math.max(targetLen, maxCharsPerLine)) {
        // Check if adding this word brings us closer to targetLen
        const withWord = current.length + 1 + word.length;
        if (withWord <= targetLen + 4 || lines.length === lineCount - 1) {
          current += ' ' + word;
        } else {
          lines.push(current);
          current = word;
        }
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);

    // Avoid single short orphan word on last line if possible
    if (lines.length >= 2) {
      const last = lines[lines.length - 1];
      const prev = lines[lines.length - 2];
      if (!last.includes(' ') && last.length <= 6 && prev.includes(' ')) {
        const prevWords = prev.split(' ');
        const moved = prevWords.pop()!;
        lines[lines.length - 2] = prevWords.join(' ');
        lines[lines.length - 1] = `${moved} ${last}`;
      }
    }

    result.push(...lines);
  }

  return result;
}

/**
 * Calculates an optimal font size for a quote so it fits within boxWidth x boxHeight.
 */
export function calculateAutoFitFontSize(
  text: string,
  boxWidth: number,
  boxHeight: number,
  baseFontSize: number,
  lineHeight: number,
  minFontSize = 22,
  maxFontSize = 96
): { fontSize: number; lines: string[] } {
  const cleanText = text.trim() || ' ';
  let fontSize = Math.min(maxFontSize, Math.max(minFontSize, baseFontSize));

  while (fontSize >= minFontSize) {
    const avgCharWidth = fontSize * 0.54;
    const maxCharsPerLine = Math.max(10, Math.floor(boxWidth / avgCharWidth));
    const lines = smartLineBreak(cleanText, maxCharsPerLine);
    const totalHeight = lines.length * fontSize * lineHeight;

    const longestLine = Math.max(...lines.map((l) => l.length), 1);
    const estWidth = longestLine * avgCharWidth;

    if (totalHeight <= boxHeight * 0.92 && estWidth <= boxWidth * 0.98) {
      return { fontSize, lines };
    }
    fontSize -= 2;
  }

  const fallbackChars = Math.max(10, Math.floor(boxWidth / (minFontSize * 0.54)));
  return {
    fontSize: minFontSize,
    lines: smartLineBreak(cleanText, fallbackChars),
  };
}

/**
 * Formats a batch output filename from a pattern like "{date}_{index}_{first-words}".
 */
export function formatBatchFilename(
  pattern: string,
  params: {
    date?: string;
    index: number;
    text: string;
    tag?: string;
    size?: string;
  }
): string {
  const dateStr = params.date || new Date().toISOString().slice(0, 10);
  const indexStr = String(params.index).padStart(3, '0');
  const firstWords = params.text
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .trim()
    .split(/\s+/)
    .slice(0, 4)
    .join('-')
    .toLowerCase() || 'quote';

  const safeTag = (params.tag || 'general').replace(/[^a-zA-Z0-9-_]/g, '').toLowerCase();
  const safeSize = (params.size || '1080x1350').replace(/[^a-zA-Z0-9x]/g, '');

  const raw = (pattern || '{date}_{index}_{first-words}')
    .replace(/\{date\}/g, dateStr)
    .replace(/\{index\}/g, indexStr)
    .replace(/\{first-words\}/g, firstWords)
    .replace(/\{tag\}/g, safeTag)
    .replace(/\{size\}/g, safeSize);

  return raw.replace(/[<>:"/\\|?*]+/g, '_').slice(0, 120);
}

/**
 * Normalizes quote text for duplicate detection.
 */
export function normalizeQuoteForDup(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses hex color (#RRGGBB) to RGB tuple.
 */
export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16),
    };
  }
  const num = parseInt(clean.slice(0, 6), 16) || 0;
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

/**
 * Computes relative luminance (WCAG) for readability checks.
 */
export function relativeLuminance(r: number, g: number, b: number): number {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

/**
 * Computes WCAG contrast ratio between two RGB colors (1 to 21).
 */
export function contrastRatio(
  fg: { r: number; g: number; b: number },
  bg: { r: number; g: number; b: number }
): number {
  const l1 = relativeLuminance(fg.r, fg.g, fg.b);
  const l2 = relativeLuminance(bg.r, bg.g, bg.b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Applies text transform to quote text while preserving character count where possible.
 */
export function applyTextTransform(
  text: string,
  transform: 'none' | 'uppercase' | 'lowercase' | 'capitalize'
): string {
  if (transform === 'uppercase') return text.toUpperCase();
  if (transform === 'lowercase') return text.toLowerCase();
  if (transform === 'capitalize') {
    return text.replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return text;
}
