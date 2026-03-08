import type { BrandDNA, ContentType, ImageFormat, ImageStyle, Season } from '../types';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const MODEL = 'gemini-2.0-flash';

async function callGemini(
  apiKey: string,
  parts: Array<{ text: string } | { inline_data: { mime_type: string; data: string } }>,
  temperature = 0.7,
): Promise<string> {
  const res = await fetch(`${BASE}/models/${MODEL}:generateContent?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { temperature, maxOutputTokens: 2048 },
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${err}`);
  }

  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Empty response from Gemini');
  return text;
}

// ═══════════════════════════════════════════════════════════════════════
// STEP 1 — Transform user input (Darija/French) into a fal.ai-ready
//           image generation prompt, infused with brand DNA.
// ═══════════════════════════════════════════════════════════════════════

export interface PromptTransformOptions {
  userInput: string;
  brand: BrandDNA;
  format: ImageFormat;
  contentType: ContentType;
  style?: ImageStyle;
  season?: Season;
  includeLogo?: boolean;
  imageText?: string;
}

export async function buildFalPrompt(
  apiKey: string,
  opts: PromptTransformOptions,
): Promise<string> {
  const { userInput, brand, format, contentType, style, season, includeLogo, imageText } = opts;

  const textSection = imageText?.trim()
    ? `\nTEXT OVERLAY:
The image MUST contain the following text rendered clearly and legibly: "${imageText.trim()}"
Place the text in a prominent, readable position. Use clean, professional typography that fits the brand's tone. The text should be a key visual element of the image — not a watermark or afterthought. Ensure the text is spelled EXACTLY as provided, including any Arabic script.`
    : '';

  const logoSection = includeLogo && brand.logo_description
    ? `\nLOGO INTEGRATION:
The brand has a logo: "${brand.logo_description}"
Naturally incorporate the logo into the scene — on a cup, sign, menu, packaging, window, or another contextually appropriate surface. The logo should feel organic to the environment, not pasted on. Make it visible but not the dominant focus.`
    : '';

  const hasText = !!imageText?.trim();
  const avoidItems = ['watermarks', "people's faces", 'generic stock look'];
  if (!hasText) avoidItems.unshift('unwanted text overlays');
  if (!includeLogo) avoidItems.push('logos');
  const avoidLine = `Avoid: ${avoidItems.join(', ')}`;

  const systemPrompt = `You are an expert AI prompt engineer specializing in commercial photography prompts for fal.ai Flux Pro.

Your job: take the user's rough idea (which may be in Tunisian Darija, French, or a mix) and transform it into a world-class English image generation prompt.

BRAND CONTEXT:
- Business: ${brand.brand_name} (${brand.sector}, Tunis, Tunisia)
- Visual style: ${brand.visual_style}
- Tone: ${brand.tone}
- Brand colors: ${brand.colors.join(', ')}
- Avoid: ${brand.avoid}
${logoSection}${textSection}

GENERATION CONSTRAINTS:
- Format: ${format} (optimize composition for this aspect ratio)
- Content type: ${contentType}
${style ? `- Photography style: ${style}` : ''}
${season && season !== 'Normal' ? `- Seasonal context: ${season} period in Tunisia` : ''}

RULES:
1. Output ONLY the final prompt — no explanations, no quotes, no markdown
2. Write in vivid, specific English
3. Include: subject, lighting, camera details (lens, aperture, depth of field), color palette, atmosphere
4. Reference the brand's visual style and Mediterranean/Tunisian aesthetic
5. Always end with "${avoidLine}"
6. Keep it under 200 words — dense and precise
7. Make it feel like a professional commercial photography brief

USER'S IDEA:
"${userInput}"

PROMPT:`;

  return callGemini(apiKey, [{ text: systemPrompt }], 0.4);
}

// ═══════════════════════════════════════════════════════════════════════
// STEP 1 (VIDEO) — Transform input into a Kling-ready video prompt
// ═══════════════════════════════════════════════════════════════════════

