import React, { useMemo, useState } from 'react';
import {
  Bell,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Download,
  Flame,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { PlannerItem, PlannerPlatform } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';

const PLATFORMS: PlannerPlatform[] = [
  'Instagram',
  'Facebook',
  'TikTok',
  'YouTube Shorts',
  'X',
  'Pinterest',
  'WhatsApp',
];

export const PlannerView: React.FC = () => {
  const { planner, quotes, refreshAll, toast } = useApp();

  const [viewMode, setViewMode] = useState<'month' | 'week'>('month');
  const [cursorDate, setCursorDate] = useState(new Date());
  const [editingItem, setEditingItem] = useState<Partial<PlannerItem> | null>(null);

  const year = cursorDate.getFullYear();
  const month = cursorDate.getMonth();

  const days = useMemo(() => {
    if (viewMode === 'week') {
      const start = new Date(cursorDate);
      start.setDate(cursorDate.getDate() - cursorDate.getDay());
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        return d;
      });
    }
    const first = new Date(year, month, 1);
    const startPad = first.getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const cells: Array<Date | null> = [];
    for (let i = 0; i < startPad; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) cells.push(new Date(year, month, d));
    return cells;
  }, [viewMode, cursorDate, year, month]);

  const counts = useMemo(() => {
    const posted = planner.filter((p) => p.status === 'posted').length;
    const ready = planner.filter((p) => p.status === 'ready').length;
    const planned = planner.filter((p) => p.status === 'planned').length;
    return { posted, ready, planned };
  }, [planner]);

  const handleAutoFillWeek = async () => {
    const unused = quotes.filter((q) => q.status === 'unused');
    const pool = unused.length >= 7 ? unused : quotes;
    if (pool.length === 0) {
      toast('No quotes available to schedule', 'warning');
      return;
    }
    const start = new Date();
    for (let i = 0; i < 7; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const q = pool[i % pool.length];
      await api.planner.upsert({
        date: d.toISOString().slice(0, 10),
        time: '18:00',
        platform: 'Instagram',
        quoteId: q.id,
        galleryItemId: null,
        status: 'planned',
        notes: q.text.slice(0, 60),
        notified: false,
      });
    }
    await refreshAll();
    toast('Auto-filled next 7 days!', 'success');
  };

  const handleDropQuote = async (e: React.DragEvent, dateStr: string) => {
    e.preventDefault();
    const quoteId = e.dataTransfer.getData('text/quote-id');
    if (!quoteId) return;
    const q = quotes.find((x) => x.id === quoteId);
    await api.planner.upsert({
      date: dateStr,
      time: '18:00',
      platform: 'Instagram',
      quoteId,
      galleryItemId: null,
      status: 'planned',
      notes: q?.text.slice(0, 60) || '',
      notified: false,
    });
    await refreshAll();
    toast(`Scheduled quote for ${dateStr}`, 'success');
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100 flex items-center gap-2">
            <CalendarIcon className="w-6 h-6 text-gold-400" /> Content Planner
          </h1>
          <div className="flex items-center gap-4 text-xs text-zinc-400 mt-1">
            <span>Planned: <strong className="text-zinc-200">{counts.planned}</strong></span>
            <span>Ready: <strong className="text-emerald-300">{counts.ready}</strong></span>
            <span>Posted: <strong className="text-gold-400">{counts.posted}</strong></span>
            <span className="flex items-center gap-1 text-amber-400">
              <Flame className="w-3.5 h-3.5" /> Streak: {counts.posted} posts
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => api.system.showNotification('QuoteForge Reminder', 'Time to post your daily quote!')}
            className="px-3.5 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-xs text-zinc-200 flex items-center gap-1.5"
          >
            <Bell className="w-3.5 h-3.5 text-gold-400" /> Test Reminder
          </button>
          <button
            onClick={handleAutoFillWeek}
            className="px-3.5 py-2 rounded-xl bg-purple-600/25 border border-purple-500/40 text-purple-200 text-xs font-medium flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" /> Auto-fill Week
          </button>
          <button
            onClick={() => api.planner.exportCsv().then((p) => p && toast(`Exported plan to ${p}`, 'success'))}
            className="px-3.5 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-xs text-zinc-200 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Draggable Quotes Sidebar */}
        <div className="lg:col-span-3 p-4 rounded-2xl bg-surface-900 border border-zinc-800 space-y-3 max-h-[640px] overflow-y-auto">
          <div className="text-xs font-semibold text-gold-400">Drag Quotes onto Calendar</div>
          {quotes.slice(0, 25).map((q) => (
            <div
              key={q.id}
              draggable
              onDragStart={(e) => e.dataTransfer.setData('text/quote-id', q.id)}
              className="p-2.5 rounded-xl bg-surface-950 border border-zinc-800 hover:border-gold-500/40 cursor-grab text-xs text-zinc-300"
            >
              <div className="line-clamp-2">{q.text}</div>
              <div className="text-[10px] text-zinc-500 mt-1">{q.category} • {q.status}</div>
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="lg:col-span-9 p-4 rounded-2xl bg-surface-900 border border-zinc-800 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCursorDate(new Date(year, month - 1, 1))}
                className="p-1.5 rounded-lg bg-surface-800 text-zinc-300"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <h2 className="text-sm font-semibold text-zinc-100">
                {cursorDate.toLocaleString('en-US', { month: 'long', year: 'numeric' })}
              </h2>
              <button
                onClick={() => setCursorDate(new Date(year, month + 1, 1))}
                className="p-1.5 rounded-lg bg-surface-800 text-zinc-300"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <div className="flex gap-1 bg-surface-950 p-1 rounded-xl border border-zinc-800 text-xs">
              <button
                onClick={() => setViewMode('month')}
                className={`px-3 py-1 rounded-lg ${viewMode === 'month' ? 'bg-gold-500 text-black font-semibold' : 'text-zinc-400'}`}
              >
                Month
              </button>
              <button
                onClick={() => setViewMode('week')}
                className={`px-3 py-1 rounded-lg ${viewMode === 'week' ? 'bg-gold-500 text-black font-semibold' : 'text-zinc-400'}`}
              >
                Week
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-medium text-zinc-500">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2">
            {days.map((d, idx) => {
              if (!d) return <div key={idx} className="min-h-[92px] rounded-xl bg-surface-950/40" />;
              const dateStr = d.toISOString().slice(0, 10);
              const dayItems = planner.filter((p) => p.date === dateStr);
              const isToday = dateStr === new Date().toISOString().slice(0, 10);
              return (
                <div
                  key={dateStr}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => handleDropQuote(e, dateStr)}
                  className={`min-h-[96px] p-2 rounded-xl border flex flex-col gap-1 ${
                    isToday ? 'border-gold-500/60 bg-gold-500/5' : 'border-zinc-800 bg-surface-950'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-semibold ${isToday ? 'text-gold-400' : 'text-zinc-400'}`}>
                      {d.getDate()}
                    </span>
                    <button
                      onClick={() =>
                        setEditingItem({
                          date: dateStr,
                          time: '18:00',
                          platform: 'Instagram',
                          status: 'planned',
                          notes: '',
                        })
                      }
                      className="text-zinc-600 hover:text-gold-400"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1 overflow-y-auto max-h-20">
                    {dayItems.map((it) => (
                      <button
                        key={it.id}
                        onClick={() => setEditingItem(it)}
                        className={`w-full text-left px-1.5 py-1 rounded text-[10px] truncate ${
                          it.status === 'posted'
                            ? 'bg-emerald-500/20 text-emerald-200'
                            : it.status === 'ready'
                            ? 'bg-gold-500/20 text-gold-200'
                            : 'bg-surface-800 text-zinc-300'
                        }`}
                      >
                        {it.time} {it.platform.slice(0, 2)} • {it.notes || 'Post'}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Edit Schedule Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-900 border border-zinc-800 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-zinc-100">Schedule Post ({editingItem.date})</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Time</label>
                <input
                  type="time"
                  value={editingItem.time || '18:00'}
                  onChange={(e) => setEditingItem({ ...editingItem, time: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Platform</label>
                <select
                  value={editingItem.platform || 'Instagram'}
                  onChange={(e) => setEditingItem({ ...editingItem, platform: e.target.value as PlannerPlatform })}
                  className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
                >
                  {PLATFORMS.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Status</label>
              <select
                value={editingItem.status || 'planned'}
                onChange={(e) => setEditingItem({ ...editingItem, status: e.target.value as any })}
                className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
              >
                <option value="planned">Planned</option>
                <option value="ready">Ready</option>
                <option value="posted">Posted</option>
                <option value="skipped">Skipped</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Quote / Notes</label>
              <textarea
                rows={3}
                value={editingItem.notes || ''}
                onChange={(e) => setEditingItem({ ...editingItem, notes: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
              />
            </div>
            <div className="flex justify-between pt-2">
              {editingItem.id ? (
                <button
                  onClick={async () => {
                    await api.planner.delete(editingItem.id!);
                    setEditingItem(null);
                    await refreshAll();
                  }}
                  className="px-3 py-2 rounded-xl bg-red-600/20 text-red-300 text-xs flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              ) : (
                <div />
              )}
              <div className="flex gap-2">
                <button onClick={() => setEditingItem(null)} className="px-4 py-2 rounded-xl bg-surface-800 text-xs text-zinc-300">
                  Cancel
                </button>
                <button
                  onClick={async () => {
                    await api.planner.upsert(editingItem);
                    setEditingItem(null);
                    await refreshAll();
                    toast('Schedule saved', 'success');
                  }}
                  className="px-4 py-2 rounded-xl bg-gold-500 text-black font-semibold text-xs"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
