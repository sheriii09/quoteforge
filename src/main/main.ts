import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  nativeImage,
  Notification,
  protocol,
  shell,
} from 'electron';
import AdmZip from 'adm-zip';
import { autoUpdater } from 'electron-updater';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import {
  autoHighlightAI,
  generateBackgroundAI,
  generateCaptionAI,
  generateQuotesAI,
  testGeminiConnection,
  transformQuoteAI,
} from './ai';
import {
  closeDatabase,
  deleteBackground,
  deleteBrand,
  deleteCustomFont,
  deleteGalleryItems,
  deletePlannerItem,
  deleteQuotes,
  deleteTemplate,
  getDashboardStats,
  getGalleryItemsByIds,
  getSettings,
  initDatabase,
  insertCustomFont,
  insertGalleryItem,
  insertQuote,
  listBackgrounds,
  listBrands,
  listCustomFonts,
  listGallery,
  listPlannerItems,
  listQuotes,
  listTemplates,
  markQuotesUsed,
  saveSettings,
  toggleGalleryFavorite,
  updateQuote,
  upsertBackground,
  upsertBrand,
  upsertPlannerItem,
  upsertTemplate,
} from './database';
import { fetchFacebookPages, scheduleBatchToFacebook, testFacebookConnection } from './facebook';
import { renderReelVideo } from './ffmpeg';
import { getAppPaths, resolveAssetPath, toRelativeAssetPath } from './paths';

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'qf-asset',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

let mainWindow: BrowserWindow | null = null;
let reminderTimer: NodeJS.Timeout | null = null;
let lastUpdaterStatus: { status: string; message?: string; version?: string; percent?: number } = { status: 'idle' };

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const map: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.mp4': 'video/mp4',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ttf': 'font/ttf',
    '.otf': 'font/otf',
    '.woff2': 'font/woff2',
  };
  return map[ext] || 'application/octet-stream';
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    backgroundColor: '#0a0b0e',
    title: 'QuoteForge',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  if (process.env.QF_SMOKE_TEST === '1') {
    mainWindow.webContents.once('did-finish-load', async () => {
      try {
        const result = await mainWindow!.webContents.executeJavaScript(`
          (async () => {
            const api = window.quoteforge;
            const quotes = await api.quotes.list();
            const bgs = await api.backgrounds.list();
            const tpls = await api.templates.list();
            const brands = await api.brands.list();
            const refQuote = quotes.find(q => q.text.includes('Pure soul'));

            // Create a valid 64x64 PNG via offscreen canvas for card export & FFmpeg reel test
            const c = document.createElement('canvas');
            c.width = 540;
            c.height = 675;
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#12100e';
            ctx.fillRect(0, 0, 540, 675);
            ctx.fillStyle = '#E5B84B';
            ctx.font = 'bold 28px Georgia';
            ctx.fillText('Pure soul always wins in the end.', 40, 320);
            const pngUrl = c.toDataURL('image/png');

            // 1. Export single card PNG
            const cardRes = await api.gallery.saveCardExport({
              dataUrl: pngUrl,
              filename: 'smoke-ref-card',
              format: 'png',
              quoteId: refQuote ? refQuote.id : null,
              width: 540,
              height: 675,
              projectState: JSON.stringify({ quoteId: refQuote?.id, text: refQuote?.text || '', highlights: refQuote?.highlights || [] })
            });

            // 2. Batch export 5 quotes
            for (let i = 0; i < 5; i++) {
              const q = quotes[i];
              await api.gallery.saveCardExport({
                dataUrl: pngUrl,
                filename: 'smoke-batch-' + (i + 1),
                format: 'png',
                quoteId: q.id,
                width: 540,
                height: 675
              });
            }

            // 3. Render 1 MP4 reel via bundled ffmpeg-static
            const fgCanvas = document.createElement('canvas');
            fgCanvas.width = 540;
            fgCanvas.height = 960;
            const fgCtx = fgCanvas.getContext('2d');
            fgCtx.fillStyle = '#E5B84B';
            fgCtx.font = 'bold 24px Georgia';
            fgCtx.fillText('Pure soul', 180, 480);
            const reelRes = await api.reel.render({
              bgPngBase64: pngUrl,
              fgPngBase64: fgCanvas.toDataURL('image/png'),
              width: 540,
              height: 960,
              duration: 5,
              motion: 'zoom-in',
              textAnimation: 'fade-in',
              animSpeed: 1,
              particles: 'none',
              particleIntensity: 0,
              filename: 'smoke-reel.mp4',
              quoteId: refQuote ? refQuote.id : null
            });

            // 4. Planner upsert
            const planItem = await api.planner.upsert({
              date: new Date().toISOString().slice(0, 10),
              time: '18:00',
              platform: 'Instagram',
              quoteId: refQuote ? refQuote.id : null,
              status: 'ready',
              notes: 'Smoke test scheduled post',
              notified: false
            });

            // 5. Offline caption & AI graceful error check
            let aiGracefulError = false;
            try {
              await api.ai.generateQuotes({ niche: 'life', tone: 'deep', language: 'English', count: 1 });
            } catch (e) {
              aiGracefulError = String(e.message || e).includes('NO_API_KEY');
            }

            const stats = await api.dashboard.stats();
            const gallery = await api.gallery.list();
            return {
              ok: true,
              quotesCount: quotes.length,
              bgsCount: bgs.length,
              tplsCount: tpls.length,
              brandsCount: brands.length,
              hasKhamoshAlfaaz: brands.some(b => b.name === 'Khamosh Alfaaz'),
              hasRefQuote: Boolean(refQuote),
              cardExported: Boolean(cardRes.outPath),
              reelExported: Boolean(reelRes.outPath),
              plannerSaved: Boolean(planItem.id),
              aiGracefulError,
              stats,
              galleryCount: gallery.length
            };
          })()
        `);
        console.log('SMOKE_RESULT:', JSON.stringify(result, null, 2));
        const passed =
          result.ok &&
          result.quotesCount >= 30 &&
          result.bgsCount >= 20 &&
          result.tplsCount >= 12 &&
          result.hasKhamoshAlfaaz &&
          result.hasRefQuote &&
          result.cardExported &&
          result.reelExported &&
          result.plannerSaved &&
          result.aiGracefulError &&
          result.galleryCount >= 7;
        app.exit(passed ? 0 : 1);
      } catch (err) {
        console.error('SMOKE_ERROR:', err);
        app.exit(1);
      }
    });
  }
}