export async function buildVideoFalPrompt(
  apiKey: string,
  userInput: string,
  brand: BrandDNA,
  duration: number,
  motionStyle: string,
  hasAudio: boolean,
  includeLogo?: boolean,
): Promise<string> {
  const logoSection = includeLogo && brand.logo_description
    ? `\nLOGO: The brand's logo ("${brand.logo_description}") should appear naturally in the scene — on a cup, sign, menu, or packaging. It should be visible but not the dominant focus.`
    : '';

  const systemPrompt = `You are an expert AI prompt engineer specializing in video generation prompts for Kling 2.0.

Transform the user's idea (which may be in Tunisian Darija, French, or a mix) into a professional video generation prompt in English.

BRAND: ${brand.brand_name} (${brand.sector}, Tunis) | Tone: ${brand.tone} | Visual: ${brand.visual_style}
DURATION: ${duration} seconds | MOTION: ${motionStyle} | AUDIO: ${hasAudio ? 'ambient sound' : 'silent'}
${logoSection}

RULES:
1. Output ONLY the final prompt — no explanations, no quotes, no markdown
2. Describe: scene setting, subject, camera movement, motion details, lighting, atmosphere
3. Be specific about camera movement (dolly, push-in, pan, etc.)
4. Mention what should move and what should stay stable
5. Keep under 150 words — Kling works best with concise prompts
6. End with "No text overlays, no abrupt cuts, no morphing objects"

USER'S IDEA: "${userInput}"

PROMPT:`;

  return callGemini(apiKey, [{ text: systemPrompt }], 0.4);
}

// ── Translate Darija/French → English (simple, for display) ──────────

export async function translateForPrompt(
  apiKey: string,
  text: string,
): Promise<string> {
  const prompt = `Translate the following Tunisian Darija or French text into clean, descriptive English. Keep it vivid. Output ONLY the translation, nothing else.

Input: "${text}"

English:`;

  return callGemini(apiKey, [{ text: prompt }], 0.3);
}

// ── Analyze an uploaded image ────────────────────────────────────────

export interface ImageAnalysis {
  description: string;
  mood: string;
  contentIdeas: string[];
  suggestedCaption: string;
  suggestedPromptEnhancement: string;
}

export async function analyzeImage(
  apiKey: string,
  imageBase64: string,
  mimeType: string,
  brand: BrandDNA,
): Promise<ImageAnalysis> {
  const prompt = `You are a creative director for ${brand.brand_name}, a ${brand.sector} in Tunis, Tunisia.
Brand tone: ${brand.tone} | Audience: ${brand.audience.join(', ')} | Language style: ${brand.language_style}

Analyze this image and respond in this exact JSON format (no markdown, just raw JSON):
{
  "description": "Brief description of what's in the image",
  "mood": "The mood/atmosphere of the image",
  "contentIdeas": ["idea 1", "idea 2", "idea 3"],
  "suggestedCaption": "An Instagram caption in ${brand.language_style} style matching the brand tone",
  "suggestedPromptEnhancement": "A detailed English prompt that could recreate or enhance this image for commercial use"
}`;

  const raw = await callGemini(apiKey, [
    { text: prompt },
    { inline_data: { mime_type: mimeType, data: imageBase64 } },
  ], 0.5);

  try {
    const cleaned = raw.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    return JSON.parse(cleaned);
  } catch {
    return {
      description: raw, mood: 'Unknown',
      contentIdeas: ['Use as a product showcase', 'Create an ambiance post', 'Use as a story background'],
      suggestedCaption: '', suggestedPromptEnhancement: raw,
    };
  }
}

// ── Generate captions with AI ────────────────────────────────────────

export async function generateAICaptions(
  apiKey: string,
  userInput: string,
  brand: BrandDNA,
): Promise<string[]> {
  const prompt = `You are social media copywriter for ${brand.brand_name} (${brand.sector}, Tunis).
Voice: ${brand.tone} | Audience: ${brand.audience.join(', ')} | Language: ${brand.language_style}

Write 3 Instagram caption variations for: ${userInput}

Rules:
- Max 3 lines each
- 2-3 emojis per caption
- Soft CTA (not aggressive selling)
- Tunisian cultural warmth
- Match the language style: ${brand.language_style}
- If Darija/Francarabe, use natural Tunisian Arabic mixed with French

Return ONLY a JSON array of 3 strings, no markdown:
["short caption", "medium caption", "longer caption"]`;

  const raw = await callGemini(apiKey, [{ text: prompt }], 0.8);

  try {
    const cleaned = raw.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    return JSON.parse(cleaned);
  } catch {
    return [raw];
  }
}

