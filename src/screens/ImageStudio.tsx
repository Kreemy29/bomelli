import { useState, useCallback, useRef, useEffect } from 'react';
import {
  Sparkles, Save, Copy, RefreshCw, Download, Square, Smartphone,
  Monitor, Image as ImageIcon, Upload, X, Wand2, ArrowRight, Loader2, Pencil,
  MessageSquare, Stamp, TypeIcon, Clapperboard,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp } from '../store/AppContext';
import { generateCaptions } from '../utils/promptBuilder';
import { configureFal, generateImage as falGenerate } from '../services/falai';
import { buildFalPrompt, analyzeImage, generateAICaptions, type ImageAnalysis, type PromptTransformOptions } from '../services/gemini';
import type { ImageFormat, ContentType, ImageStyle, Season, SavedPost, LogoPosition, LogoSize } from '../types';

const formats: { value: ImageFormat; label: string; icon: React.ReactNode }[] = [
  { value: '1:1', label: 'Post 1:1', icon: <Square size={16} /> },
  { value: '9:16', label: 'Story 9:16', icon: <Smartphone size={16} /> },
  { value: '16:9', label: 'Cover 16:9', icon: <Monitor size={16} /> },
  { value: '4:3', label: 'Thumb 4:3', icon: <ImageIcon size={16} /> },
];

const contentTypes: ContentType[] = ['Produit', 'Ambiance', 'Promotion', 'Behind-the-scenes', 'Saisonnier'];
const seasons: Season[] = ['Normal', 'Ramadan', 'Été', 'Aïd', 'Rentrée'];
const styles: ImageStyle[] = ['Lifestyle Photo', 'Flat Lay', 'Close-up', 'Overhead Shot', 'Editorial'];

const placeholderSizes: Record<ImageFormat, { w: number; h: number }> = {
  '1:1': { w: 800, h: 800 }, '9:16': { w: 450, h: 800 },
  '16:9': { w: 800, h: 450 }, '4:3': { w: 800, h: 600 },
};

const LOGO_POSITIONS: { value: LogoPosition; label: string }[] = [
  { value: 'top-left', label: '↖ Top Left' },
  { value: 'top-right', label: '↗ Top Right' },
  { value: 'bottom-left', label: '↙ Bottom Left' },
  { value: 'bottom-right', label: '↘ Bottom Right' },
  { value: 'center', label: '⊙ Center' },
];

const LOGO_SIZES: { value: LogoSize; label: string }[] = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
];

async function overlayLogo(
  imageUrl: string,
  logoDataUrl: string,
  position: LogoPosition,
  size: LogoSize,
  opacity: number,
): Promise<string> {
  const imgBlob = await fetch(imageUrl).then(r => r.blob());
  const imgObjUrl = URL.createObjectURL(imgBlob);

  return new Promise((resolve, reject) => {
    const img = new window.Image();
    const logo = new window.Image();

    img.onload = () => {
      logo.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d')!;

        ctx.drawImage(img, 0, 0);

        // Remove edge-connected flat background using corner color sampling.
        const logoCanvas = document.createElement('canvas');
        logoCanvas.width = logo.width;
        logoCanvas.height = logo.height;
        const logoCtx = logoCanvas.getContext('2d')!;
        logoCtx.drawImage(logo, 0, 0);
        const imageData = logoCtx.getImageData(0, 0, logoCanvas.width, logoCanvas.height);
        const data = imageData.data;
        const w = logoCanvas.width;
        const h = logoCanvas.height;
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

        logoCtx.putImageData(imageData, 0, 0);

        const sizeMultiplier = size === 'small' ? 0.10 : size === 'medium' ? 0.16 : 0.22;
        const logoWidth = img.width * sizeMultiplier;
        const logoHeight = (logoCanvas.height / logoCanvas.width) * logoWidth;
        const padding = img.width * 0.03;

        let x: number, y: number;
        switch (position) {
          case 'top-left': x = padding; y = padding; break;
          case 'top-right': x = img.width - logoWidth - padding; y = padding; break;
          case 'bottom-left': x = padding; y = img.height - logoHeight - padding; break;
          case 'bottom-right': x = img.width - logoWidth - padding; y = img.height - logoHeight - padding; break;
          case 'center': x = (img.width - logoWidth) / 2; y = (img.height - logoHeight) / 2; break;
        }

        ctx.globalAlpha = opacity;
        ctx.drawImage(logoCanvas, x, y, logoWidth, logoHeight);
        ctx.globalAlpha = 1;

        resolve(canvas.toDataURL('image/png'));
        URL.revokeObjectURL(imgObjUrl);
      };
      logo.onerror = () => reject(new Error('Failed to load logo'));
      logo.src = logoDataUrl;
    };
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = imgObjUrl;
  });
}

