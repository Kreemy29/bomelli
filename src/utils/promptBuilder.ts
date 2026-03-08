import type { BrandDNA, ImageFormat, ContentType, ImageStyle, Season, VideoType, MotionStyle } from '../types';

const FORMAT_LABELS: Record<ImageFormat, string> = {
  '1:1': 'Instagram Post (1:1)',
  '9:16': 'Story/Reels (9:16)',
  '16:9': 'Facebook Cover (16:9)',
  '4:3': 'Thumbnail (4:3)',
};

function getLighting(tone: string): string {
  const map: Record<string, string> = {
    'Fun & Energique': 'bright, natural daylight, vivid',
    'Chic & Premium': 'dramatic, moody, controlled studio lighting',
    'Warm & Familial': 'warm golden hour, soft natural light',
    'Moderne & Minimal': 'clean, even, soft diffused light',
    'Authentique & Local': 'natural ambient, Mediterranean sun',
  };
  return map[tone] || 'warm natural lighting';
}

export function buildImagePrompt(
  userInput: string,
  brand: BrandDNA,
  format: ImageFormat,
  contentType: ContentType,
  style?: ImageStyle,
  season?: Season
): string {
  const lighting = getLighting(brand.tone);
  const seasonNote = season && season !== 'Normal' ? `\nSeasonal context: ${season} period in Tunisia` : '';
  const styleNote = style ? `\nPhotographic style: ${style}` : '';

  return `Professional ${contentType.toLowerCase()} photography for ${brand.brand_name},
a ${brand.sector} in Tunis, Tunisia.

Scene: ${userInput}

Visual style: ${brand.visual_style}
Lighting: ${lighting}
Color palette: dominant ${brand.colors.join(', ')}, complementary warm Mediterranean tones
Composition: ${FORMAT_LABELS[format]}-optimized, rule of thirds, instagram-worthy
Atmosphere: ${brand.tone} — authentic, not stock-photo
Camera: 85mm equivalent, f/2.0, shallow depth of field
Quality: 4K, professional commercial photography
Aspect ratio: ${format}${styleNote}${seasonNote}
Avoid: text overlays, watermarks, people's faces, generic backgrounds`;
}

export function buildCaptionPrompt(userInput: string, brand: BrandDNA): string {
  return `You are social media copywriter for ${brand.brand_name} (${brand.sector}, Tunis).
Voice: ${brand.tone} | Audience: ${brand.audience.join(', ')} | Language: ${brand.language_style}
Write Instagram caption for: ${userInput}
Rules: max 3 lines, 2-3 emojis, soft CTA, Tunisian cultural warmth
Generate 3 variations — short/medium/long`;
}

export function generateCaptions(userInput: string, brand: BrandDNA): string[] {
  const { brand_name } = brand;
  const inputWords = userInput.toLowerCase();

  const isFood = ['pizza', 'plat', 'café', 'coffee', 'latte', 'croissant', 'gâteau', 'brunch'].some(w => inputWords.includes(w));
  const isAmbiance = ['ambiance', 'atmosphère', 'soirée', 'matin', 'sbah', 'vibes'].some(w => inputWords.includes(w));

  if (isFood) {
    return [
      `Fraîchement préparé, juste pour toi 😋📍 ${brand_name}\n#FoodTunis`,
      `Ya hla bik! 😍 Nouveau sur le menu — fait maison avec amour, comme toujours.\nViens goûter avant qu'il en reste plus! 📍${brand_name}\n#FaitMaison #TunisFood`,
      `Quand la passion rencontre le savoir-faire 🤎 Chaque détail compte, du choix des ingrédients à la présentation.\nNotre équipe prépare tout avec amour, chaque jour.\nViens vivre l'expérience ${brand_name}! 📍Lac 2\n#Artisanal #FoodLovers #TunisFoodie`,
    ];
  }

  if (isAmbiance) {
    return [
      `L'ambiance qu'il te faut ✨ ${brand_name}\n#CozyVibes`,
      `Ton spot préféré t'attend 🤎 L'endroit parfait pour une pause bien méritée.\nOn t'attend à Lac 2! 📍\n#${brand_name.replace(/\s/g, '')} #TunisSpots`,
      `Y'a des endroits qui font du bien à l'âme ✨ Chez ${brand_name}, on a créé cet espace pour toi — pour travailler, rêver, ou juste profiter.\nPasse nous voir, tu verras par toi-même 🤎\n📍 Lac 2, Tunis\n#HappyPlace #CoffeeShop #Tunis`,
    ];
  }

  return [
    `Toujours du nouveau chez ${brand_name} ✨\n#${brand_name.replace(/\s/g, '')}`,
    `On vous prépare quelque chose de spécial 🤎 Restez connectés!\nPassez nous voir à Lac 2 📍\n#ComingSoon #${brand_name.replace(/\s/g, '')}`,
    `Chez ${brand_name}, chaque jour est une nouvelle occasion de vous surprendre 😍\nNotre équipe travaille avec passion pour vous offrir le meilleur.\nVenez découvrir, vous allez adorer!\n📍 Lac 2, Tunis\n#NouveautéTunis #MadeWithLove`,
  ];
}

