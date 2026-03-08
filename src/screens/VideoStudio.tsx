import { useState, useCallback, useRef, useEffect } from 'react';
import {
  Clapperboard, Play, Save, Copy, RefreshCw, Upload, X,
  Loader2, ImageIcon, Type, Wand2, ArrowRight, Pencil, Stamp,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useApp } from '../store/AppContext';
import { generateReelScript } from '../utils/promptBuilder';
import { configureFal, generateVideo as falGenVideo, imageToVideo as falI2V, uploadImage as falUpload } from '../services/falai';
import { buildVideoFalPrompt } from '../services/gemini';
import type { VideoType, MotionStyle, SavedPost, LogoPosition, LogoSize } from '../types';

const videoTypes: VideoType[] = ['Product Showcase', 'Ambiance Reel', 'Promo', 'Behind-the-scenes', 'Talking Head'];
const motionStyles: MotionStyle[] = ['Smooth & Cinematic', 'Energetic & Fast', 'Slow & Atmospheric', 'Documentary'];
const durations = [5, 10] as const;

type VideoMode = 'text-to-video' | 'image-to-video';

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

async function overlayLogoOnImage(
  sourceDataUrl: string,
  logoDataUrl: string,
  position: LogoPosition,
  size: LogoSize,
  opacity: number,
): Promise<Blob> {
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

        canvas.toBlob(blob => {
          if (blob) resolve(blob);
          else reject(new Error('Canvas toBlob failed'));
        }, 'image/png');
      };
      logo.onerror = () => reject(new Error('Failed to load logo'));
      logo.src = logoDataUrl;
    };
    img.onerror = () => reject(new Error('Failed to load source image'));
    img.src = sourceDataUrl;
  });
}

