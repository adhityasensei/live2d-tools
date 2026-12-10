"""
FastAPI backend for live2d-tools.
"""
from fastapi import FastAPI, File, UploadFile, Form
from fastapi.responses import StreamingResponse, JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image
import io
import json
import zipfile
from typing import Optional, Dict, Any
from app.cutter import remove_background, cut_layers
from app.rig import create_avatar_json, DEFAULT_HIERARCHY, DEFAULT_MOTION, auto_assemble_humanoid

app = FastAPI(title="live2d-tools", version="0.2.0")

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
    return {"message": "live2d-tools API — Goal 2 (Rig Editor & Motion)"}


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
        
        # Write avatar.json with Goal 2 schema
        avatar_json = create_avatar_json(layers_data["bounds"])
        zf.writestr("avatar.json", json.dumps(avatar_json, indent=2))
    
    zip_buf.seek(0)
    return StreamingResponse(
        zip_buf,
        media_type="application/zip",
        headers={"Content-Disposition": "attachment; filename=avatar.zip"},
    )


@app.post("/api/load-avatar")
async def api_load_avatar(file: UploadFile = File(...)):
    """Load an existing avatar.zip and return its contents as JSON."""
    zip_bytes = await file.read()
    
    result = {
        "avatar": None,
        "layers": {},
    }
    
    with zipfile.ZipFile(io.BytesIO(zip_bytes), "r") as zf:
        # Read avatar.json
        if "avatar.json" in zf.namelist():
            avatar_data = zf.read("avatar.json")
            result["avatar"] = json.loads(avatar_data)
        
        # Read all layer images as base64
        import base64
        for name in zf.namelist():
            if name.startswith("layers/") and name.endswith(".png"):
                layer_name = name.replace("layers/", "").replace(".png", "")
                img_data = zf.read(name)
                result["layers"][layer_name] = base64.b64encode(img_data).decode("utf-8")
    
    return JSONResponse(result)


@app.post("/api/auto-assemble")
async def api_auto_assemble(avatar: Dict[str, Any]):
    """Auto-assemble humanoid layers with sensible default positions."""
    assembled_layers = auto_assemble_humanoid(avatar["layers"])
    return JSONResponse({
        "layers": assembled_layers,
        "motion": avatar.get("motion", DEFAULT_MOTION.copy()),
    })
