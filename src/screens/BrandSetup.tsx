import { useState, useRef, useEffect } from 'react';
import { Upload, Palette, Check, Fingerprint, Wand2, X, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import { useApp } from '../store/AppContext';
import { describeLogoForPrompt, buildLogoGenerationPrompt } from '../services/gemini';
import { configureFal, generateImage as falGenerate } from '../services/falai';
import LogoWizard from '../components/LogoWizard';
import type { Sector, Tone, Language, Audience, BrandDNA, LogoWizardAnswers } from '../types';

const sectors: Sector[] = ['Restaurant', 'Café', 'Boutique', 'E-commerce', 'Salon', 'Clinic', 'Other'];
const tones: Tone[] = ['Fun & Energique', 'Chic & Premium', 'Warm & Familial', 'Moderne & Minimal', 'Authentique & Local'];
const languages: Language[] = ['Français', 'Darija', 'Mélange (Francarabe)'];
const audiences: Audience[] = ['Jeunes 18-25', 'Adultes 25-40', 'Familles', 'Professionnels', 'Touristes'];

const toneVisualMap: Record<Tone, string> = {
  'Fun & Energique': 'Bright, vibrant, energetic, bold colors, dynamic compositions',
  'Chic & Premium': 'Elegant, moody, luxury feel, dark and refined aesthetics',
  'Warm & Familial': 'Warm & cozy, earth tones, natural materials, soft lighting',
  'Moderne & Minimal': 'Clean lines, minimal palette, modern and sleek, whitespace',
  'Authentique & Local': 'Mediterranean warmth, traditional touches, artisanal feel',
};

export default function BrandSetup() {
  const { state, dispatch, showToast, hasApiKey } = useApp();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState({
    brand_name: state.brandDNA.brand_name,
    sector: state.brandDNA.sector,
    description: state.brandDNA.description,
    tone: state.brandDNA.tone,
    audience: [...state.brandDNA.audience],
    language_style: state.brandDNA.language_style,
    colors: [...state.brandDNA.colors] as [string, string, string],
    logo: state.brandDNA.logo,
    logo_description: state.brandDNA.logo_description,
  });

  const [saved, setSaved] = useState(true);
  const [describingLogo, setDescribingLogo] = useState(false);
  const [showWizard, setShowWizard] = useState(false);

  const buildBrandDNA = (overrides?: Partial<BrandDNA>): BrandDNA => ({
    ...form,
    visual_style: toneVisualMap[form.tone],
    avoid: 'corporate language, stock photo feel, aggressive promos',
    tunisian_context: 'Mediterranean culture, Arabic-French mix, Ramadan awareness',
    ...overrides,
  });

  const update = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm(prev => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const toggleAudience = (a: Audience) => {
    const current = form.audience;
    const next = current.includes(a) ? current.filter(x => x !== a) : [...current, a];
    update('audience', next);
  };

  const isPngDataUrl = (value: string | null | undefined) => !!value && value.startsWith('data:image/png');

  const toPngDataUrl = async (source: string): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0);

        // Remove edge-connected flat background using corner color sampling.
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;
        const w = canvas.width;
        const h = canvas.height;
        const visited = new Uint8Array(w * h);
        const queue: number[] = [];

        const cornerColors = [
          [0, 0],
          [w - 1, 0],
          [0, h - 1],
          [w - 1, h - 1],
        ].map(([x, y]) => {
          const idx = (y * w + x) * 4;
          return [data[idx], data[idx + 1], data[idx + 2]] as const;
        });

        const bg = cornerColors.reduce(
          (acc, c) => [acc[0] + c[0], acc[1] + c[1], acc[2] + c[2]] as [number, number, number],
          [0, 0, 0] as [number, number, number],
        ).map(v => Math.round(v / cornerColors.length)) as [number, number, number];

        const isBackgroundLike = (idx: number) => {
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const a = data[idx + 3];
          if (a < 16) return true;
          const dist = Math.abs(r - bg[0]) + Math.abs(g - bg[1]) + Math.abs(b - bg[2]);
          return dist < 72;
        };

        const pushIfCandidate = (x: number, y: number) => {
          const p = y * w + x;
          if (visited[p]) return;
          const idx = p * 4;
          if (isBackgroundLike(idx)) {
            visited[p] = 1;
            queue.push(p);
          }
        };

        for (let x = 0; x < w; x++) {
          pushIfCandidate(x, 0);
          pushIfCandidate(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          pushIfCandidate(0, y);
          pushIfCandidate(w - 1, y);
        }

        while (queue.length) {
          const p = queue.shift() as number;
          const x = p % w;
          const y = Math.floor(p / w);
          const idx = p * 4;
          data[idx + 3] = 0;

          if (x > 0) pushIfCandidate(x - 1, y);
          if (x < w - 1) pushIfCandidate(x + 1, y);
          if (y > 0) pushIfCandidate(x, y - 1);
          if (y < h - 1) pushIfCandidate(x, y + 1);
        }

        ctx.putImageData(imageData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Failed to process logo image'));
      img.src = source;
    });
  };

  useEffect(() => {
    if (!form.logo || isPngDataUrl(form.logo)) return;
    let cancelled = false;

    const migrateLegacyLogoToPng = async () => {
      try {
        const pngDataUrl = await toPngDataUrl(form.logo as string);
        if (cancelled) return;

        setForm(prev => ({ ...prev, logo: pngDataUrl }));
        dispatch({ type: 'SET_BRAND_DNA', brandDNA: buildBrandDNA({ logo: pngDataUrl }) });
        setSaved(true);
        showToast('Legacy logo migrated to PNG');
      } catch {
        if (!cancelled) showToast('Could not auto-convert existing logo to PNG', 'warning');
      }
    };

    migrateLegacyLogoToPng();
    return () => { cancelled = true; };
  }, [form.logo]);

  const handleLogoUpload = async (file: File) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const dataUrl = e.target?.result as string;
        const pngDataUrl = await toPngDataUrl(dataUrl);
        update('logo', pngDataUrl);
        showToast('Logo converted to PNG');
      } catch {
        showToast('Could not convert this file to PNG. Please try another image.', 'warning');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) handleLogoUpload(file);
  };

  const handleDescribeLogo = async () => {
    if (!form.logo || !hasApiKey('gemini')) return;
    setDescribingLogo(true);
    try {
      const [header, base64] = form.logo.split(',');
      const mime = header.match(/:(.*?);/)?.[1] || 'image/png';
      const desc = await describeLogoForPrompt(state.apiKeys.gemini, base64, mime, form.brand_name);
      update('logo_description', desc.trim());
      showToast('Logo analyzed!');
    } catch (err) {
      showToast(`Logo analysis failed: ${(err as Error).message}`, 'warning');
    } finally {
      setDescribingLogo(false);
    }
  };

  const handleWizardGenerate = async (answers: LogoWizardAnswers): Promise<string | null> => {
    if (!hasApiKey('falai') || !hasApiKey('gemini')) {
      throw new Error('Both fal.ai and Gemini API keys are required');
    }

    configureFal(state.apiKeys.falai);

    const prompt = await buildLogoGenerationPrompt(state.apiKeys.gemini, answers, {
      ...form,
      visual_style: toneVisualMap[form.tone],
      avoid: 'corporate language, stock photo feel, aggressive promos',
      tunisian_context: 'Mediterranean culture, Arabic-French mix, Ramadan awareness',
    } as BrandDNA);

    const result = await falGenerate(prompt, '1:1');
    const logoUrl = result.images[0]?.url;
    if (!logoUrl) throw new Error('No image returned');

    const resp = await fetch(logoUrl);
    const blob = await resp.blob();
    const sourceDataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target?.result as string);
      reader.readAsDataURL(blob);
    });
    return toPngDataUrl(sourceDataUrl);
  };

  const handleWizardAccept = (logoDataUrl: string) => {
    update('logo', logoDataUrl);
    update('logo_description', '');
    dispatch({ type: 'SET_BRAND_DNA', brandDNA: buildBrandDNA({ logo: logoDataUrl, logo_description: '' }) });
    setSaved(true);
    setShowWizard(false);
    showToast('Logo saved locally! Click "Analyze with Gemini" to describe it for prompts.');
  };

  const handleSave = () => {
    const brandDNA = buildBrandDNA();
    dispatch({ type: 'SET_BRAND_DNA', brandDNA });
    setSaved(true);
    showToast('Brand DNA sauvegardé avec succès!');
  };

  const hasBothKeys = hasApiKey('falai') && hasApiKey('gemini');

  return (
    <div style={{ maxWidth: 860, margin: '0 auto' }}>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        style={{ marginBottom: 36 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
          <div style={{
            width: 38, height: 38, borderRadius: 10,
            background: 'var(--primary)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Fingerprint size={20} color="white" />
          </div>
          <div>
            <h2 style={{ fontFamily: 'var(--font-body)', fontSize: 22, fontWeight: 600, letterSpacing: '-0.025em' }}>
              Brand DNA
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
              Racontez-nous tout — plus on en sait, plus vos contenus seront authentiques.
            </p>
          </div>
        </div>
      </motion.div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
        {/* Business Name */}
        <div>
          <label className="label">Nom du business</label>
          <input
            className="input input-big"
            value={form.brand_name}
            onChange={e => update('brand_name', e.target.value)}
            placeholder="Ex: Selma Coffee"
          />
        </div>

        {/* Sector */}
        <div>
          <label className="label">Secteur d'activité</label>
          <div className="pill-group">
            {sectors.map(s => (
              <button key={s} className={`pill ${form.sector === s ? 'active' : ''}`}
                onClick={() => update('sector', s)}>{s}</button>
            ))}
          </div>
        </div>

        {/* Description */}
        <div>
          <label className="label">Décris ton business en Darija ou français — qui tu es, ton ambiance, tes clients</label>
          <textarea
            className="textarea"
            value={form.description}
            onChange={e => update('description', e.target.value)}
            placeholder="Ex: 3andi coffee shop fi lac 2, specialty coffee, clientèle jeunes branchés, ambiance bois w plantes..."
            style={{ minHeight: 140 }}
          />
        </div>

        {/* Tone */}
        <div>
          <label className="label">Ton & personnalité</label>
          <div className="pill-group">
            {tones.map(t => (
              <button key={t} className={`pill ${form.tone === t ? 'active' : ''}`}
                onClick={() => update('tone', t)}>{t}</button>
            ))}
          </div>
        </div>

        {/* Colors */}
        <div>
          <label className="label" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Palette size={16} /> Palette de couleurs
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            {form.colors.map((color, i) => (
              <div key={i} className="color-swatch" style={{ background: color }}>
                <input type="color" value={color} onChange={e => {
                  const next = [...form.colors] as [string, string, string];
                  next[i] = e.target.value;
                  update('colors', next);
                }} />
              </div>
            ))}
            <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              {form.colors.map(c => c.toUpperCase()).join(' / ')}
            </span>
          </div>
        </div>

        {/* Logo Section */}
        <div>
          <label className="label">Logo</label>

          {/* Wizard */}
          {showWizard && (
            <div style={{ marginBottom: 16 }}>
              <LogoWizard
                brand={{
                  ...form,
                  visual_style: toneVisualMap[form.tone],
                  avoid: '', tunisian_context: '',
                } as BrandDNA}
                onGenerate={handleWizardGenerate}
                onAccept={handleWizardAccept}
                onClose={() => setShowWizard(false)}
              />
            </div>
          )}

          {/* Existing logo */}
          {!showWizard && form.logo && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ position: 'relative', display: 'inline-block', alignSelf: 'flex-start' }}>
                <div className="drop-zone" style={{ padding: 16, cursor: 'default' }}>
                  <img src={form.logo} alt="Logo"
                    style={{ maxHeight: 80, maxWidth: 200, objectFit: 'contain' }} />
                </div>
                <button
                  style={{
                    position: 'absolute', top: -8, right: -8,
                    width: 24, height: 24, borderRadius: '50%',
                    background: 'var(--bg-surface)', border: '1px solid var(--border)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    cursor: 'pointer', color: 'var(--text-muted)',
                  }}
                  onClick={() => { update('logo', null); update('logo_description', ''); }}
                >
                  <X size={12} />
                </button>
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <button className="btn btn-surface btn-sm" onClick={() => fileInputRef.current?.click()}>
                  <Upload size={14} /> Replace
                </button>
                {hasApiKey('gemini') && (
                  <button className="btn btn-surface btn-sm" onClick={handleDescribeLogo} disabled={describingLogo}>
                    {describingLogo
                      ? <><div className="spinner" /> Analyzing...</>
                      : <><Wand2 size={14} /> {form.logo_description ? 'Re-analyze' : 'Analyze logo with Gemini'}</>}
                  </button>
                )}
                {hasBothKeys && (
                  <button className="btn btn-surface btn-sm" onClick={() => setShowWizard(true)}>
                    <Sparkles size={14} /> Generate a new one
                  </button>
                )}
              </div>

              {form.logo_description && (
                <div style={{
                  background: 'var(--bg-subtle)', borderRadius: 10,
                  padding: '12px 14px', border: '1px solid var(--border)',
                }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--primary)', marginBottom: 6 }}>
                    Logo Description (used in prompts)
                  </div>
                  <textarea
                    className="textarea"
                    value={form.logo_description}
                    onChange={e => update('logo_description', e.target.value)}
                    style={{ minHeight: 60, fontSize: 12.5 }}
                  />
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 4 }}>
                    Toggle "Include Logo" in Image/Video Studio to inject this into prompts
                  </div>
                </div>
              )}

              {!form.logo_description && !hasApiKey('gemini') && (
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Add a Gemini API key to auto-describe your logo, or type a description manually below.
                  <textarea
                    className="textarea"
                    value={form.logo_description}
                    onChange={e => update('logo_description', e.target.value)}
                    placeholder="Describe your logo: shape, colors, typography, icons..."
                    style={{ minHeight: 50, fontSize: 12, marginTop: 6 }}
                  />
                </div>
              )}
            </div>
          )}

          {/* No logo yet — show upload + wizard entry */}
          {!showWizard && !form.logo && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div
                className="drop-zone"
                onDragOver={e => e.preventDefault()}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={28} />
                <span style={{ fontSize: 14 }}>Glissez votre logo ici ou cliquez pour uploader</span>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>PNG, JPG, SVG — max 2MB</span>
              </div>

              {hasBothKeys && (
                <button
                  className="btn btn-primary"
                  onClick={() => setShowWizard(true)}
                  style={{ width: '100%' }}
                >
                  <Sparkles size={16} /> Generate logo with AI
                </button>
              )}
              {!hasBothKeys && (
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center' }}>
                  Add both fal.ai and Gemini API keys to enable AI logo generation
                </div>
              )}
            </div>
          )}

          <input
            ref={fileInputRef} type="file" accept="image/*"
            style={{ display: 'none' }}
            onChange={e => { const file = e.target.files?.[0]; if (file) handleLogoUpload(file); }}
          />
        </div>

        {/* Language */}
        <div>
          <label className="label">Langue des captions</label>
          <div className="pill-group">
            {languages.map(l => (
              <button key={l} className={`pill ${form.language_style === l ? 'active' : ''}`}
                onClick={() => update('language_style', l)}>{l}</button>
            ))}
          </div>
        </div>

        {/* Target Audience */}
        <div>
          <label className="label">Public cible (plusieurs choix possibles)</label>
          <div className="pill-group">
            {audiences.map(a => (
              <button key={a} className={`pill pill-gold ${form.audience.includes(a) ? 'active' : ''}`}
                onClick={() => toggleAudience(a)}>{a}</button>
            ))}
          </div>
        </div>

        {/* Save */}
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <button className="btn btn-primary btn-lg" onClick={handleSave}>
            {saved ? <Check size={20} /> : null}
            {saved ? 'Brand DNA sauvegardé' : 'Sauvegarder le Brand DNA'}
          </button>
          {!saved && (
            <span style={{ color: 'var(--accent)', fontSize: 13 }}>
              Modifications non sauvegardées
            </span>
          )}
        </div>

        {/* Brand DNA Preview */}
        <div className="brand-preview fade-in" style={{ marginTop: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <span style={{ fontSize: 20 }}>✨</span>
            <span style={{ fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: 18 }}>
              Votre Brand DNA est prêt
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px 32px', fontSize: 14 }}>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: 12, display: 'block', marginBottom: 4 }}>BRAND</span>
              <strong>{form.brand_name}</strong> — {form.sector}
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: 12, display: 'block', marginBottom: 4 }}>TONE</span>
              {form.tone}
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: 12, display: 'block', marginBottom: 4 }}>AUDIENCE</span>
              {form.audience.join(', ') || 'Non défini'}
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: 12, display: 'block', marginBottom: 4 }}>LANGUE</span>
              {form.language_style}
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <span style={{ color: 'var(--text-muted)', fontSize: 12, display: 'block', marginBottom: 4 }}>STYLE VISUEL</span>
              {toneVisualMap[form.tone]}
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: 12, display: 'block', marginBottom: 4 }}>PALETTE</span>
              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                {form.colors.map((c, i) => (
                  <div key={i} style={{ width: 24, height: 24, borderRadius: 6, background: c, border: '1px solid var(--border)' }} />
                ))}
              </div>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)', fontSize: 12, display: 'block', marginBottom: 4 }}>CONTEXTE</span>
              Tunisie 🇹🇳 Mediterranean culture
            </div>
            {form.logo_description && (
              <div style={{ gridColumn: '1 / -1' }}>
                <span style={{ color: 'var(--text-muted)', fontSize: 12, display: 'block', marginBottom: 4 }}>LOGO</span>
                {form.logo_description}
              </div>
            )}
          </div>

          <details style={{ marginTop: 20 }}>
            <summary style={{ color: 'var(--text-muted)', fontSize: 12, cursor: 'pointer', userSelect: 'none' }}>
              Voir le Brand System Prompt (JSON)
            </summary>
            <pre className="prompt-block" style={{ marginTop: 8 }}>
{JSON.stringify({
  brand_name: form.brand_name, sector: form.sector, tone: form.tone,
  audience: form.audience, language_style: form.language_style,
  visual_style: toneVisualMap[form.tone], colors: form.colors,
  avoid: 'corporate language, stock photo feel, aggressive promos',
  tunisian_context: 'Mediterranean culture, Arabic-French mix, Ramadan awareness',
}, null, 2)}
            </pre>
          </details>
        </div>
      </div>
    </div>
  );
}
