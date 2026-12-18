export type QuoteLanguage = 'English' | 'Urdu' | 'Hindi' | 'Hinglish' | 'Roman Urdu';

export interface HighlightGroup {
  id: string;
  start: number;
  end: number;
  color: string;
  gradient?: { enabled: boolean; from: string; to: string };
  glow?: boolean;
  glowColor?: string;
  underline?: boolean;
  bold?: boolean;
  italic?: boolean;
  bgMarker?: string | null;
}

export interface Quote {
  id: string;
  text: string;
  author: string;
  language: QuoteLanguage;
  category: string;
  tags: string[];
  favorite: boolean;
  status: 'unused' | 'used';
  highlights: HighlightGroup[];
  caption: string;
  hashtags: string;
  createdAt: string;
  updatedAt: string;
}

export interface BrandProfile {
  id: string;
  name: string;
  fontFamily: string;
  color: string;
  italic: boolean;
  iconType: 'pen' | 'quill' | 'feather' | 'sparkle' | 'crescent' | 'custom';
  customIconPath: string | null;
  position: 'bottom-center' | 'bottom-left' | 'bottom-right' | 'top-center' | 'top-left' | 'top-right';
  opacity: number;
  size: number;
  showDividers: boolean;
  isDefault: boolean;
}

export interface BackgroundItem {
  id: string;
  name: string;
  filePath: string;
  folder: string;
  tags: string[];
  favorite: boolean;
  width: number;
  height: number;
  isBuiltin: boolean;
  createdAt: string;
}

export interface ExtraElement {
  id: string;
  type: 'text' | 'shape' | 'icon' | 'image' | 'sticker';
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  color?: string;
  fill?: string;
  stroke?: string;
  shapeType?: 'rect' | 'circle' | 'line' | 'star' | 'heart';
  src?: string;
  iconName?: string;
}

export interface LayerMeta {
  id: string;
  name: string;
  type: 'background' | 'overlay' | 'decorations' | 'text' | 'author' | 'watermark' | 'extra';
  visible: boolean;
  locked: boolean;
}

export interface EditorProjectConfig {
  canvasWidth: number;
  canvasHeight: number;
  sizePreset: string;
  background: {
    id: string | null;
    filePath: string;
    fit: 'cover' | 'contain' | 'fill';
    flipX: boolean;
    flipY: boolean;
    brightness: number;
    contrast: number;
    saturation: number;
    warmth: number;
  };
  overlays: {
    darken: number;
    blur: number;
    vignette: number;
    grain: number;
    tintColor: string;
    tintOpacity: number;
    gradientTop: number;
    gradientBottom: number;
    lightOverlayId: string | null;
    lightOverlayOpacity: number;
  };
  textBlock: {
    x: number;
    y: number;
    width: number;
    height: number;
    rotation: number;
    align: 'left' | 'center' | 'right';
    fontFamily: string;
    fontSize: number;
    fontWeight: number;
    italic: boolean;
    lineHeight: number;
    letterSpacing: number;
    textTransform: 'none' | 'uppercase' | 'lowercase' | 'capitalize';
    opacity: number;
    color: string;
    gradient: { enabled: boolean; from: string; to: string };
    stroke: { enabled: boolean; color: string; width: number };
    shadow: { enabled: boolean; color: string; blur: number; offsetX: number; offsetY: number };
    glow: { enabled: boolean; color: string; blur: number };
    bgBox: { enabled: boolean; color: string; opacity: number; padding: number; radius: number };
    autoFit: boolean;
    smartLineBreak: boolean;
    rtl: 'auto' | 'rtl' | 'ltr';
  };
  authorBlock: {
    enabled: boolean;
    fontFamily: string;
    fontSize: number;
    color: string;
    italic: boolean;
    opacity: number;
    offsetY: number;
  };
  decorations: {
    enabled: boolean;
    ornamentId: string;
    color: string;
    thickness: number;
    lineLength: number;
    spacing: number;
    showTop: boolean;
    showBottom: boolean;
  };
  watermark: {
    enabled: boolean;
    profileId: string;
    opacity: number;
    size: number;
    position: 'bottom-center' | 'bottom-left' | 'bottom-right' | 'top-center' | 'top-left' | 'top-right';
    showDividers: boolean;
  };
  extraElements: ExtraElement[];
  layers: LayerMeta[];
}

export interface TemplateItem {
  id: string;
  name: string;
  isBuiltin: boolean;
  thumbnailDataUrl: string | null;
  canvasWidth: number;
  canvasHeight: number;
  bgRule: 'fixed' | 'random-collection';
  bgCollection: string;
  fixedBgId: string | null;
  config: EditorProjectConfig;
  createdAt: string;
}

export interface GalleryItem {
  id: string;
  type: 'card' | 'reel';
  filePath: string;
  thumbnailPath: string | null;
  quoteId: string | null;
  templateId: string | null;
  width: number;
  height: number;
  format: string;
  tags: string[];
  favorite: boolean;
  projectState: string | null;
  createdAt: string;
}

export type PlannerPlatform =
  | 'Instagram'
  | 'Facebook'
  | 'TikTok'
  | 'YouTube Shorts'
  | 'X'
  | 'Pinterest'
  | 'WhatsApp';

export interface PlannerItem {
  id: string;
  date: string;
  time: string;
  platform: PlannerPlatform;
  quoteId: string | null;
  galleryItemId: string | null;
  status: 'planned' | 'ready' | 'posted' | 'skipped';
  notes: string;
  notified: boolean;
  createdAt: string;
}

export interface CustomFont {
  id: string;
  name: string;
  family: string;
  filePath: string;
  createdAt: string;
}

export interface AppSettings {
  geminiApiKey: string;
  hasGeminiKey?: boolean;
  imageProvider: 'gemini' | 'pollinations';
  defaultBrandId: string;
  defaultCanvasPreset: string;
  defaultTemplateId: string;
  defaultExportFolder: string;
  namingPattern: string;
  defaultNiche: string;
  defaultTone: string;
  defaultLanguage: QuoteLanguage;
  dailyPackCount: number;
  dailyPackIncludeReels: boolean;
  dailyPackTemplateId: string;
  dailyPackBgCollection: string;
  theme: 'dark' | 'light';
  brandVoice: string;
  bannedWords: string;
  autoBackup: boolean;
  onboardingCompleted: boolean;
  autoUpdateEnabled: boolean;
  updateFeedUrl: string;
  fbPageId: string;
  fbPageAccessToken: string;
  hasFbToken?: boolean;
  fbPostsPerDay: number;
  fbPostTimes: string;
}

export interface DashboardStats {
  totalQuotes: number;
  unusedQuotes: number;
  cardsExported: number;
  reelsExported: number;
  postsPending: number;
}
