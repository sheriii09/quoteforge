import Database from 'better-sqlite3';
import {
  AppSettings,
  BackgroundItem,
  BrandProfile,
  CustomFont,
  DashboardStats,
  GalleryItem,
  PlannerItem,
  Quote,
  TemplateItem,
} from '../shared/types';
import { decryptSecret, encryptSecret } from './crypto';
import { getAppPaths } from './paths';
import { seedInitialData } from './seed';

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!db) {
    throw new Error('Database not initialized');
  }
  return db;
}

export function initDatabase(): Database.Database {
  const { dbPath, exportsDir } = getAppPaths();
  db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  runMigrations(db);
  ensureDefaultSettings(db, exportsDir);
  seedInitialData({
    countQuotes,
    insertQuote,
    upsertBrand,
    upsertBackground,
    upsertTemplate,
  });

  return db;
}

export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
  }
}

function runMigrations(database: Database.Database): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_version (
      version INTEGER PRIMARY KEY
    );
  `);

  const row = database.prepare('SELECT MAX(version) as v FROM schema_version').get() as { v: number | null };
  const currentVersion = row?.v ?? 0;

  if (currentVersion < 1) {
    database.exec(`
      CREATE TABLE IF NOT EXISTS quotes (
        id TEXT PRIMARY KEY,
        text TEXT NOT NULL,
        author TEXT NOT NULL DEFAULT '',
        language TEXT NOT NULL DEFAULT 'English',
        category TEXT NOT NULL DEFAULT 'Life',
        tags TEXT NOT NULL DEFAULT '[]',
        favorite INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'unused',
        highlights TEXT NOT NULL DEFAULT '[]',
        caption TEXT NOT NULL DEFAULT '',
        hashtags TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS brands (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        font_family TEXT NOT NULL,
        color TEXT NOT NULL,
        italic INTEGER NOT NULL DEFAULT 1,
        icon_type TEXT NOT NULL DEFAULT 'pen',
        custom_icon_path TEXT,
        position TEXT NOT NULL DEFAULT 'bottom-center',
        opacity REAL NOT NULL DEFAULT 0.9,
        size INTEGER NOT NULL DEFAULT 28,
        show_dividers INTEGER NOT NULL DEFAULT 1,
        is_default INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS backgrounds (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        file_path TEXT NOT NULL,
        folder TEXT NOT NULL DEFAULT 'General',
        tags TEXT NOT NULL DEFAULT '[]',
        favorite INTEGER NOT NULL DEFAULT 0,
        width INTEGER NOT NULL DEFAULT 1080,
        height INTEGER NOT NULL DEFAULT 1350,
        is_builtin INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS templates (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        is_builtin INTEGER NOT NULL DEFAULT 0,
        thumbnail_data_url TEXT,
        canvas_width INTEGER NOT NULL DEFAULT 1080,
        canvas_height INTEGER NOT NULL DEFAULT 1350,
        bg_rule TEXT NOT NULL DEFAULT 'fixed',
        bg_collection TEXT NOT NULL DEFAULT 'All',
        fixed_bg_id TEXT,
        config TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS gallery (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        file_path TEXT NOT NULL,
        thumbnail_path TEXT,
        quote_id TEXT,
        template_id TEXT,
        width INTEGER NOT NULL,
        height INTEGER NOT NULL,
        format TEXT NOT NULL,
        tags TEXT NOT NULL DEFAULT '[]',
        favorite INTEGER NOT NULL DEFAULT 0,
        project_state TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS planner (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        time TEXT NOT NULL DEFAULT '18:00',
        platform TEXT NOT NULL DEFAULT 'Instagram',
        quote_id TEXT,
        gallery_item_id TEXT,
        status TEXT NOT NULL DEFAULT 'planned',
        notes TEXT NOT NULL DEFAULT '',
        notified INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS custom_fonts (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        family TEXT NOT NULL,
        file_path TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_quotes_status ON quotes(status);
      CREATE INDEX IF NOT EXISTS idx_quotes_lang ON quotes(language);
      CREATE INDEX IF NOT EXISTS idx_planner_date ON planner(date);
      CREATE INDEX IF NOT EXISTS idx_gallery_type ON gallery(type);

      INSERT INTO schema_version (version) VALUES (1);
    `);
  }
}

function ensureDefaultSettings(database: Database.Database, exportsDir: string): void {
  const defaults: Record<string, string> = {
    geminiApiKey: '',
    imageProvider: 'pollinations',
    defaultBrandId: 'brand-khamosh-alfaaz',
    defaultCanvasPreset: 'ig-portrait',
    defaultTemplateId: 'tpl-dark-gold',
    defaultExportFolder: exportsDir,
    namingPattern: '{date}_{index}_{first-words}',
    defaultNiche: 'Deep life reflections & quiet wisdom',
    defaultTone: 'deep',
    defaultLanguage: 'English',
    dailyPackCount: '5',
    dailyPackIncludeReels: 'false',
    dailyPackTemplateId: 'tpl-dark-gold',
    dailyPackBgCollection: 'All',
    theme: 'dark',
    brandVoice: 'Poetic, calm, soulful, minimal, deep emotional resonance.',
    bannedWords: '',
    autoBackup: 'false',
    onboardingCompleted: 'false',
    autoUpdateEnabled: 'true',
    updateFeedUrl: '',
    fbPageId: '',
    fbPageAccessToken: '',
    fbPostsPerDay: '3',
    fbPostTimes: '09:00,14:00,20:00',
  };

  const stmt = database.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(defaults)) {
    stmt.run(k, v);
  }
}

// --- Quotes ---
export function countQuotes(): number {
  const row = getDb().prepare('SELECT COUNT(*) as c FROM quotes').get() as { c: number };
  return row.c;
}

export function listQuotes(): Quote[] {
  const rows = getDb().prepare('SELECT * FROM quotes ORDER BY created_at DESC').all() as any[];
  return rows.map(mapQuoteRow);
}

export function getQuote(id: string): Quote | null {
  const row = getDb().prepare('SELECT * FROM quotes WHERE id = ?').get(id) as any;
  return row ? mapQuoteRow(row) : null;
}

export function insertQuote(q: Quote): void {
  getDb()
    .prepare(
      `INSERT INTO quotes (id, text, author, language, category, tags, favorite, status, highlights, caption, hashtags, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      q.id,
      q.text,
      q.author || '',
      q.language || 'English',
      q.category || 'Life',
      JSON.stringify(q.tags || []),
      q.favorite ? 1 : 0,
      q.status || 'unused',
      JSON.stringify(q.highlights || []),
      q.caption || '',
      q.hashtags || '',
      q.createdAt,
      q.updatedAt
    );
}

export function updateQuote(q: Quote): void {
  getDb()
    .prepare(
      `UPDATE quotes SET text = ?, author = ?, language = ?, category = ?, tags = ?, favorite = ?, status = ?, highlights = ?, caption = ?, hashtags = ?, updated_at = ?
       WHERE id = ?`
    )
    .run(
      q.text,
      q.author || '',
      q.language || 'English',
      q.category || 'Life',
      JSON.stringify(q.tags || []),
      q.favorite ? 1 : 0,
      q.status || 'unused',
      JSON.stringify(q.highlights || []),
      q.caption || '',
      q.hashtags || '',
      new Date().toISOString(),
      q.id
    );
}

export function deleteQuotes(ids: string[]): void {
  if (!ids.length) return;
  const placeholders = ids.map(() => '?').join(',');
  getDb().prepare(`DELETE FROM quotes WHERE id IN (${placeholders})`).run(...ids);
}

export function markQuotesUsed(ids: string[], status: 'used' | 'unused' = 'used'): void {
  if (!ids.length) return;
  const placeholders = ids.map(() => '?').join(',');
  getDb().prepare(`UPDATE quotes SET status = ?, updated_at = ? WHERE id IN (${placeholders})`).run(status, new Date().toISOString(), ...ids);
}

function mapQuoteRow(r: any): Quote {
  return {
    id: r.id,
    text: r.text,
    author: r.author,
    language: r.language,
    category: r.category,
    tags: safeJson(r.tags, []),
    favorite: Boolean(r.favorite),
    status: r.status,
    highlights: safeJson(r.highlights, []),
    caption: r.caption || '',
    hashtags: r.hashtags || '',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// --- Brands ---
export function listBrands(): BrandProfile[] {
  const rows = getDb().prepare('SELECT * FROM brands ORDER BY is_default DESC, name ASC').all() as any[];
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    fontFamily: r.font_family,
    color: r.color,
    italic: Boolean(r.italic),
    iconType: r.icon_type,
    customIconPath: r.custom_icon_path,
    position: r.position,
    opacity: r.opacity,
    size: r.size,
    showDividers: Boolean(r.show_dividers),
    isDefault: Boolean(r.is_default),
  }));
}

export function upsertBrand(b: BrandProfile): void {
  const database = getDb();
  if (b.isDefault) {
    database.prepare('UPDATE brands SET is_default = 0').run();
  }
  database
    .prepare(
      `INSERT INTO brands (id, name, font_family, color, italic, icon_type, custom_icon_path, position, opacity, size, show_dividers, is_default)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         font_family = excluded.font_family,
         color = excluded.color,
         italic = excluded.italic,
         icon_type = excluded.icon_type,
         custom_icon_path = excluded.custom_icon_path,
         position = excluded.position,
         opacity = excluded.opacity,
         size = excluded.size,
         show_dividers = excluded.show_dividers,
         is_default = excluded.is_default`
    )
    .run(
      b.id,
      b.name,
      b.fontFamily,
      b.color,
      b.italic ? 1 : 0,
      b.iconType,
      b.customIconPath,
      b.position,
      b.opacity,
      b.size,
      b.showDividers ? 1 : 0,
      b.isDefault ? 1 : 0
    );
}

export function deleteBrand(id: string): void {
  getDb().prepare('DELETE FROM brands WHERE id = ?').run(id);
}

// --- Backgrounds ---
export function listBackgrounds(): BackgroundItem[] {
  const rows = getDb().prepare('SELECT * FROM backgrounds ORDER BY favorite DESC, created_at DESC').all() as any[];
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    filePath: r.file_path,
    folder: r.folder,
    tags: safeJson(r.tags, []),
    favorite: Boolean(r.favorite),
    width: r.width,
    height: r.height,
    isBuiltin: Boolean(r.is_builtin),
    createdAt: r.created_at,
  }));
}

export function upsertBackground(bg: BackgroundItem): void {
  getDb()
    .prepare(
      `INSERT INTO backgrounds (id, name, file_path, folder, tags, favorite, width, height, is_builtin, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         file_path = excluded.file_path,
         folder = excluded.folder,
         tags = excluded.tags,
         favorite = excluded.favorite,
         width = excluded.width,
         height = excluded.height`
    )
    .run(
      bg.id,
      bg.name,
      bg.filePath,
      bg.folder || 'General',
      JSON.stringify(bg.tags || []),
      bg.favorite ? 1 : 0,
      bg.width || 1080,
      bg.height || 1350,
      bg.isBuiltin ? 1 : 0,
      bg.createdAt
    );
}

export function deleteBackground(id: string): void {
  getDb().prepare('DELETE FROM backgrounds WHERE id = ?').run(id);
}

// --- Templates ---
export function listTemplates(): TemplateItem[] {
  const rows = getDb().prepare('SELECT * FROM templates ORDER BY is_builtin DESC, created_at DESC').all() as any[];
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    isBuiltin: Boolean(r.is_builtin),
    thumbnailDataUrl: r.thumbnail_data_url,
    canvasWidth: r.canvas_width,
    canvasHeight: r.canvas_height,
    bgRule: r.bg_rule,
    bgCollection: r.bg_collection,
    fixedBgId: r.fixed_bg_id,
    config: safeJson(r.config, {} as any),
    createdAt: r.created_at,
  }));
}

