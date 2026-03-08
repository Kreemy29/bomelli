import { Image, Video, Calendar, BookMarked, Sparkles, Settings, Key, Zap } from 'lucide-react';
import { useApp } from '../store/AppContext';
import type { Screen } from '../types';

const navItems: { screen: Screen; label: string; icon: React.ReactNode }[] = [
  { screen: 'image-studio', label: 'Image Studio', icon: <Image size={18} /> },
  { screen: 'video-studio', label: 'Video Studio', icon: <Video size={18} /> },
  { screen: 'content-calendar', label: 'Calendrier', icon: <Calendar size={18} /> },
  { screen: 'saved-posts', label: 'Bibliothèque', icon: <BookMarked size={18} /> },
  { screen: 'brand-setup', label: 'Brand DNA', icon: <Sparkles size={18} /> },
];

export default function Sidebar() {
  const { state, navigate, dispatch, hasApiKey } = useApp();
  const keysConfigured = hasApiKey('falai') || hasApiKey('gemini');

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <div className="sidebar-logo-icon">B</div>
        <span className="sidebar-logo-text">Baraka Studio</span>
      </div>

      <nav className="sidebar-nav">
        {navItems.map((item) => {
          const isActive = state.currentScreen === item.screen;
          return (
            <button
              key={item.screen}
              className={`sidebar-nav-item ${isActive ? 'active' : ''}`}
              onClick={() => navigate(item.screen)}
            >
              <span className="nav-icon">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          );
        })}

        <div style={{ height: 1, background: 'rgba(255, 255, 255, 0.08)', margin: '6px 12px' }} />

        <button
          className="sidebar-nav-item"
          onClick={() => dispatch({ type: 'TOGGLE_API_KEYS_MODAL', show: true })}
          style={keysConfigured ? { color: 'var(--success)' } : {}}
        >
          <span className="nav-icon">
            {keysConfigured ? <Zap size={18} /> : <Key size={18} />}
          </span>
          <span>API Keys</span>
          {keysConfigured && (
            <span style={{
              marginLeft: 'auto', width: 5, height: 5,
              borderRadius: '50%', background: 'var(--success)',
            }} />
          )}
        </button>
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-brand-name">Active brand</div>
        <button className="sidebar-settings" onClick={() => navigate('brand-setup')}>
          <Settings size={14} />
          <span>{state.brandDNA.brand_name}</span>
        </button>
      </div>
    </aside>
  );
}
