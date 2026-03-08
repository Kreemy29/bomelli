export type Screen = 'brand-setup' | 'image-studio' | 'video-studio' | 'content-calendar' | 'saved-posts';

export type Sector = 'Restaurant' | 'Café' | 'Boutique' | 'E-commerce' | 'Salon' | 'Clinic' | 'Other';

export type Tone = 'Fun & Energique' | 'Chic & Premium' | 'Warm & Familial' | 'Moderne & Minimal' | 'Authentique & Local';

export type Language = 'Français' | 'Darija' | 'Mélange (Francarabe)';

export type Audience = 'Jeunes 18-25' | 'Adultes 25-40' | 'Familles' | 'Professionnels' | 'Touristes';

export type ContentType = 'Produit' | 'Ambiance' | 'Promotion' | 'Behind-the-scenes' | 'Saisonnier';

export type ImageFormat = '1:1' | '9:16' | '16:9' | '4:3';

export type ImageStyle = 'Lifestyle Photo' | 'Flat Lay' | 'Close-up' | 'Overhead Shot' | 'Editorial';

export type Season = 'Ramadan' | 'Été' | 'Aïd' | 'Rentrée' | 'Normal';

export type VideoType = 'Product Showcase' | 'Ambiance Reel' | 'Promo' | 'Behind-the-scenes' | 'Talking Head';

export type MotionStyle = 'Smooth & Cinematic' | 'Energetic & Fast' | 'Slow & Atmospheric' | 'Documentary';

export type PostStatus = 'à-créer' | 'en-cours' | 'prêt' | 'publié';

export interface BrandDNA {
  brand_name: string;
  sector: Sector;
  description: string;
  tone: Tone;
  audience: Audience[];
  language_style: Language;
  visual_style: string;
  colors: [string, string, string];
  logo: string | null;
  logo_description: string;
  avoid: string;
  tunisian_context: string;
}

export interface SavedPost {
  id: string;
  type: 'image' | 'video';
  imageUrl: string;
  caption: string;
  format: ImageFormat;
  contentType: ContentType;
  date: string;
  platform: ('instagram' | 'facebook' | 'tiktok')[];
  isDraft: boolean;
}

export interface CalendarPost {
  id: string;
  day: number;
  time: string;
  contentType: string;
  brief: string;
  status: PostStatus;
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'info' | 'warning';
}

export interface ApiKeys {
  falai: string;
  gemini: string;
}

export type LogoStyle = 'minimal' | 'playful' | 'elegant' | 'bold' | 'vintage' | 'geometric';
export type LogoType = 'text-only' | 'icon-text' | 'icon-only' | 'monogram';
export type LogoShape = 'circle' | 'square' | 'badge' | 'freeform' | 'horizontal';
export type LogoColorMode = 'brand' | 'monochrome-dark' | 'monochrome-light' | 'ai-decide';
export type LogoPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';
export type LogoSize = 'small' | 'medium' | 'large';

export interface LogoWizardAnswers {
  style: LogoStyle;
  type: LogoType;
  symbol: string;
  shape: LogoShape;
  colorMode: LogoColorMode;
}

export interface AppState {
  currentScreen: Screen;
  brandDNA: BrandDNA;
  savedPosts: SavedPost[];
  calendarPosts: CalendarPost[];
  toasts: ToastMessage[];
  currentWeekOffset: number;
  apiKeys: ApiKeys;
  showApiKeysModal: boolean;
  pendingVideoSourceImage: string | null;
}