export function upsertTemplate(t: TemplateItem): void {
  getDb()
    .prepare(
      `INSERT INTO templates (id, name, is_builtin, thumbnail_data_url, canvas_width, canvas_height, bg_rule, bg_collection, fixed_bg_id, config, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         thumbnail_data_url = COALESCE(excluded.thumbnail_data_url, templates.thumbnail_data_url),
         canvas_width = excluded.canvas_width,
         canvas_height = excluded.canvas_height,
         bg_rule = excluded.bg_rule,
         bg_collection = excluded.bg_collection,
         fixed_bg_id = excluded.fixed_bg_id,
         config = excluded.config`
    )
    .run(
      t.id,
      t.name,
      t.isBuiltin ? 1 : 0,
      t.thumbnailDataUrl,
      t.canvasWidth,
      t.canvasHeight,
      t.bgRule,
      t.bgCollection,
      t.fixedBgId,
      JSON.stringify(t.config),
      t.createdAt
    );
}

export function deleteTemplate(id: string): void {
  getDb().prepare('DELETE FROM templates WHERE id = ?').run(id);
}

// --- Gallery ---
export function listGallery(): GalleryItem[] {
  const rows = getDb().prepare('SELECT * FROM gallery ORDER BY created_at DESC').all() as any[];
  return rows.map((r) => ({
    id: r.id,
    type: r.type,
    filePath: r.file_path,
    thumbnailPath: r.thumbnail_path,
    quoteId: r.quote_id,
    templateId: r.template_id,
    width: r.width,
    height: r.height,
    format: r.format,
    tags: safeJson(r.tags, []),
    favorite: Boolean(r.favorite),
    projectState: r.project_state,
    createdAt: r.created_at,
  }));
}

