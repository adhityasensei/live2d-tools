import { useState } from 'react';

const DEFAULT_STYLE = '2D anime cel-shading with crisp dark lineart';
const DEFAULT_BG = '#FF00FF bright magenta';

type PresetType = '10-part' | '15-part';

function buildPrompt(character: string, style: string, bg: string, preset: PresetType): string {
  const charNote = character.trim()
    ? `Character: ${character.trim()}.`
    : 'Character: [describe your character and outfit here].';

  const is10Part = preset === '10-part';

  const bodyStructure = is10Part
    ? `BODY & STRUCTURE
- Front-facing orthographic pose, arms slightly away from body, legs straight.
- **body** as ONE seamless full standing figure from neck to shoes — no waist/hip/knee cuts, no arms, just the full torso+hips+legs+shoes in one opaque piece.
- Separate rounded shoulder/arm caps (arm_l, arm_r) that overlap the body edges by ~10 % — do NOT draw arms flush with the body outline.
- All parts at true 1:1 scale — do NOT shrink arms or legs relative to the body.`
    : `BODY & STRUCTURE
- Front-facing orthographic pose, arms slightly away from body, legs straight.
- Separate rounded shoulder/arm caps that overlap the torso edges by ~10 % — do NOT draw arms flush with the body outline.
- Include: body, hips, thigh_l, thigh_r, leg_l, leg_r, arm_l, arm_r — each as a distinct opaque shape with no background bleed.
- All parts at true 1:1 scale — do NOT shrink arms or legs relative to the body.
- **CRITICAL:** Draw the kneecap ONLY on the lower leg top; thighs end smoothly at the lower thigh with NO kneecap so knees never double up.`;

  const layerOrder = is10Part
    ? `LAYER ORDER (back → front)
hair_back → body → arm_l → arm_r → head → eyes_closed / eyes_open → mouth_closed / mouth_open → hair_front`
    : `LAYER ORDER (back → front)
hair_back → hips → thigh_l → thigh_r → leg_l → leg_r → body → arm_l → arm_r → head → eyes_closed / eyes_open → mouth_closed / mouth_open → hair_front`;

  const layoutRows = is10Part
    ? `  • **Row 1 (Core):** blank faceless head (ending at mid-neck), body (full standing torso+hips+legs+shoes as ONE seamless piece, no arms).
  • **Row 2 (Limbs):** arm_l, arm_r (with rounded shoulder caps).
  • **Row 3 (Hair & Face):** hair_front, hair_back, eyes_open, eyes_closed, mouth_closed, mouth_open (strictly matching head face width).`
    : `  • **Row 1 (Core):** blank faceless head (ending at mid-neck), body torso (no arms), hips shorts/waist (fabric shorts ONLY, no extra lower thigh skin hanging below the leg openings).
  • **Row 2 (Limbs):** arm_l, arm_r (with rounded shoulder caps), thigh_l, thigh_r (no kneecap), leg_l, leg_r (with kneecap + shoes).
  • **Row 3 (Hair & Face):** hair_front, hair_back, eyes_open, eyes_closed, mouth_closed, mouth_open (strictly matching head face width).`;

  return `${charNote}
Art style: ${style.trim() || DEFAULT_STYLE}.
Chroma background: ${bg.trim() || DEFAULT_BG} — fill every pixel outside the character with this solid colour.

Draw a single full-body character sprite sheet on a ${bg.trim() || DEFAULT_BG} background, Nano Banana 3 Live2D rig layout:

${bodyStructure}

HEAD & FACE
- Draw a BLANK, FACELESS head oval — no eyes, no mouth, no nose baked into the head layer. **Head part ends cleanly at mid-neck — NO collarbone, NO shoulders on the head part** so the neck slots onto the body torso without an extra horizontal bar.
- Eyes layer (eyes_open): two eye shapes centered on the face; **CRITICAL SCALE RULE — the total eye-pair sprite width MUST be 55–65 % of the head oval width, NEVER wider than the head and NEVER oversized**. Provide a matching eyes_closed layer at the same size.
- Mouth layer (mouth_closed): a closed-mouth shape centered horizontally on the face; **width MUST be ~25 % of head width — small and subtle, never wider than 30 %**. Provide a matching mouth_open layer at the same scale.
- Hair: draw hair_back behind the head oval and hair_front overlapping the top/sides of the head.

${layerOrder}

BACKGROUND & LAYOUT RULES
- ZERO text, ZERO labels, ZERO captions, ZERO letters or numbers anywhere in the image.
- Arrange parts in 3 clear horizontal rows with generous spacing (~30 px gaps) between parts:
${layoutRows}
- Single PNG on the ${bg.trim() || DEFAULT_BG} background (no transparency in the PNG itself — the cutter will remove it).`;
}

export function PromptGenerator() {
  const [character, setCharacter] = useState('');
  const [style, setStyle] = useState(DEFAULT_STYLE);
  const [bg, setBg] = useState(DEFAULT_BG);
  const [preset, setPreset] = useState<PresetType>('15-part');
  const [copied, setCopied] = useState(false);

  const prompt = buildPrompt(character, style, bg, preset);

  const handleCopy = () => {
    navigator.clipboard.writeText(prompt).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="prompt-generator">
      <h2>Sprite-Sheet Prompt Generator</h2>
      <p className="subtitle">
        Fill in the optional fields, then copy the complete Nano Banana 3 / Live2D prompt.
      </p>

      <label className="pg-label">
        Character description / outfit
        <textarea
          className="pg-input"
          rows={2}
          placeholder="e.g. a cheerful red-haired girl in a sailor-uniform blazer"
          value={character}
          onChange={(e) => setCharacter(e.target.value)}
        />
      </label>

      <label className="pg-label">
        Preset
        <div className="pg-preset-toggle">
          <button
            className={preset === '10-part' ? 'active' : ''}
            onClick={() => setPreset('10-part')}
          >
            10-Part Standing (Seamless)
          </button>
          <button
            className={preset === '15-part' ? 'active' : ''}
            onClick={() => setPreset('15-part')}
          >
            15-Part Full Body
          </button>
        </div>
      </label>

      <label className="pg-label">
        Art style
        <input
          className="pg-input"
          type="text"
          value={style}
          onChange={(e) => setStyle(e.target.value)}
        />
      </label>

      <label className="pg-label">
        Chroma background colour
        <input
          className="pg-input"
          type="text"
          value={bg}
          onChange={(e) => setBg(e.target.value)}
        />
      </label>

      <div className="pg-pre-wrap">
        <pre className="pg-pre">{prompt}</pre>
        <button
          className={`pg-copy-btn${copied ? ' copied' : ''}`}
          onClick={handleCopy}
        >
          {copied ? '✓ Copied!' : 'Copy'}
        </button>
      </div>
    </div>
  );
}
