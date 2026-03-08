import { Bell } from 'lucide-react';
import { useApp } from '../store/AppContext';
import type { Screen } from '../types';

const screenTitles: Record<Screen, string> = {
  'brand-setup': 'Brand DNA',
  'image-studio': 'Image Studio',
  'video-studio': 'Video Studio',
  'content-calendar': 'Content Calendar',
  'saved-posts': 'Bibliothèque',
};

const sectorEmojis: Record<string, string> = {
  'Café': '☕',
  'Restaurant': '🍽️',
  'Boutique': '🛍️',
  'Salon': '💇',
  'Clinic': '🏥',
  'E-commerce': '📦',
  'Other': '✨',
};

export default function TopBar() {
  const { state, showToast } = useApp();
  const emoji = sectorEmojis[state.brandDNA.sector] || '✨';

  return (
    <header className="topbar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <h1 className="topbar-title">{screenTitles[state.currentScreen]}</h1>
      </div>
      <div className="topbar-right">
        <div className="brand-pill">
          <span className="brand-pill-dot" />
          <span>{state.brandDNA.brand_name}</span>
          <span style={{ fontSize: 14, lineHeight: 1 }}>{emoji}</span>
        </div>
        <button
          className="topbar-bell"
          onClick={() => showToast('Pas de nouvelles notifications', 'info')}
        >
          <Bell size={16} />
        </button>
      </div>
    </header>
  );
}
