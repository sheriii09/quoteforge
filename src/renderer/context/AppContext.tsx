import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { DEFAULT_PROJECT_CONFIG } from '../../shared/constants';
import {
  AppSettings,
  BackgroundItem,
  BrandProfile,
  CustomFont,
  DashboardStats,
  EditorProjectConfig,
  GalleryItem,
  HighlightGroup,
  PlannerItem,
  Quote,
  TemplateItem,
} from '../../shared/types';
import { api, assetUrl } from '../lib/api';

export type NavTab =
  | 'dashboard'
  | 'library'
  | 'editor'
  | 'backgrounds'
  | 'templates'
  | 'batch'
  | 'reels'
  | 'planner'
  | 'gallery'
  | 'settings';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  message: string;
}

interface ConfirmState {
  title: string;
  message: string;
  onConfirm: () => void;
}

interface AppContextValue {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  stats: DashboardStats;
  quotes: Quote[];
  brands: BrandProfile[];
  backgrounds: BackgroundItem[];
  templates: TemplateItem[];
  gallery: GalleryItem[];
  planner: PlannerItem[];
  customFonts: CustomFont[];
  settings: AppSettings | null;
  activeBrand: BrandProfile | null;
  setActiveBrandId: (id: string) => void;

  // Editor active state
  editorQuoteId: string | null;
  editorText: string;
  editorAuthor: string;
  editorHighlights: HighlightGroup[];
  editorConfig: EditorProjectConfig;
  setEditorState: (patch: {
    quoteId?: string | null;
    text?: string;
    author?: string;
    highlights?: HighlightGroup[];
    config?: EditorProjectConfig;
  }) => void;
  openQuoteInEditor: (quote: Quote) => void;
  openGalleryItemInEditor: (item: GalleryItem) => void;

  // Batch pre-selected quote IDs
  batchSelectedQuoteIds: string[];
  setBatchSelectedQuoteIds: (ids: string[]) => void;

  // Modals
  showDailyPack: boolean;
  setShowDailyPack: (v: boolean) => void;
  showOnboarding: boolean;
  setShowOnboarding: (v: boolean) => void;

  // Refresh & feedback
  refreshAll: () => Promise<void>;
  toast: (message: string, type?: ToastItem['type']) => void;
  confirm: (title: string, message: string, onConfirm: () => void) => void;
  loading: boolean;

