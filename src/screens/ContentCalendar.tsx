import { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Plus, CalendarDays, Sparkles, Moon } from 'lucide-react';
import { motion } from 'framer-motion';
import { useApp } from '../store/AppContext';
import { generateDefaultCalendar } from '../data/seedData';
import type { CalendarPost, PostStatus } from '../types';

const DAY_NAMES = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

const statusConfig: Record<PostStatus, { emoji: string; label: string; color: string }> = {
  'à-créer': { emoji: '⬜', label: 'À créer', color: 'var(--text-muted)' },
  'en-cours': { emoji: '🟡', label: 'En cours', color: 'var(--accent)' },
  'prêt': { emoji: '✅', label: 'Prêt', color: 'var(--success)' },
  'publié': { emoji: '📤', label: 'Publié', color: 'var(--info)' },
};

const contentTypeColors: Record<string, string> = {
  'Produit': 'badge-coral',
  'Ambiance': 'badge-blue',
  'Promotion': 'badge-gold',
  'Éducatif': 'badge-green',
  'Coulisses': 'badge-muted',
};

function getWeekDates(offset: number): Date[] {
  const today = new Date();
  const dayOfWeek = today.getDay();
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(today);
  monday.setDate(today.getDate() + mondayOffset + offset * 7);

  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + i);
    return date;
  });
}