export function insertGalleryItem(g: GalleryItem): void {
  getDb()
    .prepare(
      `INSERT INTO gallery (id, type, file_path, thumbnail_path, quote_id, template_id, width, height, format, tags, favorite, project_state, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      g.id,
      g.type,
      g.filePath,
      g.thumbnailPath,
      g.quoteId,
      g.templateId,
      g.width,
      g.height,
      g.format,
      JSON.stringify(g.tags || []),
      g.favorite ? 1 : 0,
      g.projectState,
      g.createdAt
    );
}

export function toggleGalleryFavorite(id: string, favorite: boolean): void {
  getDb().prepare('UPDATE gallery SET favorite = ? WHERE id = ?').run(favorite ? 1 : 0, id);
}

export function getGalleryItemsByIds(ids: string[]): Array<{ id: string; filePath: string; thumbnailPath: string | null }> {
  if (!ids.length) return [];
  const placeholders = ids.map(() => '?').join(',');
  const rows = getDb()
    .prepare(`SELECT id, file_path, thumbnail_path FROM gallery WHERE id IN (${placeholders})`)
    .all(...ids) as any[];
  return rows.map((r) => ({ id: r.id, filePath: r.file_path, thumbnailPath: r.thumbnail_path }));
}

export function deleteGalleryItems(ids: string[]): void {
  if (!ids.length) return;
  const placeholders = ids.map(() => '?').join(',');
  getDb().prepare(`UPDATE planner SET gallery_item_id = NULL WHERE gallery_item_id IN (${placeholders})`).run(...ids);
  getDb().prepare(`DELETE FROM gallery WHERE id IN (${placeholders})`).run(...ids);
}

// --- Planner ---
export function listPlannerItems(): PlannerItem[] {
  const rows = getDb().prepare('SELECT * FROM planner ORDER BY date ASC, time ASC').all() as any[];
  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    time: r.time,
    platform: r.platform,
    quoteId: r.quote_id,
    galleryItemId: r.gallery_item_id,
    status: r.status,
    notes: r.notes,
    notified: Boolean(r.notified),
    createdAt: r.created_at,
  }));
}

export function upsertPlannerItem(p: PlannerItem): void {
  getDb()
    .prepare(
      `INSERT INTO planner (id, date, time, platform, quote_id, gallery_item_id, status, notes, notified, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         date = excluded.date,
         time = excluded.time,
         platform = excluded.platform,
         quote_id = excluded.quote_id,
         gallery_item_id = excluded.gallery_item_id,
         status = excluded.status,
         notes = excluded.notes,
         notified = excluded.notified`
    )
    .run(
      p.id,
      p.date,
      p.time,
      p.platform,
      p.quoteId,
      p.galleryItemId,
      p.status,
      p.notes || '',
      p.notified ? 1 : 0,
      p.createdAt
    );
}

export function deletePlannerItem(id: string): void {
  getDb().prepare('DELETE FROM planner WHERE id = ?').run(id);
}

// --- Custom Fonts ---
export function listCustomFonts(): CustomFont[] {
  const rows = getDb().prepare('SELECT * FROM custom_fonts ORDER BY created_at DESC').all() as any[];
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    family: r.family,
    filePath: r.file_path,
    createdAt: r.created_at,
  }));
}

export function insertCustomFont(f: CustomFont): void {
  getDb()
    .prepare('INSERT INTO custom_fonts (id, name, family, file_path, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(f.id, f.name, f.family, f.filePath, f.createdAt);
}

export function deleteCustomFont(id: string): void {
  getDb().prepare('DELETE FROM custom_fonts WHERE id = ?').run(id);
}

// --- Settings ---
export function getSettings(includeSecret = false): AppSettings {
  const rows = getDb().prepare('SELECT key, value FROM settings').all() as Array<{ key: string; value: string }>;
  const map: Record<string, string> = {};
  for (const r of rows) map[r.key] = r.value;

  const decryptedKey = decryptSecret(map.geminiApiKey || '');
  const decryptedFbToken = decryptSecret(map.fbPageAccessToken || '');

  return {
    geminiApiKey: includeSecret ? decryptedKey : '',
    hasGeminiKey: Boolean(decryptedKey),
    imageProvider: (map.imageProvider as any) || 'pollinations',
    defaultBrandId: map.defaultBrandId || 'brand-khamosh-alfaaz',
    defaultCanvasPreset: map.defaultCanvasPreset || 'ig-portrait',
    defaultTemplateId: map.defaultTemplateId || 'tpl-dark-gold',
    defaultExportFolder: map.defaultExportFolder || '',
    namingPattern: map.namingPattern || '{date}_{index}_{first-words}',
    defaultNiche: map.defaultNiche || 'Deep life reflections & quiet wisdom',
    defaultTone: map.defaultTone || 'deep',
    defaultLanguage: (map.defaultLanguage as any) || 'English',
    dailyPackCount: Number(map.dailyPackCount || 5),
    dailyPackIncludeReels: map.dailyPackIncludeReels === 'true',
    dailyPackTemplateId: map.dailyPackTemplateId || 'tpl-dark-gold',
    dailyPackBgCollection: map.dailyPackBgCollection || 'All',
    theme: (map.theme as any) || 'dark',
    brandVoice: map.brandVoice || '',
    bannedWords: map.bannedWords || '',
    autoBackup: map.autoBackup === 'true',
    onboardingCompleted: map.onboardingCompleted === 'true',
    autoUpdateEnabled: map.autoUpdateEnabled !== 'false',
    updateFeedUrl: map.updateFeedUrl || '',
    fbPageId: map.fbPageId || '',
    fbPageAccessToken: includeSecret ? decryptedFbToken : '',
    hasFbToken: Boolean(decryptedFbToken),
    fbPostsPerDay: Number(map.fbPostsPerDay || 3),
    fbPostTimes: map.fbPostTimes || '09:00,14:00,20:00',
  };
}

export function saveSettings(partial: Partial<AppSettings>): AppSettings {
  const stmt = getDb().prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  for (const [k, v] of Object.entries(partial)) {
    if (k === 'hasGeminiKey' || k === 'hasFbToken' || v === undefined) continue;
    if (k === 'geminiApiKey' || k === 'fbPageAccessToken') {
      stmt.run(k, v ? encryptSecret(String(v)) : '');
    } else {
      stmt.run(k, String(v));
    }
  }
  return getSettings(false);
}

// --- Dashboard Stats ---
export function getDashboardStats(): DashboardStats {
  const database = getDb();
  const totalQuotes = (database.prepare('SELECT COUNT(*) as c FROM quotes').get() as any).c;
  const unusedQuotes = (database.prepare("SELECT COUNT(*) as c FROM quotes WHERE status = 'unused'").get() as any).c;
  const cardsExported = (database.prepare("SELECT COUNT(*) as c FROM gallery WHERE type = 'card'").get() as any).c;
  const reelsExported = (database.prepare("SELECT COUNT(*) as c FROM gallery WHERE type = 'reel'").get() as any).c;
  const postsPending = (database.prepare("SELECT COUNT(*) as c FROM planner WHERE status IN ('planned', 'ready')").get() as any).c;
  return { totalQuotes, unusedQuotes, cardsExported, reelsExported, postsPending };
}

function safeJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