function getMotionDescription(style: MotionStyle): string {
  const map: Record<MotionStyle, string> = {
    'Smooth & Cinematic': 'Slow push-in starting wide, gradually focusing on the subject, smooth dolly movement, no shake',
    'Energetic & Fast': 'Quick dynamic cuts, handheld energy, fast zooms and whip pans, rhythmic editing',
    'Slow & Atmospheric': 'Ultra-slow dolly, minimal movement, focus on textures and details, dreamy pace',
    'Documentary': 'Observational camera, natural movements, following the action, authentic feel',
  };
  return map[style];
}

export function buildVideoPrompt(
  userInput: string,
  brand: BrandDNA,
  duration: number,
  videoType: VideoType,
  motionStyle: MotionStyle,
  hasAudio: boolean
): string {
  const lighting = getLighting(brand.tone);
  const motion = getMotionDescription(motionStyle);
  const audioSection = hasAudio
    ? `\n[AUDIO]: Ambient ${brand.sector.toLowerCase()} sounds, warm background music matching ${brand.tone} energy, synchronized with visual rhythm`
    : '\n[AUDIO]: Silent — designed for viewing without sound, visual storytelling only';

  return `[SCENE_SETTING]: ${brand.visual_style} interior/environment,
${lighting} lighting, golden hour

[SUBJECT]: ${userInput}, ${brand.tone} aesthetic

[CAMERA_MOVEMENT]: ${motion}

[MOTION_DETAILS]: Natural micro-movements — steam rising, liquid surface gentle ripple, ambient motion. Objects remain solid and stable throughout.
${audioSection}

Style: Cinematic commercial, ${brand.tone}, 1080p
Duration: ${duration} seconds
Aspect ratio: 9:16 (Reels/TikTok)
Video type: ${videoType}
Brand: ${brand.brand_name} (${brand.sector}, Tunis)
Avoid: text overlays, abrupt cuts, shaky camera, morphing objects`;
}

export function generateReelScript(userInput: string, brand: BrandDNA, duration: number): {
  scenes: { time: string; description: string }[];
  overlayTexts: string[];
  ambientSound: string;
} {
  const { brand_name, sector } = brand;

  if (duration <= 5) {
    return {
      scenes: [
        { time: '0-2s', description: 'Hook visuel — gros plan captivant sur le produit/ambiance' },
        { time: '2-4s', description: 'Reveal complet — plan large montrant l\'ensemble' },
        { time: '4-5s', description: 'CTA doux — logo ou texte minimal' },
      ],
      overlayTexts: ['Devinez quoi...', `Chez ${brand_name}`, '📍 Lac 2'],
      ambientSound: `Sons ambiants de ${sector.toLowerCase()}, musique lo-fi douce`,
    };
  }

  return {
    scenes: [
      { time: '0-3s', description: `Hook visuel — ce qui arrête le scroll. Gros plan dramatique sur ${userInput}` },
      { time: '3-6s', description: 'Showcase produit/ambiance — plan moyen, mouvements fluides' },
      { time: '6-8s', description: `Détails et textures — l'authenticité de ${brand_name}` },
      { time: '8-10s', description: 'CTA doux — invitation chaleureuse, logo' },
    ],
    overlayTexts: ['Vous allez adorer', `${brand_name}`, '📍 Lac 2, Tunis'],
    ambientSound: `Ambiance ${sector.toLowerCase()} authentique, musique douce assortie au mood ${brand.tone}`,
  };
}