  // Auto-updater persistent state
  appVersion: string;
  updateStatus: { status: string; message?: string; version?: string; percent?: number };
  setUpdateStatus: React.Dispatch<React.SetStateAction<{ status: string; message?: string; version?: string; percent?: number }>>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<DashboardStats>({
    totalQuotes: 0,
    unusedQuotes: 0,
    cardsExported: 0,
    reelsExported: 0,
    postsPending: 0,
  });
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [brands, setBrands] = useState<BrandProfile[]>([]);
  const [backgrounds, setBackgrounds] = useState<BackgroundItem[]>([]);
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [planner, setPlanner] = useState<PlannerItem[]>([]);
  const [customFonts, setCustomFonts] = useState<CustomFont[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [activeBrandId, setActiveBrandId] = useState<string>('brand-khamosh-alfaaz');

  const [editorQuoteId, setEditorQuoteId] = useState<string | null>(null);
  const [editorText, setEditorText] = useState<string>('Pure soul always wins in the end.');
  const [editorAuthor, setEditorAuthor] = useState<string>('');
  const [editorHighlights, setEditorHighlights] = useState<HighlightGroup[]>([
    { id: 'init-hl', start: 0, end: 9, color: '#E5B84B', glow: true, glowColor: 'rgba(229,184,75,0.45)', bold: true },
  ]);
  const [editorConfig, setEditorConfig] = useState<EditorProjectConfig>(
    JSON.parse(JSON.stringify(DEFAULT_PROJECT_CONFIG))
  );

  const [batchSelectedQuoteIds, setBatchSelectedQuoteIds] = useState<string[]>([]);
  const [showDailyPack, setShowDailyPack] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [appVersion, setAppVersion] = useState<string>('1.0.0');
  const [updateStatus, setUpdateStatus] = useState<{
    status: string;
    message?: string;
    version?: string;
    percent?: number;
  }>({ status: 'idle' });

  useEffect(() => {
    api.updater.getStatus().then((info) => {
      if (info?.currentVersion) setAppVersion(info.currentVersion);
      if (info?.status && info.status !== 'idle') setUpdateStatus(info);
    }).catch(() => {});
    const unsub = api.updater.onStatus((data) => setUpdateStatus(data));
    return unsub;
  }, []);

  const toast = useCallback((message: string, type: ToastItem['type'] = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const confirm = useCallback((title: string, message: string, onConfirm: () => void) => {
    setConfirmState({ title, message, onConfirm });
  }, []);

  const injectCustomFonts = useCallback((fonts: CustomFont[]) => {
    const styleId = 'quoteforge-custom-fonts';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = fonts
      .map(
        (f) => `
      @font-face {
        font-family: "${f.family}";
        src: url("${assetUrl(f.filePath)}");
        font-display: swap;
      }`
      )
      .join('\n');
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const [st, qs, br, bgs, tpls, gal, pl, fnts, sets] = await Promise.all([
        api.dashboard.stats(),
        api.quotes.list(),
        api.brands.list(),
        api.backgrounds.list(),
        api.templates.list(),
        api.gallery.list(),
        api.planner.list(),
        api.fonts.list(),
        api.settings.get(),
      ]);
      setStats(st);
      setQuotes(qs);
      setBrands(br);
      setBackgrounds(bgs);
      setTemplates(tpls);
      setGallery(gal);
      setPlanner(pl);
      setCustomFonts(fnts);
      injectCustomFonts(fnts);
      setSettings(sets);

      if (sets.defaultBrandId) setActiveBrandId(sets.defaultBrandId);
      if (!sets.onboardingCompleted) setShowOnboarding(true);

      // Apply theme class
      if (sets.theme === 'light') {
        document.documentElement.classList.remove('dark');
        document.documentElement.classList.add('light');
      } else {
        document.documentElement.classList.remove('light');
        document.documentElement.classList.add('dark');
      }

      // Ensure default editor background resolves to actual seeded file path
      const defaultBg = bgs.find((b: BackgroundItem) => b.id === 'builtin-moody-desk') || bgs[0];
      if (defaultBg) {
        setEditorConfig((prev) =>
          prev.background.filePath.startsWith('builtin://')
            ? { ...prev, background: { ...prev.background, id: defaultBg.id, filePath: defaultBg.filePath } }
            : prev
        );
      }

      // Load first featured quote on initial mount if editorQuoteId is null
      if (qs.length > 0 && !editorQuoteId) {
        const first = qs.find((q: Quote) => q.text.includes('Pure soul')) || qs[0];
        setEditorQuoteId(first.id);
        setEditorText(first.text);
        setEditorAuthor(first.author);
        setEditorHighlights(first.highlights);
      }
    } catch (err: any) {
      toast(`Failed to load data: ${err?.message || err}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [editorQuoteId, injectCustomFonts, toast]);

  useEffect(() => {
    refreshAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setEditorState = useCallback(
    (patch: {
      quoteId?: string | null;
      text?: string;
      author?: string;
      highlights?: HighlightGroup[];
      config?: EditorProjectConfig;
    }) => {
      if (patch.quoteId !== undefined) setEditorQuoteId(patch.quoteId);
      if (patch.text !== undefined) setEditorText(patch.text);
      if (patch.author !== undefined) setEditorAuthor(patch.author);
      if (patch.highlights !== undefined) setEditorHighlights(patch.highlights);
      if (patch.config !== undefined) setEditorConfig(patch.config);
    },
    []
  );

  const openQuoteInEditor = useCallback((quote: Quote) => {
    setEditorQuoteId(quote.id);
    setEditorText(quote.text);
    setEditorAuthor(quote.author);
    setEditorHighlights(quote.highlights || []);
    setActiveTab('editor');
  }, []);

  const openGalleryItemInEditor = useCallback(
    (item: GalleryItem) => {
      if (item.projectState) {
        try {
          const parsed = JSON.parse(item.projectState);
          setEditorQuoteId(parsed.quoteId ?? item.quoteId ?? null);
          setEditorText(parsed.text || '');
          setEditorAuthor(parsed.author || '');
          setEditorHighlights(parsed.highlights || []);
          if (parsed.config) setEditorConfig(parsed.config);
          setActiveTab('editor');
          toast('Restored project state in Editor', 'success');
          return;
        } catch {}
      }
      toast('No saved project state for this item', 'warning');
    },
    [toast]
  );

  const activeBrand = brands.find((b) => b.id === activeBrandId) || brands.find((b) => b.isDefault) || brands[0] || null;

  return (
    <AppContext.Provider
      value={{
        activeTab,
        setActiveTab,
        stats,
        quotes,
        brands,
        backgrounds,
        templates,
        gallery,
        planner,
        customFonts,
        settings,
        activeBrand,
        setActiveBrandId,
        editorQuoteId,
        editorText,
        editorAuthor,
        editorHighlights,
        editorConfig,
        setEditorState,
        openQuoteInEditor,
        openGalleryItemInEditor,
        batchSelectedQuoteIds,
        setBatchSelectedQuoteIds,
        showDailyPack,
        setShowDailyPack,
        showOnboarding,
        setShowOnboarding,
        refreshAll,
        toast,
        confirm,
        loading,
        appVersion,
        updateStatus,
        setUpdateStatus,
      }}
    >
      {children}

      {/* Toast Stack */}
      <div className="fixed bottom-4 right-4 z-[9999] flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto px-4 py-3 rounded-xl shadow-2xl border text-sm font-medium backdrop-blur-md transition-all ${
              t.type === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-100'
                : t.type === 'error'
                ? 'bg-red-950/90 border-red-500/40 text-red-100'
                : t.type === 'warning'
                ? 'bg-amber-950/90 border-amber-500/40 text-amber-100'
                : 'bg-surface-800/95 border-zinc-700 text-zinc-100'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>

      {/* Confirm Dialog */}
      {confirmState && (
        <div className="fixed inset-0 z-[9998] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-900 border border-zinc-800 rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-lg font-semibold text-zinc-100 mb-2">{confirmState.title}</h3>
            <p className="text-sm text-zinc-400 mb-6">{confirmState.message}</p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setConfirmState(null)}
                className="px-4 py-2 rounded-lg text-sm bg-surface-800 hover:bg-surface-700 text-zinc-300"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  const fn = confirmState.onConfirm;
                  setConfirmState(null);
                  fn();
                }}
                className="px-4 py-2 rounded-lg text-sm bg-red-600 hover:bg-red-500 text-white font-medium"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
