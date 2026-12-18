import { describe, expect, it } from 'vitest';
import {
  calculateAutoFitFontSize,
  containsRTL,
  contrastRatio,
  formatBatchFilename,
  normalizeQuoteForDup,
  parseHighlightedSegments,
  smartLineBreak,
} from './utils';

describe('Highlight Parsing', () => {
  it('splits quote into plain and highlighted segments', () => {
    const text = 'Pure soul always wins in the end.';
    const segs = parseHighlightedSegments(text, [
      { id: 'h1', start: 0, end: 9, color: '#E5B84B', bold: true },
    ]);
    expect(segs).toHaveLength(2);
    expect(segs[0].text).toBe('Pure soul');
    expect(segs[0].highlight?.color).toBe('#E5B84B');
    expect(segs[1].text).toBe(' always wins in the end.');
    expect(segs[1].highlight).toBeNull();
  });

  it('handles multiple highlight groups and baseOffset', () => {
    const full = 'Pure soul always wins in the end.';
    const line = 'wins in the end.';
    const baseOffset = full.indexOf(line);
    const segs = parseHighlightedSegments(
      line,
      [
        { id: 'h1', start: 0, end: 9, color: '#E5B84B' },
        { id: 'h2', start: 17, end: 21, color: '#F3D88C' },
      ],
      baseOffset
    );
    expect(segs[0].text).toBe('wins');
    expect(segs[0].highlight?.color).toBe('#F3D88C');
    expect(segs[1].text).toBe(' in the end.');
    expect(segs[1].highlight).toBeNull();
  });
});

describe('Batch Naming', () => {
  it('formats pattern with date, index, first-words, tag, and size', () => {
    const name = formatBatchFilename('{date}_{index}_{first-words}_{tag}', {
      date: '2026-12-18',
      index: 3,
      text: 'Pure soul always wins in the end.',
      tag: 'Motivation',
    });
    expect(name).toBe('2026-12-18_003_pure-soul-always-wins_motivation');
  });
});

describe('Auto-Fit & Smart Line Break', () => {
  it('balances lines and avoids short orphan words', () => {
    const lines = smartLineBreak('Silence is the loudest answer to someone who never valued you.', 28);
    expect(lines.length).toBeGreaterThanOrEqual(2);
    const lastLine = lines[lines.length - 1];
    expect(lastLine.includes(' ')).toBe(true);
  });

  it('scales font down to fit inside bounding box', () => {
    const longQuote =
      'Do not rush the chapter you are in; every storm is quietly teaching your roots how to hold firm against the wind.';
    const res = calculateAutoFitFontSize(longQuote, 600, 220, 72, 1.35);
    expect(res.fontSize).toBeLessThan(72);
    expect(res.fontSize).toBeGreaterThanOrEqual(22);
    expect(res.lines.length).toBeGreaterThan(1);
  });
});

describe('RTL, Duplicate Detection & Contrast', () => {
  it('detects Urdu RTL text', () => {
    expect(containsRTL('خاموشی بھی ایک زبان ہے')).toBe(true);
    expect(containsRTL('Pure soul always wins')).toBe(false);
  });

  it('normalizes quotes for duplicate detection', () => {
    expect(normalizeQuoteForDup('Pure soul, always wins!')).toBe('pure soul always wins');
  });

  it('computes high contrast for white on near-black', () => {
    const ratio = contrastRatio({ r: 248, g: 246, b: 240 }, { r: 15, g: 15, b: 18 });
    expect(ratio).toBeGreaterThan(15);
  });
});