export default function VideoStudio() {
  const { state, dispatch, showToast, hasApiKey } = useApp();
  const brand = state.brandDNA;
  const fileRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<VideoMode>('text-to-video');
  const [userInput, setUserInput] = useState('');
  const [duration, setDuration] = useState<5 | 10>(10);
  const [videoType, setVideoType] = useState<VideoType>('Ambiance Reel');
  const [motionStyle, setMotionStyle] = useState<MotionStyle>('Smooth & Cinematic');
  const [hasAudio, setHasAudio] = useState(true);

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
  const [videoUrl, setVideoUrl] = useState('');
  const [reelScript, setReelScript] = useState<ReturnType<typeof generateReelScript> | null>(null);

  const [sourceImage, setSourceImage] = useState<{ file: File; preview: string } | null>(null);

  const hasFal = hasApiKey('falai');
  const hasGem = hasApiKey('gemini');

  useEffect(() => {
    if (hasFal) configureFal(state.apiKeys.falai);
  }, [state.apiKeys.falai, hasFal]);

  useEffect(() => {
    const pending = state.pendingVideoSourceImage;
    if (!pending) return;

    let cancelled = false;
    const preloadImageForVideo = async () => {
      try {
        const blob = await fetch(pending).then(r => r.blob());
        if (cancelled) return;
        const file = new File([blob], `image-studio-${Date.now()}.png`, { type: 'image/png' });
        setSourceImage({ file, preview: pending });
        setMode('image-to-video');
        showToast('Image imported from Image Studio');
      } catch {
        if (!cancelled) showToast('Could not import image from Image Studio', 'warning');
      } finally {
        if (!cancelled) dispatch({ type: 'SET_VIDEO_SOURCE_IMAGE', imageUrl: null });
      }
    };

    preloadImageForVideo();
    return () => { cancelled = true; };
  }, [state.pendingVideoSourceImage, dispatch, showToast]);

  const handleImageUpload = (file: File) => {
    setSourceImage({ file, preview: URL.createObjectURL(file) });
  };

  const handleBuildPrompt = useCallback(async () => {
    if (!userInput.trim() || !hasGem) return;
    setBuildingPrompt(true);
    setPromptReady(false);
    setGenerated(false);

    try {
      const hasLogoDesc = !!(brand.logo && brand.logo_description);
      const prompt = await buildVideoFalPrompt(
        state.apiKeys.gemini, userInput, brand, duration, motionStyle, hasAudio,
        includeLogo && hasLogoDesc,
      );
      setFalPrompt(prompt);
      setReelScript(generateReelScript(userInput, brand, duration));
      setPromptReady(true);
      showToast('Video prompt ready!');
    } catch (err) {
      showToast(`Prompt build failed: ${(err as Error).message}`, 'warning');
    } finally {
      setBuildingPrompt(false);
    }
  }, [userInput, brand, duration, motionStyle, hasAudio, includeLogo, state.apiKeys.gemini, hasGem, showToast]);

  const handleGenerate = useCallback(async () => {
    if (!falPrompt.trim()) return;
    setGenerating(true);
    setGenerated(false);
    setVideoUrl('');
    setGenStatus('Submitting...');

    try {
      if (hasFal) {
        if (mode === 'image-to-video' && sourceImage) {
          let fileToUpload: File = sourceImage.file;

          if (includeLogo && brand.logo) {
            setGenStatus('Applying logo to source image...');
            const reader = new FileReader();
            const sourceDataUrl = await new Promise<string>((resolve) => {
              reader.onload = (e) => resolve(e.target?.result as string);
              reader.readAsDataURL(sourceImage.file);
            });
            const compositedBlob = await overlayLogoOnImage(sourceDataUrl, brand.logo, logoPosition, logoSize, logoOpacity);
            fileToUpload = new File([compositedBlob], 'composited.png', { type: 'image/png' });
          }

          setGenStatus('Uploading image...');
          const imgUrl = await falUpload(fileToUpload);
          setGenStatus('Generating video from image...');
          const result = await falI2V(imgUrl, falPrompt, String(duration) as '5' | '10', setGenStatus);
          setVideoUrl(result.video?.url || '');
        } else {
          setGenStatus('Generating video...');
          const result = await falGenVideo(falPrompt, String(duration) as '5' | '10', '9:16', setGenStatus);
          setVideoUrl(result.video?.url || '');
        }
        showToast('Video generated via Kling 2.6 Pro!');
      } else {
        await new Promise(r => setTimeout(r, 1500));
        showToast('Video generated (simulated)');
      }
      setGenerated(true);
    } catch (err) {
      showToast(`Generation failed: ${(err as Error).message}`, 'warning');
    } finally {
      setGenerating(false);
      setGenStatus('');
    }
  }, [falPrompt, mode, sourceImage, duration, hasFal, includeLogo, brand.logo, logoPosition, logoSize, logoOpacity, showToast]);

  const handleSave = () => {
    const post: SavedPost = {
      id: `vid-${Date.now()}`, type: 'video',
      imageUrl: sourceImage?.preview || `https://picsum.photos/seed/vid-${Date.now()}/450/800`,
      caption: reelScript?.scenes.map(s => s.description).join('\n') || '',
      format: '9:16', contentType: 'Ambiance',
      date: new Date().toISOString().split('T')[0],
      platform: ['instagram', 'tiktok'], isDraft: false,
    };
    dispatch({ type: 'ADD_SAVED_POST', post });
    showToast('Saved to library!');
  };

  const handleCopyScript = () => {
    if (!reelScript) return;
    navigator.clipboard.writeText(reelScript.scenes.map(s => `${s.time}: ${s.description}`).join('\n'));
    showToast('Script copied!');
  };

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

        <div>
          <label className="label">Mode</label>
          <div className="mode-toggle">
            <button className={mode === 'text-to-video' ? 'active' : ''} onClick={() => setMode('text-to-video')}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 5, justifyContent: 'center' }}>
                <Type size={14} /> Text → Video
              </span>
            </button>
            <button className={mode === 'image-to-video' ? 'active' : ''} onClick={() => setMode('image-to-video')}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 5, justifyContent: 'center' }}>
                <ImageIcon size={14} /> Image → Video
              </span>
            </button>
          </div>
        </div>

        {mode === 'image-to-video' && (
          <div>
            <label className="label">Source image</label>
            {sourceImage ? (
              <div className="upload-preview">
                <img src={sourceImage.preview} alt="Source" />
                <button className="upload-preview-remove" onClick={() => setSourceImage(null)}><X size={14} /></button>
              </div>
            ) : (
              <div className="drop-zone" style={{ minHeight: 90, padding: 16 }}
                onDragOver={e => e.preventDefault()}
                onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f?.type.startsWith('image/')) handleImageUpload(f); }}
                onClick={() => fileRef.current?.click()}>
                <Upload size={22} />
                <span style={{ fontSize: 12 }}>Drop image or click to upload</span>
              </div>
            )}
            <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }}
              onChange={e => { const f = e.target.files?.[0]; if (f) handleImageUpload(f); }} />
          </div>
        )}

        <div>
          <label className="label">{mode === 'image-to-video' ? 'Describe the motion' : 'Your video idea'}</label>
          <textarea
            className="textarea input-big"
            value={userInput}
            onChange={e => { setUserInput(e.target.value); setPromptReady(false); }}
            placeholder={mode === 'image-to-video'
              ? 'Ex: camera pushes in slowly, steam rises, soft light shifts...'
              : 'Ex: reel mte3 café sbah, montrer latte art w ambiance matinale'}
            style={{ minHeight: 90 }}
          />
        </div>

        <div>
          <label className="label">Duration</label>
          <div className="pill-group">
            {durations.map(d => (
              <button key={d} className={`pill ${duration === d ? 'active' : ''}`}
                onClick={() => { setDuration(d); setPromptReady(false); }}>{d}s</button>
            ))}
          </div>
        </div>

        <div>
          <label className="label">Video type</label>
          <div className="pill-group">
            {videoTypes.map(vt => (
              <button key={vt} className={`pill pill-gold ${videoType === vt ? 'active' : ''}`}
                onClick={() => setVideoType(vt)}>{vt}</button>
            ))}
          </div>
        </div>

        <div>
          <label className="label">Motion style</label>
          <div className="pill-group">
            {motionStyles.map(ms => (
              <button key={ms} className={`pill ${motionStyle === ms ? 'active' : ''}`}
                onClick={() => { setMotionStyle(ms); setPromptReady(false); }}>{ms}</button>
            ))}
          </div>
        </div>

        <div>
          <label className="label">Audio</label>
          <div className="pill-group">
            <button className={`pill ${hasAudio ? 'active' : ''}`} onClick={() => setHasAudio(true)}>With Audio</button>
            <button className={`pill ${!hasAudio ? 'active' : ''}`} onClick={() => setHasAudio(false)}>Silent</button>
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
                    : mode === 'image-to-video' && includeLogo
                    ? 'Logo will be burned into the source image before animation'
                    : mode === 'text-to-video' && includeLogo
                    ? 'Logo description will be included in the video prompt'
                    : 'Toggle to include your logo'}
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

          {includeLogo && hasLogo && mode === 'image-to-video' && (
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

        <button
          className="btn btn-primary btn-lg"
          onClick={handleBuildPrompt}
          disabled={buildingPrompt || !userInput.trim() || !hasGem || (mode === 'image-to-video' && !sourceImage)}
          style={{ width: '100%', opacity: !userInput.trim() || !hasGem ? 0.4 : 1 }}
        >
          {buildingPrompt
            ? <><div className="spinner" style={{ borderTopColor: 'white' }} /> Building prompt...</>
            : <><Wand2 size={18} /> Step 1 — Build Video Prompt</>}
        </button>
      </div>

      {/* ═══ RIGHT PANEL ═══ */}
      <div className="panel scroll-panel">
        <AnimatePresence mode="wait">
          {buildingPrompt && (
            <motion.div key="building" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="shimmer shimmer-block" style={{ height: 120 }} />
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>Gemini is crafting your video prompt...</div>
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
                <div className="prompt-label">VIDEO PROMPT — built by Gemini</div>
                {editingPrompt ? (
                  <textarea className="textarea" value={falPrompt} onChange={e => setFalPrompt(e.target.value)}
                    style={{ minHeight: 160, fontFamily: "'JetBrains Mono', monospace", fontSize: 12, lineHeight: 1.7 }} />
                ) : (
                  <div className="prompt-block">{falPrompt}</div>
                )}
              </div>

              {includeLogo && brand.logo && (
                <div className="analysis-card" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Stamp size={14} style={{ color: 'var(--primary)', flexShrink: 0 }} />
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {mode === 'image-to-video'
                      ? `Logo will be overlaid on source image before animation (${logoPosition}, ${logoSize})`
                      : 'Logo description included in the prompt for AI reference'}
                  </span>
                </div>
              )}

              {reelScript && (
                <div className="card">
                  <div style={{ fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: 15, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Clapperboard size={16} style={{ color: 'var(--accent)' }} /> Reel Script
                  </div>
                  {reelScript.scenes.map((scene, i) => (
                    <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 8 }}>
                      <span className="badge badge-coral" style={{ flexShrink: 0, marginTop: 2 }}>{scene.time}</span>
                      <span style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--text-secondary)' }}>{scene.description}</span>
                    </div>
                  ))}
                </div>
              )}

              <button className="btn btn-primary btn-lg" onClick={handleGenerate} disabled={!falPrompt.trim()} style={{ width: '100%' }}>
                <Clapperboard size={18} />
                <ArrowRight size={16} />
                Step 2 — {hasFal ? (mode === 'image-to-video' ? 'Animate (Kling 2.6)' : 'Generate (Kling 2.6)') : 'Generate (simulated)'}
              </button>
            </motion.div>
          )}

          {generating && (
            <motion.div key="generating" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="shimmer shimmer-block" style={{ height: 360 }} />
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                {genStatus || 'Generating...'}
              </div>
            </motion.div>
          )}

          {!generating && generated && (
            <motion.div key="result" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

              {videoUrl ? (
                <div style={{ borderRadius: 'var(--r-xl)', overflow: 'hidden', border: '1px solid var(--border)', boxShadow: 'var(--shadow-lg)' }}>
                  <video src={videoUrl} controls autoPlay loop muted playsInline style={{ width: '100%', display: 'block', maxHeight: 480 }} />
                </div>
              ) : (
                <div className="video-placeholder">
                  <div className="play-icon"><Play size={28} fill="white" color="white" /></div>
                  <div style={{ fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 600, color: 'var(--text-secondary)' }}>
                    {mode === 'image-to-video' ? 'Image → Video' : 'Text → Video'}
                  </div>
                  <span className="badge badge-coral">{duration}s · {videoType}</span>
                  {!hasFal && <span className="badge badge-muted">Simulated — add fal.ai key</span>}
                </div>
              )}

              <details>
                <summary style={{ fontSize: 11, color: 'var(--text-muted)', cursor: 'pointer' }}>View prompt used</summary>
                <div className="prompt-block" style={{ marginTop: 6 }}>{falPrompt}</div>
              </details>

              {reelScript && (
                <div className="card">
                  <div style={{ fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: 15, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Clapperboard size={16} style={{ color: 'var(--accent)' }} /> Script
                  </div>
                  {reelScript.scenes.map((scene, i) => (
                    <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 8 }}>
                      <span className="badge badge-coral" style={{ flexShrink: 0, marginTop: 2 }}>{scene.time}</span>
                      <span style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--text-secondary)' }}>{scene.description}</span>
                    </div>
                  ))}
                  <div className="divider" />
                  <div style={{ fontSize: 12, marginBottom: 4 }}><strong style={{ color: 'var(--accent)' }}>Overlay:</strong></div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                    {reelScript.overlayTexts.map((t, i) => <span key={i} className="badge badge-muted">{t}</span>)}
                  </div>
                  <div style={{ fontSize: 12 }}>
                    <strong style={{ color: 'var(--accent)' }}>Sound:</strong>{' '}
                    <span style={{ color: 'var(--text-secondary)' }}>{reelScript.ambientSound}</span>
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button className="btn btn-surface btn-sm" onClick={handleSave}><Save size={14} /> Save</button>
                <button className="btn btn-surface btn-sm" onClick={handleCopyScript}><Copy size={14} /> Copy script</button>
                <button className="btn btn-surface btn-sm" onClick={() => { setPromptReady(true); setGenerated(false); }}>
                  <Pencil size={14} /> Edit prompt
                </button>
                <button className="btn btn-surface btn-sm" onClick={handleGenerate}><RefreshCw size={14} /> Regenerate</button>
                {videoUrl && (
                  <a href={videoUrl} target="_blank" rel="noopener noreferrer" className="btn btn-surface btn-sm" style={{ textDecoration: 'none' }}>
                    Download
                  </a>
                )}
              </div>
            </motion.div>
          )}

          {!buildingPrompt && !promptReady && !generating && !generated && (
            <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                height: '100%', minHeight: 400, color: 'var(--text-muted)', textAlign: 'center', gap: 16 }}>
              <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'var(--primary-light)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid rgba(26, 107, 74, 0.15)' }}>
                <Clapperboard size={28} style={{ color: 'var(--primary)' }} />
              </div>
              <div>
                <div style={{ fontFamily: 'var(--font-body)', fontSize: 16, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Two-step video generation
                </div>
                <div style={{ fontSize: 13, lineHeight: 1.7, maxWidth: 280 }}>
                  <strong style={{ color: 'var(--primary)' }}>Step 1:</strong> Describe → Gemini builds the prompt<br />
                  <strong style={{ color: 'var(--accent)' }}>Step 2:</strong> Review → Generate with Kling 2.6
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
