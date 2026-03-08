import { useState } from 'react';
import { Edit3, Copy, Download, Trash2, Image, Video, FileText, Inbox } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp } from '../store/AppContext';
import type { SavedPost } from '../types';

type Filter = 'all' | 'image' | 'video' | 'captions' | 'drafts';

const filters: { value: Filter; label: string; icon: React.ReactNode }[] = [
  { value: 'all', label: 'Tous', icon: <Inbox size={16} /> },
  { value: 'image', label: 'Images', icon: <Image size={16} /> },
  { value: 'video', label: 'Vidéos', icon: <Video size={16} /> },
  { value: 'captions', label: 'Captions', icon: <FileText size={16} /> },
  { value: 'drafts', label: 'Brouillons', icon: <Edit3 size={16} /> },
];

const formatLabels: Record<string, string> = {
  '1:1': 'Post',
  '9:16': 'Story',
  '16:9': 'Cover',
  '4:3': 'Thumb',
};

const platformIcons: Record<string, string> = {
  instagram: '📸',
  facebook: '📘',
  tiktok: '🎵',
};

export default function SavedPosts() {
  const { state, dispatch, showToast } = useApp();
  const [filter, setFilter] = useState<Filter>('all');

  const filteredPosts = state.savedPosts.filter((post: SavedPost) => {
    switch (filter) {
      case 'image': return post.type === 'image';
      case 'video': return post.type === 'video';
      case 'captions': return post.caption.length > 0;
      case 'drafts': return post.isDraft;
      default: return true;
    }
  });

  const handleCopy = (caption: string) => {
    navigator.clipboard.writeText(caption);
    showToast('Caption copiée!');
  };

  const handleDelete = (id: string) => {
    dispatch({ type: 'DELETE_SAVED_POST', id });
    showToast('Post supprimé', 'warning');
  };

  return (
    <div>
      {/* Filter Tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 24 }}>
        {filters.map(f => (
          <button
            key={f.value}
            className={`pill ${filter === f.value ? 'active' : ''}`}
            onClick={() => setFilter(f.value)}
            style={{ display: 'flex', alignItems: 'center', gap: 6 }}
          >
            {f.icon} {f.label}
            {filter === f.value && (
              <span style={{
                background: 'var(--primary)',
                color: 'white',
                borderRadius: '100px',
                padding: '1px 7px',
                fontSize: 11,
                fontWeight: 700,
                marginLeft: 4,
              }}>
                {filteredPosts.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Posts Grid */}
      {filteredPosts.length === 0 ? (
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: 300,
          color: 'var(--text-muted)',
          gap: 12,
        }}>
          <Inbox size={40} />
          <span style={{ fontSize: 15 }}>Aucun post trouvé</span>
        </div>
      ) : (
        <div className="masonry-grid">
          <AnimatePresence>
            {filteredPosts.map((post, i) => (
              <motion.div
                key={post.id}
                className="masonry-item"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ delay: i * 0.05 }}
              >
                {/* Image */}
                <div style={{ position: 'relative' }}>
                  <img
                    src={post.imageUrl}
                    alt={post.caption.slice(0, 40)}
                    style={{ width: '100%', display: 'block', minHeight: 200 }}
                    loading="lazy"
                  />

                  {/* Hover Overlay */}
                  <div className="masonry-overlay">
                    <button className="btn btn-surface btn-sm" onClick={() => showToast('Éditeur bientôt disponible', 'info')}>
                      <Edit3 size={14} />
                    </button>
                    <button className="btn btn-surface btn-sm" onClick={() => handleCopy(post.caption)}>
                      <Copy size={14} />
                    </button>
                    <a
                      href={post.imageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-surface btn-sm"
                      style={{ textDecoration: 'none' }}
                    >
                      <Download size={14} />
                    </a>
                    <button
                      className="btn btn-sm"
                      style={{ background: 'rgba(197, 75, 75, 0.15)', color: 'var(--error)', border: '1px solid rgba(197, 75, 75, 0.25)' }}
                      onClick={() => handleDelete(post.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  {/* Type Badge */}
                  <div style={{ position: 'absolute', top: 10, left: 10 }}>
                    <span className={`badge ${post.type === 'video' ? 'badge-coral' : 'badge-blue'}`}>
                      {post.type === 'video' ? '🎬 Vidéo' : '📷 Image'}
                    </span>
                  </div>

                  {/* Draft Badge */}
                  {post.isDraft && (
                    <div style={{ position: 'absolute', top: 10, right: 10 }}>
                      <span className="badge badge-gold">Brouillon</span>
                    </div>
                  )}
                </div>

                {/* Content */}
                <div style={{ padding: 16 }}>
                  <p style={{
                    fontSize: 13,
                    lineHeight: 1.6,
                    color: 'var(--text-secondary)',
                    marginBottom: 12,
                    display: '-webkit-box',
                    WebkitLineClamp: 3,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                    whiteSpace: 'pre-wrap',
                  }}>
                    {post.caption}
                  </p>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span className="badge badge-muted">{formatLabels[post.format] || post.format}</span>
                      <span className="badge badge-muted">{post.contentType}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 2 }}>
                      {post.platform.map(p => (
                        <span key={p} title={p}>{platformIcons[p]}</span>
                      ))}
                    </div>
                  </div>

                  <div style={{ marginTop: 8, fontSize: 11, color: 'var(--text-muted)' }}>
                    {new Date(post.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
