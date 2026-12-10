import { useState } from 'react';

const DEFAULT_STYLE = '2D anime cel-shading with crisp dark lineart';
const DEFAULT_BG = '#FF00FF bright magenta';

function buildPrompt(character: string, style: string, bg: string): string {
  const charNote = character.trim()
    ? `Character: ${character.trim()}.`
    : 'Character: [describe your character and outfit here].';

  return `${charNote}
Art style: ${style.trim() || DEFAULT_STYLE}.
Chroma background: ${bg.trim() || DEFAULT_BG} — fill every pixel outside the character with this solid colour.

Draw a single full-body character sprite sheet on a ${bg.trim() || DEFAULT_BG} background, Nano Banana 3 Live2D rig layout:

BODY & STRUCTURE
- Front-facing orthographic pose, arms slightly away from body, legs straight.
- Separate rounded shoulder/arm caps that overlap the torso edges by ~10 % — do NOT draw arms flush with the body outline.
- Include: body, hips, thigh_l, thigh_r, leg_l, leg_r, arm_l, arm_r — each as a distinct opaque shape with no background bleed.
- All parts at true 1:1 scale — do NOT shrink arms or legs relative to the body.
- **CRITICAL:** Draw the kneecap ONLY on the lower leg top; thighs end smoothly at the lower thigh with NO kneecap so knees never double up.

HEAD & FACE
- Draw a BLANK, FACELESS head oval — no eyes, no mouth, no nose baked into the head layer. **Head part ends cleanly at mid-neck — NO collarbone, NO shoulders on the head part** so the neck slots onto the body torso without an extra horizontal bar.
- Eyes layer (eyes_open): two eye shapes centered on the face; **CRITICAL SCALE RULE — the total eye-pair sprite width MUST be 55–65 % of the head oval width, NEVER wider than the head and NEVER oversized**. Provide a matching eyes_closed layer at the same size.
- Mouth layer (mouth_closed): a closed-mouth shape centered horizontally on the face; **width MUST be ~25 % of head width — small and subtle, never wider than 30 %**. Provide a matching mouth_open layer at the same scale.
- Hair: draw hair_back behind the head oval and hair_front overlapping the top/sides of the head.

LAYER ORDER (back → front)
hair_back → hips → thigh_l → thigh_r → leg_l → leg_r → body → arm_l → arm_r → head → eyes_closed / eyes_open → mouth_closed / mouth_open → hair_front

BACKGROUND & LAYOUT RULES
- ZERO text, ZERO labels, ZERO captions, ZERO letters or numbers anywhere in the image.
- Arrange parts in 3 clear horizontal rows with generous spacing (~30 px gaps) between parts:
  • **Row 1 (Core):** blank faceless head (ending at mid-neck), body torso (no arms), hips shorts/waist (fabric shorts ONLY, no extra lower thigh skin hanging below the leg openings).
  • **Row 2 (Limbs):** arm_l, arm_r (with rounded shoulder caps), thigh_l, thigh_r (no kneecap), leg_l, leg_r (with kneecap + shoes).
  • **Row 3 (Hair & Face):** hair_front, hair_back, eyes_open, eyes_closed, mouth_closed, mouth_open (strictly matching head face width).
- Single PNG on the ${bg.trim() || DEFAULT_BG} background (no transparency in the PNG itself — the cutter will remove it).`;
}

export function PromptGenerator() {
  const [character, setCharacter] = useState('');
  const [style, setStyle] = useState(DEFAULT_STYLE);
  const [bg, setBg] = useState(DEFAULT_BG);
  const [copied, setCopied] = useState(false);

  const prompt = buildPrompt(character, style, bg);

  const handleCopy = () => {
    navigator.clipboard.writeText(prompt).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="prompt-generator" style={{ padding: '1.5rem', maxWidth: 760 }}>
      <h2 style={{ marginTop: 0 }}>Sprite-Sheet Prompt Generator</h2>
      <p style={{ color: '#888', marginTop: 0, marginBottom: '1.25rem' }}>
        Fill in the optional fields below, then copy the complete Nano Banana 3 Live2D prompt.
      </p>

      <label style={labelStyle}>
        Character description / outfit
        <textarea
          rows={2}
          placeholder="e.g. a cheerful red-haired girl in a sailor-uniform blazer"
          value={character}
          onChange={e => setCharacter(e.target.value)}
          style={inputStyle}
        />
      </label>

      <label style={labelStyle}>
        Art style
        <input
          type="text"
          value={style}
          onChange={e => setStyle(e.target.value)}
          style={inputStyle}
        />
      </label>

      <label style={labelStyle}>
        Chroma background colour
        <input
          type="text"
          value={bg}
          onChange={e => setBg(e.target.value)}
          style={inputStyle}
        />
      </label>

      <div style={{ position: 'relative', marginTop: '1rem' }}>
        <pre style={preStyle}>{prompt}</pre>
        <button
          onClick={handleCopy}
          style={{
            position: 'absolute',
            top: 10,
            right: 10,
            padding: '0.35rem 0.9rem',
            background: copied ? '#2a7a2a' : '#4a4a4a',
            color: '#fff',
            border: 'none',
            borderRadius: 4,
            cursor: 'pointer',
            fontSize: '0.82rem',
            transition: 'background 0.2s',
          }}
        >
          {copied ? '✓ Copied!' : 'Copy Prompt'}
        </button>
      </div>
    </div>
  );
}

const labelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.3rem',
  marginBottom: '0.9rem',
  fontSize: '0.88rem',
  color: '#ccc',
};

const inputStyle: React.CSSProperties = {
  background: '#1e1e1e',
  color: '#eee',
  border: '1px solid #444',
  borderRadius: 4,
  padding: '0.4rem 0.6rem',
  fontSize: '0.88rem',
  resize: 'vertical',
  width: '100%',
  boxSizing: 'border-box',
};

const preStyle: React.CSSProperties = {
  background: '#151515',
  border: '1px solid #333',
  borderRadius: 6,
  padding: '1rem 1rem 1rem 1rem',
  paddingRight: '6rem',
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-word',
  fontSize: '0.78rem',
  color: '#c8c8c8',
  lineHeight: 1.6,
  maxHeight: 400,
  overflowY: 'auto',
};
