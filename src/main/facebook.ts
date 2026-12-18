import { net, shell } from 'electron';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { deleteGalleryItems, getQuote, getSettings, upsertPlannerItem } from './database';
import { resolveAssetPath } from './paths';

const GRAPH_BASE = 'https://graph.facebook.com/v21.0';
const GRAPH_VIDEO_BASE = 'https://graph-video.facebook.com/v21.0';

async function fetchWithTimeout(url: string, init?: RequestInit, timeoutMs = 60_000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const fn = typeof net?.fetch === 'function' ? net.fetch.bind(net) : fetch;
    return await fn(url, { ...init, signal: controller.signal as any });
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(`Facebook upload timed out after ${Math.round(timeoutMs / 1000)}s`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchFacebookPages(
  overrideToken?: string
): Promise<{ ok: boolean; pages: Array<{ id: string; name: string; accessToken: string }>; message: string }> {
  const settings = getSettings(true);
  const token = (overrideToken ?? settings.fbPageAccessToken).trim();
  if (!token) {
    return { ok: false, pages: [], message: 'Paste your Facebook Access Token first.' };
  }
  try {
    const url = `${GRAPH_BASE}/me/accounts?fields=id,name,access_token&access_token=${encodeURIComponent(token)}`;
    const res = await fetch(url);
    const data = (await res.json()) as any;
    if (!res.ok || data?.error) {
      return {
        ok: false,
        pages: [],
        message: data?.error?.message || `Facebook API error (${res.status})`,
      };
    }
    const list = Array.isArray(data?.data) ? data.data : [];
    const pages = list.map((p: any) => ({
      id: String(p.id),
      name: String(p.name || p.id),
      accessToken: String(p.access_token || token),
    }));
    if (pages.length === 0) {
      return {
        ok: false,
        pages: [],
        message: 'No Facebook Pages found on this account. Make sure you granted pages_show_list and have a Facebook Page.',
      };
    }
    return {
      ok: true,
      pages,
      message: `Found ${pages.length} Facebook Page(s)! Select your Page below.`,
    };
  } catch (err: any) {
    return { ok: false, pages: [], message: err?.message || 'Failed to fetch pages' };
  }
}

export async function testFacebookConnection(
  overridePageId?: string,
  overrideToken?: string
): Promise<{ ok: boolean; pageName?: string; message: string }> {
  const settings = getSettings(true);
  const pageId = (overridePageId ?? settings.fbPageId).trim();
  const token = (overrideToken ?? settings.fbPageAccessToken).trim();

  if (!pageId || !token) {
    return { ok: false, message: 'Facebook Page ID and Page Access Token are required.' };
  }

  try {
    const url = `${GRAPH_BASE}/${encodeURIComponent(pageId)}?fields=id,name&access_token=${encodeURIComponent(token)}`;
    const res = await fetch(url);
    const data = (await res.json()) as any;
    if (!res.ok || data?.error) {
      return {
        ok: false,
        message: data?.error?.message || `Facebook API error (${res.status})`,
      };
    }
    return {
      ok: true,
      pageName: data.name,
      message: `Connected to Page: ${data.name} (${data.id})`,
    };
  } catch (err: any) {
    return { ok: false, message: err?.message || 'Network error connecting to Facebook' };
  }
}

export interface FbScheduleInputItem {
  galleryItemId: string;
  type?: 'card' | 'reel';
  filePath: string;
  quoteId?: string | null;
  caption?: string;
}

export async function scheduleBatchToFacebook(params: {
  items: FbScheduleInputItem[];
  startDate: string; // YYYY-MM-DD
  postsPerDay: number;
  times: string[]; // e.g. ["09:00", "14:00", "20:00"]
  defaultHashtags?: string;
  onProgress?: (data: { current: number; total: number; percent: number; message: string }) => void;
}): Promise<{
  scheduled: number;
  failed: number;
  results: Array<{ galleryItemId: string; ok: boolean; scheduledAt?: string; fbPostId?: string; error?: string }>;
}> {
  const settings = getSettings(true);
  const pageId = settings.fbPageId.trim();
  const token = settings.fbPageAccessToken.trim();

  if (!pageId || !token) {
    throw new Error('Facebook Page ID or Page Access Token is not configured in Settings.');
  }

  const perDay = Math.max(1, Math.min(20, params.postsPerDay || 3));
  const cleanTimes = (params.times.length > 0 ? params.times : ['09:00', '14:00', '20:00']).map((t) => {
    const m = String(t).trim().match(/^(\d{1,2}):(\d{1,2})$/);
    if (!m) return '12:00';
    const hh = String(Math.min(23, Math.max(0, Number(m[1])))).padStart(2, '0');
    const mm = String(Math.min(59, Math.max(0, Number(m[2])))).padStart(2, '0');
    return `${hh}:${mm}`;
  });

  // Ensure we are using a Page Access Token (auto-exchange if a User Token was saved)
  let effectiveToken = token;
  let resolvedAsPage = false;

  try {
    const pageDirectRes = await fetch(
      `${GRAPH_BASE}/${encodeURIComponent(pageId)}?fields=id,name,access_token&access_token=${encodeURIComponent(token)}`
    );
    if (pageDirectRes.ok) {
      const pageDirect = (await pageDirectRes.json()) as any;
      if (pageDirect?.access_token) {
        effectiveToken = String(pageDirect.access_token);
        resolvedAsPage = true;
      }
    }
  } catch {}

  if (!resolvedAsPage) {
    try {
      const acctRes = await fetch(
        `${GRAPH_BASE}/me/accounts?fields=id,access_token&access_token=${encodeURIComponent(token)}`
      );
      if (acctRes.ok) {
        const acctData = (await acctRes.json()) as any;
        const match = Array.isArray(acctData?.data)
          ? acctData.data.find((p: any) => String(p.id) === pageId)
          : null;
        if (match?.access_token) {
          effectiveToken = String(match.access_token);
          resolvedAsPage = true;
        }
      }
    } catch {}
  }

  // Verify effectiveToken belongs to the Page (not a personal User profile)
  try {
    const meRes = await fetch(
      `${GRAPH_BASE}/me?fields=id,name,category&access_token=${encodeURIComponent(effectiveToken)}`
    );
    if (meRes.ok) {
      const meData = (await meRes.json()) as any;
      if (!meData?.category && !resolvedAsPage) {
        throw new Error(
          `ID "${pageId}" is using a User Token instead of a Page Access Token. In Settings: paste your token, click "Load My Pages", pick your Facebook Page, and click "Save Settings".`
        );
      }
    }
  } catch (err: any) {
    if (err?.message?.includes('Load My Pages')) throw err;
  }

  const results: Array<{
    galleryItemId: string;
    ok: boolean;
    scheduledAt?: string;
    fbPostId?: string;
    error?: string;
  }> = [];

  let scheduled = 0;
  let failed = 0;
  const nowSec = Math.floor(Date.now() / 1000);
  const minScheduleSec = nowSec + 12 * 60; // Meta requires >= 10 minutes in the future
  const maxScheduleSec = nowSec + 29 * 86400; // Meta allows up to 30 days in the future

  for (let i = 0; i < params.items.length; i++) {
    const item = params.items[i];
    const isReelItem = item.type === 'reel' || /\.(mp4|mov)$/i.test(item.filePath);
    const startPct = Math.max(1, Math.round((i / params.items.length) * 100));
    params.onProgress?.({
      current: i + 1,
      total: params.items.length,
      percent: startPct,
      message: `Uploading ${isReelItem ? 'reel' : 'card'} ${i + 1} of ${params.items.length}...`,
    });
    const dayOffset = Math.floor(i / perDay);
    const slotIdx = i % perDay;
    const timeStr = cleanTimes[slotIdx % cleanTimes.length] || '12:00';

    const baseDate = new Date(`${params.startDate}T${timeStr}:00`);
    if (Number.isNaN(baseDate.getTime())) {
      failed++;
      results.push({
        galleryItemId: item.galleryItemId,
        ok: false,
        error: `Invalid date/time: ${params.startDate} ${timeStr}`,
      });
      continue;
    }
    baseDate.setDate(baseDate.getDate() + dayOffset);

    let unixTime = Math.floor(baseDate.getTime() / 1000);
    if (unixTime < minScheduleSec) {
      unixTime = minScheduleSec + i * 60;
    }

    if (unixTime > maxScheduleSec) {
      failed++;
      results.push({
        galleryItemId: item.galleryItemId,
        ok: false,
        error: 'Scheduled time exceeds Facebook 30-day limit.',
      });
      continue;
    }

    try {
      const absPath = resolveAssetPath(item.filePath);
      if (!absPath || !fs.existsSync(absPath)) {
        throw new Error('Exported image file not found on disk.');
      }

      let caption = item.caption?.trim() || '';
      if (!caption && item.quoteId) {
        const q = getQuote(item.quoteId);
        if (q) {
          caption = [q.caption || q.text, q.hashtags || params.defaultHashtags || ''].filter(Boolean).join('\n\n');
        }
      }
      if (!caption && params.defaultHashtags) {
        caption = params.defaultHashtags;
      }

      const buf = fs.readFileSync(absPath);
      const ext = path.extname(absPath).toLowerCase();
      const isVideo = item.type === 'reel' || ext === '.mp4' || ext === '.mov';
      const mime = isVideo
        ? 'video/mp4'
        : ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : ext === '.webp'
        ? 'image/webp'
        : 'image/png';

      const form = new FormData();
      form.append('source', new Blob([buf], { type: mime }), path.basename(absPath));
      if (caption) form.append(isVideo ? 'description' : 'caption', caption);
      form.append('published', 'false');
      form.append('scheduled_publish_time', String(unixTime));
      form.append('access_token', effectiveToken);

      const endpoint = isVideo
        ? `${GRAPH_VIDEO_BASE}/${encodeURIComponent(pageId)}/videos`
        : `${GRAPH_BASE}/${encodeURIComponent(pageId)}/photos`;

      const res = await fetchWithTimeout(
        endpoint,
        {
          method: 'POST',
          body: form,
        },
        90_000
      );
      const data = (await res.json()) as any;
      if (!res.ok || data?.error) {
        throw new Error(data?.error?.message || `Facebook API error (${res.status})`);
      }

      const schedDate = new Date(unixTime * 1000);
      const dateStr = schedDate.toISOString().slice(0, 10);
      const hhmm = `${String(schedDate.getHours()).padStart(2, '0')}:${String(schedDate.getMinutes()).padStart(2, '0')}`;

      upsertPlannerItem({
        id: uuidv4(),
        date: dateStr,
        time: hhmm,
        platform: 'Facebook',
        quoteId: item.quoteId || null,
        galleryItemId: null,
        status: 'ready',
        notes: `FB Scheduled (ID: ${data.id})`,
        notified: false,
        createdAt: new Date().toISOString(),
      });

      // Automatically remove scheduled card from Gallery & move file to Recycle Bin
      deleteGalleryItems([item.galleryItemId]);
      if (absPath && fs.existsSync(absPath)) {
        try {
          await shell.trashItem(absPath);
        } catch {
          try { fs.unlinkSync(absPath); } catch {}
        }
      }

      scheduled++;
      results.push({
        galleryItemId: item.galleryItemId,
        ok: true,
        scheduledAt: `${dateStr} ${hhmm}`,
        fbPostId: data.id,
      });
      params.onProgress?.({
        current: i + 1,
        total: params.items.length,
        percent: Math.round(((i + 1) / params.items.length) * 100),
        message: `Scheduled ${i + 1} of ${params.items.length}...`,
      });
    } catch (err: any) {
      failed++;
      results.push({
        galleryItemId: item.galleryItemId,
        ok: false,
        error: err?.message || 'Failed',
      });
      params.onProgress?.({
        current: i + 1,
        total: params.items.length,
        percent: Math.round(((i + 1) / params.items.length) * 100),
        message: `Item ${i + 1} failed (${err?.message || 'error'})`,
      });
    }
  }

  params.onProgress?.({
    current: params.items.length,
    total: params.items.length,
    percent: 100,
    message: `Done: ${scheduled} scheduled${failed > 0 ? `, ${failed} failed` : ''}`,
  });

  return { scheduled, failed, results };
}
