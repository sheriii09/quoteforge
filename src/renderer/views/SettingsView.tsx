import React, { useEffect, useState } from 'react';
import {
  Archive,
  Check,
  Database,
  FolderOpen,
  Key,
  Moon,
  Plus,
  RotateCcw,
  Save,
  Sun,
  Trash2,
  Type,
  Upload,
  UserCheck,
} from 'lucide-react';
import { BUILTIN_FONTS, CANVAS_PRESETS, QUOTE_LANGUAGES } from '../../shared/constants';
import { AppSettings, BrandProfile, QuoteLanguage } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api, assetUrl } from '../lib/api';

export const SettingsView: React.FC = () => {
  const {
    settings,
    brands,
    templates,
    backgrounds,
    customFonts,
    refreshAll,
    setShowOnboarding,
    toast,
    confirm,
    appVersion,
    updateStatus,
    setUpdateStatus,
  } = useApp();

  const [form, setForm] = useState<Partial<AppSettings>>({});
  const [newApiKey, setNewApiKey] = useState('');
  const [newFbToken, setNewFbToken] = useState('');
  const [testingAi, setTestingAi] = useState(false);
  const [testingFb, setTestingFb] = useState(false);
  const [fbPages, setFbPages] = useState<Array<{ id: string; name: string; accessToken: string }>>([]);
  const [editingBrand, setEditingBrand] = useState<Partial<BrandProfile> | null>(null);

  useEffect(() => {
    if (settings) {
      setForm(settings);
    }
  }, [settings]);

  const handleSaveSettings = async () => {
    const payload: any = { ...form };
    if (newApiKey.trim()) {
      payload.geminiApiKey = newApiKey.trim();
    } else {
      delete payload.geminiApiKey;
    }
    if (newFbToken.trim()) {
      payload.fbPageAccessToken = newFbToken.trim();
    } else {
      delete payload.fbPageAccessToken;
    }
    await api.settings.save(payload);
    setNewApiKey('');
    setNewFbToken('');
    await refreshAll();
    toast('Settings saved!', 'success');
  };

  const handleTestAi = async () => {
    setTestingAi(true);
    const res = await api.ai.testConnection(newApiKey.trim() || undefined);
    setTestingAi(false);
    toast(res.message, res.ok ? 'success' : 'error');
  };

  const toggleTheme = async (theme: 'dark' | 'light') => {
    setForm((f) => ({ ...f, theme }));
    await api.settings.save({ theme });
    await refreshAll();
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6 pb-16">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Settings</h1>
          <p className="text-xs text-zinc-400">API keys (stored encrypted locally), brand profiles, defaults, fonts &amp; backups.</p>
        </div>
        <button
          onClick={handleSaveSettings}
          className="px-5 py-2.5 rounded-xl bg-gold-500 hover:bg-gold-400 text-black font-semibold text-sm flex items-center gap-2"
        >
          <Save className="w-4 h-4" /> Save Settings
        </button>
      </div>

      {/* AI Providers */}
      <div className="p-5 rounded-2xl bg-surface-900 border border-zinc-800 space-y-4">
        <h2 className="text-sm font-semibold text-gold-400 flex items-center gap-2">
          <Key className="w-4 h-4" /> AI Providers (Encrypted Local Storage)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-zinc-400 block mb-1">
              Google Gemini API Key {settings?.hasGeminiKey && <span className="text-emerald-400">(Configured)</span>}
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                value={newApiKey}
                onChange={(e) => setNewApiKey(e.target.value)}
                placeholder={settings?.hasGeminiKey ? '•••••••••••• (enter to replace)' : 'Paste Gemini API key...'}
                className="flex-1 px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
              />
              <button
                onClick={handleTestAi}
                disabled={testingAi}
                className="px-3.5 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-xs text-zinc-200"
              >
                {testingAi ? 'Testing...' : 'Test'}
              </button>
            </div>
          </div>

          <div>
            <label className="text-xs text-zinc-400 block mb-1">Image AI Provider</label>
            <select
              value={form.imageProvider || 'pollinations'}
              onChange={(e) => setForm({ ...form, imageProvider: e.target.value as any })}
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            >
              <option value="pollinations">Pollinations AI (Free, No Key Required)</option>
              <option value="gemini">Google Gemini Imagen (Uses Gemini Key, Pollinations fallback)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Brand Voice (for AI Captions)</label>
            <input
              value={form.brandVoice || ''}
              onChange={(e) => setForm({ ...form, brandVoice: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            />
          </div>
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Banned Words (comma-separated)</label>
            <input
              value={form.bannedWords || ''}
              onChange={(e) => setForm({ ...form, bannedWords: e.target.value })}
              placeholder="hustle, grind..."
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            />
          </div>
        </div>
      </div>

      {/* Brand Profiles */}
      <div className="p-5 rounded-2xl bg-surface-900 border border-zinc-800 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gold-400 flex items-center gap-2">
            <UserCheck className="w-4 h-4" /> Brand Profiles
          </h2>
          <button
            onClick={() =>
              setEditingBrand({
                name: 'New Brand',
                fontFamily: 'Dancing Script, cursive',
                color: '#E5B84B',
                italic: true,
                iconType: 'pen',
                position: 'bottom-center',
                opacity: 0.9,
                size: 28,
                showDividers: true,
                isDefault: false,
              })
            }
            className="px-3 py-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-xs text-zinc-200 flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Add Brand
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {brands.map((b) => (
            <div key={b.id} className="p-3.5 rounded-xl bg-surface-950 border border-zinc-800 flex items-center justify-between">
              <div>
                <div className="font-semibold text-base" style={{ fontFamily: b.fontFamily, color: b.color }}>
                  {b.name}
                </div>
                <div className="text-[11px] text-zinc-500">
                  {b.position} {b.isDefault && '• Default'}
                </div>
              </div>
              <div className="flex gap-1.5">
                <button
                  onClick={() => setEditingBrand(b)}
                  className="px-2.5 py-1 rounded-lg bg-surface-800 text-xs text-zinc-200"
                >
                  Edit
                </button>
                {!b.isDefault && (
                  <button
                    onClick={async () => {
                      await api.brands.delete(b.id);
                      await refreshAll();
                    }}
                    className="p-1.5 rounded-lg bg-surface-800 text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Defaults & Daily Pack */}
      <div className="p-5 rounded-2xl bg-surface-900 border border-zinc-800 space-y-4">
        <h2 className="text-sm font-semibold text-gold-400">Defaults &amp; Daily Pack</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Default Canvas Size</label>
            <select
              value={form.defaultCanvasPreset || 'ig-portrait'}
              onChange={(e) => setForm({ ...form, defaultCanvasPreset: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            >
              {CANVAS_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Daily Pack Template</label>
            <select
              value={form.dailyPackTemplateId || 'tpl-dark-gold'}
              onChange={(e) => setForm({ ...form, dailyPackTemplateId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            >
              {templates.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Daily Pack Count</label>
            <input
              type="number"
              min={1}
              max={30}
              value={form.dailyPackCount || 5}
              onChange={(e) => setForm({ ...form, dailyPackCount: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Default AI Niche</label>
            <input
              value={form.defaultNiche || ''}
              onChange={(e) => setForm({ ...form, defaultNiche: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            />
          </div>
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Default AI Tone</label>
            <input
              value={form.defaultTone || 'deep'}
              onChange={(e) => setForm({ ...form, defaultTone: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            />
          </div>
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Default Language</label>
            <select
              value={form.defaultLanguage || 'English'}
              onChange={(e) => setForm({ ...form, defaultLanguage: e.target.value as QuoteLanguage })}
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            >
              {QUOTE_LANGUAGES.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Default Export Folder</label>
            <div className="flex gap-2">
              <input
                value={form.defaultExportFolder || ''}
                onChange={(e) => setForm({ ...form, defaultExportFolder: e.target.value })}
                className="flex-1 px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
              />
              <button
                onClick={async () => {
                  const p = await api.settings.pickFolder();
                  if (p) setForm({ ...form, defaultExportFolder: p });
                }}
                className="px-3 py-2 rounded-xl bg-surface-800 text-xs text-zinc-200 flex items-center gap-1"
              >
                <FolderOpen className="w-3.5 h-3.5" /> Browse
              </button>
            </div>
          </div>
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Naming Pattern</label>
            <input
              value={form.namingPattern || '{date}_{index}_{first-words}'}
              onChange={(e) => setForm({ ...form, namingPattern: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            />
          </div>
        </div>

        <div className="flex items-center gap-6 text-xs text-zinc-300">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={Boolean(form.dailyPackIncludeReels)}
              onChange={(e) => setForm({ ...form, dailyPackIncludeReels: e.target.checked })}
              className="accent-gold-500"
            />
            Also render MP4 reels in Daily Pack
          </label>
          <div className="flex items-center gap-2">
            <span>Theme:</span>
            <button
              onClick={() => toggleTheme('dark')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1 ${form.theme !== 'light' ? 'bg-gold-500 text-black font-semibold' : 'bg-surface-800 text-zinc-300'}`}
            >
              <Moon className="w-3.5 h-3.5" /> Dark
            </button>
            <button
              onClick={() => toggleTheme('light')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1 ${form.theme === 'light' ? 'bg-gold-500 text-black font-semibold' : 'bg-surface-800 text-zinc-300'}`}
            >
              <Sun className="w-3.5 h-3.5" /> Light
            </button>
          </div>
        </div>
      </div>

      {/* Custom Fonts & Backup */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="p-5 rounded-2xl bg-surface-900 border border-zinc-800 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gold-400 flex items-center gap-2">
              <Type className="w-4 h-4" /> Custom Fonts ({customFonts.length})
            </h2>
            <button
              onClick={async () => {
                const f = await api.fonts.upload();
                if (f) {
                  await refreshAll();
                  toast(`Installed font: ${f.name}`, 'success');
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-xs text-zinc-200 flex items-center gap-1"
            >
              <Upload className="w-3.5 h-3.5" /> Install .ttf / .otf
            </button>
          </div>
          {customFonts.length === 0 ? (
            <p className="text-xs text-zinc-500">No custom fonts installed yet (28 built-in fonts included).</p>
          ) : (
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {customFonts.map((f) => (
                <div key={f.id} className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-surface-950 text-xs">
                  <span className="text-zinc-200">{f.name}</span>
                  <button
                    onClick={async () => {
                      await api.fonts.delete(f.id);
                      await refreshAll();
                    }}
                    className="text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-5 rounded-2xl bg-surface-900 border border-zinc-800 space-y-3">
          <h2 className="text-sm font-semibold text-gold-400 flex items-center gap-2">
            <Database className="w-4 h-4" /> Backup, Restore &amp; Maintenance
          </h2>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => api.settings.backupZip().then((p) => p && toast(`Backup saved to ${p}`, 'success'))}
              className="px-3.5 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-xs text-zinc-200 flex items-center gap-1.5"
            >
              <Archive className="w-3.5 h-3.5 text-gold-400" /> Backup (.zip)
            </button>
            <button
              onClick={() =>
                confirm('Restore Backup', 'This will replace your current database and assets with the backup zip. Continue?', async () => {
                  const ok = await api.settings.restoreZip();
                  if (ok) {
                    await refreshAll();
                    toast('Backup restored!', 'success');
                  }
                })
              }
              className="px-3.5 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-xs text-zinc-200 flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restore (.zip)
            </button>
            <button
              onClick={async () => {
                await api.settings.clearCache();
                toast('Temporary cache cleared', 'success');
              }}
              className="px-3.5 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-xs text-zinc-200"
            >
              Clear Temp Cache
            </button>
            <button
              onClick={() => setShowOnboarding(true)}
              className="px-3.5 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-xs text-zinc-200"
            >
              Replay Tour
            </button>
          </div>
          <label className="flex items-center gap-2 text-xs text-zinc-300 pt-1">
            <input
              type="checkbox"
              checked={Boolean(form.autoBackup)}
              onChange={(e) => setForm({ ...form, autoBackup: e.target.checked })}
              className="accent-gold-500"
            />
            Auto-backup on app close
          </label>
          <div className="text-[11px] text-zinc-500 pt-1">
            QuoteForge v{appVersion} • Built with Electron, React, Konva, SQLite &amp; FFmpeg
          </div>
        </div>
      </div>

      {/* Software Auto-Updates (electron-updater) */}
      <div className="p-5 rounded-2xl bg-surface-900 border border-zinc-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-gold-400">Software Auto-Updates (Background)</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Installed: <strong className="text-zinc-200">v{appVersion}</strong>
              {updateStatus.version ? (
                <>
                  {' '}• GitHub Release: <strong className="text-emerald-400">v{updateStatus.version}</strong>
                </>
              ) : (
                <> • Repo: <span className="text-zinc-300">sheriii09/quoteforge</span></>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {updateStatus.status === 'downloaded' && (
              <button
                onClick={() => api.updater.installNow()}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs"
              >
                Restart &amp; Install v{updateStatus.version}
              </button>
            )}
            <button
              disabled={updateStatus.status === 'checking' || updateStatus.status === 'downloading'}
              onClick={async () => {
                setUpdateStatus({ status: 'checking', message: 'Checking for updates...' });
                const res = await api.updater.check();
                if (!res.ok && res.message) {
                  setUpdateStatus({ status: 'info', message: res.message });
                  toast(res.message, 'info');
                }
              }}
              className="px-4 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-xs text-zinc-200 disabled:opacity-50"
            >
              {updateStatus.status === 'downloading'
                ? `Downloading ${updateStatus.percent ?? 0}%...`
                : updateStatus.status === 'checking'
                ? 'Checking...'
                : 'Check for Updates'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <label className="flex items-center gap-2.5 text-xs text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={form.autoUpdateEnabled !== false}
              onChange={(e) => setForm({ ...form, autoUpdateEnabled: e.target.checked })}
              className="accent-gold-500 w-4 h-4"
            />
            Check &amp; download updates automatically in background
          </label>
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Custom Update Server URL (optional)</label>
            <input
              value={form.updateFeedUrl || ''}
              onChange={(e) => setForm({ ...form, updateFeedUrl: e.target.value })}
              placeholder="https://your-host.com/quoteforge-updates/ (blank = GitHub Releases)"
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            />
          </div>
        </div>

        {updateStatus.message && (
          <div className="text-xs text-zinc-300 bg-surface-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
            <span>{updateStatus.message}</span>
            {typeof updateStatus.percent === 'number' && updateStatus.status === 'downloading' && (
              <span className="text-gold-400 font-semibold">{updateStatus.percent}%</span>
            )}
          </div>
        )}
      </div>

      {/* Facebook Page Auto-Scheduler */}
      <div className="p-5 rounded-2xl bg-surface-900 border border-zinc-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-sky-400">Facebook Page Auto-Scheduler (Native)</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Connect a Facebook Page to schedule batch quote cards directly to Facebook (publishes even when PC is off).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              disabled={testingFb}
              onClick={async () => {
                setTestingFb(true);
                const res = await api.facebook.fetchPages(newFbToken.trim() || undefined);
                setTestingFb(false);
                if (res.ok && res.pages.length > 0) {
                  setFbPages(res.pages);
                  // Auto-select first page if Page ID is empty
                  if (!form.fbPageId) {
                    setForm((f) => ({ ...f, fbPageId: res.pages[0].id }));
                    setNewFbToken(res.pages[0].accessToken);
                  }
                }
                toast(res.message, res.ok ? 'success' : 'error');
              }}
              className="px-4 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-zinc-200 text-xs font-medium disabled:opacity-50"
            >
              Load My Pages
            </button>
            <button
              disabled={testingFb}
              onClick={async () => {
                setTestingFb(true);
                const res = await api.facebook.testConnection(form.fbPageId, newFbToken.trim() || undefined);
                setTestingFb(false);
                toast(res.message, res.ok ? 'success' : 'error');
              }}
              className="px-4 py-2 rounded-xl bg-sky-600/20 border border-sky-500/40 hover:bg-sky-600/30 text-sky-200 text-xs font-medium disabled:opacity-50"
            >
              {testingFb ? 'Testing...' : 'Test Facebook Page'}
            </button>
          </div>
        </div>

        {fbPages.length > 0 && (
          <div>
            <label className="text-xs text-sky-300 block mb-1">Select Facebook Page from Your Account</label>
            <select
              value={form.fbPageId || ''}
              onChange={(e) => {
                const picked = fbPages.find((p) => p.id === e.target.value);
                if (picked) {
                  setForm({ ...form, fbPageId: picked.id });
                  setNewFbToken(picked.accessToken);
                  toast(`Selected Page "${picked.name}" — click Save Settings!`, 'info');
                }
              }}
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-sky-500/40 text-xs text-zinc-100"
            >
              {fbPages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (ID: {p.id})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Facebook Page ID</label>
            <input
              value={form.fbPageId || ''}
              onChange={(e) => setForm({ ...form, fbPageId: e.target.value })}
              placeholder="e.g., 123456789012345"
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            />
          </div>
          <div>
            <label className="text-xs text-zinc-400 block mb-1">
              Page Access Token {settings?.hasFbToken && <span className="text-emerald-400">(Configured)</span>}
            </label>
            <input
              type="password"
              value={newFbToken}
              onChange={(e) => setNewFbToken(e.target.value)}
              placeholder={settings?.hasFbToken ? '•••••••••••• (enter to replace)' : 'Paste Long-Lived Page Access Token...'}
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Default Posts Per Day</label>
            <input
              type="number"
              min={1}
              max={20}
              value={form.fbPostsPerDay || 3}
              onChange={(e) => setForm({ ...form, fbPostsPerDay: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            />
          </div>
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Daily Post Times (comma-separated, 24h)</label>
            <input
              value={form.fbPostTimes || '09:00,14:00,20:00'}
              onChange={(e) => setForm({ ...form, fbPostTimes: e.target.value })}
              placeholder="09:00,14:00,20:00"
              className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
            />
          </div>
        </div>
      </div>

      {/* Brand Edit Modal */}
      {editingBrand && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-900 border border-zinc-800 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-zinc-100">Edit Brand Profile</h3>
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Brand Name</label>
              <input
                value={editingBrand.name || ''}
                onChange={(e) => setEditingBrand({ ...editingBrand, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Font</label>
                <select
                  value={editingBrand.fontFamily || 'Dancing Script, cursive'}
                  onChange={(e) => setEditingBrand({ ...editingBrand, fontFamily: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
                >
                  {BUILTIN_FONTS.map((f) => (
                    <option key={f.name} value={f.family}>{f.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Color</label>
                <input
                  type="color"
                  value={editingBrand.color || '#E5B84B'}
                  onChange={(e) => setEditingBrand({ ...editingBrand, color: e.target.value })}
                  className="w-full h-9 rounded-xl bg-surface-950 border border-zinc-800"
                />
              </div>
            </div>
            <div className="flex items-center justify-between text-xs text-zinc-300 gap-2">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={Boolean(editingBrand.isDefault)}
                  onChange={(e) => setEditingBrand({ ...editingBrand, isDefault: e.target.checked })}
                  className="accent-gold-500"
                />
                Default Brand
              </label>
              <div className="flex items-center gap-2">
                {editingBrand.customIconPath && editingBrand.iconType === 'custom' && (
                  <img
                    src={assetUrl(editingBrand.customIconPath)}
                    alt="Brand logo"
                    className="w-7 h-7 rounded object-contain bg-surface-950 border border-zinc-700 p-0.5"
                  />
                )}
                <button
                  type="button"
                  onClick={async () => {
                    const p = await api.brands.uploadIcon();
                    if (p) {
                      setEditingBrand({ ...editingBrand, iconType: 'custom', customIconPath: p });
                      toast('Custom logo uploaded! Click Save Brand to apply.', 'success');
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-gold-300"
                >
                  {editingBrand.customIconPath ? 'Change Logo' : 'Upload Custom Logo'}
                </button>
                {editingBrand.iconType === 'custom' && (
                  <button
                    type="button"
                    onClick={() => setEditingBrand({ ...editingBrand, iconType: 'pen', customIconPath: null })}
                    className="px-2 py-1.5 rounded-lg bg-surface-800 text-zinc-400 hover:text-zinc-200"
                  >
                    Use Pen
                  </button>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setEditingBrand(null)} className="px-4 py-2 rounded-xl bg-surface-800 text-xs text-zinc-300">
                Cancel
              </button>
              <button
                onClick={async () => {
                  await api.brands.upsert(editingBrand);
                  setEditingBrand(null);
                  await refreshAll();
                  toast('Brand profile saved', 'success');
                }}
                className="px-4 py-2 rounded-xl bg-gold-500 text-black font-semibold text-xs flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" /> Save Brand
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
