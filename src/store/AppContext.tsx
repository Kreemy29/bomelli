import { createContext, useContext, useReducer, useCallback, useEffect, type ReactNode } from 'react';
import type { AppState, Screen, BrandDNA, SavedPost, CalendarPost, ToastMessage, ApiKeys } from '../types';
import { defaultBrandDNA, seedSavedPosts, generateDefaultCalendar } from '../data/seedData';

const STORAGE_KEY = 'baraka-studio-api-keys';
const BRAND_DNA_STORAGE_KEY = 'baraka-studio-brand-dna';

function loadApiKeys(): ApiKeys {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* noop */ }
  return { falai: '', gemini: '' };
}

function loadBrandDNA(): BrandDNA {
  try {
    const raw = localStorage.getItem(BRAND_DNA_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<BrandDNA>;
      return {
        ...defaultBrandDNA,
        ...parsed,
        audience: Array.isArray(parsed.audience) ? parsed.audience : defaultBrandDNA.audience,
        colors: (Array.isArray(parsed.colors) && parsed.colors.length === 3
          ? [parsed.colors[0], parsed.colors[1], parsed.colors[2]]
          : defaultBrandDNA.colors) as [string, string, string],
      };
    }
  } catch { /* noop */ }
  return defaultBrandDNA;
}

type Action =
  | { type: 'SET_SCREEN'; screen: Screen }
  | { type: 'SET_BRAND_DNA'; brandDNA: BrandDNA }
  | { type: 'ADD_SAVED_POST'; post: SavedPost }
  | { type: 'DELETE_SAVED_POST'; id: string }
  | { type: 'UPDATE_CALENDAR_POST'; post: CalendarPost }
  | { type: 'SET_CALENDAR_POSTS'; posts: CalendarPost[] }
  | { type: 'ADD_TOAST'; toast: ToastMessage }
  | { type: 'REMOVE_TOAST'; id: string }
  | { type: 'SET_WEEK_OFFSET'; offset: number }
  | { type: 'SET_API_KEYS'; keys: ApiKeys }
  | { type: 'TOGGLE_API_KEYS_MODAL'; show: boolean }
  | { type: 'SET_VIDEO_SOURCE_IMAGE'; imageUrl: string | null };

const initialBrandDNA = loadBrandDNA();

const initialState: AppState = {
  currentScreen: 'image-studio',
  brandDNA: initialBrandDNA,
  savedPosts: seedSavedPosts,
  calendarPosts: generateDefaultCalendar(initialBrandDNA.sector),
  toasts: [],
  currentWeekOffset: 0,
  apiKeys: loadApiKeys(),
  showApiKeysModal: false,
  pendingVideoSourceImage: null,
};

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'SET_SCREEN':
      return { ...state, currentScreen: action.screen };
    case 'SET_BRAND_DNA':
      return { ...state, brandDNA: action.brandDNA };
    case 'ADD_SAVED_POST':
      return { ...state, savedPosts: [action.post, ...state.savedPosts] };
    case 'DELETE_SAVED_POST':
      return { ...state, savedPosts: state.savedPosts.filter(p => p.id !== action.id) };
    case 'UPDATE_CALENDAR_POST':
      return {
        ...state,
        calendarPosts: state.calendarPosts.map(p => p.id === action.post.id ? action.post : p),
      };
    case 'SET_CALENDAR_POSTS':
      return { ...state, calendarPosts: action.posts };
    case 'ADD_TOAST':
      return { ...state, toasts: [...state.toasts, action.toast] };
    case 'REMOVE_TOAST':
      return { ...state, toasts: state.toasts.filter(t => t.id !== action.id) };
    case 'SET_WEEK_OFFSET':
      return { ...state, currentWeekOffset: action.offset };
    case 'SET_API_KEYS':
      return { ...state, apiKeys: action.keys };
    case 'TOGGLE_API_KEYS_MODAL':
      return { ...state, showApiKeysModal: action.show };
    case 'SET_VIDEO_SOURCE_IMAGE':
      return { ...state, pendingVideoSourceImage: action.imageUrl };
    default:
      return state;
  }
}

interface AppContextType {
  state: AppState;
  dispatch: React.Dispatch<Action>;
  showToast: (message: string, type?: ToastMessage['type']) => void;
  navigate: (screen: Screen) => void;
  hasApiKey: (service: 'falai' | 'gemini') => boolean;
}

const AppContext = createContext<AppContextType | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.apiKeys));
  }, [state.apiKeys]);

  useEffect(() => {
    localStorage.setItem(BRAND_DNA_STORAGE_KEY, JSON.stringify(state.brandDNA));
  }, [state.brandDNA]);

  const showToast = useCallback((message: string, type: ToastMessage['type'] = 'success') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    dispatch({ type: 'ADD_TOAST', toast: { id, message, type } });
    setTimeout(() => dispatch({ type: 'REMOVE_TOAST', id }), 3000);
  }, []);

  const navigate = useCallback((screen: Screen) => {
    dispatch({ type: 'SET_SCREEN', screen });
  }, []);

  const hasApiKey = useCallback((service: 'falai' | 'gemini') => {
    return state.apiKeys[service].trim().length > 0;
  }, [state.apiKeys]);

  return (
    <AppContext.Provider value={{ state, dispatch, showToast, navigate, hasApiKey }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
