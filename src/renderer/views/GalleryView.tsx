import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Copy,
  Edit3,
  Film,
  FolderOpen,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api, assetUrl } from '../lib/api';

export const GalleryView: React.FC = () => {
  const { gallery, settings, refreshAll, openGalleryItemInEditor, toast } = useApp();

  const [typeFilter, setTypeFilter] = useState<'all' | 'card' | 'reel'>('all');
  const [favOnly, setFavOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[] | null>(null);
  const [deleteFromDisk, setDeleteFromDisk] = useState(true);

  // Facebook Batch Scheduler modal
  const [showFbModal, setShowFbModal] = useState(false);
  const [fbStartDate, setFbStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [fbPerDay, setFbPerDay] = useState(() => settings?.fbPostsPerDay || 3);
  const [fbTimesStr, setFbTimesStr] = useState(() => settings?.fbPostTimes || '09:00,14:00,20:00');
  const [fbHashtags, setFbHashtags] = useState('#quotes #deepquotes #wisdom #dailyinspiration');
  const [fbScheduling, setFbScheduling] = useState(false);
  const [fbErrorMsg, setFbErrorMsg] = useState<string | null>(null);
  const [fbProgress, setFbProgress] = useState<{ current: number; total: number; percent: number; message: string } | null>(null);

  useEffect(() => {
    const unsub = api.facebook.onProgress((data) => setFbProgress(data));
    return unsub;
  }, []);

  const filtered = useMemo(
    () =>
      gallery.filter((g) => {
        if (typeFilter !== 'all' && g.type !== typeFilter) return false;
        if (favOnly && !g.favorite) return false;
        if (search.trim()) {
          const s = search.toLowerCase();
          if (!g.filePath.toLowerCase().includes(s) && !g.tags.join(' ').toLowerCase().includes(s)) return false;
        }
        return true;
      }),
    [gallery, typeFilter, favOnly, search]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allVisibleSelected = filtered.length > 0 && filtered.every((g) => selectedIds.has(g.id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((g) => g.id)));
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Gallery &amp; Export History</h1>
          <p className="text-xs text-zinc-400">
            {filtered.length} exported items. Drag cards out to other apps, copy to clipboard, or re-open in Editor.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {filtered.length > 0 && (
            <button
              onClick={toggleSelectAll}
              className="px-3.5 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-zinc-200 text-xs font-medium"
            >
              {allVisibleSelected ? 'Deselect All' : `Select All (${filtered.length})`}
            </button>
          )}
          {selectedIds.size > 0 && (
            <>
              <button
                onClick={() => setSelectedIds(new Set())}
                className="px-3 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-zinc-400 text-xs"
              >
                Clear ({selectedIds.size})
              </button>
              <button
                onClick={() => setShowFbModal(true)}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <CalendarClock className="w-3.5 h-3.5" /> Schedule to Facebook ({selectedIds.size})
              </button>
              <button
                onClick={() => setPendingDeleteIds(Array.from(selectedIds))}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete Selected ({selectedIds.size})
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 p-3 rounded-2xl bg-surface-900 border border-zinc-800">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search exports by filename or tag..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
          />
        </div>
        {(['all', 'card', 'reel'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTypeFilter(t)}
            className={`px-3.5 py-2 rounded-xl text-xs capitalize border ${
              typeFilter === t ? 'bg-gold-500 text-black border-gold-500 font-semibold' : 'bg-surface-950 border-zinc-800 text-zinc-300'
            }`}
          >
            {t === 'all' ? 'All' : `${t}s`}
          </button>
        ))}
        <button
          onClick={() => setFavOnly((v) => !v)}
          className={`px-3.5 py-2 rounded-xl text-xs border flex items-center gap-1.5 ${
            favOnly ? 'bg-gold-500/20 border-gold-500/50 text-gold-300' : 'bg-surface-950 border-zinc-800 text-zinc-400'
          }`}
        >
          <Star className="w-3.5 h-3.5" /> Favorites
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="p-12 rounded-2xl bg-surface-900 border border-dashed border-zinc-800 text-center text-zinc-500 text-sm">
          No exported cards or reels match your filters yet.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {filtered.map((item) => {
            const isSelected = selectedIds.has(item.id);
            return (
              <div
                key={item.id}
                draggable={item.type === 'card' && selectedIds.size === 0}
                onDragStart={(e) => {
                  e.preventDefault();
                  api.gallery.startDrag(item.filePath);
                }}
                onClick={() => {
                  if (selectedIds.size > 0) {
                    toggleSelect(item.id);
                  }
                }}
                className={`group rounded-2xl overflow-hidden bg-surface-900 border transition flex flex-col ${
                  selectedIds.size > 0 ? 'cursor-pointer' : ''
                } ${
                  isSelected
                    ? 'border-gold-500 ring-2 ring-gold-500/40'
                    : 'border-zinc-800 hover:border-gold-500/50'
                }`}
              >
                <div className="relative aspect-[4/5] bg-surface-950">
                  {item.type === 'card' ? (
                    <img src={assetUrl(item.filePath)} alt="Card" loading="lazy" className="w-full h-full object-cover" />
                  ) : (
                    <video
                      src={assetUrl(item.filePath)}
                      controls={selectedIds.size === 0}
                      className="w-full h-full object-cover"
                    />
                  )}
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => toggleSelect(item.id)}
                    className="absolute top-2.5 left-2.5 accent-gold-500 w-4 h-4 cursor-pointer"
                  />
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      await api.gallery.toggleFavorite(item.id, !item.favorite);
                      await refreshAll();
                    }}
                    className={`absolute top-2.5 right-2.5 p-1 rounded-lg bg-black/60 ${
                      item.favorite ? 'text-gold-400' : 'text-zinc-400'
                    }`}
                  >
                    <Star className="w-3.5 h-3.5 fill-current" />
                  </button>
                </div>

                <div className="p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span className="uppercase font-medium text-zinc-300 flex items-center gap-1">
                      {item.type === 'reel' && <Film className="w-3 h-3 text-purple-400" />}
                      {item.format} • {item.width}×{item.height}
                    </span>
                    <span>{item.createdAt.slice(0, 10)}</span>
                  </div>

                  <div className="flex items-center justify-between gap-1 pt-1" onClick={(e) => e.stopPropagation()}>
                    {item.projectState && (
                      <button
                        onClick={() => openGalleryItemInEditor(item)}
                        className="flex-1 py-1.5 rounded-lg bg-gold-500 hover:bg-gold-400 text-black font-semibold text-[11px] flex items-center justify-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" /> Edit
                      </button>
                    )}
                    {item.type === 'card' && (
                      <button
                        title="Copy to Clipboard"
                        onClick={async () => {
                          const ok = await api.gallery.copyToClipboard(item.filePath);
                          if (ok) toast('Copied image to clipboard!', 'success');
                        }}
                        className="p-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-zinc-300"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      title="Open File Location"
                      onClick={() => api.gallery.openFileLocation(item.filePath)}
                      className="p-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-zinc-300"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                    </button>
                    <button
                      title="Delete"
                      onClick={() => setPendingDeleteIds([item.id])}
                      className="p-1.5 rounded-lg bg-surface-800 hover:bg-red-600/30 text-zinc-400 hover:text-red-300"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {pendingDeleteIds && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-900 border border-zinc-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-semibold text-zinc-100">
              Delete {pendingDeleteIds.length} Export{pendingDeleteIds.length > 1 ? 's' : ''}?
            </h3>
            <p className="text-sm text-zinc-400">
              Remove {pendingDeleteIds.length > 1 ? 'these items' : 'this item'} from your Gallery history.
            </p>
            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={deleteFromDisk}
                onChange={(e) => setDeleteFromDisk(e.target.checked)}
                className="accent-red-500 w-4 h-4"
              />
              Also move file(s) on disk to Windows Recycle Bin
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setPendingDeleteIds(null)}
                className="px-4 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  const ids = pendingDeleteIds;
                  setPendingDeleteIds(null);
                  await api.gallery.delete(ids, deleteFromDisk);
                  setSelectedIds((prev) => {
                    const next = new Set(prev);
                    ids.forEach((id) => next.delete(id));
                    return next;
                  });
                  await refreshAll();
                  toast(
                    deleteFromDisk
                      ? `Deleted ${ids.length} item(s) from Gallery & moved to Recycle Bin`
                      : `Removed ${ids.length} item(s) from Gallery`,
                    'info'
                  );
                }}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold text-xs"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Schedule Batch to Facebook Modal */}
      {showFbModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-900 border border-zinc-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-zinc-100 flex items-center gap-2">
              <CalendarClock className="w-5 h-5 text-sky-400" /> Schedule {selectedIds.size} Item(s) to Facebook Page
            </h3>
            <p className="text-xs text-zinc-400">
              Uploads selected quote cards &amp; MP4 reels directly to Facebook&apos;s native scheduler. Posts will publish automatically even when your PC is off.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Start Date</label>
                <input
                  type="date"
                  value={fbStartDate}
                  onChange={(e) => setFbStartDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Posts Per Day</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={fbPerDay}
                  onChange={(e) => setFbPerDay(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-zinc-400 block mb-1">Daily Post Times (comma-separated, 24h)</label>
              <input
                value={fbTimesStr}
                onChange={(e) => setFbTimesStr(e.target.value)}
                placeholder="09:00,14:00,20:00"
                className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
              />
            </div>

            <div>
              <label className="text-xs text-zinc-400 block mb-1">Fallback Hashtags (if quote has none)</label>
              <input
                value={fbHashtags}
                onChange={(e) => setFbHashtags(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
              />
            </div>

            <div className="p-3 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-300">
              Schedule span:{' '}
              <strong className="text-sky-300">
                {Math.ceil(selectedIds.size / Math.max(1, fbPerDay))} day(s)
              </strong>{' '}
              starting {fbStartDate} ({fbPerDay} post/day).
            </div>

            {fbScheduling && fbProgress && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-zinc-300">
                  <span>{fbProgress.message}</span>
                  <span className="text-sky-400 font-semibold">
                    {fbProgress.current}/{fbProgress.total} ({fbProgress.percent}%)
                  </span>
                </div>
                <div className="h-2 bg-surface-950 rounded-full overflow-hidden border border-zinc-800">
                  <div
                    className="h-full bg-sky-500 transition-all duration-300"
                    style={{ width: `${fbProgress.percent}%` }}
                  />
                </div>
              </div>
            )}

            {fbErrorMsg && (
              <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/40 text-xs text-red-200 break-words">
                <strong>Error:</strong> {fbErrorMsg}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => !fbScheduling && setShowFbModal(false)}
                disabled={fbScheduling}
                className="px-4 py-2 rounded-xl bg-surface-800 text-xs text-zinc-300 disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                disabled={fbScheduling}
                onClick={async () => {
                  const selectedItems = gallery.filter((g) => selectedIds.has(g.id));
                  if (selectedItems.length === 0) {
                    toast('Select at least one card or reel', 'warning');
                    return;
                  }
                  setFbScheduling(true);
                  setFbErrorMsg(null);
                  setFbProgress({ current: 0, total: selectedItems.length, percent: 0, message: 'Starting Facebook upload...' });
                  try {
                    const times = fbTimesStr.split(',').map((t) => t.trim()).filter(Boolean);
                    const res = await api.facebook.scheduleBatch({
                      items: selectedItems.map((c) => ({
                        galleryItemId: c.id,
                        type: c.type,
                        filePath: c.filePath,
                        quoteId: c.quoteId,
                      })),
                      startDate: fbStartDate,
                      postsPerDay: fbPerDay,
                      times,
                      defaultHashtags: fbHashtags,
                    });
                    await refreshAll();
                    const scheduledIds = new Set<string>(
                      (res.results || []).filter((r: any) => r.ok).map((r: any) => String(r.galleryItemId))
                    );
                    if (scheduledIds.size > 0) {
                      setSelectedIds((prev) => {
                        const next = new Set(prev);
                        scheduledIds.forEach((id) => next.delete(id));
                        return next;
                      });
                    }
                    const firstErr = res.results?.find((r: any) => !r.ok)?.error;
                    if (res.failed > 0 && firstErr) {
                      setFbErrorMsg(firstErr);
                    }
                    if (res.scheduled > 0 || res.failed === 0) {
                      setShowFbModal(false);
                    }
                    toast(
                      `Facebook: ${res.scheduled} scheduled${res.failed > 0 ? `, ${res.failed} failed` : ''}${firstErr ? ` (${firstErr})` : ''}`,
                      res.failed > 0 ? 'warning' : 'success'
                    );
                  } catch (err: any) {
                    const msg = err?.message || 'Facebook scheduling failed. Check Settings.';
                    setFbErrorMsg(msg);
                    toast(msg, 'error');
                  } finally {
                    setFbScheduling(false);
                  }
                }}
                className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs disabled:opacity-50"
              >
                {fbScheduling ? 'Scheduling...' : 'Schedule Batch to Facebook'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
