import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  Grid,
  Highlighter,
  Image as ImageIcon,
  Layers,
  Lock,
  Maximize2,
  Palette,
  Plus,
  Redo2,
  Save,
  Shuffle,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Group, Image as KonvaImage, Layer, Line, Path, Rect, Stage, Text as KonvaText, Transformer } from 'react-konva';
import { v4 as uuidv4 } from 'uuid';
import {
  BUILTIN_FONTS,
  CANVAS_PRESETS,
  GOLD_PRESETS,
  LIGHT_OVERLAYS,
  ORNAMENTS,
} from '../../shared/constants';
import { EditorProjectConfig, ExtraElement, HighlightGroup } from '../../shared/types';
import {
  applyTextTransform,
  calculateAutoFitFontSize,
  contrastRatio,
  formatBatchFilename,
  hexToRgb,
  parseHighlightedSegments,
  resolveDirection,
  smartLineBreak,
  tokenizeText,
} from '../../shared/utils';
import { useApp } from '../context/AppContext';
import { api, assetUrl } from '../lib/api';
import { renderCardToDataUrl } from '../lib/cardRenderer';

type InspectorTab = 'quote' | 'text' | 'ornaments' | 'bg' | 'layers';

export const EditorView: React.FC = () => {
  const {
    editorQuoteId,
    editorText,
    editorAuthor,
    editorHighlights,
    editorConfig,
    setEditorState,
    quotes,
    backgrounds,
    templates,
    customFonts,
    activeBrand,
    settings,
    refreshAll,
    toast,
  } = useApp();

  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('quote');
  const [zoom, setZoom] = useState(0.45);
  const [showGrid, setShowGrid] = useState(false);
  const [snapGuideX, setSnapGuideX] = useState(false);
  const [snapGuideY, setSnapGuideY] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [exportFormat, setExportFormat] = useState<'png' | 'jpg' | 'webp'>('png');
  const [exportScale, setExportScale] = useState<1 | 2>(1);
  const [exporting, setExporting] = useState(false);
  const [aiHighlighting, setAiHighlighting] = useState(false);

  // Active highlight brush
  const [hlColor, setHlColor] = useState('#E5B84B');
  const [hlGlow, setHlGlow] = useState(true);
  const [hlBold, setHlBold] = useState(true);
  const [hlItalic, setHlItalic] = useState(false);
  const [hlUnderline, setHlUnderline] = useState(false);
  const [hlMarker, setHlMarker] = useState<string | null>(null);

  // 50-step Undo/Redo history
  const [history, setHistory] = useState<EditorProjectConfig[]>([]);
  const [redoStack, setRedoStack] = useState<EditorProjectConfig[]>([]);

  const containerRef = useRef<HTMLDivElement>(null);
  const trRef = useRef<any>(null);
  const stageRef = useRef<any>(null);

  const [bgImageEl, setBgImageEl] = useState<HTMLImageElement | null>(null);
  const [extraImageMap, setExtraImageMap] = useState<Record<string, HTMLImageElement>>({});

  // Load background HTMLImageElement for Konva
  useEffect(() => {
    const src = assetUrl(editorConfig.background.filePath);
    if (!src) {
      setBgImageEl(null);
      return;
    }
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setBgImageEl(img);
    img.src = src;
  }, [editorConfig.background.filePath]);

  // Load extra element images
  useEffect(() => {
    for (const el of editorConfig.extraElements) {
      if ((el.type === 'image' || el.type === 'sticker') && el.src && !extraImageMap[el.id]) {
        const img = new window.Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => setExtraImageMap((prev) => ({ ...prev, [el.id]: img }));
        img.src = assetUrl(el.src);
      }
    }
  }, [editorConfig.extraElements, extraImageMap]);

  const fitToScreen = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const pad = 64;
    const scaleX = (rect.width - pad) / editorConfig.canvasWidth;
    const scaleY = (rect.height - pad) / editorConfig.canvasHeight;
    setZoom(Math.max(0.15, Math.min(1.2, Math.min(scaleX, scaleY))));
  }, [editorConfig.canvasWidth, editorConfig.canvasHeight]);

  useEffect(() => {
    fitToScreen();
  }, [fitToScreen]);

  const updateConfig = useCallback(
    (updater: (prev: EditorProjectConfig) => EditorProjectConfig, recordHistory = true) => {
      if (recordHistory) {
        setHistory((h) => [...h.slice(-49), JSON.parse(JSON.stringify(editorConfig))]);
        setRedoStack([]);
      }
      setEditorState({ config: updater(JSON.parse(JSON.stringify(editorConfig))) });
    },
    [editorConfig, setEditorState]
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setRedoStack((r) => [...r, JSON.parse(JSON.stringify(editorConfig))]);
    setHistory((h) => h.slice(0, -1));
    setEditorState({ config: prev });
  }, [history, editorConfig, setEditorState]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setHistory((h) => [...h, JSON.parse(JSON.stringify(editorConfig))]);
    setRedoStack((r) => r.slice(0, -1));
    setEditorState({ config: next });
  }, [redoStack, editorConfig, setEditorState]);

  // Attach Transformer
  useEffect(() => {
    if (!trRef.current || !stageRef.current) return;
    if (!selectedNodeId) {
      trRef.current.nodes([]);
      return;
    }
    const node = stageRef.current.findOne(`#${selectedNodeId}`);
    if (node) {
      trRef.current.nodes([node]);
    } else {
      trRef.current.nodes([]);
    }
  }, [selectedNodeId, editorConfig]);

  // Save draft / highlights to SQLite
  const handleSaveDraft = useCallback(async () => {
    if (editorQuoteId) {
      const existing = quotes.find((q) => q.id === editorQuoteId);
      if (existing) {
        await api.quotes.update({
          ...existing,
          text: editorText,
          author: editorAuthor,
          highlights: editorHighlights,
        });
        await refreshAll();
        toast('Quote & highlights saved!', 'success');
        return;
      }
    }
    toast('Draft saved in editor state', 'success');
  }, [editorQuoteId, editorText, editorAuthor, editorHighlights, quotes, refreshAll, toast]);

  // Export Card
  const handleExportCard = useCallback(async () => {
    setExporting(true);
    try {
      const dataUrl = await renderCardToDataUrl({
        quoteText: editorText,
        authorText: editorAuthor,
        highlights: editorHighlights,
        config: editorConfig,
        brand: activeBrand,
        scale: exportScale,
        format: exportFormat,
        quality: 0.94,
      });

      const filename = formatBatchFilename(settings?.namingPattern || '{date}_{index}_{first-words}', {
        index: 1,
        text: editorText,
        size: `${editorConfig.canvasWidth}x${editorConfig.canvasHeight}`,
      });

      const res = await api.gallery.saveCardExport({
        dataUrl,
        outputFolder: settings?.defaultExportFolder || undefined,
        filename,
        format: exportFormat,
        quoteId: editorQuoteId,
        width: editorConfig.canvasWidth * exportScale,
        height: editorConfig.canvasHeight * exportScale,
        projectState: JSON.stringify({
          quoteId: editorQuoteId,
          text: editorText,
          author: editorAuthor,
          highlights: editorHighlights,
          config: editorConfig,
        }),
      });
      await refreshAll();
      toast(`Exported ${exportFormat.toUpperCase()} to ${res.outPath}`, 'success');
    } catch (err: any) {
      toast(`Export failed: ${err?.message || err}`, 'error');
    } finally {
      setExporting(false);
    }
  }, [
    editorText,
    editorAuthor,
    editorHighlights,
    editorConfig,
    activeBrand,
    exportScale,
    exportFormat,
    settings,
    editorQuoteId,
    refreshAll,
    toast,
  ]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.ctrlKey && e.key.toLowerCase() === 'z') {
        if (!inInput) {
          e.preventDefault();
          handleUndo();
        }
      } else if (e.ctrlKey && e.key.toLowerCase() === 'y') {
        if (!inInput) {
          e.preventDefault();
          handleRedo();
        }
      } else if (e.ctrlKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveDraft();
      } else if (e.ctrlKey && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        handleExportCard();
      } else if (e.ctrlKey && e.key.toLowerCase() === 'd' && selectedNodeId) {
        e.preventDefault();
        const found = editorConfig.extraElements.find((el) => el.id === selectedNodeId);
        if (found) {
          const copy = { ...found, id: uuidv4(), name: `${found.name} Copy`, x: found.x + 30, y: found.y + 30 };
          updateConfig((c) => ({ ...c, extraElements: [...c.extraElements, copy] }));
        }
      } else if (e.key === 'Delete' && !inInput && selectedNodeId && selectedNodeId !== 'text-block') {
        updateConfig((c) => ({
          ...c,
          extraElements: c.extraElements.filter((el) => el.id !== selectedNodeId),
        }));
        setSelectedNodeId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, handleSaveDraft, handleExportCard, selectedNodeId, editorConfig.extraElements, updateConfig]);

  // Readability / contrast check
  const readability = useMemo(() => {
    const fg = hexToRgb(editorConfig.textBlock.color);
    // Approximate effective background darkness based on darken + vignette
    const darkness = Math.min(0.95, editorConfig.overlays.darken + editorConfig.overlays.vignette * 0.35);
    const bgLevel = Math.round(60 * (1 - darkness));
    const ratio = contrastRatio(fg, { r: bgLevel, g: bgLevel, b: bgLevel });
    return {
      ratio: Number(ratio.toFixed(1)),
      ok: ratio >= 4.5,
    };
  }, [editorConfig.textBlock.color, editorConfig.overlays.darken, editorConfig.overlays.vignette]);

  // Word tokens for interactive click-to-highlight
  const tokens = useMemo(() => tokenizeText(editorText), [editorText]);

  const toggleWordHighlight = (start: number, end: number) => {
    const existingIdx = editorHighlights.findIndex((h) => h.start <= start && h.end >= end);
    if (existingIdx >= 0) {
      setEditorState({ highlights: editorHighlights.filter((_, i) => i !== existingIdx) });
    } else {
      const next: HighlightGroup = {
        id: uuidv4(),
        start,
        end,
        color: hlColor,
        glow: hlGlow,
        glowColor: hlColor,
        bold: hlBold,
        italic: hlItalic,
        underline: hlUnderline,
        bgMarker: hlMarker,
      };
      setEditorState({ highlights: [...editorHighlights, next] });
    }
  };

  const handleAutoHighlightAi = async () => {
    if (!editorText.trim()) return;
    setAiHighlighting(true);
    try {
      const picks = await api.ai.autoHighlight(editorText);
      const next: HighlightGroup[] = picks.map((p: { start: number; end: number }) => ({
        id: uuidv4(),
        start: p.start,
        end: p.end,
        color: hlColor,
        glow: true,
        glowColor: hlColor,
        bold: true,
      }));
      setEditorState({ highlights: next });
      toast(`Auto-highlighted ${next.length} key phrase(s)!`, 'success');
    } catch (err: any) {
      toast(err?.message || 'AI Auto-highlight failed. Click words manually to highlight.', 'warning');
    } finally {
      setAiHighlighting(false);
    }
  };

  const handleRandomizeStyle = () => {
    const randomFont = BUILTIN_FONTS[Math.floor(Math.random() * 14)];
    const randomGold = GOLD_PRESETS[Math.floor(Math.random() * GOLD_PRESETS.length)];
    const randomOrn = ORNAMENTS[Math.floor(Math.random() * ORNAMENTS.length)];
    const randomBg = backgrounds[Math.floor(Math.random() * backgrounds.length)];

    updateConfig((c) => {
      c.textBlock.fontFamily = randomFont.family;
      c.decorations.ornamentId = randomOrn.id;
      c.decorations.color = randomGold.color;
      c.overlays.darken = Math.max(0.42, c.overlays.darken);
      c.textBlock.color = '#F8F6F0';
      if (randomBg) {
        c.background.id = randomBg.id;
        c.background.filePath = randomBg.filePath;
      }
      return c;
    });
    setEditorState({
      highlights: editorHighlights.map((h) => ({ ...h, color: randomGold.color, glowColor: randomGold.color })),
    });
    toast('Style randomized with readability check!', 'info');
  };

  const handleSaveAsTemplate = async () => {
    const name = window.prompt('Template Name:', 'My Custom Style');
    if (!name?.trim()) return;
    const thumb = await renderCardToDataUrl({
      quoteText: editorText,
      authorText: editorAuthor,
      highlights: editorHighlights,
      config: editorConfig,
      brand: activeBrand,
      scale: 0.25,
      format: 'jpg',
      quality: 0.75,
    });
    await api.templates.upsert({
      name: name.trim(),
      isBuiltin: false,
      thumbnailDataUrl: thumb,
      canvasWidth: editorConfig.canvasWidth,
      canvasHeight: editorConfig.canvasHeight,
      bgRule: 'fixed',
      bgCollection: 'All',
      fixedBgId: editorConfig.background.id,
      config: editorConfig,
    });
    await refreshAll();
    toast(`Saved template "${name.trim()}"`, 'success');
  };

  // Compute rendered lines for Konva preview
  const tb = editorConfig.textBlock;
  const rawText = applyTextTransform(editorText, tb.textTransform);
  const dir = resolveDirection(rawText, tb.rtl);
  const { fontSize: computedFontSize, lines: computedLines } = useMemo(() => {
    if (tb.autoFit) {
      return calculateAutoFitFontSize(rawText, tb.width, tb.height, tb.fontSize, tb.lineHeight);
    }
    if (tb.smartLineBreak) {
      const maxChars = Math.max(10, Math.floor(tb.width / (tb.fontSize * 0.54)));
      return { fontSize: tb.fontSize, lines: smartLineBreak(rawText, maxChars) };
    }
    return { fontSize: tb.fontSize, lines: rawText.split(/\r?\n/) };
  }, [rawText, tb]);

  const lineStep = computedFontSize * tb.lineHeight;
  const totalTextHeight = computedLines.length * lineStep;
  const textStartY = tb.y + (tb.height - totalTextHeight) / 2;
  const activeOrn = ORNAMENTS.find((o) => o.id === editorConfig.decorations.ornamentId) || ORNAMENTS[0];

  const layerVisible = (type: string) => editorConfig.layers.find((l) => l.type === type)?.visible ?? true;

  const allFonts = [
    ...BUILTIN_FONTS,
    ...customFonts.map((f) => ({ name: `${f.name} (Custom)`, family: f.family, category: 'Custom' })),
  ];

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col">
      {/* Top Toolbar */}
      <div className="h-12 px-4 border-b border-zinc-800 bg-surface-900/90 flex items-center justify-between gap-2 shrink-0 overflow-x-auto">
        <div className="flex items-center gap-2">
          <select
            value={editorConfig.sizePreset}
            onChange={(e) => {
              const p = CANVAS_PRESETS.find((x) => x.id === e.target.value);
              if (p) {
                updateConfig((c) => ({
                  ...c,
                  sizePreset: p.id,
                  canvasWidth: p.width,
                  canvasHeight: p.height,
                  textBlock: {
                    ...c.textBlock,
                    width: Math.round(p.width * 0.8),
                    x: Math.round(p.width * 0.1),
                    y: Math.round(p.height * 0.3),
                    height: Math.round(p.height * 0.4),
                  },
                }));
              }
            }}
            className="px-2.5 py-1.5 rounded-lg bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
          >
            {CANVAS_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.width}×{p.height})
              </option>
            ))}
            <option value="custom">Custom ({editorConfig.canvasWidth}×{editorConfig.canvasHeight})</option>
          </select>

          <select
            onChange={(e) => {
              const t = templates.find((x) => x.id === e.target.value);
              if (t) {
                updateConfig(() => JSON.parse(JSON.stringify(t.config)));
                toast(`Applied template: ${t.name}`, 'info');
              }
              e.target.value = '';
            }}
            className="px-2.5 py-1.5 rounded-lg bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
          >
            <option value="">Apply Template...</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>

          <button
            onClick={handleRandomizeStyle}
            className="px-2.5 py-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-xs text-gold-300 flex items-center gap-1"
          >
            <Shuffle className="w-3.5 h-3.5" /> Randomize
          </button>

          <button
            onClick={handleSaveAsTemplate}
            className="px-2.5 py-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-xs text-zinc-200"
          >
            Save Template
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button onClick={handleUndo} disabled={history.length === 0} className="p-1.5 rounded-lg bg-surface-800 text-zinc-300 disabled:opacity-30" title="Undo (Ctrl+Z)">
            <Undo2 className="w-4 h-4" />
          </button>
          <button onClick={handleRedo} disabled={redoStack.length === 0} className="p-1.5 rounded-lg bg-surface-800 text-zinc-300 disabled:opacity-30" title="Redo (Ctrl+Y)">
            <Redo2 className="w-4 h-4" />
          </button>
          <button onClick={() => setZoom((z) => Math.max(0.15, z - 0.08))} className="p-1.5 rounded-lg bg-surface-800 text-zinc-300">
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs text-zinc-400 w-10 text-center">{Math.round(zoom * 100)}%</span>
          <button onClick={() => setZoom((z) => Math.min(1.5, z + 0.08))} className="p-1.5 rounded-lg bg-surface-800 text-zinc-300">
            <ZoomIn className="w-4 h-4" />
          </button>
          <button onClick={fitToScreen} className="p-1.5 rounded-lg bg-surface-800 text-zinc-300" title="Fit to Screen">
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => setShowGrid((g) => !g)}
            className={`p-1.5 rounded-lg ${showGrid ? 'bg-gold-500/20 text-gold-300' : 'bg-surface-800 text-zinc-300'}`}
            title="Safe-Zone Grid"
          >
            <Grid className="w-4 h-4" />
          </button>

          <div className="h-5 w-px bg-zinc-800 mx-1" />

          <button
            onClick={handleSaveDraft}
            className="px-3 py-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-xs text-zinc-200 flex items-center gap-1"
          >
            <Save className="w-3.5 h-3.5" /> Save
          </button>
          <select
            value={exportFormat}
            onChange={(e) => setExportFormat(e.target.value as any)}
            className="px-2 py-1.5 rounded-lg bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
          >
            <option value="png">PNG</option>
            <option value="jpg">JPG</option>
            <option value="webp">WEBP</option>
          </select>
          <select
            value={exportScale}
            onChange={(e) => setExportScale(Number(e.target.value) as any)}
            className="px-2 py-1.5 rounded-lg bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
          >
            <option value={1}>1x</option>
            <option value={2}>2x</option>
          </select>
          <button
            onClick={handleExportCard}
            disabled={exporting}
            className="px-4 py-1.5 rounded-lg bg-gold-500 hover:bg-gold-400 text-black font-semibold text-xs flex items-center gap-1.5 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" /> {exporting ? 'Exporting...' : 'Export'}
          </button>
        </div>
      </div>

      {/* Main Split: Canvas + Inspector */}
      <div className="flex-1 flex min-h-0">
        {/* Canvas Viewport */}
        <div
          ref={containerRef}
          className="flex-1 bg-surface-950 overflow-auto flex items-center justify-center p-6 relative"
        >
          {/* Readability Badge */}
          <div
            className={`absolute top-3 left-3 z-10 px-3 py-1.5 rounded-xl border text-xs flex items-center gap-2 backdrop-blur-md ${
              readability.ok
                ? 'bg-emerald-950/80 border-emerald-500/30 text-emerald-300'
                : 'bg-amber-950/90 border-amber-500/40 text-amber-200'
            }`}
          >
            <span>Contrast: {readability.ratio}:1</span>
            {!readability.ok && (
              <button
                onClick={() =>
                  updateConfig((c) => ({
                    ...c,
                    overlays: { ...c.overlays, darken: Math.max(0.55, c.overlays.darken + 0.2) },
                  }))
                }
                className="underline font-semibold text-gold-300"
              >
                Auto-Fix
              </button>
            )}
          </div>

          <div
            style={{
              width: editorConfig.canvasWidth * zoom,
              height: editorConfig.canvasHeight * zoom,
            }}
            className="shadow-2xl ring-1 ring-white/10 shrink-0"
          >
            <Stage
              ref={stageRef}
              width={editorConfig.canvasWidth}
              height={editorConfig.canvasHeight}
              scaleX={zoom}
              scaleY={zoom}
              onMouseDown={(e) => {
                if (e.target === e.target.getStage()) setSelectedNodeId(null);
              }}
            >
              <Layer>
                {/* Base Background */}
                <Rect width={editorConfig.canvasWidth} height={editorConfig.canvasHeight} fill="#09090b" />
                {layerVisible('background') && bgImageEl && (
                  <KonvaImage
                    image={bgImageEl}
                    width={editorConfig.canvasWidth}
                    height={editorConfig.canvasHeight}
                    scaleX={editorConfig.background.flipX ? -1 : 1}
                    scaleY={editorConfig.background.flipY ? -1 : 1}
                    x={editorConfig.background.flipX ? editorConfig.canvasWidth : 0}
                    y={editorConfig.background.flipY ? editorConfig.canvasHeight : 0}
                  />
                )}

                {/* Overlays */}
                {layerVisible('overlay') && (
                  <Group listening={false}>
                    {editorConfig.overlays.darken > 0 && (
                      <Rect
                        width={editorConfig.canvasWidth}
                        height={editorConfig.canvasHeight}
                        fill={`rgba(0,0,0,${editorConfig.overlays.darken})`}
                      />
                    )}
                    {editorConfig.overlays.tintOpacity > 0 && (
                      <Rect
                        width={editorConfig.canvasWidth}
                        height={editorConfig.canvasHeight}
                        fill={editorConfig.overlays.tintColor}
                        opacity={editorConfig.overlays.tintOpacity}
                      />
                    )}
                    {editorConfig.overlays.vignette > 0 && (
                      <Rect
                        width={editorConfig.canvasWidth}
                        height={editorConfig.canvasHeight}
                        fillRadialGradientStartPoint={{ x: editorConfig.canvasWidth / 2, y: editorConfig.canvasHeight / 2 }}
                        fillRadialGradientEndPoint={{ x: editorConfig.canvasWidth / 2, y: editorConfig.canvasHeight / 2 }}
                        fillRadialGradientStartRadius={Math.min(editorConfig.canvasWidth, editorConfig.canvasHeight) * 0.25}
                        fillRadialGradientEndRadius={Math.max(editorConfig.canvasWidth, editorConfig.canvasHeight) * 0.72}
                        fillRadialGradientColorStops={[0, 'rgba(0,0,0,0)', 1, `rgba(0,0,0,${editorConfig.overlays.vignette})`]}
                      />
                    )}
                  </Group>
                )}

                {/* Safe-zone Grid */}
                {showGrid && (
                  <Group listening={false}>
                    <Rect
                      x={editorConfig.canvasWidth * 0.08}
                      y={editorConfig.canvasHeight * 0.08}
                      width={editorConfig.canvasWidth * 0.84}
                      height={editorConfig.canvasHeight * 0.84}
                      stroke="rgba(229,184,75,0.4)"
                      dash={[8, 6]}
                      strokeWidth={2}
                    />
                    <Line
                      points={[editorConfig.canvasWidth / 2, 0, editorConfig.canvasWidth / 2, editorConfig.canvasHeight]}
                      stroke="rgba(255,255,255,0.2)"
                      dash={[6, 6]}
                    />
                  </Group>
                )}

                {/* Snap Guides */}
                {snapGuideX && (
                  <Line
                    points={[editorConfig.canvasWidth / 2, 0, editorConfig.canvasWidth / 2, editorConfig.canvasHeight]}
                    stroke="#E5B84B"
                    strokeWidth={2}
                  />
                )}
                {snapGuideY && (
                  <Line
                    points={[0, editorConfig.canvasHeight / 2, editorConfig.canvasWidth, editorConfig.canvasHeight / 2]}
                    stroke="#E5B84B"
                    strokeWidth={2}
                  />
                )}

                {/* Decorations */}
                {layerVisible('decorations') && editorConfig.decorations.enabled && (
                  <Group listening={false}>
                    {[
                      editorConfig.decorations.showTop ? textStartY - editorConfig.decorations.spacing : null,
                      editorConfig.decorations.showBottom ? textStartY + totalTextHeight + editorConfig.decorations.spacing : null,
                    ]
                      .filter((y): y is number => y !== null)
                      .map((divY, idx) => {
                        const cx = tb.x + tb.width / 2;
                        const half = editorConfig.decorations.lineLength / 2;
                        const gap = activeOrn.svgPath ? 24 : 0;
                        return (
                          <Group key={idx}>
                            <Line
                              points={[cx - half, divY, cx - gap, divY]}
                              stroke={editorConfig.decorations.color}
                              strokeWidth={editorConfig.decorations.thickness}
                            />
                            <Line
                              points={[cx + gap, divY, cx + half, divY]}
                              stroke={editorConfig.decorations.color}
                              strokeWidth={editorConfig.decorations.thickness}
                            />
                            {activeOrn.svgPath && (
                              <Path
                                data={activeOrn.svgPath}
                                x={cx - 16}
                                y={divY - 16}
                                stroke={editorConfig.decorations.color}
                                strokeWidth={1.8}
                              />
                            )}
                          </Group>
                        );
                      })}
                  </Group>
                )}

                {/* Quote Text Block (Draggable + Highlighted) */}
                {layerVisible('text') && (
                  <Group
                    id="text-block"
                    x={tb.x}
                    y={tb.y}
                    width={tb.width}
                    height={tb.height}
                    rotation={tb.rotation}
                    draggable={!editorConfig.layers.find((l) => l.type === 'text')?.locked}
                    onClick={() => setSelectedNodeId('text-block')}
                    onDragMove={(e) => {
                      const nx = e.target.x();
                      const ny = e.target.y();
                      const center = nx + tb.width / 2;
                      const snapX = Math.abs(center - editorConfig.canvasWidth / 2) < 16;
                      setSnapGuideX(snapX);
                      if (snapX) e.target.x(editorConfig.canvasWidth / 2 - tb.width / 2);
                      const cy = ny + tb.height / 2;
                      const snapY = Math.abs(cy - editorConfig.canvasHeight / 2) < 16;
                      setSnapGuideY(snapY);
                      if (snapY) e.target.y(editorConfig.canvasHeight / 2 - tb.height / 2);
                    }}
                    onDragEnd={(e) => {
                      setSnapGuideX(false);
                      setSnapGuideY(false);
                      updateConfig((c) => ({
                        ...c,
                        textBlock: { ...c.textBlock, x: Math.round(e.target.x()), y: Math.round(e.target.y()) },
                      }));
                    }}
                  >
                    {tb.bgBox.enabled && (
                      <Rect
                        x={-tb.bgBox.padding}
                        y={(tb.height - totalTextHeight) / 2 - tb.bgBox.padding}
                        width={tb.width + tb.bgBox.padding * 2}
                        height={totalTextHeight + tb.bgBox.padding * 2}
                        fill={tb.bgBox.color}
                        opacity={tb.bgBox.opacity}
                        cornerRadius={tb.bgBox.radius}
                      />
                    )}

                    {/* Render highlighted text lines */}
                    {(() => {
                      let cursor = 0;
                      const measureCanvas = document.createElement('canvas').getContext('2d')!;
                      return computedLines.map((line, li) => {
                        const found = rawText.indexOf(line, cursor);
                        const lStart = found >= 0 ? found : cursor;
                        cursor = lStart + line.length;
                        const segs = parseHighlightedSegments(line, editorHighlights, lStart);

                        let totalW = 0;
                        const items = segs.map((seg) => {
                          const bold = seg.highlight?.bold || tb.fontWeight >= 600;
                          const italic = seg.highlight?.italic ?? tb.italic;
                          measureCanvas.font = `${italic ? 'italic ' : ''}${bold ? 700 : tb.fontWeight} ${computedFontSize}px ${tb.fontFamily}`;
                          const w = measureCanvas.measureText(seg.text).width;
                          totalW += w;
                          return { seg, w, bold, italic };
                        });
                        if (dir === 'rtl') items.reverse();

                        let curX = (tb.width - totalW) / 2;
                        if (tb.align === 'left') curX = 0;
                        if (tb.align === 'right') curX = tb.width - totalW;
                        const localY = (tb.height - totalTextHeight) / 2 + li * lineStep;

                        return (
                          <Group key={li}>
                            {items.map((it, si) => {
                              const sx = curX;
                              curX += it.w;
                              return (
                                <Group key={si}>
                                  {it.seg.highlight?.bgMarker && (
                                    <Rect
                                      x={sx - 2}
                                      y={localY}
                                      width={it.w + 4}
                                      height={computedFontSize * 1.15}
                                      fill={it.seg.highlight.bgMarker}
                                    />
                                  )}
                                  <KonvaText
                                    x={sx}
                                    y={localY}
                                    text={it.seg.text}
                                    fontSize={computedFontSize}
                                    fontFamily={tb.fontFamily}
                                    fontStyle={`${it.italic ? 'italic ' : ''}${it.bold ? 'bold' : 'normal'}`}
                                    fill={it.seg.highlight ? it.seg.highlight.color : tb.color}
                                    opacity={tb.opacity}
                                    shadowEnabled={tb.shadow.enabled || Boolean(it.seg.highlight?.glow)}
                                    shadowColor={it.seg.highlight?.glow ? it.seg.highlight.glowColor || it.seg.highlight.color : tb.shadow.color}
                                    shadowBlur={it.seg.highlight?.glow ? 14 : tb.shadow.blur}
                                    shadowOffsetX={tb.shadow.offsetX}
                                    shadowOffsetY={tb.shadow.offsetY}
                                    textDecoration={it.seg.highlight?.underline ? 'underline' : ''}
                                  />
                                </Group>
                              );
                            })}
                          </Group>
                        );
                      });
                    })()}
                  </Group>
                )}

                {/* Author Line */}
                {layerVisible('author') && editorConfig.authorBlock.enabled && editorAuthor.trim() && (
                  <KonvaText
                    x={tb.x}
                    y={textStartY + totalTextHeight + (editorConfig.decorations.enabled ? editorConfig.decorations.spacing + 20 : 12) + editorConfig.authorBlock.offsetY}
                    width={tb.width}
                    align="center"
                    text={`— ${editorAuthor.trim()}`}
                    fontSize={editorConfig.authorBlock.fontSize}
                    fontFamily={editorConfig.authorBlock.fontFamily}
                    fontStyle={editorConfig.authorBlock.italic ? 'italic' : 'normal'}
                    fill={editorConfig.authorBlock.color}
                    opacity={editorConfig.authorBlock.opacity}
                  />
                )}

                {/* Watermark */}
                {layerVisible('watermark') && editorConfig.watermark.enabled && activeBrand && (
                  <Group listening={false}>
                    <KonvaText
                      x={0}
                      y={editorConfig.watermark.position.startsWith('top') ? 56 : editorConfig.canvasHeight - 92}
                      width={editorConfig.canvasWidth}
                      align={
                        editorConfig.watermark.position.endsWith('left')
                          ? 'left'
                          : editorConfig.watermark.position.endsWith('right')
                          ? 'right'
                          : 'center'
                      }
                      padding={48}
                      text={`${editorConfig.watermark.showDividers ? '— ' : ''}${activeBrand.name}${activeBrand.iconType === 'custom' ? '' : ' ✒'}${editorConfig.watermark.showDividers ? ' —' : ''}`}
                      fontSize={editorConfig.watermark.size || activeBrand.size}
                      fontFamily={activeBrand.fontFamily}
                      fontStyle={activeBrand.italic ? 'italic' : 'normal'}
                      fill={activeBrand.color}
                      opacity={editorConfig.watermark.opacity ?? activeBrand.opacity}
                    />
                  </Group>
                )}

                {/* Extra Elements */}
                {editorConfig.extraElements.map((el) => (
                  <Group
                    key={el.id}
                    id={el.id}
                    x={el.x}
                    y={el.y}
                    width={el.width}
                    height={el.height}
                    rotation={el.rotation}
                    opacity={el.opacity}
                    draggable
                    onClick={() => setSelectedNodeId(el.id)}
                    onDragEnd={(e) => {
                      updateConfig((c) => ({
                        ...c,
                        extraElements: c.extraElements.map((x) =>
                          x.id === el.id ? { ...x, x: Math.round(e.target.x()), y: Math.round(e.target.y()) } : x
                        ),
                      }));
                    }}
                  >
                    {el.type === 'text' && (
                      <KonvaText
                        text={el.text || 'Subtitle'}
                        fontSize={el.fontSize || 32}
                        fontFamily={el.fontFamily || 'Inter, sans-serif'}
                        fill={el.color || '#ffffff'}
                        width={el.width}
                        align="center"
                      />
                    )}
                    {el.type === 'shape' && (
                      <Rect width={el.width} height={el.height} fill={el.fill || '#E5B84B'} cornerRadius={el.shapeType === 'circle' ? el.width : 8} />
                    )}
                    {(el.type === 'image' || el.type === 'sticker') && extraImageMap[el.id] && (
                      <KonvaImage image={extraImageMap[el.id]} width={el.width} height={el.height} />
                    )}
                  </Group>
                ))}

                <Transformer ref={trRef} />
              </Layer>
            </Stage>
          </div>
        </div>

        {/* Right Inspector Panel */}
        <div className="w-80 lg:w-96 border-l border-zinc-800 bg-surface-900 flex flex-col shrink-0">
          {/* Inspector Tabs */}
          <div className="grid grid-cols-5 border-b border-zinc-800 bg-surface-950/60">
            {[
              { id: 'quote', icon: Highlighter, label: 'Quote' },
              { id: 'text', icon: Type, label: 'Text' },
              { id: 'ornaments', icon: Sparkles, label: 'Style' },
              { id: 'bg', icon: ImageIcon, label: 'BG' },
              { id: 'layers', icon: Layers, label: 'Layers' },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setInspectorTab(t.id as InspectorTab)}
                  className={`py-2.5 flex flex-col items-center gap-1 text-[10px] font-medium border-b-2 transition ${
                    inspectorTab === t.id
                      ? 'border-gold-500 text-gold-400 bg-gold-500/5'
                      : 'border-transparent text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            {inspectorTab === 'quote' && (
              <>
                <div>
                  <label className="text-xs font-medium text-zinc-400 block mb-1.5">Quote Text</label>
                  <textarea
                    rows={4}
                    dir="auto"
                    value={editorText}
                    onChange={(e) => setEditorState({ text: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-gold-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-zinc-400 block mb-1.5">Author / Source</label>
                  <div className="flex gap-2">
                    <input
                      value={editorAuthor}
                      onChange={(e) => setEditorState({ author: e.target.value })}
                      placeholder="Optional author..."
                      className="flex-1 px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
                    />
                    <label className="flex items-center gap-1.5 text-xs text-zinc-300">
                      <input
                        type="checkbox"
                        checked={editorConfig.authorBlock.enabled}
                        onChange={(e) =>
                          updateConfig((c) => ({
                            ...c,
                            authorBlock: { ...c.authorBlock, enabled: e.target.checked },
                          }))
                        }
                        className="accent-gold-500"
                      />
                      Show
                    </label>
                  </div>
                </div>

                {/* Highlight System */}
                <div className="p-3.5 rounded-xl bg-surface-950 border border-zinc-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-gold-400 flex items-center gap-1.5">
                      <Highlighter className="w-3.5 h-3.5" /> Word Highlights
                    </span>
                    <button
                      onClick={handleAutoHighlightAi}
                      disabled={aiHighlighting}
                      className="px-2.5 py-1 rounded-lg bg-purple-600/25 border border-purple-500/40 text-purple-200 text-[11px] hover:bg-purple-600/35"
                    >
                      {aiHighlighting ? 'Picking...' : 'Auto-Highlight AI'}
                    </button>
                  </div>

                  <p className="text-[11px] text-zinc-400">Click any word below to toggle highlight:</p>

                  <div className="flex flex-wrap gap-1.5 p-2.5 rounded-lg bg-surface-900 border border-zinc-800" dir="auto">
                    {tokens
                      .filter((t) => !t.isWhitespace)
                      .map((tok, i) => {
                        const active = editorHighlights.find((h) => h.start <= tok.start && h.end >= tok.end);
                        return (
                          <button
                            key={i}
                            onClick={() => toggleWordHighlight(tok.start, tok.end)}
                            className={`px-2 py-0.5 rounded-md text-xs transition border ${
                              active
                                ? 'border-gold-500 font-semibold'
                                : 'border-zinc-800 bg-surface-950 text-zinc-300 hover:border-zinc-700'
                            }`}
                            style={active ? { color: active.color, backgroundColor: `${active.color}20` } : undefined}
                          >
                            {tok.text}
                          </button>
                        );
                      })}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {GOLD_PRESETS.map((gp) => (
                      <button
                        key={gp.name}
                        title={gp.name}
                        onClick={() => setHlColor(gp.color)}
                        className={`w-6 h-6 rounded-full border-2 ${
                          hlColor === gp.color ? 'border-white scale-110' : 'border-zinc-700'
                        }`}
                        style={{ backgroundColor: gp.color }}
                      />
                    ))}
                    <input
                      type="color"
                      value={hlColor}
                      onChange={(e) => setHlColor(e.target.value)}
                      className="w-6 h-6 rounded-full bg-transparent cursor-pointer"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs text-zinc-300">
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" checked={hlBold} onChange={(e) => setHlBold(e.target.checked)} className="accent-gold-500" /> Bold
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" checked={hlItalic} onChange={(e) => setHlItalic(e.target.checked)} className="accent-gold-500" /> Italic
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" checked={hlGlow} onChange={(e) => setHlGlow(e.target.checked)} className="accent-gold-500" /> Gold Glow
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" checked={hlUnderline} onChange={(e) => setHlUnderline(e.target.checked)} className="accent-gold-500" /> Underline
                    </label>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <label className="flex items-center gap-1.5 text-xs text-zinc-300">
                      <input
                        type="checkbox"
                        checked={Boolean(hlMarker)}
                        onChange={(e) => setHlMarker(e.target.checked ? 'rgba(229,184,75,0.2)' : null)}
                        className="accent-gold-500"
                      />
                      Marker Box
                    </label>
                    <button
                      onClick={() => setEditorState({ highlights: [] })}
                      className="text-[11px] text-red-400 hover:underline"
                    >
                      Clear Highlights
                    </button>
                  </div>
                </div>
              </>
            )}

            {inspectorTab === 'text' && (
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs text-zinc-400">Font Family</label>
                    <button
                      onClick={async () => {
                        const f = await api.fonts.upload();
                        if (f) {
                          await refreshAll();
                          updateConfig((c) => ({ ...c, textBlock: { ...c.textBlock, fontFamily: f.family } }));
                          toast(`Uploaded font: ${f.name}`, 'success');
                        }
                      }}
                      className="text-[11px] text-gold-400 hover:underline flex items-center gap-1"
                    >
                      <Upload className="w-3 h-3" /> Upload .ttf/.otf
                    </button>
                  </div>
                  <select
                    value={tb.fontFamily}
                    onChange={(e) => updateConfig((c) => ({ ...c, textBlock: { ...c.textBlock, fontFamily: e.target.value } }))}
                    className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
                  >
                    {allFonts.map((f) => (
                      <option key={f.name} value={f.family}>
                        {f.name} ({f.category})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">Size ({tb.fontSize}px)</label>
                    <input
                      type="range"
                      min={20}
                      max={110}
                      value={tb.fontSize}
                      onChange={(e) => updateConfig((c) => ({ ...c, textBlock: { ...c.textBlock, fontSize: Number(e.target.value) } }))}
                      className="w-full accent-gold-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">Line Height ({tb.lineHeight})</label>
                    <input
                      type="range"
                      min={1}
                      max={2.4}
                      step={0.05}
                      value={tb.lineHeight}
                      onChange={(e) => updateConfig((c) => ({ ...c, textBlock: { ...c.textBlock, lineHeight: Number(e.target.value) } }))}
                      className="w-full accent-gold-500"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex gap-1">
                    {[
                      { id: 'left', icon: AlignLeft },
                      { id: 'center', icon: AlignCenter },
                      { id: 'right', icon: AlignRight },
                    ].map((a) => {
                      const Icon = a.icon;
                      return (
                        <button
                          key={a.id}
                          onClick={() => updateConfig((c) => ({ ...c, textBlock: { ...c.textBlock, align: a.id as any } }))}
                          className={`p-2 rounded-lg ${tb.align === a.id ? 'bg-gold-500 text-black' : 'bg-surface-950 text-zinc-400'}`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </button>
                      );
                    })}
                  </div>
                  <select
                    value={tb.rtl}
                    onChange={(e) => updateConfig((c) => ({ ...c, textBlock: { ...c.textBlock, rtl: e.target.value as any } }))}
                    className="px-2.5 py-1.5 rounded-lg bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
                  >
                    <option value="auto">Dir: Auto (RTL/LTR)</option>
                    <option value="rtl">Force RTL (Urdu)</option>
                    <option value="ltr">Force LTR</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs text-zinc-300">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={tb.autoFit}
                      onChange={(e) => updateConfig((c) => ({ ...c, textBlock: { ...c.textBlock, autoFit: e.target.checked } }))}
                      className="accent-gold-500"
                    />
                    Auto-Fit Text
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={tb.smartLineBreak}
                      onChange={(e) => updateConfig((c) => ({ ...c, textBlock: { ...c.textBlock, smartLineBreak: e.target.checked } }))}
                      className="accent-gold-500"
                    />
                    Smart Line Break
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={tb.italic}
                      onChange={(e) => updateConfig((c) => ({ ...c, textBlock: { ...c.textBlock, italic: e.target.checked } }))}
                      className="accent-gold-500"
                    />
                    Italic
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={tb.shadow.enabled}
                      onChange={(e) => updateConfig((c) => ({ ...c, textBlock: { ...c.textBlock, shadow: { ...c.textBlock.shadow, enabled: e.target.checked } } }))}
                      className="accent-gold-500"
                    />
                    Drop Shadow
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">Text Color</label>
                    <input
                      type="color"
                      value={tb.color}
                      onChange={(e) => updateConfig((c) => ({ ...c, textBlock: { ...c.textBlock, color: e.target.value } }))}
                      className="w-full h-9 rounded-lg bg-surface-950 border border-zinc-800 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">Transform</label>
                    <select
                      value={tb.textTransform}
                      onChange={(e) => updateConfig((c) => ({ ...c, textBlock: { ...c.textBlock, textTransform: e.target.value as any } }))}
                      className="w-full px-2.5 py-2 rounded-lg bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
                    >
                      <option value="none">Normal</option>
                      <option value="uppercase">UPPERCASE</option>
                      <option value="lowercase">lowercase</option>
                      <option value="capitalize">Capitalize</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {inspectorTab === 'ornaments' && (
              <div className="space-y-5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-gold-400">Gold Ornaments &amp; Dividers</span>
                    <input
                      type="checkbox"
                      checked={editorConfig.decorations.enabled}
                      onChange={(e) => updateConfig((c) => ({ ...c, decorations: { ...c.decorations, enabled: e.target.checked } }))}
                      className="accent-gold-500"
                    />
                  </div>
                  <select
                    value={editorConfig.decorations.ornamentId}
                    onChange={(e) => updateConfig((c) => ({ ...c, decorations: { ...c.decorations, ornamentId: e.target.value } }))}
                    className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
                  >
                    {ORNAMENTS.map((o) => (
                      <option key={o.id} value={o.id}>{o.name}</option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Color</label>
                      <input
                        type="color"
                        value={editorConfig.decorations.color}
                        onChange={(e) => updateConfig((c) => ({ ...c, decorations: { ...c.decorations, color: e.target.value } }))}
                        className="w-full h-8 rounded-lg bg-surface-950 border border-zinc-800"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Length ({editorConfig.decorations.lineLength})</label>
                      <input
                        type="range"
                        min={80}
                        max={520}
                        value={editorConfig.decorations.lineLength}
                        onChange={(e) => updateConfig((c) => ({ ...c, decorations: { ...c.decorations, lineLength: Number(e.target.value) } }))}
                        className="w-full accent-gold-500"
                      />
                    </div>
                  </div>
                  <div className="flex gap-4 text-xs text-zinc-300">
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" checked={editorConfig.decorations.showTop} onChange={(e) => updateConfig((c) => ({ ...c, decorations: { ...c.decorations, showTop: e.target.checked } }))} className="accent-gold-500" />
                      Top Divider
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" checked={editorConfig.decorations.showBottom} onChange={(e) => updateConfig((c) => ({ ...c, decorations: { ...c.decorations, showBottom: e.target.checked } }))} className="accent-gold-500" />
                      Bottom Divider
                    </label>
                  </div>
                </div>

                <div className="border-t border-zinc-800 pt-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-gold-400">Brand Watermark</span>
                    <input
                      type="checkbox"
                      checked={editorConfig.watermark.enabled}
                      onChange={(e) => updateConfig((c) => ({ ...c, watermark: { ...c.watermark, enabled: e.target.checked } }))}
                      className="accent-gold-500"
                    />
                  </div>
                  <select
                    value={editorConfig.watermark.position}
                    onChange={(e) => updateConfig((c) => ({ ...c, watermark: { ...c.watermark, position: e.target.value as any } }))}
                    className="w-full px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs text-zinc-100"
                  >
                    <option value="bottom-center">Bottom Center</option>
                    <option value="bottom-left">Bottom Left</option>
                    <option value="bottom-right">Bottom Right</option>
                    <option value="top-center">Top Center</option>
                    <option value="top-left">Top Left</option>
                    <option value="top-right">Top Right</option>
                  </select>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Size ({editorConfig.watermark.size}px)</label>
                      <input
                        type="range"
                        min={16}
                        max={48}
                        value={editorConfig.watermark.size}
                        onChange={(e) => updateConfig((c) => ({ ...c, watermark: { ...c.watermark, size: Number(e.target.value) } }))}
                        className="w-full accent-gold-500"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-zinc-400 block mb-1">Opacity ({Math.round(editorConfig.watermark.opacity * 100)}%)</label>
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={editorConfig.watermark.opacity}
                        onChange={(e) => updateConfig((c) => ({ ...c, watermark: { ...c.watermark, opacity: Number(e.target.value) } }))}
                        className="w-full accent-gold-500"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-1.5 text-xs text-zinc-300">
                    <input
                      type="checkbox"
                      checked={editorConfig.watermark.showDividers}
                      onChange={(e) => updateConfig((c) => ({ ...c, watermark: { ...c.watermark, showDividers: e.target.checked } }))}
                      className="accent-gold-500"
                    />
                    Side Divider Lines (— Brand ✒ —)
                  </label>
                </div>
              </div>
            )}

            {inspectorTab === 'bg' && (
              <div className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-zinc-300 block mb-2">Pick Background</label>
                  <div className="grid grid-cols-4 gap-1.5 max-h-44 overflow-y-auto pr-1">
                    {backgrounds.map((bg) => (
                      <button
                        key={bg.id}
                        onClick={() =>
                          updateConfig((c) => ({
                            ...c,
                            background: { ...c.background, id: bg.id, filePath: bg.filePath },
                          }))
                        }
                        className={`aspect-square rounded-lg overflow-hidden border-2 ${
                          editorConfig.background.id === bg.id ? 'border-gold-500' : 'border-zinc-800'
                        }`}
                      >
                        <img src={assetUrl(bg.filePath)} alt={bg.name} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-zinc-800">
                  <div className="text-xs font-semibold text-gold-400">Overlays &amp; Atmosphere</div>
                  {[
                    { label: 'Darken', key: 'darken', max: 0.9 },
                    { label: 'Vignette', key: 'vignette', max: 0.95 },
                    { label: 'Gradient Top', key: 'gradientTop', max: 0.9 },
                    { label: 'Gradient Bottom', key: 'gradientBottom', max: 0.9 },
                    { label: 'Film Grain', key: 'grain', max: 0.3 },
                  ].map((s) => (
                    <div key={s.key}>
                      <div className="flex justify-between text-[11px] text-zinc-400">
                        <span>{s.label}</span>
                        <span>{Math.round(((editorConfig.overlays as any)[s.key] || 0) * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={s.max}
                        step={0.02}
                        value={(editorConfig.overlays as any)[s.key] || 0}
                        onChange={(e) =>
                          updateConfig((c) => ({
                            ...c,
                            overlays: { ...c.overlays, [s.key]: Number(e.target.value) },
                          }))
                        }
                        className="w-full accent-gold-500"
                      />
                    </div>
                  ))}

                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">Light Leak / Bokeh Overlay</label>
                    <select
                      value={editorConfig.overlays.lightOverlayId || ''}
                      onChange={(e) =>
                        updateConfig((c) => ({
                          ...c,
                          overlays: { ...c.overlays, lightOverlayId: e.target.value || null },
                        }))
                      }
                      className="w-full px-2.5 py-2 rounded-lg bg-surface-950 border border-zinc-800 text-xs text-zinc-200"
                    >
                      <option value="">None</option>
                      {LIGHT_OVERLAYS.map((o) => (
                        <option key={o.id} value={o.id}>{o.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}

            {inspectorTab === 'layers' && (
              <div className="space-y-4">
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      const el: ExtraElement = {
                        id: uuidv4(),
                        type: 'text',
                        name: 'Extra Text',
                        x: 240,
                        y: 200,
                        width: 600,
                        height: 60,
                        rotation: 0,
                        opacity: 0.9,
                        text: 'DAILY REMINDER',
                        fontSize: 22,
                        fontFamily: 'Montserrat, sans-serif',
                        color: '#E5B84B',
                      };
                      updateConfig((c) => ({ ...c, extraElements: [...c.extraElements, el] }));
                    }}
                    className="flex-1 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-xs text-zinc-200 flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Text
                  </button>
                  <button
                    onClick={() => {
                      const el: ExtraElement = {
                        id: uuidv4(),
                        type: 'shape',
                        name: 'Gold Accent Box',
                        x: 490,
                        y: 160,
                        width: 100,
                        height: 6,
                        rotation: 0,
                        opacity: 0.85,
                        fill: '#E5B84B',
                        shapeType: 'rect',
                      };
                      updateConfig((c) => ({ ...c, extraElements: [...c.extraElements, el] }));
                    }}
                    className="flex-1 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-xs text-zinc-200 flex items-center justify-center gap-1"
                  >
                    <Palette className="w-3.5 h-3.5" /> Add Shape
                  </button>
                </div>

                <div className="space-y-1.5">
                  {editorConfig.layers.map((layer, idx) => (
                    <div
                      key={layer.id}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs"
                    >
                      <span className="text-zinc-200 truncate">{layer.name}</span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() =>
                            updateConfig((c) => {
                              const arr = [...c.layers];
                              if (idx > 0) [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                              return { ...c, layers: arr };
                            })
                          }
                          className="p-1 text-zinc-500 hover:text-zinc-200"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() =>
                            updateConfig((c) => {
                              const arr = [...c.layers];
                              if (idx < arr.length - 1) [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
                              return { ...c, layers: arr };
                            })
                          }
                          className="p-1 text-zinc-500 hover:text-zinc-200"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() =>
                            updateConfig((c) => ({
                              ...c,
                              layers: c.layers.map((l) => (l.id === layer.id ? { ...l, locked: !l.locked } : l)),
                            }))
                          }
                          className="p-1 text-zinc-400 hover:text-zinc-200"
                        >
                          {layer.locked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Unlock className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          onClick={() =>
                            updateConfig((c) => ({
                              ...c,
                              layers: c.layers.map((l) => (l.id === layer.id ? { ...l, visible: !l.visible } : l)),
                            }))
                          }
                          className="p-1 text-zinc-400 hover:text-zinc-200"
                        >
                          {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-zinc-600" />}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {editorConfig.extraElements.length > 0 && (
                  <div className="pt-2 border-t border-zinc-800 space-y-1.5">
                    <div className="text-xs font-medium text-zinc-400">Extra Elements</div>
                    {editorConfig.extraElements.map((el) => (
                      <div key={el.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-surface-950 border border-zinc-800 text-xs">
                        <span className="text-zinc-200">{el.name}</span>
                        <button
                          onClick={() =>
                            updateConfig((c) => ({
                              ...c,
                              extraElements: c.extraElements.filter((x) => x.id !== el.id),
                            }))
                          }
                          className="text-red-400 hover:text-red-300"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
