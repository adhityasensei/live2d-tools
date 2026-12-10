# live2d-tools — Phased Roadmap

> Work strictly **one goal at a time**. Keep each goal minimal, testable, and usable on its own before starting the next.

## Goal 1 — Layer Cutter & Project Scaffold (MVP)
- Scaffold minimal FastAPI backend (`app/`) + Vite React/TS frontend (`frontend/` with `.npmrc` -> `registry.npmjs.org`).
- Upload a character PNG (or multi-pose sheet) -> remove background cleanly -> split/crop into named transparent PNG layers (`head`, `body`, `hair_back`, `hair_front`, `eyes_open`, `eyes_closed`, `mouth_closed`, `mouth_open`, `arm_l`, `arm_r`) with simple bounding-box / mask adjust controls in the UI.
- Export a portable avatar folder (`layers/*.png` + starter `avatar.json`).
- **Verify:** Smoke test slicing a test PNG into valid transparent RGBA PNGs + `npm run build` passes.

## Goal 2 — 2.5D Rig Editor & Motion Engine
- Define clean `avatar.json` schema: layer z-order, `(pivotX, pivotY)`, parent-child hierarchy (e.g. `eyes`/`mouth`/`hair_front` -> `head` -> `body`), and motion parameters (`breathAmp`, `headSway`, `blinkInterval`, `hairPhysicsLag`).
- Interactive Canvas pivot editor (drag pivot dots + toggle layer visibility/z-order) + live 60fps 2.5D idle animation (breathing, natural blinking, subtle head/hair sway).
- **Verify:** Load exported `avatar.json`, assert schema validity + clean `npm run build`.

## Goal 3 — Audio Lip-Sync & Game Asset Export
- Real-time audio lip-sync using Web Audio API (`AnalyserNode` RMS + basic frequency bands mapping to `mouth_closed` / `mouth_open` / optional `a,i,u,e,o` frames) — works with uploaded `.wav`/`.mp3` (e.g. GPT-SoVITS output) or live microphone.
- Expression presets (`neutral`, `happy`, `surprised`, `cheer`) + one-click transparent WebM (VP9 alpha) / animated WebP loop export for games.
- **Verify:** Smoke test audio-driven mouth state transitions + transparent WebM export check.

## Goal 4 — Desktop AI Assistant Companion Mode
- Local WebSocket / HTTP bridge (`POST /api/speak` or `ws://localhost:<port>/avatar`) accepting `{ audio_url, emotion, text }` from the user's PC AI Assistant (Google API + GPT-SoVITS).
- Chromeless transparent-background view (`/overlay`) ready to run in a frameless desktop window (e.g. Tauri/Electron or browser overlay) on empty desktop space.
- **Verify:** Smoke test triggering speak + emotion via local HTTP/WS and confirming state transitions.

## Out of Scope (Keep Lean)
- No proprietary Live2D Cubism `.moc3` export/SDK.
- No webcam face-tracking / VTuber VTube Studio protocol (focus is AI Assistant + game assets).
