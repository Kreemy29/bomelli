import { useState } from 'react';
import { ArrowLeft, ArrowRight, Sparkles, RotateCcw, Check, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import type { LogoStyle, LogoType, LogoShape, LogoColorMode, LogoWizardAnswers, BrandDNA, Sector } from '../types';

interface Props {
  brand: BrandDNA;
  onGenerate: (answers: LogoWizardAnswers) => Promise<string | null>;
  onAccept: (logoDataUrl: string) => void;
  onClose: () => void;
}

const STYLE_OPTIONS: { value: LogoStyle; label: string; desc: string; icon: string }[] = [
  { value: 'minimal', label: 'Minimal & Clean', desc: 'Simple, modern, refined', icon: '◻' },
  { value: 'playful', label: 'Fun & Playful', desc: 'Friendly, rounded, energetic', icon: '◉' },
  { value: 'elegant', label: 'Elegant & Luxury', desc: 'Sophisticated, premium', icon: '◇' },
  { value: 'bold', label: 'Bold & Strong', desc: 'Impactful, confident', icon: '■' },
  { value: 'vintage', label: 'Vintage & Classic', desc: 'Retro, timeless, craft', icon: '❖' },
  { value: 'geometric', label: 'Geometric & Modern', desc: 'Abstract, structured', icon: '△' },
];

const TYPE_OPTIONS: { value: LogoType; label: string; desc: string; icon: string }[] = [
  { value: 'text-only', label: 'Brand Name Only', desc: 'Typography-focused logotype', icon: 'Aa' },
  { value: 'icon-text', label: 'Icon + Brand Name', desc: 'Symbol alongside the name', icon: '★T' },
  { value: 'icon-only', label: 'Icon Only', desc: 'Standalone recognizable symbol', icon: '★' },
  { value: 'monogram', label: 'Monogram', desc: 'Stylized initials/letters', icon: 'AB' },
];

const SHAPE_OPTIONS: { value: LogoShape; label: string; icon: string }[] = [
  { value: 'circle', label: 'Circular', icon: '○' },
  { value: 'square', label: 'Square', icon: '□' },
  { value: 'badge', label: 'Badge / Emblem', icon: '⬡' },
  { value: 'freeform', label: 'Freeform', icon: '~' },
  { value: 'horizontal', label: 'Horizontal', icon: '▬' },
];

const COLOR_OPTIONS: { value: LogoColorMode; label: string; desc: string }[] = [
  { value: 'brand', label: 'Use My Brand Colors', desc: 'Match your palette' },
  { value: 'monochrome-dark', label: 'Black & White', desc: 'Classic monochrome' },
  { value: 'monochrome-light', label: 'White on Dark', desc: 'Inverted monochrome' },
  { value: 'ai-decide', label: 'Let AI Decide', desc: 'Best fit for your sector' },
];

const SECTOR_SUGGESTIONS: Partial<Record<Sector, string[]>> = {
  'Café': ['coffee cup', 'coffee bean', 'leaf', 'steam', 'mug'],
  'Restaurant': ['fork & knife', 'chef hat', 'plate', 'flame', 'wheat'],
  'Boutique': ['hanger', 'diamond', 'shopping bag', 'crown', 'star'],
  'Salon': ['scissors', 'flower', 'mirror', 'brush', 'sparkle'],
  'Clinic': ['heart', 'cross', 'leaf', 'shield', 'hands'],
  'E-commerce': ['shopping cart', 'box', 'arrow', 'globe', 'tag'],
  'Other': ['star', 'lightning bolt', 'abstract wave', 'compass', 'arrow'],
};

const TOTAL_STEPS = 6;

export default function LogoWizard({ brand, onGenerate, onAccept, onClose }: Props) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<LogoWizardAnswers>({
    style: 'minimal',
    type: 'icon-text',
    symbol: '',
    shape: 'freeform',
    colorMode: 'brand',
  });
  const [generating, setGenerating] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [genError, setGenError] = useState('');

  const suggestions = SECTOR_SUGGESTIONS[brand.sector] || SECTOR_SUGGESTIONS['Other']!;
  const needsSymbol = answers.type === 'icon-text' || answers.type === 'icon-only';

  const handleGenerate = async () => {
    setGenerating(true);
    setGenError('');
    try {
      const url = await onGenerate(answers);
      setPreviewUrl(url);
    } catch (err) {
      setGenError((err as Error).message);
    } finally {
      setGenerating(false);
    }
  };

  const handleRegenerate = () => {
    setPreviewUrl(null);
    handleGenerate();
  };

  const canProceed = () => {
    switch (step) {
      case 1: return true;
      case 2: return true;
      case 3: return !needsSymbol || answers.symbol.trim().length > 0;
      case 4: return true;
      case 5: return true;
      default: return true;
    }
  };

  const nextStep = () => {
    if (step === 3 && !needsSymbol) {
      setStep(s => s + 2);
    } else if (step < TOTAL_STEPS) {
      setStep(s => s + 1);
    }
  };

  const prevStep = () => {
    if (step === 5 && !needsSymbol) {
      setStep(s => s - 2);
    } else if (step > 0) {
      setStep(s => s - 1);
    }
  };

  if (previewUrl) {
    return (
      <div className="logo-wizard">
        <div className="wizard-header">
          <Sparkles size={18} style={{ color: 'var(--primary)' }} />
          <span style={{ fontWeight: 600, fontSize: 16 }}>Your Logo is Ready</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
          <div style={{
            borderRadius: 12, overflow: 'hidden', border: '1px solid var(--border)',
            boxShadow: 'var(--shadow-lg)', maxWidth: 300, background: 'white',
          }}>
            <img src={previewUrl} alt="Generated logo" style={{ width: '100%', display: 'block' }} />
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button className="btn btn-primary" onClick={() => onAccept(previewUrl)}>
              <Check size={16} /> Use This Logo
            </button>
            <button className="btn btn-surface" onClick={handleRegenerate} disabled={generating}>
              {generating
                ? <><Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> Generating...</>
                : <><RotateCcw size={14} /> Try Again</>}
            </button>
            <button className="btn btn-ghost" onClick={() => { setPreviewUrl(null); setStep(1); }}>
              Start Over
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="logo-wizard">
      {/* Header */}
      <div className="wizard-header">
        <Sparkles size={18} style={{ color: 'var(--primary)' }} />
        <span style={{ fontWeight: 600, fontSize: 16 }}>Logo Generator</span>
        <button className="btn btn-ghost btn-sm" onClick={onClose} style={{ marginLeft: 'auto', fontSize: 12 }}>Cancel</button>
      </div>

      {/* Progress */}
      {step > 0 && (
        <div className="wizard-progress">
          {Array.from({ length: TOTAL_STEPS }, (_, i) => (
            <div key={i} className={`wizard-progress-dot ${i + 1 <= step ? 'active' : ''} ${i + 1 === step ? 'current' : ''}`} />
          ))}
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.2 }}
        >
          {/* Step 0 — Welcome */}
          {step === 0 && (
            <div className="wizard-step">
              <div style={{ textAlign: 'center', padding: '12px 0' }}>
                <div style={{ fontSize: 28, marginBottom: 12 }}>✦</div>
                <h3 style={{ fontSize: 17, fontWeight: 600, marginBottom: 6 }}>
                  Let's create the perfect logo for {brand.brand_name}
                </h3>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, maxWidth: 340, margin: '0 auto' }}>
                  Answer a few quick questions about your style preferences and I'll generate a professional logo using AI.
                </p>
              </div>
              <button className="btn btn-primary" onClick={() => setStep(1)} style={{ width: '100%', marginTop: 8 }}>
                Let's Start <ArrowRight size={16} />
              </button>
            </div>
          )}

          {/* Step 1 — Style */}
          {step === 1 && (
            <div className="wizard-step">
              <h3 className="wizard-question">What vibe should your logo give off?</h3>
              <div className="wizard-grid">
                {STYLE_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    className={`wizard-card ${answers.style === opt.value ? 'active' : ''}`}
                    onClick={() => setAnswers(a => ({ ...a, style: opt.value }))}
                  >
                    <span className="wizard-card-icon">{opt.icon}</span>
                    <span className="wizard-card-label">{opt.label}</span>
                    <span className="wizard-card-desc">{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 2 — Type */}
          {step === 2 && (
            <div className="wizard-step">
              <h3 className="wizard-question">What should the logo include?</h3>
              <div className="wizard-grid wizard-grid-2">
                {TYPE_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    className={`wizard-card ${answers.type === opt.value ? 'active' : ''}`}
                    onClick={() => setAnswers(a => ({ ...a, type: opt.value }))}
                  >
                    <span className="wizard-card-icon" style={{ fontFamily: 'var(--font-body)', fontSize: 18 }}>{opt.icon}</span>
                    <span className="wizard-card-label">{opt.label}</span>
                    <span className="wizard-card-desc">{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 3 — Symbol (conditional) */}
          {step === 3 && (
            <div className="wizard-step">
              <h3 className="wizard-question">What symbol or icon represents your brand?</h3>
              <input
                className="input input-big"
                value={answers.symbol}
                onChange={e => setAnswers(a => ({ ...a, symbol: e.target.value }))}
                placeholder="e.g. coffee cup, leaf, abstract wave..."
                autoFocus
              />
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
                  Suggestions for {brand.sector}:
                </div>
                <div className="pill-group">
                  {suggestions.map(s => (
                    <button key={s} className={`pill ${answers.symbol === s ? 'active' : ''}`}
                      onClick={() => setAnswers(a => ({ ...a, symbol: s }))}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Step 4 — Shape */}
          {step === 4 && (
            <div className="wizard-step">
              <h3 className="wizard-question">What shape works best?</h3>
              <div className="wizard-grid wizard-grid-5">
                {SHAPE_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    className={`wizard-card wizard-card-compact ${answers.shape === opt.value ? 'active' : ''}`}
                    onClick={() => setAnswers(a => ({ ...a, shape: opt.value }))}
                  >
                    <span className="wizard-card-icon">{opt.icon}</span>
                    <span className="wizard-card-label">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 5 — Colors */}
          {step === 5 && (
            <div className="wizard-step">
              <h3 className="wizard-question">What colors should the logo use?</h3>
              <div className="wizard-grid wizard-grid-2">
                {COLOR_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    className={`wizard-card ${answers.colorMode === opt.value ? 'active' : ''}`}
                    onClick={() => setAnswers(a => ({ ...a, colorMode: opt.value }))}
                  >
                    {opt.value === 'brand' && (
                      <div style={{ display: 'flex', gap: 4, marginBottom: 4 }}>
                        {brand.colors.map((c, i) => (
                          <div key={i} style={{ width: 14, height: 14, borderRadius: 4, background: c, border: '1px solid var(--border)' }} />
                        ))}
                      </div>
                    )}
                    <span className="wizard-card-label">{opt.label}</span>
                    <span className="wizard-card-desc">{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 6 — Review & Generate */}
          {step === 6 && (
            <div className="wizard-step">
              <h3 className="wizard-question">Ready to generate!</h3>
              <div className="wizard-summary">
                <div className="wizard-summary-row">
                  <span className="wizard-summary-label">Style</span>
                  <span>{STYLE_OPTIONS.find(o => o.value === answers.style)?.label}</span>
                </div>
                <div className="wizard-summary-row">
                  <span className="wizard-summary-label">Type</span>
                  <span>{TYPE_OPTIONS.find(o => o.value === answers.type)?.label}</span>
                </div>
                {needsSymbol && answers.symbol && (
                  <div className="wizard-summary-row">
                    <span className="wizard-summary-label">Symbol</span>
                    <span>{answers.symbol}</span>
                  </div>
                )}
                <div className="wizard-summary-row">
                  <span className="wizard-summary-label">Shape</span>
                  <span>{SHAPE_OPTIONS.find(o => o.value === answers.shape)?.label}</span>
                </div>
                <div className="wizard-summary-row">
                  <span className="wizard-summary-label">Colors</span>
                  <span>{COLOR_OPTIONS.find(o => o.value === answers.colorMode)?.label}</span>
                </div>
              </div>

              {genError && (
                <div style={{ fontSize: 12, color: 'var(--error)', marginTop: 8 }}>{genError}</div>
              )}

              <button
                className="btn btn-primary btn-lg"
                onClick={handleGenerate}
                disabled={generating}
                style={{ width: '100%', marginTop: 12 }}
              >
                {generating
                  ? <><Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} /> Generating logo...</>
                  : <><Sparkles size={18} /> Generate My Logo</>}
              </button>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Navigation */}
      {step > 0 && step <= TOTAL_STEPS && !generating && (
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 14 }}>
          <button className="btn btn-ghost btn-sm" onClick={prevStep}>
            <ArrowLeft size={14} /> Back
          </button>
          {step < TOTAL_STEPS && (
            <button className="btn btn-primary btn-sm" onClick={nextStep} disabled={!canProceed()}>
              Next <ArrowRight size={14} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
