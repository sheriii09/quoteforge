import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { BackgroundItem, QuoteLanguage } from '../shared/types';
import { getSettings, upsertBackground } from './database';
import { getAppPaths, toRelativeAssetPath } from './paths';

const GEMINI_TEXT_MODELS = ['gemini-3.8-flash', 'gemini-2.5-flash'];

async function callGeminiText(prompt: string, overrideKey?: string): Promise<string> {
  const settings = getSettings(true);
  const apiKey = overrideKey ?? settings.geminiApiKey;
  if (!apiKey) {
    throw new Error('NO_API_KEY: Gemini API key is not configured in Settings.');
  }

  let lastErr = '';
  for (const model of GEMINI_TEXT_MODELS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60_000);
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.85 },
        }),
      });
    } catch (err: any) {
      clearTimeout(timer);
      if (err?.name === 'AbortError') {
        throw new Error('Gemini API request timed out after 60s.');
      }
      throw err;
    }
    clearTimeout(timer);

    if (res.status === 404) {
      lastErr = await res.text().catch(() => '404 Model not found');
      continue;
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 200)}`);
    }

    const data = (await res.json()) as any;
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error('Gemini returned an empty response.');
    }
    return text.trim();
  }

  throw new Error(`Gemini API error (404): ${lastErr.slice(0, 200)}`);
}

export async function testGeminiConnection(overrideKey?: string): Promise<{ ok: boolean; message: string }> {
  try {
    const reply = await callGeminiText('Reply with exactly: OK', overrideKey);
    return { ok: true, message: `Connected (${reply.slice(0, 24)})` };
  } catch (err: any) {
    return { ok: false, message: err?.message || 'Connection failed' };
  }
}

export async function generateQuotesAI(params: {
  niche: string;
  tone: string;
  language: QuoteLanguage;
  count: number;
  styleSample?: string;
  avoidTexts?: string[];
}): Promise<Array<{ text: string; author: string; category: string }>> {
  const avoidSnippet =
    params.avoidTexts && params.avoidTexts.length > 0
      ? `\nDo NOT repeat or closely paraphrase any of these existing quotes:\n${params.avoidTexts.slice(0, 30).map((t) => `- ${t}`).join('\n')}`
      : '';

  const styleSnippet = params.styleSample
    ? `\nMatch the rhythm, depth, and style of these sample lines:\n${params.styleSample}`
    : '';

  const prompt = `Generate ${Math.min(100, Math.max(1, params.count))} original, aesthetic, short-to-medium quotes for social media quote cards.
Niche: ${params.niche}
Tone: ${params.tone}
Language: ${params.language}${styleSnippet}${avoidSnippet}

Return ONLY a valid JSON array of objects with keys: "text" (string), "author" (string, empty if original), "category" (one of Motivation, Sad, Love, Islamic, Life, Attitude, Success, Friendship). No markdown fences, no commentary.`;

  const raw = await callGeminiText(prompt);
  const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(cleaned);
  if (!Array.isArray(parsed)) throw new Error('Invalid AI quote format');
  return parsed
    .filter((item: any) => item && typeof item.text === 'string' && item.text.trim().length > 2)
    .map((item: any) => ({
      text: item.text.trim(),
      author: typeof item.author === 'string' ? item.author.trim() : '',
      category: typeof item.category === 'string' ? item.category.trim() : 'Life',
    }));
}

export async function transformQuoteAI(params: {
  text: string;
  action: 'rewrite' | 'shorten' | 'poetic' | 'translate';
  targetLanguage?: QuoteLanguage;
}): Promise<string> {
  const instructionMap = {
    rewrite: 'Rewrite this quote with fresh, impactful wording while keeping the core meaning.',
    shorten: 'Shorten this quote into a punchy, memorable 6-12 word line.',
    poetic: 'Make this quote deeper, more poetic, and emotionally resonant.',
    translate: `Translate this quote naturally and poetically into ${params.targetLanguage || 'English'}.`,
  };

  const prompt = `${instructionMap[params.action]}
Quote: "${params.text}"
Return ONLY the resulting quote text without quotes or explanation.`;

  const res = await callGeminiText(prompt);
  return res.replace(/^["']|["']$/g, '').trim();
}

export async function autoHighlightAI(text: string): Promise<Array<{ phrase: string; start: number; end: number }>> {
  const prompt = `Pick 1 to 2 key impactful words or short phrases (2-4 words total) from this quote to highlight in gold:
