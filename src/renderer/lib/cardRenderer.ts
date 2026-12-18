import { ORNAMENTS } from '../../shared/constants';
import { BrandProfile, EditorProjectConfig, HighlightGroup } from '../../shared/types';
import {
  applyTextTransform,
  calculateAutoFitFontSize,
  hexToRgb,
  parseHighlightedSegments,
  relativeLuminance,
  resolveDirection,
  smartLineBreak,
} from '../../shared/utils';
import { assetUrl } from './api';

const imageCache = new Map<string, HTMLImageElement>();

export async function loadImageCached(src: string): Promise<HTMLImageElement | null> {
  if (!src) return null;
  const resolved = assetUrl(src);
  if (imageCache.has(resolved)) {
    return imageCache.get(resolved)!;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(resolved, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = resolved;
  });
}

export interface RenderCardOptions {
  quoteText: string;
  authorText?: string;
  highlights: HighlightGroup[];
  config: EditorProjectConfig;
  brand?: BrandProfile | null;
  scale?: number;
  layerMode?: 'all' | 'bg-only' | 'fg-only';
  format?: 'png' | 'jpg' | 'webp';
  quality?: number;
}

export async function renderCardToDataUrl(opts: RenderCardOptions): Promise<string> {
  const scale = opts.scale || 1;
  const w = opts.config.canvasWidth;
  const h = opts.config.canvasHeight;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  const mode = opts.layerMode || 'all';
  const layerVis = (type: string) => {
    const found = opts.config.layers?.find((l) => l.type === type);
    return found ? found.visible : true;
  };

  // 1. BACKGROUND + OVERLAYS
  if (mode === 'all' || mode === 'bg-only') {
    if (layerVis('background')) {
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, w, h);

      const bgImg = await loadImageCached(opts.config.background.filePath);
      if (bgImg) {
        ctx.save();
        const { brightness, contrast, saturation, warmth, flipX, flipY, fit } = opts.config.background;
        const blurPx = opts.config.overlays.blur || 0;
        ctx.filter = `brightness(${100 + brightness}%) contrast(${100 + contrast}%) saturate(${100 + saturation}%) sepia(${Math.max(0, warmth)}%) blur(${blurPx}px)`;

        ctx.translate(flipX ? w : 0, flipY ? h : 0);
        ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);

        if (fit === 'fill') {
          ctx.drawImage(bgImg, 0, 0, w, h);
        } else {
          const imgRatio = (bgImg.naturalWidth || w) / (bgImg.naturalHeight || h);
          const canRatio = w / h;
          let dw = w;
          let dh = h;
          let dx = 0;
          let dy = 0;
          if (fit === 'cover') {
            if (imgRatio > canRatio) {
              dh = h;
              dw = h * imgRatio;
              dx = (w - dw) / 2;
            } else {
              dw = w;
              dh = w / imgRatio;
              dy = (h - dh) / 2;
            }
          } else {
            // contain
            if (imgRatio > canRatio) {
              dw = w;
              dh = w / imgRatio;
              dy = (h - dh) / 2;
            } else {
              dh = h;
              dw = h * imgRatio;
              dx = (w - dw) / 2;
            }
          }
          ctx.drawImage(bgImg, dx, dy, dw, dh);
        }
        ctx.restore();
      }
    }

    if (layerVis('overlay')) {
      const ov = opts.config.overlays;
      if (ov.darken > 0) {
        ctx.fillStyle = `rgba(0,0,0,${Math.min(0.95, ov.darken)})`;
        ctx.fillRect(0, 0, w, h);
      }
      if (ov.tintOpacity > 0) {
        ctx.save();
        ctx.globalAlpha = ov.tintOpacity;
        ctx.fillStyle = ov.tintColor;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
      if (ov.gradientTop > 0) {
        const gradTop = ctx.createLinearGradient(0, 0, 0, h * 0.45);
        gradTop.addColorStop(0, `rgba(0,0,0,${ov.gradientTop})`);
        gradTop.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gradTop;
        ctx.fillRect(0, 0, w, h * 0.45);
      }
      if (ov.gradientBottom > 0) {
        const gradBot = ctx.createLinearGradient(0, h * 0.55, 0, h);
        gradBot.addColorStop(0, 'rgba(0,0,0,0)');
        gradBot.addColorStop(1, `rgba(0,0,0,${ov.gradientBottom})`);
        ctx.fillStyle = gradBot;
        ctx.fillRect(0, h * 0.55, w, h * 0.45);
      }
      if (ov.vignette > 0) {
        const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.72);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, `rgba(0,0,0,${Math.min(0.95, ov.vignette)})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, w, h);
      }
      if (ov.lightOverlayId && ov.lightOverlayOpacity > 0) {
        drawLightOverlay(ctx, w, h, ov.lightOverlayId, ov.lightOverlayOpacity);
      }
      if (ov.grain > 0) {
        drawGrain(ctx, w, h, ov.grain);
      }
    }
  }

  // Sample actual rendered background luminance behind the text box to guarantee readability
  let sampledBgLuminance: number | null = null;
  if (mode === 'all') {
    try {
      const tbSample = opts.config.textBlock;
      const sx = Math.max(0, Math.min(canvas.width - 1, Math.round(tbSample.x * scale)));
      const sy = Math.max(0, Math.min(canvas.height - 1, Math.round(tbSample.y * scale)));
      const sw = Math.max(1, Math.min(canvas.width - sx, Math.round(tbSample.width * scale)));
      const sh = Math.max(1, Math.min(canvas.height - sy, Math.round(tbSample.height * scale)));
      const imgData = ctx.getImageData(sx, sy, sw, sh).data;
      let lumSum = 0;
      let count = 0;
      const step = Math.max(4, Math.floor(imgData.length / 4 / 200)) * 4;
      for (let idx = 0; idx < imgData.length; idx += step) {
        lumSum += relativeLuminance(imgData[idx], imgData[idx + 1], imgData[idx + 2]);
        count++;
      }
      if (count > 0) sampledBgLuminance = lumSum / count;
    } catch {
      // Ignore if tainted canvas
    }
  }

  // 2. FOREGROUND (TEXT, DECORATIONS, AUTHOR, WATERMARK, EXTRA)
  if (mode === 'all' || mode === 'fg-only') {
    const tb = { ...opts.config.textBlock };
    if (sampledBgLuminance !== null && !tb.bgBox.enabled) {
      const fgRgb = hexToRgb(tb.color);
      const fgLum = relativeLuminance(fgRgb.r, fgRgb.g, fgRgb.b);
      if (sampledBgLuminance < 0.35 && fgLum < 0.35) {
        tb.color = '#F8F6F0';
        tb.shadow = { enabled: true, color: 'rgba(0,0,0,0.8)', blur: 18, offsetX: 0, offsetY: 4 };
      } else if (sampledBgLuminance > 0.6 && fgLum > 0.6) {
        tb.color = '#18181B';
        tb.shadow = { ...tb.shadow, enabled: false };
      }
    }
    const rawText = applyTextTransform(opts.quoteText || '', tb.textTransform);
    const dir = resolveDirection(rawText, tb.rtl);

    let fontSize = tb.fontSize;
    let lines: string[] = [];

    if (tb.autoFit) {
      const fit = calculateAutoFitFontSize(rawText, tb.width, tb.height, tb.fontSize, tb.lineHeight);
      fontSize = fit.fontSize;
      lines = fit.lines;
    } else if (tb.smartLineBreak) {
      const maxChars = Math.max(10, Math.floor(tb.width / (fontSize * 0.54)));
      lines = smartLineBreak(rawText, maxChars);
    } else {
      lines = rawText.split(/\r?\n/);
    }

    const lineStep = fontSize * tb.lineHeight;
    const totalTextHeight = lines.length * lineStep;
    const textStartY = tb.y + (tb.height - totalTextHeight) / 2;

    // Text background box
    if (layerVis('text') && tb.bgBox.enabled) {
      ctx.save();
      ctx.globalAlpha = tb.bgBox.opacity;
      ctx.fillStyle = tb.bgBox.color;
      roundRect(
        ctx,
        tb.x - tb.bgBox.padding,
        textStartY - tb.bgBox.padding,
        tb.width + tb.bgBox.padding * 2,
        totalTextHeight + tb.bgBox.padding * 2,
        tb.bgBox.radius
      );
      ctx.fill();
      ctx.restore();
    }

    // Decorations (Gold divider lines + SVG ornament above & below text)
    if (layerVis('decorations') && opts.config.decorations.enabled) {
      const dec = opts.config.decorations;
      const centerX = tb.x + tb.width / 2;
      if (dec.showTop) {
        drawOrnamentDivider(ctx, centerX, textStartY - dec.spacing, dec);
      }
      if (dec.showBottom) {
        drawOrnamentDivider(ctx, centerX, textStartY + totalTextHeight + dec.spacing, dec);
      }
    }

    // Quote Text with Word/Phrase Highlights
    if (layerVis('text')) {
      ctx.save();
      ctx.translate(tb.x + tb.width / 2, tb.y + tb.height / 2);
      ctx.rotate((tb.rotation * Math.PI) / 180);
      ctx.translate(-(tb.x + tb.width / 2), -(tb.y + tb.height / 2));
      ctx.globalAlpha = tb.opacity;
      ctx.direction = dir;

      let searchCursor = 0;
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const foundIdx = rawText.indexOf(line, searchCursor);
        const lineStart = foundIdx >= 0 ? foundIdx : searchCursor;
        searchCursor = lineStart + line.length;

        const segments = parseHighlightedSegments(line, opts.highlights, lineStart);
        const lineY = textStartY + i * lineStep + fontSize * 0.82;

        // Measure total line width for alignment
        let totalW = 0;
        const measured = segments.map((seg) => {
          const isBold = seg.highlight?.bold || tb.fontWeight >= 600;
          const isItalic = seg.highlight?.italic ?? tb.italic;
          ctx.font = `${isItalic ? 'italic ' : ''}${isBold ? 700 : tb.fontWeight} ${fontSize}px ${tb.fontFamily}`;
          const m = ctx.measureText(seg.text).width;
          totalW += m;
          return { seg, width: m, isBold, isItalic };
        });

        let curX = tb.x + (tb.width - totalW) / 2;
        if (tb.align === 'left') curX = tb.x;
        if (tb.align === 'right') curX = tb.x + tb.width - totalW;

        if (dir === 'rtl') {
          // For RTL, render the whole line or reverse segment order visually
          measured.reverse();
        }

        for (const item of measured) {
          const { seg, width: segW, isBold, isItalic } = item;
          ctx.save();
          ctx.font = `${isItalic ? 'italic ' : ''}${isBold ? 700 : tb.fontWeight} ${fontSize}px ${tb.fontFamily}`;
          ctx.textAlign = 'left';

          if (seg.highlight?.bgMarker) {
            ctx.fillStyle = seg.highlight.bgMarker;
            ctx.fillRect(curX - 3, lineY - fontSize * 0.82, segW + 6, fontSize * 1.05);
          }

          if (tb.shadow.enabled) {
            ctx.shadowColor = tb.shadow.color;
            ctx.shadowBlur = tb.shadow.blur;
            ctx.shadowOffsetX = tb.shadow.offsetX;
            ctx.shadowOffsetY = tb.shadow.offsetY;
          }
          if (seg.highlight?.glow) {
            ctx.shadowColor = seg.highlight.glowColor || seg.highlight.color;
            ctx.shadowBlur = 14;
          } else if (tb.glow.enabled) {
            ctx.shadowColor = tb.glow.color;
            ctx.shadowBlur = tb.glow.blur;
          }

          if (seg.highlight?.gradient?.enabled) {
            const g = ctx.createLinearGradient(curX, lineY - fontSize, curX + segW, lineY);
            g.addColorStop(0, seg.highlight.gradient.from);
            g.addColorStop(1, seg.highlight.gradient.to);
            ctx.fillStyle = g;
          } else if (seg.highlight) {
            ctx.fillStyle = seg.highlight.color;
          } else if (tb.gradient.enabled) {
            const g = ctx.createLinearGradient(tb.x, lineY - fontSize, tb.x + tb.width, lineY);
            g.addColorStop(0, tb.gradient.from);
            g.addColorStop(1, tb.gradient.to);
            ctx.fillStyle = g;
          } else {
            ctx.fillStyle = tb.color;
          }

          if (tb.stroke.enabled && tb.stroke.width > 0) {
            ctx.lineWidth = tb.stroke.width;
            ctx.strokeStyle = tb.stroke.color;
            ctx.strokeText(seg.text, curX, lineY);
          }

          ctx.fillText(seg.text, curX, lineY);

          if (seg.highlight?.underline) {
            ctx.fillRect(curX, lineY + 5, segW, Math.max(2, fontSize * 0.05));
          }

          ctx.restore();
          curX += segW;
        }
      }
      ctx.restore();
    }

    // Author Line
    if (layerVis('author') && opts.config.authorBlock.enabled && opts.authorText?.trim()) {
      const ab = opts.config.authorBlock;
      ctx.save();
      ctx.globalAlpha = ab.opacity;
      ctx.font = `${ab.italic ? 'italic ' : ''}400 ${ab.fontSize}px ${ab.fontFamily}`;
      ctx.fillStyle = ab.color;
      ctx.textAlign = 'center';
      const decOffset = opts.config.decorations.enabled && opts.config.decorations.showBottom ? opts.config.decorations.spacing + 24 : 0;
      ctx.fillText(`— ${opts.authorText.trim()}`, tb.x + tb.width / 2, textStartY + totalTextHeight + decOffset + ab.offsetY);
      ctx.restore();
    }

    // Brand Watermark
    if (layerVis('watermark') && opts.config.watermark.enabled && opts.brand) {
      await drawWatermark(ctx, w, h, opts.config, opts.brand);
    }

    // Extra Elements
    for (const el of opts.config.extraElements || []) {
      ctx.save();
      ctx.globalAlpha = el.opacity;
      ctx.translate(el.x + el.width / 2, el.y + el.height / 2);
      ctx.rotate((el.rotation * Math.PI) / 180);
      if (el.type === 'text' && el.text) {
        ctx.font = `${el.fontSize || 32}px ${el.fontFamily || 'Inter, sans-serif'}`;
        ctx.fillStyle = el.color || '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(el.text, 0, 0);
      } else if (el.type === 'shape') {
        ctx.fillStyle = el.fill || '#E5B84B';
        if (el.shapeType === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, Math.min(el.width, el.height) / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-el.width / 2, -el.height / 2, el.width, el.height);
        }
      } else if ((el.type === 'image' || el.type === 'sticker') && el.src) {
        const img = await loadImageCached(el.src);
        if (img) {
          ctx.drawImage(img, -el.width / 2, -el.height / 2, el.width, el.height);
        }
      }
      ctx.restore();
    }
  }

  const mime =
    opts.format === 'jpg' ? 'image/jpeg' : opts.format === 'webp' ? 'image/webp' : 'image/png';
  return canvas.toDataURL(mime, opts.quality ?? 0.94);
}

function drawOrnamentDivider(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  y: number,
  dec: EditorProjectConfig['decorations']
) {
  const orn = ORNAMENTS.find((o) => o.id === dec.ornamentId) || ORNAMENTS[0];
  ctx.save();
  ctx.strokeStyle = dec.color;
  ctx.fillStyle = dec.color;
  ctx.lineWidth = dec.thickness;

  const halfLine = dec.lineLength / 2;
  const gap = orn.svgPath ? 24 : 0;

  if (gap > 0) {
    ctx.beginPath();
    ctx.moveTo(centerX - halfLine, y);
    ctx.lineTo(centerX - gap, y);
    ctx.moveTo(centerX + gap, y);
    ctx.lineTo(centerX + halfLine, y);
    ctx.stroke();

    ctx.save();
    ctx.translate(centerX - 16, y - 16);
    const p = new Path2D(orn.svgPath);
    ctx.lineWidth = 1.8;
    ctx.stroke(p);
    ctx.restore();
  } else {
    ctx.beginPath();
    ctx.moveTo(centerX - halfLine, y);
    ctx.lineTo(centerX + halfLine, y);
    ctx.stroke();
  }

  ctx.restore();
}

async function drawWatermark(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  config: EditorProjectConfig,
  brand: BrandProfile
) {
  const wm = config.watermark;
  const size = wm.size || brand.size || 28;
  const pos = wm.position || brand.position || 'bottom-center';

  let x = w / 2;
  let y = h - 76;
  if (pos === 'bottom-left') { x = 140; y = h - 76; }
  if (pos === 'bottom-right') { x = w - 140; y = h - 76; }
  if (pos === 'top-center') { x = w / 2; y = 76; }
  if (pos === 'top-left') { x = 140; y = 76; }
  if (pos === 'top-right') { x = w - 140; y = 76; }

  ctx.save();
  ctx.globalAlpha = wm.opacity ?? brand.opacity ?? 0.9;
  ctx.font = `${brand.italic ? 'italic ' : ''}500 ${size}px ${brand.fontFamily}`;
  ctx.fillStyle = brand.color;
  ctx.strokeStyle = brand.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const textWidth = ctx.measureText(brand.name).width;
  const iconSpace = 26;
  const totalW = textWidth + iconSpace;

  ctx.fillText(brand.name, x - iconSpace / 2, y);

  // Pen/logo icon next to brand name
  const iconX = x + totalW / 2 - 12;
  if (brand.iconType === 'custom' && brand.customIconPath) {
    const img = await loadImageCached(brand.customIconPath);
    if (img) {
      ctx.drawImage(img, iconX - 10, y - 12, 24, 24);
    }
  } else {
    ctx.save();
    ctx.translate(iconX - 8, y - 11);
    ctx.scale(0.7, 0.7);
    const penPath = new Path2D('M24 5C16 6 10 12 8 22l-3 5m3-5c5-1 10-4 13-9l-4-1 5-4c1-1 1-2 2-3z');
    ctx.lineWidth = 2;
    ctx.stroke(penPath);
    ctx.restore();
  }

  if (wm.showDividers) {
    ctx.lineWidth = 1.2;
    ctx.globalAlpha *= 0.65;
    const divGap = totalW / 2 + 16;
    ctx.beginPath();
    ctx.moveTo(x - divGap - 45, y);
    ctx.lineTo(x - divGap, y);
    ctx.moveTo(x + divGap, y);
    ctx.lineTo(x + divGap + 45, y);
    ctx.stroke();
  }

  ctx.restore();
}

function drawLightOverlay(ctx: CanvasRenderingContext2D, w: number, h: number, id: string, opacity: number) {
  ctx.save();
  ctx.globalAlpha = opacity;
  if (id === 'warm-bokeh' || id === 'candle-glow') {
    const g = ctx.createRadialGradient(w * 0.25, h * 0.25, 20, w * 0.25, h * 0.25, w * 0.65);
    g.addColorStop(0, 'rgba(251,191,36,0.55)');
    g.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (id === 'amber-leak') {
    const g = ctx.createLinearGradient(0, 0, w * 0.6, h * 0.6);
    g.addColorStop(0, 'rgba(245,158,11,0.5)');
    g.addColorStop(1, 'rgba(245,158,11,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (id === 'moonlight') {
    const g = ctx.createRadialGradient(w * 0.78, h * 0.2, 20, w * 0.78, h * 0.2, w * 0.6);
    g.addColorStop(0, 'rgba(125,211,252,0.4)');
    g.addColorStop(1, 'rgba(125,211,252,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, w * 0.7);
    g.addColorStop(0, 'rgba(255,255,255,0.18)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

function drawGrain(ctx: CanvasRenderingContext2D, w: number, h: number, intensity: number) {
  ctx.save();
  ctx.globalAlpha = Math.min(0.25, intensity);
  ctx.fillStyle = '#ffffff';
  const count = Math.round((w * h) / 450);
  for (let i = 0; i < count; i++) {
    const gx = (i * 733) % w;
    const gy = (i * 1979) % h;
    ctx.fillRect(gx, gy, 1.5, 1.5);
  }
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