function startPlannerReminderLoop(): void {
  if (reminderTimer) clearInterval(reminderTimer);
  reminderTimer = setInterval(() => {
    try {
      const now = new Date();
      const dateStr = now.toISOString().slice(0, 10);
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const items = listPlannerItems();
      for (const item of items) {
        if (
          !item.notified &&
          (item.status === 'planned' || item.status === 'ready') &&
          item.date === dateStr &&
          item.time <= timeStr
        ) {
          if (Notification.isSupported()) {
            new Notification({
              title: `QuoteForge Reminder (${item.platform})`,
              body: item.notes || 'You have a scheduled quote post ready!',
            }).show();
          }
          upsertPlannerItem({ ...item, notified: true });
        }
      }
    } catch {
      // Ignore background timer errors
    }
  }, 60_000);
}

app.whenReady().then(() => {
  getAppPaths();
  initDatabase();

  protocol.handle('qf-asset', async (request) => {
    try {
      const url = new URL(request.url);
      const encoded = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
      const absPath = resolveAssetPath(encoded);
      if (!absPath || !fs.existsSync(absPath)) {
        return new Response('Not found', { status: 404 });
      }
      const data = fs.readFileSync(absPath);
      return new Response(data, {
        status: 200,
        headers: {
          'Content-Type': getMimeType(absPath),
          'Access-Control-Allow-Origin': '*',
        },
      });
    } catch (err: any) {
      return new Response(err?.message || 'Error', { status: 500 });
    }
  });

  registerIpcHandlers();
  setupAutoUpdater();
  createWindow();
  startPlannerReminderLoop();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (reminderTimer) clearInterval(reminderTimer);
  try {
    const s = getSettings(false);
    if (s.autoBackup) {
      createBackupZipSync();
    }
  } catch {}
  closeDatabase();
  if (process.platform !== 'darwin') app.quit();
});