"${text}"
Return ONLY a JSON array of exact substring strings from the quote, e.g. ["Pure soul"]. No markdown.`;

  const raw = await callGeminiText(prompt);
  const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const phrases = JSON.parse(cleaned) as string[];
  const results: Array<{ phrase: string; start: number; end: number }> = [];
  for (const p of phrases) {
    if (typeof p !== 'string' || !p.trim()) continue;
    const idx = text.toLowerCase().indexOf(p.trim().toLowerCase());
    if (idx >= 0) {
      results.push({ phrase: text.slice(idx, idx + p.trim().length), start: idx, end: idx + p.trim().length });
    }
  }
  return results;
}

export async function generateCaptionAI(params: {
  text: string;
  style: 'short' | 'emotional' | 'storytelling' | 'question' | 'cta';
  hashtagCount: number;
  includeEmoji: boolean;
  language: QuoteLanguage;
  brandVoice?: string;
  bannedWords?: string;
}): Promise<{ caption: string; hashtags: string }> {
  const prompt = `Write a social media caption and hashtags for this quote:
Quote: "${params.text}"
Style: ${params.style}
Language: ${params.language}
Include emojis: ${params.includeEmoji ? 'Yes (subtle, aesthetic)' : 'No'}
Hashtag count: ${params.hashtagCount} (mix of broad and niche tags)
${params.brandVoice ? `Brand voice: ${params.brandVoice}` : ''}
${params.bannedWords ? `Avoid these words: ${params.bannedWords}` : ''}

Return ONLY valid JSON with keys "caption" (string) and "hashtags" (single string of space-separated #tags). No markdown fences.`;

  const raw = await callGeminiText(prompt);
  const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(cleaned);
  return {
    caption: String(parsed.caption || '').trim(),
    hashtags: String(parsed.hashtags || '').trim(),
  };
}

export async function generateBackgroundAI(params: {
  prompt: string;
  negativePrompt?: string;
  aspectRatio: '1:1' | '4:5' | '9:16' | '16:9';
  count: number;
  emptyCenter: boolean;
  variant: 'dark moody' | 'cinematic' | 'warm';
  provider?: 'gemini' | 'pollinations';
}): Promise<BackgroundItem[]> {
  const settings = getSettings(true);
  const effectiveProvider =
    params.provider || (settings.imageProvider === 'gemini' && settings.geminiApiKey ? 'gemini' : 'pollinations');

  const sizeMap: Record<string, { w: number; h: number }> = {
    '1:1': { w: 1080, h: 1080 },
    '4:5': { w: 1080, h: 1350 },
    '9:16': { w: 1080, h: 1920 },
    '16:9': { w: 1600, h: 900 },
  };
  const dims = sizeMap[params.aspectRatio] || sizeMap['4:5'];

  let fullPrompt = `${params.prompt}, ${params.variant} lighting, aesthetic photography`;
  if (params.emptyCenter) {
    fullPrompt += ', clean uncluttered dark empty space in center for text overlay, soft out of focus center';
  }
  if (params.negativePrompt) {
    fullPrompt += `, avoid: ${params.negativePrompt}`;
  }

  const { backgroundsDir } = getAppPaths();
  const created: BackgroundItem[] = [];
  const total = Math.min(8, Math.max(1, params.count));

  for (let i = 0; i < total; i++) {
    const id = uuidv4();
    const seed = Math.floor(Math.random() * 1_000_000) + i;
    let imgBuffer: Buffer | null = null;
    let ext = 'jpg';

    if (effectiveProvider === 'gemini' && settings.geminiApiKey) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${encodeURIComponent(settings.geminiApiKey)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            instances: [{ prompt: fullPrompt }],
            parameters: { sampleCount: 1, aspectRatio: params.aspectRatio === '4:5' ? '3:4' : params.aspectRatio },
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as any;
          const b64 = data?.predictions?.[0]?.bytesBase64Encoded;
          if (b64) imgBuffer = Buffer.from(b64, 'base64');
        }
      } catch {
        // Try Gemini flash image generation below
      }

      if (!imgBuffer) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${encodeURIComponent(settings.geminiApiKey)}`;
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: `Generate an image: ${fullPrompt}` }] }],
              generationConfig: { responseModalities: ['IMAGE'] },
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as any;
            const part = data?.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData?.data);
            if (part?.inlineData?.data) {
              imgBuffer = Buffer.from(part.inlineData.data, 'base64');
              if (part.inlineData.mimeType?.includes('png')) ext = 'png';
            }
          }
        } catch {}
      }
    }

    if (!imgBuffer) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 25_000);
        const pollUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(fullPrompt)}?width=${dims.w}&height=${dims.h}&seed=${seed}&model=flux&nologo=true`;
        const res = await fetch(pollUrl, { signal: controller.signal });
        clearTimeout(timer);
        if (res.ok) {
          const arrBuf = await res.arrayBuffer();
          if (arrBuf.byteLength > 2000) {
            imgBuffer = Buffer.from(arrBuf);
          }
        }
      } catch {
        // Fallback to local procedural aesthetic SVG below if Pollinations returns 402 / rate-limit / offline
      }
    }

    if (!imgBuffer) {
      ext = 'svg';
      imgBuffer = Buffer.from(buildProceduralMoodySvg(params.prompt, params.variant, dims.w, dims.h, seed), 'utf8');
    }

    const fileName = `ai-bg-${Date.now()}-${i + 1}.${ext}`;
    const filePath = path.join(backgroundsDir, fileName);
    fs.writeFileSync(filePath, imgBuffer);
    const item: BackgroundItem = {
      id,
      name: `AI: ${params.prompt.slice(0, 28)}`,
      filePath: toRelativeAssetPath(filePath),
      folder: 'AI Generated',
      tags: ['ai', params.variant],
      favorite: false,
      width: dims.w,
      height: dims.h,
      isBuiltin: false,
      createdAt: new Date().toISOString(),
    };
    upsertBackground(item);
    created.push(item);
  }

  return created;
}

