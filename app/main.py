"""
FastAPI backend for live2d-tools.
"""
from fastapi import FastAPI, File, UploadFile, Form, WebSocket, WebSocketDisconnect
from fastapi.responses import StreamingResponse, JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image
import io
import json
import zipfile
import asyncio
from typing import Optional, Dict, Any, List
from app.cutter import remove_background, cut_layers, detect_regions
from app.rig import create_avatar_json, DEFAULT_HIERARCHY, DEFAULT_MOTION, auto_assemble_humanoid

app = FastAPI(title="live2d-tools", version="0.4.0")

# CORS for local frontend dev
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# WebSocket connection manager for overlay clients
class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        self.active_connections.remove(websocket)

    async def broadcast(self, message: dict):
        for connection in self.active_connections:
            try:
                await connection.send_json(message)
            except:
                pass

manager = ConnectionManager()


@app.get("/")
def root():
    return {"message": "live2d-tools API — Goal 4 (AI Assistant Companion)"}


@app.websocket("/ws/avatar")
async def websocket_avatar(websocket: WebSocket):
    """WebSocket endpoint for overlay clients to receive speak events."""
    await manager.connect(websocket)
    try:
        while True:
            # Keep connection alive and listen for any client messages
            data = await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)


@app.post("/api/speak")
async def api_speak(request: Dict[str, Any]):
    """
    Broadcast speak event to connected overlay clients.
    
    Accepts: { audio_url?, emotion?, text? }
    """
    audio_url = request.get("audio_url")
    emotion = request.get("emotion", "neutral")
    text = request.get("text", "")
    
    message = {
        "type": "speak",
        "audio_url": audio_url,
        "emotion": emotion,
        "text": text,
    }
    
    await manager.broadcast(message)
    
    return {"status": "ok", "connected_clients": len(manager.active_connections)}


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


@app.post("/api/auto-detect")
async def api_auto_detect(file: UploadFile = File(...)):
    """Auto-detect sprite parts via connected-component analysis."""
    img_bytes = await file.read()
    img = Image.open(io.BytesIO(img_bytes)).convert("RGBA")
    
    regions = detect_regions(img)
    
    return JSONResponse({"regions": regions})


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