function setupAutoUpdater(): void {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  const sendStatus = (payload: { status: string; message?: string; version?: string; percent?: number }) => {
    lastUpdaterStatus = payload;
    mainWindow?.webContents.send('updater:status', payload);
  };

  autoUpdater.on('checking-for-update', () => {
    sendStatus({ status: 'checking', message: 'Checking for updates...' });
  });
  autoUpdater.on('update-available', (info) => {
    sendStatus({ status: 'available', version: info.version, message: `Downloading v${info.version} in background...` });
  });
  autoUpdater.on('update-not-available', (info) => {
    sendStatus({
      status: 'up-to-date',
      version: info?.version || app.getVersion(),
      message: `Up to date on GitHub release v${info?.version || app.getVersion()}.`,
    });
  });
  autoUpdater.on('download-progress', (prog) => {
    sendStatus({
      status: 'downloading',
      percent: Math.round(prog.percent || 0),
      message: `Downloading update: ${Math.round(prog.percent || 0)}%`,
    });
  });
  autoUpdater.on('update-downloaded', (info) => {
    sendStatus({
      status: 'downloaded',
      version: info.version,
      percent: 100,
      message: `Update v${info.version} ready! Restart to apply.`,
    });
  });
  autoUpdater.on('error', (err) => {
    sendStatus({ status: 'error', message: err?.message || 'Update check failed' });
  });

  if (app.isPackaged) {
    setTimeout(() => {
      try {
        const s = getSettings(false);
        if (!s.autoUpdateEnabled) return;
        if (s.updateFeedUrl?.trim()) {
          autoUpdater.setFeedURL({ provider: 'generic', url: s.updateFeedUrl.trim() });
        }
        autoUpdater.checkForUpdatesAndNotify().catch(() => {});
      } catch {}
    }, 5000);
  }
}

function createBackupZipSync(destPath?: string): string {
  const { userData, dbPath, assetsDir, backupsDir } = getAppPaths();
  const target =
    destPath || path.join(backupsDir, `quoteforge-backup-${new Date().toISOString().slice(0, 10)}.zip`);
  const zip = new AdmZip();
  if (fs.existsSync(dbPath)) {
    zip.addLocalFile(dbPath);
  }
  if (fs.existsSync(assetsDir)) {
    zip.addLocalFolder(assetsDir, 'assets');
  }
  zip.writeZip(target);
  return target;
}

