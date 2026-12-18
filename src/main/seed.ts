import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { DEFAULT_PROJECT_CONFIG } from '../shared/constants';
import { BackgroundItem, BrandProfile, EditorProjectConfig, Quote, TemplateItem } from '../shared/types';
import { getAppPaths, toRelativeAssetPath } from './paths';

export function generateBuiltinBackgroundSvgs(): Array<{
  id: string;
  name: string;
  folder: string;
  tags: string[];
  svg: string;
}> {
  return [
    {
      id: 'builtin-moody-desk',
      name: 'Moody Lantern Desk',
      folder: 'Moody Desk',
      tags: ['dark', 'warm', 'lantern', 'moody'],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <defs>
          <radialGradient id="lantern" cx="24%" cy="32%" r="55%">
            <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.45"/>
            <stop offset="35%" stop-color="#78350f" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="#090807" stop-opacity="1"/>
          </radialGradient>
          <radialGradient id="mugGlow" cx="78%" cy="68%" r="40%">
            <stop offset="0%" stop-color="#b45309" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="#090807" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="desk" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#14110f"/>
            <stop offset="65%" stop-color="#1c1510"/>
            <stop offset="100%" stop-color="#0c0907"/>
          </linearGradient>
        </defs>
        <rect width="1080" height="1350" fill="url(#desk)"/>
        <rect width="1080" height="1350" fill="url(#lantern)"/>
        <rect width="1080" height="1350" fill="url(#mugGlow)"/>
        <!-- Subtle lantern silhouette -->
        <g opacity="0.25" transform="translate(130, 260)">
          <rect x="30" y="40" width="90" height="130" rx="12" fill="none" stroke="#fbbf24" stroke-width="3"/>
          <path d="M55 40 C55 15, 95 15, 95 40" fill="none" stroke="#fbbf24" stroke-width="3"/>
          <ellipse cx="75" cy="105" rx="18" ry="28" fill="#fbbf24" opacity="0.6"/>
        </g>
        <!-- Subtle open book silhouette -->
        <g opacity="0.16" transform="translate(170, 1010)">
          <path d="M0 40 Q120 10 240 40 L240 160 Q120 130 0 160 Z" fill="#d6c5a9"/>
          <path d="M240 40 Q360 10 480 40 L480 160 Q360 130 240 160 Z" fill="#c2b092"/>
        </g>
        <!-- Subtle bokeh -->
        <circle cx="840" cy="240" r="65" fill="#fbbf24" opacity="0.06"/>
        <circle cx="920" cy="360" r="35" fill="#f59e0b" opacity="0.08"/>
        <circle cx="190" cy="880" r="50" fill="#fbbf24" opacity="0.05"/>
      </svg>`,
    },
    {
      id: 'builtin-obsidian-gold',
      name: 'Obsidian & Gold Dust',
      folder: 'Abstract',
      tags: ['dark', 'gold', 'luxury'],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <defs>
          <radialGradient id="g1" cx="50%" cy="45%" r="65%">
            <stop offset="0%" stop-color="#292218"/>
            <stop offset="55%" stop-color="#111014"/>
            <stop offset="100%" stop-color="#060608"/>
          </radialGradient>
        </defs>
        <rect width="1080" height="1350" fill="url(#g1)"/>
        <circle cx="220" cy="280" r="3" fill="#e5b84b" opacity="0.6"/>
        <circle cx="830" cy="340" r="4" fill="#e5b84b" opacity="0.45"/>
        <circle cx="710" cy="960" r="2.5" fill="#f3d88c" opacity="0.55"/>
        <circle cx="310" cy="1050" r="3.5" fill="#e5b84b" opacity="0.4"/>
        <circle cx="540" cy="210" r="2" fill="#f3d88c" opacity="0.5"/>
        <circle cx="910" cy="790" r="3" fill="#e5b84b" opacity="0.4"/>
      </svg>`,
    },
    {
      id: 'builtin-midnight-indigo',
      name: 'Midnight Indigo',
      folder: 'Gradients',
      tags: ['blue', 'night', 'calm'],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0f172a"/><stop offset="50%" stop-color="#1e1b4b"/><stop offset="100%" stop-color="#090d16"/></linearGradient></defs>
        <rect width="1080" height="1350" fill="url(#g)"/>
      </svg>`,
    },
    {
      id: 'builtin-emerald-islamic',
      name: 'Emerald Mosque Dusk',
      folder: 'Islamic',
      tags: ['emerald', 'green', 'islamic'],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <defs><radialGradient id="g" cx="50%" cy="35%" r="70%"><stop offset="0%" stop-color="#065f46"/><stop offset="55%" stop-color="#062c22"/><stop offset="100%" stop-color="#031510"/></radialGradient></defs>
        <rect width="1080" height="1350" fill="url(#g)"/>
        <path d="M540 120 a90 90 0 1 0 60 155 a72 72 0 0 1 -60 -155 z" fill="#f3d88c" opacity="0.16"/>
      </svg>`,
    },
    {
      id: 'builtin-charcoal-minimal',
      name: 'Charcoal Velvet',
      folder: 'Gradients',
      tags: ['minimal', 'dark', 'clean'],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <defs><radialGradient id="g" cx="50%" cy="50%" r="75%"><stop offset="0%" stop-color="#27272a"/><stop offset="100%" stop-color="#09090b"/></radialGradient></defs>
        <rect width="1080" height="1350" fill="url(#g)"/>
      </svg>`,
    },
    {
      id: 'builtin-warm-sepia',
      name: 'Vintage Sepia Parchment',
      folder: 'Texture',
      tags: ['vintage', 'paper', 'warm'],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <defs><radialGradient id="g" cx="50%" cy="45%" r="75%"><stop offset="0%" stop-color="#e7dcc8"/><stop offset="70%" stop-color="#cbb899"/><stop offset="100%" stop-color="#8c7355"/></radialGradient></defs>
        <rect width="1080" height="1350" fill="url(#g)"/>
      </svg>`,
    },
    {
      id: 'builtin-minimal-ivory',
      name: 'Minimal Ivory',
      folder: 'Gradients',
      tags: ['light', 'minimal', 'white'],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#faf9f6"/><stop offset="100%" stop-color="#ece8df"/></linearGradient></defs>
        <rect width="1080" height="1350" fill="url(#g)"/>
      </svg>`,
    },
    {
      id: 'builtin-neon-cyber',
      name: 'Neon Night Haze',
      folder: 'Abstract',
      tags: ['neon', 'purple', 'cyan'],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <rect width="1080" height="1350" fill="#070510"/>
        <defs>
          <radialGradient id="n1" cx="20%" cy="25%" r="55%"><stop offset="0%" stop-color="#a855f7" stop-opacity="0.45"/><stop offset="100%" stop-color="#070510" stop-opacity="0"/></radialGradient>
          <radialGradient id="n2" cx="85%" cy="75%" r="55%"><stop offset="0%" stop-color="#06b6d4" stop-opacity="0.4"/><stop offset="100%" stop-color="#070510" stop-opacity="0"/></radialGradient>
        </defs>
        <rect width="1080" height="1350" fill="url(#n1)"/>
        <rect width="1080" height="1350" fill="url(#n2)"/>
      </svg>`,
    },
    {
      id: 'builtin-royal-navy',
      name: 'Royal Navy Satin',
      folder: 'Gradients',
      tags: ['royal', 'blue', 'luxury'],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <defs><radialGradient id="g" cx="50%" cy="40%" r="70%"><stop offset="0%" stop-color="#1e3a8a"/><stop offset="60%" stop-color="#0f172a"/><stop offset="100%" stop-color="#050814"/></radialGradient></defs>
        <rect width="1080" height="1350" fill="url(#g)"/>
      </svg>`,
    },
    {
      id: 'builtin-rose-soft',
      name: 'Dusty Rose Mist',
      folder: 'Gradients',
      tags: ['rose', 'soft', 'love'],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3b1d2a"/><stop offset="50%" stop-color="#281520"/><stop offset="100%" stop-color="#140b10"/></linearGradient></defs>
        <rect width="1080" height="1350" fill="url(#g)"/>
      </svg>`,
    },
    {
      id: 'builtin-sunset-warm',
      name: 'Amber Sunset Horizon',
      folder: 'Nature',
      tags: ['sunset', 'warm', 'orange'],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1a0f1e"/><stop offset="50%" stop-color="#7c2d12"/><stop offset="80%" stop-color="#d97706"/><stop offset="100%" stop-color="#1c0d08"/></linearGradient></defs>
        <rect width="1080" height="1350" fill="url(#g)"/>
      </svg>`,
    },
    {
      id: 'builtin-starry-night',
      name: 'Deep Starry Sky',
      folder: 'Nature',
      tags: ['stars', 'night', 'sky'],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#020617"/><stop offset="100%" stop-color="#0f172a"/></linearGradient></defs>
        <rect width="1080" height="1350" fill="url(#g)"/>
        <g fill="#ffffff" opacity="0.65">
          <circle cx="120" cy="180" r="1.5"/><circle cx="340" cy="95" r="2"/><circle cx="620" cy="150" r="1.5"/><circle cx="890" cy="210" r="2.2"/><circle cx="960" cy="420" r="1.5"/><circle cx="180" cy="540" r="1.8"/><circle cx="780" cy="610" r="1.2"/><circle cx="430" cy="310" r="1.3"/><circle cx="260" cy="980" r="1.7"/><circle cx="840" cy="1120" r="2"/>
        </g>
      </svg>`,
    },
    {
      id: 'builtin-misty-forest',
      name: 'Misty Pine Silhouette',
      folder: 'Nature',
      tags: ['forest', 'mist', 'green'],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#111c18"/><stop offset="60%" stop-color="#1d3029"/><stop offset="100%" stop-color="#09110e"/></linearGradient></defs>
        <rect width="1080" height="1350" fill="url(#g)"/>
        <path d="M0 1350 L0 1050 L120 920 L220 1040 L360 880 L490 1030 L640 870 L780 1020 L940 890 L1080 1040 L1080 1350 Z" fill="#060c0a" opacity="0.75"/>
      </svg>`,
    },
    {
      id: 'builtin-crimson-noir',
      name: 'Crimson Noir',
      folder: 'Abstract',
      tags: ['red', 'dark', 'dramatic'],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <defs><radialGradient id="g" cx="50%" cy="45%" r="70%"><stop offset="0%" stop-color="#450a0a"/><stop offset="60%" stop-color="#1a0505"/><stop offset="100%" stop-color="#070202"/></radialGradient></defs>
        <rect width="1080" height="1350" fill="url(#g)"/>
      </svg>`,
    },
    {
      id: 'builtin-slate-smoke',
      name: 'Slate Smoke',
      folder: 'Gradients',
      tags: ['grey', 'minimal', 'slate'],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1e293b"/><stop offset="100%" stop-color="#0f172a"/></linearGradient></defs>
        <rect width="1080" height="1350" fill="url(#g)"/>
      </svg>`,
    },
    {
      id: 'builtin-espresso-wood',
      name: 'Espresso Dark Wood',
      folder: 'Moody Desk',
      tags: ['wood', 'brown', 'warm'],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <defs><radialGradient id="g" cx="50%" cy="40%" r="75%"><stop offset="0%" stop-color="#3a2618"/><stop offset="60%" stop-color="#1f140c"/><stop offset="100%" stop-color="#0d0805"/></radialGradient></defs>
        <rect width="1080" height="1350" fill="url(#g)"/>
      </svg>`,
    },
    {
      id: 'builtin-ocean-abyss',
      name: 'Deep Ocean Abyss',
      folder: 'Nature',
      tags: ['ocean', 'teal', 'calm'],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#042f2e"/><stop offset="50%" stop-color="#0f172a"/><stop offset="100%" stop-color="#020617"/></linearGradient></defs>
        <rect width="1080" height="1350" fill="url(#g)"/>
      </svg>`,
    },
    {
      id: 'builtin-plum-velvet',
      name: 'Plum Velvet',
      folder: 'Abstract',
      tags: ['purple', 'velvet', 'poetic'],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <defs><radialGradient id="g" cx="50%" cy="50%" r="70%"><stop offset="0%" stop-color="#3b0764"/><stop offset="65%" stop-color="#170626"/><stop offset="100%" stop-color="#08020e"/></radialGradient></defs>
        <rect width="1080" height="1350" fill="url(#g)"/>
      </svg>`,
    },
    {
      id: 'builtin-pure-noir',
      name: 'Pure Matte Black',
      folder: 'Gradients',
      tags: ['black', 'minimal', 'bold'],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <rect width="1080" height="1350" fill="#08080a"/>
      </svg>`,
    },
    {
      id: 'builtin-golden-hour',
      name: 'Golden Hour Glow',
      folder: 'Abstract',
      tags: ['gold', 'warm', 'bokeh'],
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
        <defs><radialGradient id="g" cx="35%" cy="30%" r="75%"><stop offset="0%" stop-color="#78350f"/><stop offset="45%" stop-color="#291508"/><stop offset="100%" stop-color="#0b0705"/></radialGradient></defs>
        <rect width="1080" height="1350" fill="url(#g)"/>
        <circle cx="760" cy="340" r="95" fill="#fbbf24" opacity="0.07"/>
        <circle cx="290" cy="960" r="120" fill="#f59e0b" opacity="0.05"/>
      </svg>`,
    },
  ];
}