export default function ImageStudio() {
  const { state, dispatch, showToast, hasApiKey, navigate } = useApp();
  const brand = state.brandDNA;
  const fileRef = useRef<HTMLInputElement>(null);

  const [userInput, setUserInput] = useState('');
  const [format, setFormat] = useState<ImageFormat>('1:1');
  const [contentType, setContentType] = useState<ContentType>('Produit');
  const [season, setSeason] = useState<Season>('Normal');
  const [style, setStyle] = useState<ImageStyle | ''>('');
  const [imageText, setImageText] = useState('');

  const [includeLogo, setIncludeLogo] = useState(false);
  const [logoPosition, setLogoPosition] = useState<LogoPosition>('bottom-right');
  const [logoSize, setLogoSize] = useState<LogoSize>('medium');
  const [logoOpacity, setLogoOpacity] = useState(0.9);
  const hasLogo = !!brand.logo;

  const [falPrompt, setFalPrompt] = useState('');
  const [buildingPrompt, setBuildingPrompt] = useState(false);
  const [promptReady, setPromptReady] = useState(false);
  const [editingPrompt, setEditingPrompt] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [genStatus, setGenStatus] = useState('');
  const [generated, setGenerated] = useState(false);
  const [rawImageUrl, setRawImageUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');

  const [captionInput, setCaptionInput] = useState('');
  const [captions, setCaptions] = useState<string[]>([]);
  const [selectedCaption, setSelectedCaption] = useState(0);
  const [generatingCaption, setGeneratingCaption] = useState(false);

  const [refImage, setRefImage] = useState<{ base64: string; mime: string; preview: string } | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<ImageAnalysis | null>(null);

  const hasFal = hasApiKey('falai');
  const hasGem = hasApiKey('gemini');

  useEffect(() => {
    if (hasFal) configureFal(state.apiKeys.falai);
  }, [state.apiKeys.falai, hasFal]);

  const applyLogoOverlay = useCallback(async (srcUrl: string) => {
    if (includeLogo && brand.logo) {
      try {
        const composited = await overlayLogo(srcUrl, brand.logo, logoPosition, logoSize, logoOpacity);
        setImageUrl(composited);
      } catch {
        setImageUrl(srcUrl);
      }
    } else {
      setImageUrl(srcUrl);
    }
  }, [includeLogo, brand.logo, logoPosition, logoSize, logoOpacity]);

  useEffect(() => {
    if (rawImageUrl && generated) applyLogoOverlay(rawImageUrl);
  }, [logoPosition, logoSize, logoOpacity, includeLogo, rawImageUrl, generated, applyLogoOverlay]);

  const handleImageUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      const [header, base64] = dataUrl.split(',');
      const mime = header.match(/:(.*?);/)?.[1] || 'image/jpeg';
      setRefImage({ base64, mime, preview: dataUrl });
      setAnalysis(null);
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async () => {
    if (!refImage || !hasGem) return;
    setAnalyzing(true);
    try {
      const result = await analyzeImage(state.apiKeys.gemini, refImage.base64, refImage.mime, brand);
      setAnalysis(result);
      if (result.suggestedPromptEnhancement && !userInput) setUserInput(result.suggestedPromptEnhancement);
      showToast('Image analyzed!');
    } catch (err) {
      showToast(`Analysis failed: ${(err as Error).message}`, 'warning');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleBuildPrompt = useCallback(async () => {
    if (!userInput.trim() || !hasGem) return;
    setBuildingPrompt(true);
    setPromptReady(false);
    setGenerated(false);
    setCaptions([]);

    try {
      const hasLogoDesc = !!(brand.logo && brand.logo_description);
      const opts: PromptTransformOptions = {
        userInput, brand, format, contentType,
        style: style || undefined,
        season: season !== 'Normal' ? season : undefined,
        includeLogo: includeLogo && hasLogoDesc,
        imageText: imageText.trim() || undefined,
      };
      const prompt = await buildFalPrompt(state.apiKeys.gemini, opts);
      setFalPrompt(prompt);
      setPromptReady(true);
      showToast('Prompt ready!');
    } catch (err) {
      showToast(`Prompt build failed: ${(err as Error).message}`, 'warning');
    } finally {
      setBuildingPrompt(false);
    }
  }, [userInput, brand, format, contentType, style, season, includeLogo, imageText, state.apiKeys.gemini, hasGem, showToast]);

  const handleGenerate = useCallback(async () => {
    if (!falPrompt.trim()) return;
    setGenerating(true);
    setGenerated(false);
    setGenStatus('Submitting to fal.ai...');

    try {
      let resultUrl: string;
      if (hasFal) {
        const result = await falGenerate(falPrompt, format, setGenStatus);
        resultUrl = result.images[0]?.url || '';
      } else {
        setGenStatus('Simulating...');
        await new Promise(r => setTimeout(r, 1500));
        const { w, h } = placeholderSizes[format];
        resultUrl = `https://picsum.photos/seed/${Date.now()}/${w}/${h}`;
      }
      setRawImageUrl(resultUrl);

      if (includeLogo && brand.logo) {
        setGenStatus('Applying logo overlay...');
        try {
          const composited = await overlayLogo(resultUrl, brand.logo, logoPosition, logoSize, logoOpacity);
          setImageUrl(composited);
        } catch {
          setImageUrl(resultUrl);
        }
      } else {
        setImageUrl(resultUrl);
      }

      setGenerated(true);
      showToast(hasFal ? 'Generated with Nano Banana Pro!' : 'Generated (simulated)');
    } catch (err) {
      showToast(`Generation failed: ${(err as Error).message}`, 'warning');
    } finally {
      setGenerating(false);
      setGenStatus('');
    }
  }, [falPrompt, format, hasFal, includeLogo, brand.logo, logoPosition, logoSize, logoOpacity, showToast]);

  const handleGenerateCaption = useCallback(async () => {
    if (!captionInput.trim()) return;
    setGeneratingCaption(true);
    try {
      let caps: string[];
      if (hasGem) {
        caps = await generateAICaptions(state.apiKeys.gemini, captionInput, brand);
      } else {
        caps = generateCaptions(captionInput, brand);
      }
      setCaptions(caps);
      setSelectedCaption(0);
      showToast('Captions generated!');
    } catch (err) {
      showToast(`Caption generation failed: ${(err as Error).message}`, 'warning');
    } finally {
      setGeneratingCaption(false);
    }
  }, [captionInput, brand, state.apiKeys.gemini, hasGem, showToast]);

  const handleSave = () => {
    const post: SavedPost = {
      id: `post-${Date.now()}`, type: 'image', imageUrl,
      caption: captions[selectedCaption] || '', format, contentType,
      date: new Date().toISOString().split('T')[0],
      platform: ['instagram'], isDraft: false,
    };
    dispatch({ type: 'ADD_SAVED_POST', post });
    showToast('Saved to library!');
  };

  const handleCopy = () => {
    if (!captions[selectedCaption]) return;
    navigator.clipboard.writeText(captions[selectedCaption]);
    showToast('Caption copied!');
  };

  const handleGenerateVideoFromImage = () => {
    if (!imageUrl) return;
    dispatch({ type: 'SET_VIDEO_SOURCE_IMAGE', imageUrl });
    navigate('video-studio');
    showToast('Image sent to Video Studio');
  };

  const captionLabels = ['Court', 'Moyen', 'Long'];

  return (
    <div className="two-panel">
      {/* ═══ LEFT PANEL ═══ */}
      <div className="panel scroll-panel">
        <div style={{ display: 'flex', gap: 8 }}>
          <div className={`ai-strip ${hasFal ? 'ai-strip-live' : 'ai-strip-offline'}`} style={{ flex: 1 }}>
            <span>{hasFal ? '●' : '○'}</span> fal.ai
          </div>
          <div className={`ai-strip ${hasGem ? 'ai-strip-live' : 'ai-strip-offline'}`} style={{ flex: 1 }}>
            <span>{hasGem ? '●' : '○'}</span> Gemini
          </div>
          {(!hasFal || !hasGem) && (
            <button className="btn btn-ghost btn-sm" style={{ fontSize: 11 }}
              onClick={() => dispatch({ type: 'TOGGLE_API_KEYS_MODAL', show: true })}>Setup</button>
          )}
        </div>

        {/* Reference image */}
        <div>
          <label className="label">Reference image (optional)</label>
          {refImage ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="upload-preview">
                <img src={refImage.preview} alt="Ref" />
                <button className="upload-preview-remove" onClick={() => { setRefImage(null); setAnalysis(null); }}><X size={14} /></button>
              </div>
              {hasGem && !analysis && (
                <button className="btn btn-surface btn-sm" onClick={handleAnalyze} disabled={analyzing}>
                  {analyzing ? <><div className="spinner" /> Analyzing...</> : <><Wand2 size={14} /> Analyze with Gemini</>}
                </button>
              )}
              {analysis && (
                <div className="analysis-card fade-in">
                  <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--primary)', marginBottom: 8 }}>Gemini Analysis</div>
                  <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 6 }}>{analysis.description}</p>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>Mood: {analysis.mood}</div>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent)', marginBottom: 4 }}>Ideas:</div>
                  <ul style={{ fontSize: 11.5, color: 'var(--text-secondary)', paddingLeft: 14, marginBottom: 8 }}>
                    {analysis.contentIdeas.map((idea, i) => <li key={i} style={{ marginBottom: 2 }}>{idea}</li>)}
                  </ul>
                  <button className="btn btn-ghost btn-sm" style={{ fontSize: 11 }}
                    onClick={() => { setUserInput(analysis.suggestedPromptEnhancement); showToast('Prompt filled'); }}>
                    Use as prompt
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="drop-zone" style={{ minHeight: 70, padding: 14, fontSize: 12 }}
              onDragOver={e => e.preventDefault()}
              onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f?.type.startsWith('image/')) handleImageUpload(f); }}
              onClick={() => fileRef.current?.click()}>
              <Upload size={18} />
              <span>Drop image or click to upload</span>
            </div>
          )}
          <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }}
            onChange={e => { const f = e.target.files?.[0]; if (f) handleImageUpload(f); }} />
        </div>

        {/* Image description */}
        <div>
          <label className="label">Describe the IMAGE you want to create</label>
          <textarea
            className="textarea input-big"
            value={userInput}
            onChange={e => { setUserInput(e.target.value); setPromptReady(false); }}
            placeholder="Ex: pizza 3al table, warm lighting, ambiance cozy, bois w plantes, vue du dessus..."
            style={{ minHeight: 100 }}
          />
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
            Darija, French, or English — Gemini translates everything into a visual prompt
          </div>
        </div>

        {/* Text on image */}
        <div>
          <label className="label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <TypeIcon size={13} /> Text to display on the image (optional)
          </label>
          <input className="input" value={imageText}
            onChange={e => { setImageText(e.target.value); setPromptReady(false); }}
            placeholder="Ex: مرحبا بكم ، Ramadan Kareem, -20% ce weekend..."
          />
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
            This text will be rendered directly on the image
          </div>
        </div>

        <div>
          <label className="label">Format</label>
          <div className="pill-group">
            {formats.map(f => (
              <button key={f.value} className={`pill ${format === f.value ? 'active' : ''}`}
                onClick={() => { setFormat(f.value); setPromptReady(false); }}
                style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                {f.icon} {f.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="label">Content type</label>
          <div className="pill-group">
            {contentTypes.map(ct => (
              <button key={ct} className={`pill pill-gold ${contentType === ct ? 'active' : ''}`}
                onClick={() => { setContentType(ct); setPromptReady(false); }}>{ct}</button>
            ))}
          </div>
        </div>

        <div>
          <label className="label">Season</label>
          <div className="pill-group">
            {seasons.map(s => (
              <button key={s} className={`pill ${season === s ? 'active' : ''}`}
                onClick={() => { setSeason(s); setPromptReady(false); }}>{s === 'Ramadan' ? '🌙 ' : ''}{s}</button>
            ))}
          </div>
        </div>

        <div>
          <label className="label">Style (optional)</label>
          <div className="pill-group">
            {styles.map(s => (
              <button key={s} className={`pill ${style === s ? 'active' : ''}`}
                onClick={() => { setStyle(prev => prev === s ? '' : s); setPromptReady(false); }}>{s}</button>
            ))}
          </div>
        </div>

        {/* Include Logo toggle + controls */}
        <div style={{
          borderRadius: 10,
          border: `1px solid ${includeLogo && hasLogo ? 'var(--accent)' : 'var(--border)'}`,
          background: includeLogo && hasLogo ? 'var(--accent-light)' : 'var(--bg-surface)',
          overflow: 'hidden', transition: 'all 0.2s ease',
          opacity: hasLogo ? 1 : 0.92,
        }}>
          <div
            style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '10px 14px', cursor: 'pointer',
            }}
            onClick={() => {
              if (!hasLogo) {
                navigate('brand-setup');
                showToast('Add a logo in Brand DNA first', 'info');
                return;
              }
              setIncludeLogo(p => !p);
              setPromptReady(false);
            }}
          >
              <div style={{
                width: 36, height: 20, borderRadius: 10, position: 'relative',
                background: includeLogo && hasLogo ? 'var(--accent)' : 'var(--border)',
                transition: 'background 0.2s ease', flexShrink: 0,
              }}>
                <div style={{
                  width: 16, height: 16, borderRadius: '50%', background: 'white',
                  position: 'absolute', top: 2, left: includeLogo && hasLogo ? 18 : 2,
                  transition: 'left 0.2s ease',
                }} />
              </div>
              <Stamp size={15} style={{ color: includeLogo && hasLogo ? 'var(--accent)' : 'var(--text-muted)' }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: includeLogo && hasLogo ? 'var(--text)' : 'var(--text-secondary)' }}>
                  Include Logo
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 1 }}>
                  {!hasLogo
                    ? 'No logo found. Click here to open Brand DNA and add one.'
                    : includeLogo
                    ? 'Logo will be overlaid on the generated image'
                    : 'Toggle to overlay your logo'}
                </div>
              </div>
              {brand.logo && (
                <img src={brand.logo} alt="" style={{
                  width: 28, height: 28, borderRadius: 6, objectFit: 'contain',
                  border: '1px solid var(--border)', background: 'var(--bg-base)',
                }} />
              )}
          </div>

          {!hasLogo && (
            <div style={{ padding: '0 14px 12px' }}>
              <button className="btn btn-surface btn-sm" onClick={() => navigate('brand-setup')}>
                Go to Brand DNA
              </button>
            </div>
          )}

          {includeLogo && hasLogo && (
            <div style={{ padding: '0 14px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="divider" style={{ margin: '0 0 4px' }} />
              <div>
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>POSITION</div>
                <div className="pill-group">
                  {LOGO_POSITIONS.map(p => (
                    <button key={p.value} className={`pill ${logoPosition === p.value ? 'active' : ''}`}
                      onClick={() => setLogoPosition(p.value)} style={{ fontSize: 11, padding: '4px 10px' }}>
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>SIZE</div>
                <div className="pill-group">
                  {LOGO_SIZES.map(s => (
                    <button key={s.value} className={`pill ${logoSize === s.value ? 'active' : ''}`}
                      onClick={() => setLogoSize(s.value)} style={{ fontSize: 11, padding: '4px 10px' }}>
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  OPACITY — {Math.round(logoOpacity * 100)}%
                </div>
                <input type="range" min="0.2" max="1" step="0.05" value={logoOpacity}
                  onChange={e => setLogoOpacity(parseFloat(e.target.value))}
                  style={{ width: '100%', accentColor: 'var(--primary)' }}
                />
              </div>
            </div>
          )}
        </div>

        {/* STEP 1 BUTTON */}
        <button
          className="btn btn-primary btn-lg"
          onClick={handleBuildPrompt}
          disabled={buildingPrompt || !userInput.trim() || !hasGem}
          style={{ width: '100%', opacity: !userInput.trim() || !hasGem ? 0.4 : 1 }}
        >
          {buildingPrompt
            ? <><div className="spinner" style={{ borderTopColor: 'white' }} /> Building prompt...</>
            : <><Wand2 size={18} /> Step 1 — Build Image Prompt</>}
        </button>

        {!hasGem && (
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', marginTop: -10 }}>
            Gemini API key required
          </div>
        )}
      </div>

      {/* ═══ RIGHT PANEL ═══ */}
      <div className="panel scroll-panel">
        <AnimatePresence mode="wait">

          {buildingPrompt && (
            <motion.div key="building" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="shimmer shimmer-block" style={{ height: 120 }} />
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>Gemini is crafting your prompt...</div>
            </motion.div>
          )}

          {!buildingPrompt && promptReady && !generating && !generated && (
            <motion.div key="prompt-ready" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
              style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="badge badge-green">Prompt ready</span>
                <button className="btn btn-ghost btn-sm" style={{ fontSize: 11, marginLeft: 'auto' }}
                  onClick={() => setEditingPrompt(e => !e)}>
                  <Pencil size={12} /> {editingPrompt ? 'Done' : 'Edit'}
                </button>
              </div>
              <div>
                <div className="prompt-label">FAL.AI IMAGE PROMPT</div>
                {editingPrompt ? (
                  <textarea className="textarea" value={falPrompt} onChange={e => setFalPrompt(e.target.value)}
                    style={{ minHeight: 180, fontFamily: "'JetBrains Mono', monospace", fontSize: 12, lineHeight: 1.7 }} />
                ) : (
                  <div className="prompt-block">{falPrompt}</div>
                )}
              </div>
              {includeLogo && brand.logo && (
                <div className="analysis-card" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Stamp size={14} style={{ color: 'var(--primary)', flexShrink: 0 }} />
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Logo will be overlaid on the generated image ({logoPosition}, {logoSize})
                  </span>
                </div>
              )}
              <button className="btn btn-primary btn-lg" onClick={handleGenerate} disabled={!falPrompt.trim()} style={{ width: '100%' }}>
                <Sparkles size={18} /> <ArrowRight size={16} />
                Step 2 — {hasFal ? 'Generate with Nano Banana Pro' : 'Generate (simulated)'}
              </button>
            </motion.div>
          )}

          {generating && (
            <motion.div key="generating" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="shimmer shimmer-block" style={{ height: 360 }} />
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> {genStatus || 'Generating...'}
              </div>
            </motion.div>
          )}

          {!generating && generated && (
            <motion.div key="result" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

              <div className="generated-image-container">
                <img src={imageUrl} alt="Generated" loading="lazy" />
                {!hasFal && (
                  <div style={{ position: 'absolute', bottom: 8, left: 8 }}>
                    <span className="badge badge-muted">Simulated</span>
                  </div>
                )}
                {includeLogo && brand.logo && (
                  <div style={{ position: 'absolute', top: 8, right: 8 }}>
                    <span className="badge badge-green">Logo applied</span>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button className="btn btn-surface btn-sm" onClick={() => { setPromptReady(true); setGenerated(false); }}>
                  <Pencil size={14} /> Edit prompt
                </button>
                <button className="btn btn-surface btn-sm" onClick={handleGenerate}><RefreshCw size={14} /> Regenerate</button>
                <a href={imageUrl} download={`baraka-${Date.now()}.png`} className="btn btn-surface btn-sm" style={{ textDecoration: 'none' }}>
                  <Download size={14} /> Download
                </a>
                <button className="btn btn-primary btn-sm" onClick={handleGenerateVideoFromImage}>
                  <Clapperboard size={14} /> Generate video
                </button>
              </div>

              <details>
                <summary style={{ fontSize: 11, color: 'var(--text-muted)', cursor: 'pointer' }}>View fal.ai prompt</summary>
                <div className="prompt-block" style={{ marginTop: 6 }}>{falPrompt}</div>
              </details>

              <div className="divider" />

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <MessageSquare size={16} style={{ color: 'var(--accent)' }} />
                  <span style={{ fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: 15, letterSpacing: '-0.02em' }}>
                    Step 3 — Caption
                  </span>
                </div>

                <label className="label">What should the caption say?</label>
                <textarea className="textarea" value={captionInput}
                  onChange={e => setCaptionInput(e.target.value)}
                  placeholder="Ex: mar7be bikom, ramadan mabrouk, venez découvrir notre nouveau plat..."
                  style={{ minHeight: 70 }}
                />
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4, marginBottom: 10 }}>
                  Write your caption idea in Darija/French — Gemini polishes it into 3 variations
                </div>

                <button className="btn btn-surface" onClick={handleGenerateCaption}
                  disabled={generatingCaption || !captionInput.trim()}
                  style={{ width: '100%', opacity: !captionInput.trim() ? 0.4 : 1 }}>
                  {generatingCaption
                    ? <><div className="spinner" /> Generating captions...</>
                    : <><MessageSquare size={16} /> Generate Caption</>}
                </button>
              </div>

              {captions.length > 0 && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                  style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <label className="label">Pick a caption</label>
                  {captions.map((cap, i) => (
                    <div key={i} className={`caption-card ${selectedCaption === i ? 'selected' : ''}`}
                      onClick={() => setSelectedCaption(i)}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                        <span className={`badge ${selectedCaption === i ? 'badge-gold' : 'badge-muted'}`}>
                          {captionLabels[i] || `#${i + 1}`}
                        </span>
                        {selectedCaption === i && (
                          <span style={{ color: 'var(--primary)', fontSize: 11, fontWeight: 600 }}>Selected ✓</span>
                        )}
                      </div>
                      {cap}
                    </div>
                  ))}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                    <button className="btn btn-surface btn-sm" onClick={handleCopy}><Copy size={14} /> Copy caption</button>
                    <button className="btn btn-surface btn-sm" onClick={handleGenerateCaption}><RefreshCw size={14} /> Regenerate</button>
                    <button className="btn btn-primary btn-sm" onClick={handleSave}><Save size={14} /> Save post + caption</button>
                  </div>
                </motion.div>
              )}

              {captions.length === 0 && (
                <button className="btn btn-surface btn-sm" onClick={handleSave} style={{ alignSelf: 'flex-start' }}>
                  <Save size={14} /> Save image (no caption)
                </button>
              )}
            </motion.div>
          )}

          {!buildingPrompt && !promptReady && !generating && !generated && (
            <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                height: '100%', minHeight: 400, color: 'var(--text-muted)', textAlign: 'center', gap: 16 }}>
              <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'var(--primary-light)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid rgba(26, 107, 74, 0.15)' }}>
                <Sparkles size={28} style={{ color: 'var(--primary)' }} />
              </div>
              <div>
                <div style={{ fontFamily: 'var(--font-body)', fontSize: 16, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>
                  Three-step creation
                </div>
                <div style={{ fontSize: 13, lineHeight: 1.8, maxWidth: 300 }}>
                  <strong style={{ color: 'var(--primary)' }}>Step 1:</strong> Describe the image → Gemini builds the prompt<br />
                  <strong style={{ color: 'var(--accent)' }}>Step 2:</strong> Review prompt → Generate with fal.ai<br />
                  <strong style={{ color: 'var(--info)' }}>Step 3:</strong> Write caption idea → Gemini polishes it
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