function registerIpcHandlers(): void {
  // Dashboard
  ipcMain.handle('dashboard:stats', () => getDashboardStats());

  // Quotes
  ipcMain.handle('quotes:list', () => listQuotes());
  ipcMain.handle('quotes:add', (_, q) => {
    const now = new Date().toISOString();
    const item = {
      ...q,
      id: q.id || uuidv4(),
      createdAt: q.createdAt || now,
      updatedAt: now,
    };
    insertQuote(item);
    return item;
  });
  ipcMain.handle('quotes:addBulk', (_, items: any[]) => {
    const now = new Date().toISOString();
    const created = items.map((q) => {
      const item = {
        ...q,
        id: q.id || uuidv4(),
        createdAt: q.createdAt || now,
        updatedAt: now,
      };
      insertQuote(item);
      return item;
    });
    return created;
  });
  ipcMain.handle('quotes:update', (_, q) => {
    updateQuote(q);
    return q;
  });
  ipcMain.handle('quotes:delete', (_, ids: string[]) => deleteQuotes(ids));
  ipcMain.handle('quotes:markUsed', (_, ids: string[], status = 'used') => markQuotesUsed(ids, status));

  ipcMain.handle('quotes:importFile', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Import Quotes (.txt, .csv, .json)',
      filters: [{ name: 'Quote Files', extensions: ['txt', 'csv', 'json'] }],
      properties: ['openFile'],
    });
    if (res.canceled || !res.filePaths[0]) return { imported: 0, quotes: [] };

    const file = res.filePaths[0];
    const ext = path.extname(file).toLowerCase();
    const content = fs.readFileSync(file, 'utf8');
    const now = new Date().toISOString();
    const imported: any[] = [];

    if (ext === '.json') {
      const parsed = JSON.parse(content);
      const arr = Array.isArray(parsed) ? parsed : parsed.quotes || [];
      for (const row of arr) {
        const text = typeof row === 'string' ? row : row.text;
        if (!text?.trim()) continue;
        const q = {
          id: uuidv4(),
          text: text.trim(),
          author: row.author || '',
          language: row.language || 'English',
          category: row.category || 'Life',
          tags: Array.isArray(row.tags) ? row.tags : ['Life'],
          favorite: Boolean(row.favorite),
          status: 'unused' as const,
          highlights: Array.isArray(row.highlights) ? row.highlights : [],
          caption: row.caption || '',
          hashtags: row.hashtags || '',
          createdAt: now,
          updatedAt: now,
        };
        insertQuote(q);
        imported.push(q);
      }
    } else if (ext === '.csv') {
      const lines = content.split(/\r?\n/).filter((l) => l.trim());
      for (let i = 0; i < lines.length; i++) {
        if (i === 0 && lines[0].toLowerCase().includes('text')) continue;
        const cols = parseCsvLine(lines[i]);
        const text = cols[0]?.trim();
        if (!text) continue;
        const q = {
          id: uuidv4(),
          text,
          author: cols[1]?.trim() || '',
          language: (cols[2]?.trim() as any) || 'English',
          category: cols[3]?.trim() || 'Life',
          tags: cols[4] ? cols[4].split(';').map((t) => t.trim()).filter(Boolean) : [cols[3]?.trim() || 'Life'],
          favorite: false,
          status: 'unused' as const,
          highlights: [],
          caption: cols[5]?.trim() || '',
          hashtags: cols[6]?.trim() || '',
          createdAt: now,
          updatedAt: now,
        };
        insertQuote(q);
        imported.push(q);
      }
    } else {
      const lines = content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      for (const text of lines) {
        const q = {
          id: uuidv4(),
          text,
          author: '',
          language: 'English' as const,
          category: 'Life',
          tags: ['Life'],
          favorite: false,
          status: 'unused' as const,
          highlights: [],
          caption: '',
          hashtags: '',
          createdAt: now,
          updatedAt: now,
        };
        insertQuote(q);
        imported.push(q);
      }
    }

    return { imported: imported.length, quotes: imported };
  });

  ipcMain.handle('quotes:exportFile', async (_, format: 'csv' | 'json') => {
    const quotes = listQuotes();
    const res = await dialog.showSaveDialog({
      title: `Export Quotes (${format.toUpperCase()})`,
      defaultPath: `quoteforge-library.${format}`,
      filters: [{ name: format.toUpperCase(), extensions: [format] }],
    });
    if (res.canceled || !res.filePath) return null;

    if (format === 'json') {
      fs.writeFileSync(res.filePath, JSON.stringify(quotes, null, 2), 'utf8');
    } else {
      const header = 'text,author,language,category,tags,status,caption,hashtags';
      const rows = quotes.map((q) =>
        [
          csvEsc(q.text),
          csvEsc(q.author),
          csvEsc(q.language),
          csvEsc(q.category),
          csvEsc(q.tags.join(';')),
          csvEsc(q.status),
          csvEsc(q.caption),
          csvEsc(q.hashtags),
        ].join(',')
      );
      fs.writeFileSync(res.filePath, [header, ...rows].join('\n'), 'utf8');
    }
    return res.filePath;
  });

  // Brands
  ipcMain.handle('brands:list', () => listBrands());
  ipcMain.handle('brands:upsert', (_, b) => {
    const item = { ...b, id: b.id || uuidv4() };
    upsertBrand(item);
    return item;
  });
  ipcMain.handle('brands:delete', (_, id: string) => deleteBrand(id));
  ipcMain.handle('brands:uploadIcon', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Select Brand Logo / Icon (PNG/SVG)',
      filters: [{ name: 'Images', extensions: ['png', 'svg', 'jpg', 'webp'] }],
      properties: ['openFile'],
    });
    if (res.canceled || !res.filePaths[0]) return null;
    const { brandsDir } = getAppPaths();
    const src = res.filePaths[0];
    const dest = path.join(brandsDir, `brand-${Date.now()}${path.extname(src)}`);
    fs.copyFileSync(src, dest);
    return toRelativeAssetPath(dest);
  });

  // Backgrounds
  ipcMain.handle('backgrounds:list', () => listBackgrounds());
  ipcMain.handle('backgrounds:uploadFiles', async (_, filePaths?: string[], folder = 'Uploaded') => {
    let files = filePaths;
    if (!files || files.length === 0) {
      const res = await dialog.showOpenDialog({
        title: 'Upload Background Images',
        filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'svg'] }],
        properties: ['openFile', 'multiSelections'],
      });
      if (res.canceled) return [];
      files = res.filePaths;
    }

    const { backgroundsDir } = getAppPaths();
    const added: any[] = [];
    for (const src of files) {
      if (!fs.existsSync(src)) continue;
      const ext = path.extname(src).toLowerCase();
      if (!['.png', '.jpg', '.jpeg', '.webp', '.svg'].includes(ext)) continue;
      const dest = path.join(backgroundsDir, `bg-${Date.now()}-${Math.floor(Math.random() * 1000)}${ext}`);
      fs.copyFileSync(src, dest);
      const item = {
        id: uuidv4(),
        name: path.basename(src, ext),
        filePath: toRelativeAssetPath(dest),
        folder,
        tags: [folder.toLowerCase()],
        favorite: false,
        width: 1080,
        height: 1350,
        isBuiltin: false,
        createdAt: new Date().toISOString(),
      };
      upsertBackground(item);
      added.push(item);
    }
    return added;
  });

  ipcMain.handle('backgrounds:importFolder', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Import Entire Background Folder',
      properties: ['openDirectory'],
    });
    if (res.canceled || !res.filePaths[0]) return [];
    const dir = res.filePaths[0];
    const folderName = path.basename(dir);
    const entries = fs.readdirSync(dir);
    const imagePaths = entries
      .filter((e) => /\.(png|jpe?g|webp|svg)$/i.test(e))
      .map((e) => path.join(dir, e));

    const { backgroundsDir } = getAppPaths();
    const added: any[] = [];
    for (const src of imagePaths) {
      const ext = path.extname(src).toLowerCase();
      const dest = path.join(backgroundsDir, `bg-${Date.now()}-${Math.floor(Math.random() * 1000)}${ext}`);
      fs.copyFileSync(src, dest);
      const item = {
        id: uuidv4(),
        name: path.basename(src, ext),
        filePath: toRelativeAssetPath(dest),
        folder: folderName,
        tags: [folderName.toLowerCase()],
        favorite: false,
        width: 1080,
        height: 1350,
        isBuiltin: false,
        createdAt: new Date().toISOString(),
      };
      upsertBackground(item);
      added.push(item);
    }
    return added;
  });

  ipcMain.handle('backgrounds:update', (_, bg) => {
    upsertBackground(bg);
    return bg;
  });
  ipcMain.handle('backgrounds:delete', (_, id: string) => deleteBackground(id));

  // Templates
  ipcMain.handle('templates:list', () => listTemplates());
  ipcMain.handle('templates:upsert', (_, t) => {
    const item = {
      ...t,
      id: t.id || uuidv4(),
      createdAt: t.createdAt || new Date().toISOString(),
    };
    upsertTemplate(item);
    return item;
  });
  ipcMain.handle('templates:delete', (_, id: string) => deleteTemplate(id));
  ipcMain.handle('templates:exportTemplate', async (_, t) => {
    const res = await dialog.showSaveDialog({
      title: 'Export Template (.qft)',
      defaultPath: `${t.name.replace(/[^a-z0-9-_]/gi, '_')}.qft`,
      filters: [{ name: 'QuoteForge Template', extensions: ['qft', 'json'] }],
    });
    if (res.canceled || !res.filePath) return null;
    fs.writeFileSync(res.filePath, JSON.stringify(t, null, 2), 'utf8');
    return res.filePath;
  });
  ipcMain.handle('templates:importTemplate', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Import Template (.qft)',
      filters: [{ name: 'QuoteForge Template', extensions: ['qft', 'json'] }],
      properties: ['openFile'],
    });
    if (res.canceled || !res.filePaths[0]) return null;
    const raw = JSON.parse(fs.readFileSync(res.filePaths[0], 'utf8'));
    const item = {
      ...raw,
      id: uuidv4(),
      isBuiltin: false,
      createdAt: new Date().toISOString(),
    };
    upsertTemplate(item);
    return item;
  });

  // Gallery & Card Export
  ipcMain.handle('gallery:list', () => listGallery());
  ipcMain.handle(
    'gallery:saveCardExport',
    (
      _,
      payload: {
        dataUrl: string;
        outputFolder?: string;
        filename: string;
        format: 'png' | 'jpg' | 'webp';
        quoteId?: string | null;
        templateId?: string | null;
        width: number;
        height: number;
        tags?: string[];
        projectState?: string | null;
      }
    ) => {
      const { exportsDir } = getAppPaths();
      const targetDir = payload.outputFolder || exportsDir;
      if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

      const cleanBase64 = payload.dataUrl.replace(/^data:image\/\w+;base64,/, '');
      const ext = payload.format === 'jpg' ? 'jpg' : payload.format;
      const safeName = payload.filename.replace(/[<>:"/\\|?*]+/g, '_');
      let outPath = path.join(targetDir, `${safeName}.${ext}`);
      if (fs.existsSync(outPath)) {
        outPath = path.join(targetDir, `${safeName}-${Date.now()}.${ext}`);
      }
      fs.writeFileSync(outPath, Buffer.from(cleanBase64, 'base64'));

      const item = {
        id: uuidv4(),
        type: 'card' as const,
        filePath: toRelativeAssetPath(outPath),
        thumbnailPath: toRelativeAssetPath(outPath),
        quoteId: payload.quoteId || null,
        templateId: payload.templateId || null,
        width: payload.width,
        height: payload.height,
        format: ext,
        tags: payload.tags || [],
        favorite: false,
        projectState: payload.projectState || null,
        createdAt: new Date().toISOString(),
      };
      insertGalleryItem(item);
      if (payload.quoteId) {
        markQuotesUsed([payload.quoteId], 'used');
      }
      return { item, outPath };
    }
  );
  ipcMain.handle('gallery:toggleFavorite', (_, id: string, fav: boolean) => toggleGalleryFavorite(id, fav));
  ipcMain.handle('gallery:delete', async (_, ids: string[], deleteFromDisk = false) => {
    if (deleteFromDisk && ids.length > 0) {
      const items = getGalleryItemsByIds(ids);
      for (const item of items) {
        const targets = new Set<string>([item.filePath, ...(item.thumbnailPath ? [item.thumbnailPath] : [])]);
        for (const rel of targets) {
          const abs = resolveAssetPath(rel);
          if (abs && fs.existsSync(abs)) {
            try {
              await shell.trashItem(abs);
            } catch {
              try { fs.unlinkSync(abs); } catch {}
            }
          }
        }
      }
    }
    deleteGalleryItems(ids);
  });
  ipcMain.handle('gallery:copyToClipboard', (_, filePath: string) => {
    const abs = resolveAssetPath(filePath);
    if (!fs.existsSync(abs)) return false;
    const img = nativeImage.createFromPath(abs);
    clipboard.writeImage(img);
    return true;
  });
  ipcMain.on('gallery:startDrag', (event, filePath: string) => {
    const abs = resolveAssetPath(filePath);
    if (fs.existsSync(abs)) {
      const icon = nativeImage.createFromPath(abs).resize({ width: 96 });
      event.sender.startDrag({ file: abs, icon });
    }
  });
  ipcMain.handle('gallery:openFileLocation', (_, filePath: string) => {
    const abs = resolveAssetPath(filePath);
    if (fs.existsSync(abs)) {
      shell.showItemInFolder(abs);
      return true;
    }
    return false;
  });

  // Planner
  ipcMain.handle('planner:list', () => listPlannerItems());
  ipcMain.handle('planner:upsert', (_, p) => {
    const item = { ...p, id: p.id || uuidv4(), createdAt: p.createdAt || new Date().toISOString() };
    upsertPlannerItem(item);
    return item;
  });
  ipcMain.handle('planner:delete', (_, id: string) => deletePlannerItem(id));
  ipcMain.handle('planner:exportCsv', async () => {
    const items = listPlannerItems();
    const res = await dialog.showSaveDialog({
      title: 'Export Content Plan (.csv)',
      defaultPath: 'quoteforge-planner.csv',
      filters: [{ name: 'CSV', extensions: ['csv'] }],
    });
    if (res.canceled || !res.filePath) return null;
    const header = 'date,time,platform,status,quoteId,notes';
    const rows = items.map((i) =>
      [i.date, i.time, i.platform, i.status, i.quoteId || '', csvEsc(i.notes)].join(',')
    );
    fs.writeFileSync(res.filePath, [header, ...rows].join('\n'), 'utf8');
    return res.filePath;
  });

  // Fonts
  ipcMain.handle('fonts:list', () => listCustomFonts());
  ipcMain.handle('fonts:upload', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Upload Custom Font (.ttf / .otf)',
      filters: [{ name: 'Fonts', extensions: ['ttf', 'otf', 'woff2'] }],
      properties: ['openFile'],
    });
    if (res.canceled || !res.filePaths[0]) return null;
    const { fontsDir } = getAppPaths();
    const src = res.filePaths[0];
    const ext = path.extname(src);
    const base = path.basename(src, ext);
    const dest = path.join(fontsDir, `${base}-${Date.now()}${ext}`);
    fs.copyFileSync(src, dest);
    const item = {
      id: uuidv4(),
      name: base,
      family: base.replace(/[^a-zA-Z0-9\s]/g, ' ').trim() || 'CustomFont',
      filePath: toRelativeAssetPath(dest),
      createdAt: new Date().toISOString(),
    };
    insertCustomFont(item);
    return item;
  });
  ipcMain.handle('fonts:delete', (_, id: string) => deleteCustomFont(id));

  // AI
  ipcMain.handle('ai:testConnection', (_, key?: string) => testGeminiConnection(key));
  ipcMain.handle('ai:generateQuotes', (_, params) => generateQuotesAI(params));
  ipcMain.handle('ai:transformQuote', (_, params) => transformQuoteAI(params));
  ipcMain.handle('ai:autoHighlight', (_, text: string) => autoHighlightAI(text));
  ipcMain.handle('ai:generateCaption', (_, params) => generateCaptionAI(params));
  ipcMain.handle('ai:generateBackground', (_, params) => generateBackgroundAI(params));

  // Reel / FFmpeg
  ipcMain.handle('reel:pickAudio', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Select Background Music (.mp3 / .wav)',
      filters: [{ name: 'Audio', extensions: ['mp3', 'wav', 'm4a', 'aac'] }],
      properties: ['openFile'],
    });
    if (res.canceled || !res.filePaths[0]) return null;
    return res.filePaths[0];
  });
  ipcMain.handle('reel:listMusic', () => {
    const { musicDir } = getAppPaths();
    if (!fs.existsSync(musicDir)) return [];
    return fs
      .readdirSync(musicDir)
      .filter((f) => /\.(mp3|wav|m4a|aac)$/i.test(f))
      .map((f) => ({ name: f, path: path.join(musicDir, f) }));
  });
  ipcMain.handle('reel:render', async (_, opts) => {
    const { exportsDir } = getAppPaths();
    const outDir = opts.outputFolder || exportsDir;
    const filename = opts.filename || `reel-${Date.now()}.mp4`;
    const outPath = path.join(outDir, filename.endsWith('.mp4') ? filename : `${filename}.mp4`);

    await renderReelVideo({
      ...opts,
      outputPath: outPath,
      onProgress: (percent, message) => {
        mainWindow?.webContents.send('reel:progress', { percent, message });
      },
    });

    const item = {
      id: uuidv4(),
      type: 'reel' as const,
      filePath: toRelativeAssetPath(outPath),
      thumbnailPath: null,
      quoteId: opts.quoteId || null,
      templateId: opts.templateId || null,
      width: opts.width,
      height: opts.height,
      format: 'mp4',
      tags: opts.tags || ['reel'],
      favorite: false,
      projectState: opts.projectState || null,
      createdAt: new Date().toISOString(),
    };
    insertGalleryItem(item);
    if (opts.quoteId) {
      markQuotesUsed([opts.quoteId], 'used');
    }
    return { item, outPath };
  });

  // Settings & Backup
  ipcMain.handle('settings:get', () => getSettings(false));
  ipcMain.handle('settings:save', (_, partial) => saveSettings(partial));
  ipcMain.handle('settings:pickFolder', async () => {
    const res = await dialog.showOpenDialog({ properties: ['openDirectory'] });
    return res.canceled ? null : res.filePaths[0];
  });
  ipcMain.handle('settings:clearCache', () => {
    const { tempDir } = getAppPaths();
    if (fs.existsSync(tempDir)) {
      for (const f of fs.readdirSync(tempDir)) {
        try { fs.unlinkSync(path.join(tempDir, f)); } catch {}
      }
    }
    return true;
  });
  ipcMain.handle('settings:backupZip', async () => {
    const res = await dialog.showSaveDialog({
      title: 'Save QuoteForge Backup (.zip)',
      defaultPath: `quoteforge-backup-${new Date().toISOString().slice(0, 10)}.zip`,
      filters: [{ name: 'ZIP Archive', extensions: ['zip'] }],
    });
    if (res.canceled || !res.filePath) return null;
    return createBackupZipSync(res.filePath);
  });
  ipcMain.handle('settings:restoreZip', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Restore QuoteForge Backup (.zip)',
      filters: [{ name: 'ZIP Archive', extensions: ['zip'] }],
      properties: ['openFile'],
    });
    if (res.canceled || !res.filePaths[0]) return false;
    const { userData } = getAppPaths();
    closeDatabase();
    const zip = new AdmZip(res.filePaths[0]);
    zip.extractAllTo(userData, true);
    initDatabase();
    return true;
  });

  // System
  ipcMain.handle('system:getAppInfo', () => ({
    version: app.getVersion(),
    paths: getAppPaths(),
    platform: process.platform,
  }));
  ipcMain.handle('system:openPath', (_, targetPath: string) => {
    const abs = resolveAssetPath(targetPath);
    return shell.openPath(abs);
  });
  ipcMain.handle('system:writeTextFile', (_, filePath: string, content: string) => {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(filePath, content, 'utf8');
    return true;
  });
  ipcMain.handle('system:showNotification', (_, title: string, body: string) => {
    if (Notification.isSupported()) {
      new Notification({ title, body }).show();
    }
    return true;
  });

  // Auto-Updater
  ipcMain.handle('updater:check', async () => {
    if (!app.isPackaged) {
      return { ok: false, message: 'Auto-update runs only in the packaged .exe build.' };
    }
    if (lastUpdaterStatus.status === 'downloading' || lastUpdaterStatus.status === 'checking') {
      mainWindow?.webContents.send('updater:status', lastUpdaterStatus);
      return { ok: true, message: lastUpdaterStatus.message };
    }
    if (lastUpdaterStatus.status === 'downloaded') {
      mainWindow?.webContents.send('updater:status', lastUpdaterStatus);
      return { ok: true, version: lastUpdaterStatus.version };
    }
    try {
      const s = getSettings(false);
      if (s.updateFeedUrl?.trim()) {
        autoUpdater.setFeedURL({ provider: 'generic', url: s.updateFeedUrl.trim() });
      }
      const res = await autoUpdater.checkForUpdates();
      return { ok: true, version: res?.updateInfo?.version };
    } catch (err: any) {
      return { ok: false, message: err?.message || 'Update check failed' };
    }
  });

  ipcMain.handle('updater:installNow', () => {
    autoUpdater.quitAndInstall(true, true);
    return true;
  });

  ipcMain.handle('updater:getStatus', () => ({
    currentVersion: app.getVersion(),
    ...lastUpdaterStatus,
  }));

  // Facebook Page Auto-Scheduler
  ipcMain.handle('facebook:fetchPages', (_, token?: string) => fetchFacebookPages(token));
  ipcMain.handle('facebook:testConnection', (_, pageId?: string, token?: string) =>
    testFacebookConnection(pageId, token)
  );
  ipcMain.handle('facebook:scheduleBatch', (_, params) =>
    scheduleBatchToFacebook({
      ...params,
      onProgress: (data) => {
        mainWindow?.webContents.send('facebook:progress', data);
      },
    })
  );
}

function csvEsc(val: string): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        result.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
  }
  result.push(cur);
  return result;
}