export function buildBuiltinTemplates(bgMap: Record<string, string>): TemplateItem[] {
  const now = new Date().toISOString();
  const clone = (): EditorProjectConfig => JSON.parse(JSON.stringify(DEFAULT_PROJECT_CONFIG));

  const makeTemplate = (
    id: string,
    name: string,
    bgId: string,
    mutate: (cfg: EditorProjectConfig) => void
  ): TemplateItem => {
    const cfg = clone();
    cfg.background.id = bgId;
    cfg.background.filePath = bgMap[bgId] || bgMap['builtin-moody-desk'];
    mutate(cfg);
    return {
      id,
      name,
      isBuiltin: true,
      thumbnailDataUrl: null,
      canvasWidth: cfg.canvasWidth,
      canvasHeight: cfg.canvasHeight,
      bgRule: 'fixed',
      bgCollection: 'All',
      fixedBgId: bgId,
      config: cfg,
      createdAt: now,
    };
  };

  return [
    makeTemplate('tpl-dark-gold', 'Dark Gold (Reference)', 'builtin-moody-desk', (c) => {
      c.textBlock.fontFamily = 'Playfair Display, Georgia, serif';
      c.textBlock.color = '#F8F6F0';
      c.decorations.ornamentId = 'leaf';
      c.decorations.color = '#E5B84B';
    }),
    makeTemplate('tpl-minimal-white', 'Minimal White Editorial', 'builtin-minimal-ivory', (c) => {
      c.overlays.darken = 0;
      c.overlays.vignette = 0.05;
      c.overlays.gradientTop = 0;
      c.overlays.gradientBottom = 0;
      c.overlays.lightOverlayOpacity = 0;
      c.textBlock.align = 'left';
      c.textBlock.x = 120;
      c.textBlock.width = 840;
      c.textBlock.fontFamily = 'Cormorant Garamond, Georgia, serif';
      c.textBlock.fontSize = 62;
      c.textBlock.color = '#18181B';
      c.textBlock.shadow.enabled = false;
      c.decorations.enabled = false;
      c.extraElements = [
        { id: 'accent-bar', type: 'shape', name: 'Top Accent Bar', x: 120, y: 360, width: 90, height: 6, rotation: 0, opacity: 0.9, fill: '#18181B', shapeType: 'rect' },
      ];
    }),
    makeTemplate('tpl-glass-card', 'Frosted Glass Card', 'builtin-golden-hour', (c) => {
      c.overlays.darken = 0.25;
      c.textBlock.x = 130;
      c.textBlock.y = 390;
      c.textBlock.width = 820;
      c.textBlock.height = 500;
      c.textBlock.fontFamily = 'Poppins, sans-serif';
      c.textBlock.fontSize = 44;
      c.textBlock.color = '#FFFFFF';
      c.textBlock.bgBox = { enabled: true, color: '#09090b', opacity: 0.58, padding: 48, radius: 28 };
      c.decorations.ornamentId = 'sparkle';
      c.decorations.color = '#F3D88C';
      c.decorations.lineLength = 160;
    }),
    makeTemplate('tpl-magazine-left', 'Bold Magazine Left', 'builtin-pure-noir', (c) => {
      c.overlays.darken = 0;
      c.overlays.lightOverlayOpacity = 0;
      c.textBlock.align = 'left';
      c.textBlock.x = 155;
      c.textBlock.y = 360;
      c.textBlock.width = 800;
      c.textBlock.fontFamily = 'Bebas Neue, sans-serif';
      c.textBlock.fontSize = 76;
      c.textBlock.textTransform = 'uppercase';
      c.textBlock.letterSpacing = 2.5;
      c.textBlock.color = '#FFFFFF';
      c.decorations.enabled = false;
      c.extraElements = [
        { id: 'vert-bar', type: 'shape', name: 'Gold Left Bar', x: 105, y: 400, width: 10, height: 340, rotation: 0, opacity: 1, fill: '#E5B84B', shapeType: 'rect' },
        { id: 'mag-tag', type: 'text', name: 'Header Tag', x: 155, y: 310, width: 400, height: 40, rotation: 0, opacity: 0.85, text: 'THOUGHT OF THE DAY', fontSize: 20, fontFamily: 'Montserrat, sans-serif', color: '#E5B84B' },
      ];
    }),
    makeTemplate('tpl-quote-mark-tweet', 'Giant Quote Mark', 'builtin-slate-smoke', (c) => {
      c.canvasWidth = 1080;
      c.canvasHeight = 1080;
      c.sizePreset = 'ig-post';
      c.overlays.darken = 0.2;
      c.textBlock.x = 140;
      c.textBlock.y = 320;
      c.textBlock.width = 800;
      c.textBlock.height = 440;
      c.textBlock.align = 'left';
      c.textBlock.fontFamily = 'Lora, Georgia, serif';
      c.textBlock.fontSize = 50;
      c.textBlock.color = '#F8FAFC';
      c.decorations.enabled = false;
      c.extraElements = [
        { id: 'big-q', type: 'text', name: 'Opening Quote', x: 110, y: 170, width: 140, height: 140, rotation: 0, opacity: 0.35, text: '“', fontSize: 180, fontFamily: 'Playfair Display, serif', color: '#E5B84B' },
      ];
    }),
    makeTemplate('tpl-islamic-gold', 'Islamic Green & Gold', 'builtin-emerald-islamic', (c) => {
      c.overlays.darken = 0.22;
      c.textBlock.fontFamily = 'Cinzel, Georgia, serif';
      c.textBlock.fontSize = 50;
      c.textBlock.color = '#F8FAFC';
      c.decorations.ornamentId = 'crescent-star';
      c.decorations.color = '#F3D88C';
    }),
    makeTemplate('tpl-neon-night', 'Neon Night Box', 'builtin-neon-cyber', (c) => {
      c.overlays.darken = 0.18;
      c.textBlock.fontFamily = 'Montserrat, sans-serif';
      c.textBlock.fontWeight = 600;
      c.textBlock.fontSize = 46;
      c.textBlock.color = '#F0F9FF';
      c.textBlock.glow = { enabled: true, color: '#38BDF8', blur: 18 };
      c.textBlock.bgBox = { enabled: true, color: '#090514', opacity: 0.52, padding: 40, radius: 20 };
      c.decorations.ornamentId = 'diamond';
      c.decorations.color = '#38BDF8';
    }),
    makeTemplate('tpl-vintage-paper', 'Vintage Parchment', 'builtin-warm-sepia', (c) => {
      c.overlays.darken = 0.05;
      c.overlays.vignette = 0.45;
      c.overlays.gradientTop = 0;
      c.overlays.gradientBottom = 0;
      c.textBlock.fontFamily = 'EB Garamond, Georgia, serif';
      c.textBlock.italic = true;
      c.textBlock.fontSize = 58;
      c.textBlock.color = '#2C1E14';
      c.textBlock.shadow.enabled = false;
      c.decorations.ornamentId = 'flourish';
      c.decorations.color = '#6B4423';
    }),
    makeTemplate('tpl-royal-blue', 'Royal Navy Crown', 'builtin-royal-navy', (c) => {
      c.overlays.darken = 0.2;
      c.textBlock.fontFamily = 'Libre Baskerville, Georgia, serif';
      c.textBlock.fontSize = 50;
      c.textBlock.color = '#F8FAFC';
      c.decorations.ornamentId = 'crown';
      c.decorations.color = '#FBBF24';
    }),
    makeTemplate('tpl-rose-soft', 'Rose Soft Poetic', 'builtin-rose-soft', (c) => {
      c.overlays.darken = 0.18;
      c.textBlock.fontFamily = 'Dancing Script, cursive';
      c.textBlock.fontSize = 68;
      c.textBlock.color = '#FFF1F2';
      c.decorations.ornamentId = 'heart';
      c.decorations.color = '#F9A8D4';
    }),
    makeTemplate('tpl-sunset-warm', 'Sunset Horizon', 'builtin-sunset-warm', (c) => {
      c.overlays.darken = 0.25;
      c.textBlock.y = 500;
      c.textBlock.height = 420;
      c.textBlock.fontFamily = 'Crimson Pro, Georgia, serif';
      c.textBlock.fontSize = 54;
      c.textBlock.color = '#FEF3C7';
      c.decorations.ornamentId = 'sun';
      c.decorations.color = '#FBBF24';
    }),
    makeTemplate('tpl-mono-typewriter', 'Mono Typewriter Note', 'builtin-charcoal-minimal', (c) => {
      c.overlays.darken = 0.15;
      c.textBlock.align = 'left';
      c.textBlock.x = 130;
      c.textBlock.width = 820;
      c.textBlock.fontFamily = 'IBM Plex Mono, monospace';
      c.textBlock.fontSize = 38;
      c.textBlock.color = '#E4E4E7';
      c.decorations.enabled = false;
      c.extraElements = [
        { id: 'mono-hdr', type: 'text', name: 'Note Header', x: 130, y: 340, width: 320, height: 36, rotation: 0, opacity: 0.7, text: '// NOTE TO SELF', fontSize: 18, fontFamily: 'IBM Plex Mono, monospace', color: '#E5B84B' },
      ];
    }),
    makeTemplate('tpl-urdu-nastaliq', 'Urdu Nastaliq Classic', 'builtin-obsidian-gold', (c) => {
      c.overlays.darken = 0.28;
      c.textBlock.fontFamily = '"Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", serif';
      c.textBlock.fontSize = 52;
      c.textBlock.lineHeight = 1.95;
      c.textBlock.rtl = 'rtl';
      c.textBlock.color = '#FAF8F5';
      c.decorations.ornamentId = 'feather';
      c.decorations.color = '#E5B84B';
    }),
    makeTemplate('tpl-cinematic-sub', 'Cinematic Film Lower-Third', 'builtin-misty-forest', (c) => {
      c.canvasWidth = 1080;
      c.canvasHeight = 1080;
      c.sizePreset = 'ig-post';
      c.overlays.gradientTop = 0.75;
      c.overlays.gradientBottom = 0.85;
      c.textBlock.y = 610;
      c.textBlock.height = 280;
      c.textBlock.fontFamily = 'Spectral, Georgia, serif';
      c.textBlock.fontSize = 42;
      c.textBlock.italic = true;
      c.textBlock.color = '#FDE68A';
      c.decorations.enabled = false;
      c.extraElements = [
        { id: 'bar-top', type: 'shape', name: 'Cinema Bar Top', x: 0, y: 0, width: 1080, height: 110, rotation: 0, opacity: 0.95, fill: '#000000', shapeType: 'rect' },
        { id: 'bar-bot', type: 'shape', name: 'Cinema Bar Bottom', x: 0, y: 970, width: 1080, height: 110, rotation: 0, opacity: 0.95, fill: '#000000', shapeType: 'rect' },
      ];
    }),
    makeTemplate('tpl-reel-starry', 'Vertical Reel Starry', 'builtin-starry-night', (c) => {
      c.canvasWidth = 1080;
      c.canvasHeight = 1920;
      c.sizePreset = 'reel-story';
      c.textBlock.x = 110;
      c.textBlock.y = 620;
      c.textBlock.width = 860;
      c.textBlock.height = 680;
      c.textBlock.fontFamily = 'Cinzel, Georgia, serif';
      c.textBlock.fontSize = 54;
      c.textBlock.color = '#F8FAFC';
      c.decorations.ornamentId = 'stars-trio';
      c.decorations.color = '#F3D88C';
    }),
    makeTemplate('tpl-framed-minimal', 'Framed Gallery Card', 'builtin-espresso-wood', (c) => {
      c.overlays.darken = 0.25;
      c.textBlock.x = 160;
      c.textBlock.y = 420;
      c.textBlock.width = 760;
      c.textBlock.height = 460;
      c.textBlock.fontFamily = 'Playfair Display, Georgia, serif';
      c.textBlock.fontSize = 48;
      c.textBlock.color = '#18181B';
      c.textBlock.shadow.enabled = false;
      c.textBlock.bgBox = { enabled: true, color: '#FAF8F5', opacity: 0.95, padding: 54, radius: 4 };
      c.decorations.ornamentId = 'olive';
      c.decorations.color = '#8F550F';
      c.decorations.lineLength = 150;
    }),
  ];
}