function buildProceduralMoodySvg(
  prompt: string,
  variant: 'dark moody' | 'cinematic' | 'warm',
  w: number,
  h: number,
  seed: number
): string {
  const p = prompt.toLowerCase();
  let c1 = '#120f0d';
  let c2 = '#291c12';
  let accent = '#f59e0b';

  if (p.includes('ocean') || p.includes('moon') || p.includes('night') || p.includes('star')) {
    c1 = '#050914';
    c2 = '#132244';
    accent = '#7dd3fc';
  } else if (p.includes('forest') || p.includes('mosque') || p.includes('emerald')) {
    c1 = '#05140e';
    c2 = '#0f3829';
    accent = '#34d399';
  } else if (p.includes('rose') || p.includes('sakura') || p.includes('love')) {
    c1 = '#14080e';
    c2 = '#381526';
    accent = '#f472b6';
  } else if (variant === 'cinematic') {
    c1 = '#090d16';
    c2 = '#1e293b';
    accent = '#fbbf24';
  } else if (variant === 'warm') {
    c1 = '#1c0f08';
    c2 = '#451a03';
    accent = '#f59e0b';
  }

  const cx = 20 + (seed % 60);
  const cy = 20 + ((seed >> 3) % 50);
  const dots = Array.from({ length: 18 }, (_, k) => {
    const dx = ((seed * (k + 3) * 37) % (w - 80)) + 40;
    const dy = ((seed * (k + 5) * 53) % (h - 80)) + 40;
    const r = 1.5 + ((k + seed) % 4);
    const op = (0.12 + ((k % 5) * 0.08)).toFixed(2);
    return `<circle cx="${dx}" cy="${dy}" r="${r}" fill="${accent}" opacity="${op}"/>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${c1}"/>
        <stop offset="100%" stop-color="#050507"/>
      </linearGradient>
      <radialGradient id="glow" cx="${cx}%" cy="${cy}%" r="65%">
        <stop offset="0%" stop-color="${accent}" stop-opacity="0.32"/>
        <stop offset="45%" stop-color="${c2}" stop-opacity="0.45"/>
        <stop offset="100%" stop-color="#050507" stop-opacity="0.95"/>
      </radialGradient>
    </defs>
    <rect width="${w}" height="${h}" fill="url(#bg)"/>
    <rect width="${w}" height="${h}" fill="url(#glow)"/>
    <circle cx="${Math.round((cx / 100) * w)}" cy="${Math.round((cy / 100) * h)}" r="${Math.round(w * 0.14)}" fill="${accent}" opacity="0.08"/>
    ${dots}
  </svg>`;
}
