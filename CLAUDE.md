# live2d-tools — Project Context & Workspace Rules

> Open-source, lightweight 2.5D avatar layer cutter, JSON rigger, and audio lip-sync player (for PC AI Assistants & 2D/web games). **No proprietary Live2D `.moc3` SDK dependency.**

## 1. Core Purpose & Ecosystem
- **Input:** Multi-pose / character PNG art (e.g. generated via Nano Banana 3 / ComfyUI) or pre-split transparent PNG layers.
- **Output:**
  1. Clean transparent PNG layers (`body`, `head`, `hair_front`, `hair_back`, `eyes_open`, `eyes_closed`, `mouth_closed`, `mouth_open`, `arms`).
  2. Portable `avatar.json` rig manifest (z-order, parent-child hierarchy, pivot points, idle breathing, blink loop, head sway, mouth viseme/amplitude mapping).
  3. Web Canvas preview + transparent WebM/WebP loop export (for games) + local WebSocket/HTTP companion mode for a PC AI Assistant (Google API + GPT-SoVITS TTS).

## 2. Recommended Stack (Keep It Simple)
- **Backend (Python 3.11+ / `uv` + FastAPI):** Image slicing, background removal / matting, auto-pivot estimation, optional FFmpeg WebM/WebP export.
- **Frontend (Vite + React + TypeScript + HTML5 Canvas / PixiJS):** Layer mask/pivot editor, real-time 2.5D bone/layer animation preview, Web Audio API lip-sync player.
- **Work Mac npm rule:** Keep `.npmrc` with `registry=https://registry.npmjs.org/` in the repo root (and any `frontend/` subfolder) so `npm install` never hangs on corporate Artifactory.

## 3. Ponytail Rules (Always Active)
- Solve the task with the **smallest complete change**. No speculative abstractions, no unasked features, no extra dependencies for a few lines of code.
- **No heavy dependencies** (`scipy`, `opencv-python`, `rembg`, `torch`) when `pillow` + `numpy` already solves it in a few lines (e.g. use `PIL.ImageFilter.MinFilter` or `np.roll` for 1px defringe/erosion).
- **Verbose installs:** Whenever installing Python/Node dependencies, pass verbose flags (`uv add -v ...` / `npm install --loglevel=verbose`) so progress logs stay visible and don't appear hung.
- Work **one Goal at a time** from `GOALS.md`. Do not scan unrelated directories.
- Every non-trivial backend/math change must leave one small assert-based smoke test (clean up temporary test outputs afterward).
- Never `git commit` or `git push` unless explicitly asked.
- If a blocker/error repeats more than 2 attempts, STOP and report the exact error instead of looping.
- End every reply with 1–2 lines stating what was skipped/not checked and any risk.
