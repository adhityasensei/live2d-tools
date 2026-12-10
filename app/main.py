"""
FastAPI backend for live2d-tools Goal 1: Layer Cutter & Project Scaffold.
"""
from fastapi import FastAPI, File, UploadFile, Form
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image
import io
import json
import zipfile
from typing import Optional
from app.cutter import remove_background, cut_layers

app = FastAPI(title="live2d-tools", version="0.1.0")

# CORS for local frontend dev
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {"message": "live2d-tools API — Goal 1 MVP"}


@app.post("/api/remove-background")
async def api_remove_background(
    file: UploadFile = File(...),
    tolerance: int = Form(30),
):
    """Remove solid-color background via flood-fill from corners."""
    img_bytes = await file.read()
    img = Image.open(io.BytesIO(img_bytes)).convert("RGBA")
    
    result_img = remove_background(img, tolerance=tolerance)
    
    buf = io.BytesIO()
    result_img.save(buf, format="PNG")
    buf.seek(0)
    
    return StreamingResponse(buf, media_type="image/png")


@app.post("/api/cut-layers")
async def api_cut_layers(
    file: UploadFile = File(...),
    regions: str = Form(...),  # JSON string of {name: {x, y, width, height}}
):
    """Cut named layers from an image and return a zip with layers + avatar.json."""
    img_bytes = await file.read()
    img = Image.open(io.BytesIO(img_bytes)).convert("RGBA")
    
    regions_dict = json.loads(regions)
    layers_data = cut_layers(img, regions_dict)
    
    # Build zip in memory
    zip_buf = io.BytesIO()
    with zipfile.ZipFile(zip_buf, "w", zipfile.ZIP_DEFLATED) as zf:
        # Write layer PNGs
        for name, layer_img in layers_data["layers"].items():
            layer_buf = io.BytesIO()
            layer_img.save(layer_buf, format="PNG")
            zf.writestr(f"layers/{name}.png", layer_buf.getvalue())
        
        # Write avatar.json
        avatar_json = {
            "layers": [
                {
                    "name": name,
                    "file": f"layers/{name}.png",
                    "z_order": idx,
                    "pivot": {"x": 0.5, "y": 0.5},
                    "bounds": layers_data["bounds"][name],
                }
                for idx, name in enumerate(layers_data["layers"].keys())
            ]
        }
        zf.writestr("avatar.json", json.dumps(avatar_json, indent=2))
    
    zip_buf.seek(0)
    return StreamingResponse(
        zip_buf,
        media_type="application/zip",
        headers={"Content-Disposition": "attachment; filename=avatar.zip"},
    )
