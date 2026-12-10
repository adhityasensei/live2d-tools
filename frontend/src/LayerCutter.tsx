import React, { useState, useRef } from 'react';
import { Region } from './types';

interface LayerCutterProps {
  onSendToRig: (regions: Region[], imageFile: File) => void;
}

const DEFAULT_LAYERS = [
  'head', 'body', 'hips', 'arm_l', 'arm_r',
  'thigh_l', 'thigh_r', 'leg_l', 'leg_r',
  'hair_front', 'hair_back',
  'eyes_open', 'eyes_closed', 'mouth_closed', 'mouth_open',
];

const GUIDE_TIPS = [
  { label: 'Head/Neck', text: 'Bottom edge at mid-neck — no collarbone.' },
  { label: 'Hips/Waist', text: 'Bottom edge at shorts hem — no lower skin.' },
  { label: 'Thighs/Knees', text: 'Thigh ends above knee to avoid doubles.' },
  { label: 'Auto-Trim', text: 'Loose boxes are fine — transparent margin is trimmed.' },
];

export function LayerCutter({ onSendToRig }: LayerCutterProps) {
  const [originalImageFile, setOriginalImageFile] = useState<File | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [bgRemovalTolerance, setBgRemovalTolerance] = useState(30);
  const [regions, setRegions] = useState<Region[]>([]);
  const [availableLayers, setAvailableLayers] = useState<string[]>(DEFAULT_LAYERS);
  const [currentLayer, setCurrentLayer] = useState<string>('head');
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState<{ x: number; y: number } | null>(null);
  const [bgError, setBgError] = useState<string | null>(null);
  const [autoDetectError, setAutoDetectError] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOriginalImageFile(file);
    setImageFile(file);
    setImageUrl(URL.createObjectURL(file));
    setRegions([]);
  };

  const handleRemoveBackground = async () => {
    if (!originalImageFile) return;
    setBgError(null);
    const formData = new FormData();
    formData.append('file', originalImageFile);
    formData.append('tolerance', bgRemovalTolerance.toString());
    const response = await fetch('/api/remove-background', { method: 'POST', body: formData });
    if (!response.ok) {
      setBgError(`Remove background failed: ${response.status}`);
      return;
    }
    const blob = await response.blob();
    const newFile = new File([blob], originalImageFile.name, { type: 'image/png' });
    setImageFile(newFile);
    setImageUrl(URL.createObjectURL(blob));
  };

  const handleResetOriginal = () => {
    if (!originalImageFile) return;
    setImageFile(originalImageFile);
    setImageUrl(URL.createObjectURL(originalImageFile));
  };

  const handleAutoDetect = async () => {
    if (!imageFile) return;
    setAutoDetectError(null);
    const formData = new FormData();
    formData.append('file', imageFile);
    const response = await fetch('/api/auto-detect', { method: 'POST', body: formData });
    if (!response.ok) {
      setAutoDetectError(`Auto-detect failed: ${response.status}`);
      return;
    }
    const data = await response.json();
    const detectedRegions: Region[] = data.regions.map((r: any) => ({
      name: r.name, x: r.x, y: r.y, width: r.width, height: r.height,
    }));
    setRegions(detectedRegions);
    const newLayers = [...DEFAULT_LAYERS];
    detectedRegions.forEach((r) => { if (!newLayers.includes(r.name)) newLayers.push(r.name); });
    setAvailableLayers(newLayers);
    if (detectedRegions.length > 0) setCurrentLayer(detectedRegions[0].name);
  };

  const handleAddLayer = () => {
    const layerName = prompt('Enter custom layer name:');
    if (!layerName?.trim()) return;
    const cleanName = layerName.trim().replace(/\s+/g, '_');
    if (!availableLayers.includes(cleanName)) {
      setAvailableLayers([...availableLayers, cleanName]);
      setCurrentLayer(cleanName);
    }
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) * (canvas.width / rect.width));
    const y = Math.floor((e.clientY - rect.top) * (canvas.height / rect.height));
    setIsDrawing(true);
    setStartPos({ x, y });
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !startPos || !canvasRef.current || !imgRef.current) return;
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) * (canvas.width / rect.width));
    const y = Math.floor((e.clientY - rect.top) * (canvas.height / rect.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(imgRef.current, 0, 0);
    regions.forEach((r) => {
      ctx.strokeStyle = '#00ff00'; ctx.lineWidth = 2;
      ctx.strokeRect(r.x, r.y, r.width, r.height);
      ctx.fillStyle = 'rgba(0,255,0,0.1)'; ctx.fillRect(r.x, r.y, r.width, r.height);
      ctx.fillStyle = '#00ff00'; ctx.font = '14px sans-serif';
      ctx.fillText(r.name, r.x + 4, r.y + 16);
    });
    const w = x - startPos.x, h = y - startPos.y;
    ctx.strokeStyle = '#ff0'; ctx.lineWidth = 2;
    ctx.strokeRect(startPos.x, startPos.y, w, h);
    ctx.fillStyle = 'rgba(255,255,0,0.1)'; ctx.fillRect(startPos.x, startPos.y, w, h);
  };

  const handleCanvasMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !startPos || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) * (canvas.width / rect.width));
    const y = Math.floor((e.clientY - rect.top) * (canvas.height / rect.height));
    const width = x - startPos.x, height = y - startPos.y;
    if (Math.abs(width) > 10 && Math.abs(height) > 10) {
      const newRegion: Region = {
        name: currentLayer,
        x: width > 0 ? startPos.x : x, y: height > 0 ? startPos.y : y,
        width: Math.abs(width), height: Math.abs(height),
      };
      const updated = [...regions.filter((r) => r.name !== currentLayer), newRegion];
      setRegions(updated);
      const drawn = new Set(updated.map((r) => r.name));
      const next = availableLayers.find((l) => !drawn.has(l));
      if (next) setCurrentLayer(next);
    }
    setIsDrawing(false);
    setStartPos(null);
    redrawCanvas();
  };

  const redrawCanvas = () => {
    if (!canvasRef.current || !imgRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(imgRef.current, 0, 0);
    regions.forEach((r) => {
      ctx.strokeStyle = '#00ff00'; ctx.lineWidth = 2;
      ctx.strokeRect(r.x, r.y, r.width, r.height);
      ctx.fillStyle = 'rgba(0,255,0,0.1)'; ctx.fillRect(r.x, r.y, r.width, r.height);
      ctx.fillStyle = '#00ff00'; ctx.font = '14px sans-serif';
      ctx.fillText(r.name, r.x + 4, r.y + 16);
    });
  };

  const handleImageLoad = () => {
    if (!canvasRef.current || !imgRef.current) return;
    const canvas = canvasRef.current;
    canvas.width = imgRef.current.naturalWidth;
    canvas.height = imgRef.current.naturalHeight;
    redrawCanvas();
  };

  React.useEffect(() => {
    if (imageUrl && imgRef.current?.complete) redrawCanvas();
  }, [imageUrl]);

  const handleExport = async () => {
    if (!imageFile || regions.length === 0) return;
    const regionsObj: { [key: string]: any } = {};
    regions.forEach((r) => { regionsObj[r.name] = { x: r.x, y: r.y, width: r.width, height: r.height }; });
    const formData = new FormData();
    formData.append('file', imageFile);
    formData.append('regions', JSON.stringify(regionsObj));
    const response = await fetch('/api/cut-layers', { method: 'POST', body: formData });
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'avatar.zip'; a.click();
    URL.revokeObjectURL(url);
  };

  const handleSendToRig = () => {
    if (!imageFile || regions.length === 0) return;
    onSendToRig(regions, imageFile);
  };

  return (
    <div className="container">
      <div className="sidebar">
        <section className="section">
          <h2>Upload Image</h2>
          <input type="file" accept="image/*" onChange={handleImageUpload} />
        </section>

        {imageUrl && (
          <>
            <section className="section">
              <h2>Remove Background</h2>
              <label>
                Tolerance
                <div className="value-row">
                  <input
                    type="range" min="0" max="100"
                    value={bgRemovalTolerance}
                    onChange={(e) => setBgRemovalTolerance(Number(e.target.value))}
                  />
                  <span className="value-badge">{bgRemovalTolerance}</span>
                </div>
              </label>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button style={{ flex: 1 }} onClick={handleRemoveBackground}>Remove BG</button>
                <button style={{ flex: 1 }} onClick={handleResetOriginal}>Reset</button>
              </div>
              <button onClick={handleAutoDetect}>⚡ Auto-Detect Parts</button>
              {bgError && <p className="error-text">{bgError}</p>}
              {autoDetectError && <p className="error-text">{autoDetectError}</p>}
            </section>

            <section className="section">
              <h2>Define Layers</h2>
              <label>
                Active Layer
                <select value={currentLayer} onChange={(e) => setCurrentLayer(e.target.value)}>
                  {availableLayers.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </label>
              <button onClick={handleAddLayer}>+ Custom Layer</button>
              <p className="hint">Draw a box on the canvas to define a region</p>
              <div className="regions-list">
                {regions.map((r) => (
                  <div key={r.name} className="region-item">
                    <span>{r.name}</span>
                    <button
                      className="btn-danger"
                      onClick={() => setRegions(regions.filter((reg) => reg.name !== r.name))}
                    >✕</button>
                  </div>
                ))}
              </div>
            </section>

            <section className="section">
              <h2>Export</h2>
              <button className="btn-send" onClick={handleSendToRig} disabled={regions.length === 0}>
                Send to Rig Editor →
              </button>
              <button onClick={handleExport} disabled={regions.length === 0}>
                Download avatar.zip
              </button>
            </section>
          </>
        )}
      </div>

      <div className="canvas-container">
        {imageUrl && (
          <>
            {/* Collapsible slicing guide */}
            <div className="guide-bar">
              <button className="guide-toggle" onClick={() => setGuideOpen((o) => !o)}>
                <span style={{ color: '#6366f1', fontWeight: 600 }}>Slicing Guide</span>
                <span className="guide-caret">{guideOpen ? '▲' : '▼'}</span>
              </button>
              {guideOpen && (
                <div className="guide-chips">
                  {GUIDE_TIPS.map((tip) => (
                    <span key={tip.label} className="guide-chip">
                      <strong>{tip.label}:</strong> {tip.text}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="canvas-wrapper">
              <img
                ref={imgRef}
                src={imageUrl}
                alt="Character"
                style={{ display: 'none' }}
                onLoad={handleImageLoad}
              />
              <canvas
                ref={canvasRef}
                className="canvas"
                onMouseDown={handleCanvasMouseDown}
                onMouseMove={handleCanvasMouseMove}
                onMouseUp={handleCanvasMouseUp}
                onMouseLeave={() => {
                  if (isDrawing) { setIsDrawing(false); setStartPos(null); redrawCanvas(); }
                }}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
