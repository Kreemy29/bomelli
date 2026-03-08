import { useState } from 'react';
import { X, Key, Eye, EyeOff, ExternalLink, ShieldCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp } from '../store/AppContext';

export default function ApiKeysModal() {
  const { state, dispatch, showToast } = useApp();
  const [falai, setFalai] = useState(state.apiKeys.falai);
  const [gemini, setGemini] = useState(state.apiKeys.gemini);
  const [showFalai, setShowFalai] = useState(false);
  const [showGemini, setShowGemini] = useState(false);

  if (!state.showApiKeysModal) return null;

  const close = () => dispatch({ type: 'TOGGLE_API_KEYS_MODAL', show: false });

  const save = () => {
    dispatch({ type: 'SET_API_KEYS', keys: { falai: falai.trim(), gemini: gemini.trim() } });
    showToast('API keys saved securely (localStorage)');
    close();
  };

  return (
    <AnimatePresence>
      <motion.div
        className="modal-overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={close}
      >
        <motion.div
          className="modal"
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{
                width: 34, height: 34, borderRadius: 8,
                background: 'var(--primary-light)', display: 'flex',
                alignItems: 'center', justifyContent: 'center',
              }}>
                <Key size={16} style={{ color: 'var(--primary)' }} />
              </div>
              <div>
                <h2 style={{ fontFamily: 'var(--font-body)', fontSize: 18, fontWeight: 600 }}>API Keys</h2>
                <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>Connect your AI services</p>
              </div>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={close} style={{ padding: 6 }}>
              <X size={18} />
            </button>
          </div>

          {/* Security notice */}
          <div style={{
            background: 'var(--primary-light)',
            border: '1px solid rgba(26, 107, 74, 0.15)',
            borderRadius: 10, padding: '10px 14px', marginBottom: 24,
            display: 'flex', alignItems: 'center', gap: 8,
            fontSize: 12, color: 'var(--primary)',
          }}>
            <ShieldCheck size={16} />
            Keys are stored locally in your browser. Never sent to our servers.
          </div>

          {/* fal.ai Key */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <label className="label" style={{ margin: 0 }}>fal.ai API Key</label>
              <a
                href="https://fal.ai/dashboard/keys"
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: 11, color: 'var(--info)', display: 'flex', alignItems: 'center', gap: 4, textDecoration: 'none' }}
              >
                Get key <ExternalLink size={10} />
              </a>
            </div>
            <div style={{ position: 'relative' }}>
              <input
                className="input"
                type={showFalai ? 'text' : 'password'}
                value={falai}
                onChange={e => setFalai(e.target.value)}
                placeholder="Enter your fal.ai API key..."
                style={{ paddingRight: 44 }}
              />
              <button
                onClick={() => setShowFalai(p => !p)}
                style={{
                  position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: 'var(--text-muted)', padding: 4,
                }}
              >
                {showFalai ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
              Used for image generation (Nano Banana Pro) and video generation (Kling 2.6)
            </p>
          </div>

          {/* Gemini Key */}
          <div style={{ marginBottom: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <label className="label" style={{ margin: 0 }}>Google Gemini API Key</label>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: 11, color: 'var(--info)', display: 'flex', alignItems: 'center', gap: 4, textDecoration: 'none' }}
              >
                Get key <ExternalLink size={10} />
              </a>
            </div>
            <div style={{ position: 'relative' }}>
              <input
                className="input"
                type={showGemini ? 'text' : 'password'}
                value={gemini}
                onChange={e => setGemini(e.target.value)}
                placeholder="Enter your Gemini API key..."
                style={{ paddingRight: 44 }}
              />
              <button
                onClick={() => setShowGemini(p => !p)}
                style={{
                  position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: 'var(--text-muted)', padding: 4,
                }}
              >
                {showGemini ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
              Used for Darija translation, image analysis, and AI-powered captions
            </p>
          </div>

          {/* Status indicators */}
          <div style={{ display: 'flex', gap: 12, marginBottom: 24 }}>
            <div style={{
              flex: 1, padding: '10px 14px', borderRadius: 10,
              background: falai.trim() ? 'var(--primary-light)' : 'var(--bg-subtle)',
              border: `1px solid ${falai.trim() ? 'rgba(26, 107, 74, 0.2)' : 'var(--border)'}`,
              fontSize: 12,
            }}>
              <span style={{ color: falai.trim() ? 'var(--primary)' : 'var(--text-muted)' }}>
                {falai.trim() ? '● Connected' : '○ Not set'} — fal.ai
              </span>
            </div>
            <div style={{
              flex: 1, padding: '10px 14px', borderRadius: 10,
              background: gemini.trim() ? 'var(--primary-light)' : 'var(--bg-subtle)',
              border: `1px solid ${gemini.trim() ? 'rgba(26, 107, 74, 0.2)' : 'var(--border)'}`,
              fontSize: 12,
            }}>
              <span style={{ color: gemini.trim() ? 'var(--primary)' : 'var(--text-muted)' }}>
                {gemini.trim() ? '● Connected' : '○ Not set'} — Gemini
              </span>
            </div>
          </div>

          {/* Actions */}
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button className="btn btn-ghost btn-sm" onClick={close}>Cancel</button>
            <button className="btn btn-primary" onClick={save}>Save Keys</button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
