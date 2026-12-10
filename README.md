# live2d-tools

Lightweight 2.5D avatar layer cutter, JSON rigger, and audio lip-sync player.

## Goal 1 — Layer Cutter & Project Scaffold (MVP) ✓

Minimal FastAPI + React implementation for cutting character images into named transparent PNG layers.

### Features
- Upload character PNG images
- Optional background removal with adjustable tolerance
- Interactive canvas-based region selection for layer cutting
- Export portable `.zip` with `layers/*.png` + `avatar.json`

### Setup

**Backend (Python 3.11+):**
```bash
# Install uv if needed: https://github.com/astral-sh/uv
uv sync
./run-backend.sh
# or: uv run uvicorn app.main:app --reload
```

**Frontend (Node 18+):**
```bash
cd frontend
npm install
./run-frontend.sh
# or: npm run dev
```

Open http://localhost:5173 in your browser. Backend runs on http://localhost:8000.

**Smoke Test:**
```bash
uv run python tests/smoke_cutter.py
```

**Build Verification:**
```bash
cd frontend && npm run build
```

### Usage

1. Upload a character PNG (transparent or solid background)
2. Optionally adjust tolerance and remove background
3. Select layer name from dropdown (head, body, eyes, etc.)
4. Draw bounding boxes on canvas to define regions
5. Click "Download avatar.zip" to export layers/*.png + avatar.json

### Tech Stack
- Backend: FastAPI, Pillow, NumPy
- Frontend: Vite, React, TypeScript, HTML5 Canvas

---

See `GOALS.md` for roadmap. See `CLAUDE.md` for development rules.