// ── Analyze / describe a logo for prompt injection ───────────────────

export async function describeLogoForPrompt(
  apiKey: string,
  logoBase64: string,
  mimeType: string,
  brandName: string,
): Promise<string> {
  const prompt = `You are a brand identity expert. Analyze this logo for "${brandName}" and write a concise visual description that an AI image generator could use to recreate or reference the logo style.

Include: shape, colors, typography style, any icons/symbols, overall aesthetic.
Keep it under 50 words. Output ONLY the description — no quotes, no explanation.`;

  return callGemini(apiKey, [
    { text: prompt },
    { inline_data: { mime_type: mimeType, data: logoBase64 } },
  ], 0.3);
}

// ── Build a logo generation prompt from wizard answers ────────────────

export async function buildLogoGenerationPrompt(
  apiKey: string,
  answers: import('../types').LogoWizardAnswers,
  brand: import('../types').BrandDNA,
): Promise<string> {
  const styleDescriptions: Record<string, string> = {
    minimal: 'Clean, minimal, modern, simple lines, lots of whitespace, refined',
    playful: 'Fun, friendly, rounded shapes, energetic, approachable, hand-drawn feel',
    elegant: 'Luxurious, sophisticated, serif typography, thin lines, premium feel',
    bold: 'Strong, impactful, heavy weight, confident, striking, modern power',
    vintage: 'Retro, classic, timeless, aged textures, heritage aesthetic, craft feel',
    geometric: 'Geometric shapes, structured, mathematical precision, contemporary, abstract',
  };

  const typeDescriptions: Record<string, string> = {
    'text-only': 'Logotype — brand name rendered in distinctive, custom-looking typography only. No icon or symbol.',
    'icon-text': 'Combination mark — a symbol/icon paired with the brand name text. Both elements are clearly visible.',
    'icon-only': 'Logomark — a standalone symbol or icon only, no text. Must be recognizable on its own.',
    monogram: `Monogram — stylized initials/letters from "${brand.brand_name}". Interlocking or creatively arranged letterforms.`,
  };

  const shapeDescriptions: Record<string, string> = {
    circle: 'contained within a circular shape or badge',
    square: 'contained within a square or rounded square boundary',
    badge: 'designed as an emblem or badge with border details',
    freeform: 'organic, freeform shape — not constrained by a geometric boundary',
    horizontal: 'wide horizontal layout, optimized for headers and signage',
  };

  const colorInstructions: Record<string, string> = {
    brand: `Use the brand's color palette: ${brand.colors.join(', ')}`,
    'monochrome-dark': 'Monochrome black design on white background — black, dark grey, and white only',
    'monochrome-light': 'Monochrome white/cream design on dark background',
    'ai-decide': `Choose the most fitting colors based on the ${brand.sector} industry and ${brand.tone} personality`,
  };

  const systemPrompt = `You are an expert logo prompt engineer for AI image generators.

Given these brand and design preferences, write a single, detailed prompt that will generate a professional logo.

BRAND:
- Name: "${brand.brand_name}"
- Sector: ${brand.sector}
- Tone: ${brand.tone}
- Description: ${brand.description}

DESIGN PREFERENCES:
- Style: ${styleDescriptions[answers.style]}
- Type: ${typeDescriptions[answers.type]}
- Shape: Logo should be ${shapeDescriptions[answers.shape]}
${answers.symbol ? `- Symbol/Icon: Incorporate a "${answers.symbol}" as the main visual element` : ''}
- Colors: ${colorInstructions[answers.colorMode]}

RULES:
1. Output ONLY the prompt — no explanations, no quotes, no markdown
2. Start with "Professional logo design:"
3. Emphasize: solid white or solid color background, vector-style, clean edges, high contrast
4. Include specific art direction: line weight, spacing, typography style
5. End with "Solid clean background. Vector style. No realistic photography. No mockups. No gradients on background."
6. Keep under 120 words — dense and precise

PROMPT:`;

  return callGemini(apiKey, [{ text: systemPrompt }], 0.5);
}

export { callGemini };