export function seedInitialData(db: {
  countQuotes: () => number;
  insertQuote: (q: Quote) => void;
  upsertBrand: (b: BrandProfile) => void;
  upsertBackground: (bg: BackgroundItem) => void;
  upsertTemplate: (t: TemplateItem) => void;
}): void {
  const { backgroundsDir } = getAppPaths();
  const now = new Date().toISOString();

  // 1. Seed Built-in Backgrounds on disk
  const bgDefs = generateBuiltinBackgroundSvgs();
  const bgMap: Record<string, string> = {};
  for (const bg of bgDefs) {
    const filePath = path.join(backgroundsDir, `${bg.id}.svg`);
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, bg.svg, 'utf8');
    }
    const relPath = toRelativeAssetPath(filePath);
    bgMap[bg.id] = relPath;
    db.upsertBackground({
      id: bg.id,
      name: bg.name,
      filePath: relPath,
      folder: bg.folder,
      tags: bg.tags,
      favorite: bg.id === 'builtin-moody-desk',
      width: 1080,
      height: 1350,
      isBuiltin: true,
      createdAt: now,
    });
  }

  // 2. Seed Brand Profiles
  db.upsertBrand({
    id: 'brand-khamosh-alfaaz',
    name: 'Khamosh Alfaaz',
    fontFamily: 'Dancing Script, cursive',
    color: '#E5B84B',
    italic: true,
    iconType: 'pen',
    customIconPath: null,
    position: 'bottom-center',
    opacity: 0.92,
    size: 30,
    showDividers: true,
    isDefault: true,
  });

  db.upsertBrand({
    id: 'brand-quiet-ink',
    name: 'Quiet Ink',
    fontFamily: 'Cormorant Garamond, Georgia, serif',
    color: '#F4F4F5',
    italic: true,
    iconType: 'feather',
    customIconPath: null,
    position: 'bottom-center',
    opacity: 0.85,
    size: 26,
    showDividers: true,
    isDefault: false,
  });

  // 3. Seed 12 Built-in Templates
  const templates = buildBuiltinTemplates(bgMap);
  for (const tpl of templates) {
    db.upsertTemplate(tpl);
  }

  // 4. Seed 30 Sample Quotes if library is empty
  if (db.countQuotes() === 0) {
    const sampleQuotes: Array<{
      text: string;
      author: string;
      language: Quote['language'];
      category: string;
      tags: string[];
      highlightWord?: string;
      favorite?: boolean;
    }> = [
      { text: 'Pure soul always wins in the end.', author: 'Khamosh Alfaaz', language: 'English', category: 'Life', tags: ['Life', 'Motivation'], highlightWord: 'Pure soul', favorite: true },
      { text: 'Silence is the loudest answer to someone who never valued your words.', author: '', language: 'English', category: 'Attitude', tags: ['Attitude', 'Life'], highlightWord: 'Silence', favorite: true },
      { text: 'Be patient. What is written for you by Allah will reach you even if it is beneath two mountains.', author: 'Islamic Wisdom', language: 'English', category: 'Islamic', tags: ['Islamic', 'Motivation'], highlightWord: 'written for you' },
      { text: 'Sometimes you have to break your own heart to save your peace.', author: '', language: 'English', category: 'Sad', tags: ['Sad', 'Life'], highlightWord: 'save your peace' },
      { text: 'Grow in silence. Let your results make the noise.', author: '', language: 'English', category: 'Success', tags: ['Success', 'Motivation'], highlightWord: 'Grow in silence' },
      { text: 'A loyal friend is worth more than a thousand loud acquaintances.', author: '', language: 'English', category: 'Friendship', tags: ['Friendship', 'Life'], highlightWord: 'loyal friend' },
      { text: 'Love is not about finding perfection; it is about seeing an imperfect soul with grace.', author: '', language: 'English', category: 'Love', tags: ['Love'], highlightWord: 'imperfect soul' },
      { text: 'Do not rush the chapter you are in; every storm is teaching your roots how to hold.', author: '', language: 'English', category: 'Motivation', tags: ['Motivation', 'Life'], highlightWord: 'every storm' },
      { text: 'خاموشی بھی ایک زبان ہے، بس سمجھنے والا دل چاہیے۔', author: 'خاموش الفاظ', language: 'Urdu', category: 'Life', tags: ['Life', 'Sad'], highlightWord: 'خاموشی', favorite: true },
      { text: 'جو نصیب میں لکھا ہے، وہ ہر حال میں مل کر رہتا ہے۔', author: '', language: 'Urdu', category: 'Islamic', tags: ['Islamic', 'Motivation'], highlightWord: 'نصیب' },
      { text: 'دل صاف ہو تو رب راستے خود بنا دیتا ہے۔', author: '', language: 'Urdu', category: 'Islamic', tags: ['Islamic', 'Life'], highlightWord: 'دل صاف' },
      { text: 'Kuch log alfaaz se nahi, apni khamoshi se dil jeet lete hain.', author: 'Khamosh Alfaaz', language: 'Roman Urdu', category: 'Life', tags: ['Life', 'Love'], highlightWord: 'khamoshi' },
      { text: 'Waqt sab sikha deta hai, kaun apna hai aur kaun sirf waqt guzaar.', author: '', language: 'Roman Urdu', category: 'Sad', tags: ['Sad', 'Life'], highlightWord: 'Waqt' },
      { text: 'Sabr rakho, behtareen cheezein waqt leti hain.', author: '', language: 'Roman Urdu', category: 'Motivation', tags: ['Motivation', 'Islamic'], highlightWord: 'Sabr' },
      { text: 'खामोशी अक्सर उन बातों का जवाब होती है जो लफ्ज़ों में बयान नहीं हो सकतीं।', author: '', language: 'Hindi', category: 'Life', tags: ['Life', 'Sad'], highlightWord: 'खामोशी' },
      { text: 'सफलता शोर से नहीं, लगातार मेहनत की खामोशी से मिलती है।', author: '', language: 'Hindi', category: 'Success', tags: ['Success', 'Motivation'], highlightWord: 'सफलता' },
      { text: 'Life mein peace chahiye toh expectations kam aur gratitude zyada rakho.', author: '', language: 'Hinglish', category: 'Life', tags: ['Life', 'Motivation'], highlightWord: 'gratitude' },
      { text: 'Fake logon se door rehna attitude nahi, self-respect hai.', author: '', language: 'Hinglish', category: 'Attitude', tags: ['Attitude'], highlightWord: 'self-respect' },
      { text: 'The moon does not compete with the stars; it simply shines in its own time.', author: '', language: 'English', category: 'Motivation', tags: ['Motivation', 'Success'], highlightWord: 'own time' },
      { text: 'Never dim your light just because someone else cannot handle the glow.', author: '', language: 'English', category: 'Attitude', tags: ['Attitude', 'Motivation'], highlightWord: 'dim your light' },
      { text: 'Heal in private so your peace cannot be interrupted by people who only watch.', author: '', language: 'English', category: 'Life', tags: ['Life', 'Sad'], highlightWord: 'Heal in private' },
      { text: 'When Allah delays something, He is protecting you from what you cannot see.', author: '', language: 'English', category: 'Islamic', tags: ['Islamic'], highlightWord: 'protecting you' },
      { text: 'True success is sleeping at night with a clean conscience.', author: '', language: 'English', category: 'Success', tags: ['Success', 'Life'], highlightWord: 'clean conscience' },
      { text: 'Some chapters end so better ones can finally begin.', author: '', language: 'English', category: 'Life', tags: ['Life', 'Motivation'], highlightWord: 'better ones' },
      { text: 'You were never too much; you were just standing in front of people with small hearts.', author: '', language: 'English', category: 'Sad', tags: ['Sad', 'Attitude'], highlightWord: 'small hearts' },
      { text: 'Kindness is a quiet strength that never goes out of style.', author: '', language: 'English', category: 'Love', tags: ['Love', 'Life'], highlightWord: 'quiet strength' },
      { text: 'Real friends pray for you even when you are not in the room.', author: '', language: 'English', category: 'Friendship', tags: ['Friendship', 'Islamic'], highlightWord: 'pray for you' },
      { text: 'Discipline will carry you to places motivation could never reach.', author: '', language: 'English', category: 'Success', tags: ['Success', 'Motivation'], highlightWord: 'Discipline' },
      { text: 'Stay soft. Do not let a hard world turn your heart into stone.', author: '', language: 'English', category: 'Life', tags: ['Life', 'Love'], highlightWord: 'Stay soft' },
      { text: 'Every setback is a quiet setup for a stronger comeback.', author: '', language: 'English', category: 'Motivation', tags: ['Motivation', 'Success'], highlightWord: 'stronger comeback' },
    ];

    for (const item of sampleQuotes) {
      const highlights: Quote['highlights'] = [];
      if (item.highlightWord) {
        const idx = item.text.indexOf(item.highlightWord);
        if (idx >= 0) {
          highlights.push({
            id: uuidv4(),
            start: idx,
            end: idx + item.highlightWord.length,
            color: '#E5B84B',
            glow: true,
            glowColor: 'rgba(229, 184, 75, 0.45)',
            bold: true,
          });
        }
      }
      db.insertQuote({
        id: uuidv4(),
        text: item.text,
        author: item.author,
        language: item.language,
        category: item.category,
        tags: item.tags,
        favorite: Boolean(item.favorite),
        status: 'unused',
        highlights,
        caption: '',
        hashtags: '',
        createdAt: now,
        updatedAt: now,
      });
    }
  }
}
