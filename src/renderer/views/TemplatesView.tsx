import React, { useEffect, useState } from 'react';
import { Copy, Download, Edit2, FileUp, Sparkles, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { renderCardToDataUrl } from '../lib/cardRenderer';

export const TemplatesView: React.FC = () => {
  const { templates, activeBrand, refreshAll, setEditorState, setActiveTab, toast, confirm } = useApp();
  const [thumbs, setThumbs] = useState<Record<string, string>>({});

  // Auto-generate template preview thumbnails lazily
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const t of templates) {
        if (t.thumbnailDataUrl || thumbs[t.id]) continue;
        try {
          const isUrdu = t.id === 'tpl-urdu-nastaliq' || t.config.textBlock?.rtl === 'rtl';
          const sampleText = isUrdu
            ? 'خاموشی بھی ایک زبان ہے، بس سمجھنے والا دل چاہیے۔'
            : 'Pure soul always wins in the end.';
          const url = await renderCardToDataUrl({
            quoteText: sampleText,
            highlights: isUrdu
              ? [{ id: 't', start: 0, end: 6, color: t.config.decorations?.color || '#E5B84B', bold: true }]
              : [{ id: 't', start: 0, end: 9, color: t.config.decorations?.color || '#E5B84B', bold: true }],
            config: t.config,
            brand: activeBrand,
            scale: 0.24,
            format: 'jpg',
            quality: 0.78,
          });
          if (!cancelled) {
            setThumbs((prev) => ({ ...prev, [t.id]: url }));
          }
        } catch {}
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [templates, activeBrand, thumbs]);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Templates</h1>
          <p className="text-xs text-zinc-400">
            12 built-in studio presets + your custom saved templates (.qft JSON).
          </p>
        </div>
        <button
          onClick={async () => {
            const imported = await api.templates.importTemplate();
            if (imported) {
              await refreshAll();
              toast(`Imported template: ${imported.name}`, 'success');
            }
          }}
          className="px-4 py-2 rounded-xl bg-gold-500 hover:bg-gold-400 text-black font-semibold text-xs flex items-center gap-1.5"
        >
          <FileUp className="w-4 h-4" /> Import Template (.qft)
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
        {templates.map((t) => {
          const preview = t.thumbnailDataUrl || thumbs[t.id];
          return (
            <div
              key={t.id}
              className="group rounded-2xl overflow-hidden bg-surface-900 border border-zinc-800 hover:border-gold-500/50 transition flex flex-col"
            >
              <div className="aspect-[4/5] bg-surface-950 relative overflow-hidden">
                {preview ? (
                  <img src={preview} alt={t.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-zinc-600 text-xs">
                    Rendering...
                  </div>
                )}
                <button
                  onClick={() => {
                    setEditorState({ config: JSON.parse(JSON.stringify(t.config)) });
                    setActiveTab('editor');
                    toast(`Applied "${t.name}" in Editor`, 'success');
                  }}
                  className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition flex items-center justify-center"
                >
                  <span className="px-3.5 py-2 rounded-xl bg-gold-500 text-black font-semibold text-xs flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> Use Template
                  </span>
                </button>
              </div>
              <div className="p-3 space-y-2">
                <div className="flex items-center justify-between gap-1">
                  <div className="text-xs font-semibold text-zinc-100 truncate">{t.name}</div>
                  {t.isBuiltin && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-gold-500/15 text-gold-300 shrink-0">
                      Preset
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between text-[11px] text-zinc-500">
                  <span>{t.canvasWidth}×{t.canvasHeight}</span>
                  <div className="flex items-center gap-1">
                    <button
                      title="Duplicate"
                      onClick={async () => {
                        await api.templates.upsert({
                          ...t,
                          id: undefined,
                          name: `${t.name} Copy`,
                          isBuiltin: false,
                        });
                        await refreshAll();
                        toast('Template duplicated', 'success');
                      }}
                      className="p-1 hover:text-zinc-200"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      title="Rename"
                      onClick={async () => {
                        const next = window.prompt('Rename template:', t.name);
                        if (next?.trim()) {
                          await api.templates.upsert({ ...t, name: next.trim() });
                          await refreshAll();
                        }
                      }}
                      className="p-1 hover:text-zinc-200"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      title="Export .qft"
                      onClick={() => api.templates.exportTemplate(t).then((p) => p && toast(`Exported to ${p}`, 'success'))}
                      className="p-1 hover:text-zinc-200"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    {!t.isBuiltin && (
                      <button
                        title="Delete"
                        onClick={() =>
                          confirm('Delete Template', `Delete "${t.name}"?`, async () => {
                            await api.templates.delete(t.id);
                            await refreshAll();
                          })
                        }
                        className="p-1 hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
