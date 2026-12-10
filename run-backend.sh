#!/bin/bash
# Run FastAPI backend on port 8000

cd "$(dirname "$0")"
uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