export default function ContentCalendar() {
  const { state, dispatch, showToast, navigate } = useApp();
  const [weekOffset, setWeekOffset] = useState(state.currentWeekOffset);
  const [showRamadanBanner, setShowRamadanBanner] = useState(true);

  const weekDates = useMemo(() => getWeekDates(weekOffset), [weekOffset]);
  const calendarPosts = state.calendarPosts;

  const stats = useMemo(() => {
    const ready = calendarPosts.filter(p => p.status === 'prêt').length;
    const toCreate = calendarPosts.filter(p => p.status === 'à-créer').length;
    const published = calendarPosts.filter(p => p.status === 'publié').length;
    const inProgress = calendarPosts.filter(p => p.status === 'en-cours').length;
    return { ready, toCreate, published, inProgress };
  }, [calendarPosts]);

  const cycleStatus = (post: CalendarPost) => {
    const order: PostStatus[] = ['à-créer', 'en-cours', 'prêt', 'publié'];
    const currentIdx = order.indexOf(post.status);
    const nextStatus = order[(currentIdx + 1) % order.length];
    dispatch({
      type: 'UPDATE_CALENDAR_POST',
      post: { ...post, status: nextStatus },
    });
    showToast(`Statut mis à jour: ${statusConfig[nextStatus].label}`);
  };

  const handleGenerateFullPlan = () => {
    const newPosts = generateDefaultCalendar(state.brandDNA.sector).map((p, i) => ({
      ...p,
      id: `cal-${Date.now()}-${i}`,
      status: 'à-créer' as PostStatus,
    }));
    dispatch({ type: 'SET_CALENDAR_POSTS', posts: newPosts });
    showToast('Planning complet généré!');
  };

  const handleCreatePost = (day: number) => {
    const post = calendarPosts.find(p => p.day === day);
    if (post) {
      dispatch({ type: 'UPDATE_CALENDAR_POST', post: { ...post, status: 'en-cours' } });
    }
    navigate('image-studio');
    showToast('Ouverture de l\'Image Studio...');
  };

  const formatDate = (date: Date) => date.getDate().toString();
  const formatMonth = (date: Date) => date.toLocaleDateString('fr-FR', { month: 'short' });

  const isThisWeek = weekOffset === 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Ramadan Banner */}
      {showRamadanBanner && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="card"
          style={{
            background: 'var(--accent-light)',
            border: '1px solid rgba(232, 130, 58, 0.2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 24px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Moon size={20} style={{ color: 'var(--accent)' }} />
            <span style={{ fontSize: 14, fontWeight: 500 }}>
              <span style={{ color: 'var(--accent)' }}>Ramadan approche</span> — activer le pack contenu Ramadan?
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-surface btn-sm" onClick={() => {
              showToast('Pack Ramadan activé! 🌙', 'success');
              setShowRamadanBanner(false);
            }}>
              Activer
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => setShowRamadanBanner(false)}>
              Plus tard
            </button>
          </div>
        </motion.div>
      )}

      {/* Week Selector */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <button className="btn btn-ghost btn-sm" onClick={() => setWeekOffset(w => w - 1)}>
            <ChevronLeft size={18} />
          </button>

          <div style={{ fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: 16 }}>
            {weekDates[0].toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}
            {' — '}
            {weekDates[6].toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
          </div>

          <button className="btn btn-ghost btn-sm" onClick={() => setWeekOffset(w => w + 1)}>
            <ChevronRight size={18} />
          </button>
        </div>

        <div className="pill-group">
          <button
            className={`pill ${isThisWeek ? 'active' : ''}`}
            onClick={() => setWeekOffset(0)}
          >
            Cette semaine
          </button>
          <button
            className={`pill ${weekOffset === 1 ? 'active' : ''}`}
            onClick={() => setWeekOffset(1)}
          >
            Semaine prochaine
          </button>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="calendar-grid">
        {weekDates.map((date, dayIndex) => {
          const post = calendarPosts.find(p => p.day === dayIndex);
          const isToday = new Date().toDateString() === date.toDateString();

          return (
            <motion.div
              key={dayIndex}
              className="calendar-day"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: dayIndex * 0.05 }}
              style={isToday ? { borderColor: 'var(--primary)' } : {}}
            >
              <div className="calendar-day-name">
                {DAY_NAMES[dayIndex]}
                {isToday && <span style={{ color: 'var(--primary)', marginLeft: 4, fontSize: 10 }}>AUJOURD'HUI</span>}
              </div>

              <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                <span className="calendar-day-date">{formatDate(date)}</span>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{formatMonth(date)}</span>
              </div>

              {post ? (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
                  <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text)' }}>{post.time}</div>

                  <span className={`badge ${contentTypeColors[post.contentType] || 'badge-muted'}`} style={{ alignSelf: 'flex-start' }}>
                    {post.contentType}
                  </span>

                  <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5, flex: 1 }}>
                    {post.brief}
                  </p>

                  <button
                    className="status-indicator"
                    onClick={() => cycleStatus(post)}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: statusConfig[post.status].color,
                      fontFamily: 'var(--font-body)',
                      padding: '4px 0',
                    }}
                  >
                    <span>{statusConfig[post.status].emoji}</span>
                    <span>{statusConfig[post.status].label}</span>
                  </button>

                  <button
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: 12, padding: '4px 8px', alignSelf: 'flex-start' }}
                    onClick={() => handleCreatePost(dayIndex)}
                  >
                    <Plus size={14} /> Créer
                  </button>
                </div>
              ) : (
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => handleCreatePost(dayIndex)}
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Plus size={16} /> Ajouter
                  </button>
                </div>
              )}
            </motion.div>
          );
        })}
      </div>

      {/* Bottom Stats Bar */}
      <motion.div
        className="card"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '14px 22px',
          background: 'var(--bg-surface)',
        }}
      >
        <div style={{ display: 'flex', gap: 20, fontSize: 13 }}>
          {[
            { value: stats.ready, label: 'prêts', color: 'var(--success)' },
            { value: stats.inProgress, label: 'en cours', color: 'var(--accent)' },
            { value: stats.toCreate, label: 'à créer', color: 'var(--text-muted)' },
            { value: stats.published, label: 'publiés', color: 'var(--info)' },
          ].map((s, i) => (
            <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{
                fontFamily: 'var(--font-body)', fontWeight: 700,
                fontSize: 18, color: s.color, letterSpacing: '-0.02em',
              }}>{s.value}</span>
              <span style={{ color: 'var(--text-muted)' }}>{s.label}</span>
            </span>
          ))}
        </div>

        <button className="btn btn-primary" onClick={handleGenerateFullPlan}>
          <CalendarDays size={16} />
          <Sparkles size={13} />
          Générer le planning
        </button>
      </motion.div>
    </div>
  );
}
