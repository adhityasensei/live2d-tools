import React, { useState, useRef } from 'react';
import { Region } from './types';

interface LayerCutterProps {
  onSendToRig: (regions: Region[], imageFile: File) => void;
}

const DEFAULT_LAYERS = [
  'hair_back',
  'hips',
  'leg_l',
  'leg_r',
  'body',
  'head',
  'eyes_open',
  'eyes_closed',
  'mouth_closed',
  'mouth_open',
  'hair_front',
  'arm_l',
  'arm_r',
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

    const formData = new FormData();
    formData.append('file', originalImageFile);
    formData.append('tolerance', bgRemovalTolerance.toString());

    const response = await fetch('/api/remove-background', {
      method: 'POST',
      body: formData,
    });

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

  const handleAddLayer = () => {
    const layerName = prompt('Enter custom layer name:');
    if (!layerName || layerName.trim() === '') return;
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
      ctx.strokeStyle = '#00ff00';
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x, r.y, r.width, r.height);
      ctx.fillStyle = 'rgba(0, 255, 0, 0.1)';
      ctx.fillRect(r.x, r.y, r.width, r.height);
      ctx.fillStyle = '#00ff00';
      ctx.font = '14px sans-serif';
      ctx.fillText(r.name, r.x + 4, r.y + 16);
    });

    const width = x - startPos.x;
    const height = y - startPos.y;
    ctx.strokeStyle = '#ff0';
    ctx.lineWidth = 2;
    ctx.strokeRect(startPos.x, startPos.y, width, height);
    ctx.fillStyle = 'rgba(255, 255, 0, 0.1)';
    ctx.fillRect(startPos.x, startPos.y, width, height);
  };

  const handleCanvasMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !startPos || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) * (canvas.width / rect.width));
    const y = Math.floor((e.clientY - rect.top) * (canvas.height / rect.height));

    const width = x - startPos.x;
    const height = y - startPos.y;

    if (Math.abs(width) > 10 && Math.abs(height) > 10) {
      const newRegion: Region = {
        name: currentLayer,
        x: width > 0 ? startPos.x : x,
        y: height > 0 ? startPos.y : y,
        width: Math.abs(width),
        height: Math.abs(height),
      };

      setRegions([...regions.filter((r) => r.name !== currentLayer), newRegion]);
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
      ctx.strokeStyle = '#00ff00';
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x, r.y, r.width, r.height);
      ctx.fillStyle = 'rgba(0, 255, 0, 0.1)';
      ctx.fillRect(r.x, r.y, r.width, r.height);
      ctx.fillStyle = '#00ff00';
      ctx.font = '14px sans-serif';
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

  const handleExport = async () => {
    if (!imageFile || regions.length === 0) return;

    const regionsObj: { [key: string]: any } = {};
    regions.forEach((r) => {
      regionsObj[r.name] = { x: r.x, y: r.y, width: r.width, height: r.height };
    });

    const formData = new FormData();
    formData.append('file', imageFile);
    formData.append('regions', JSON.stringify(regionsObj));

    const response = await fetch('/api/cut-layers', {
      method: 'POST',
      body: formData,
    });

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'avatar.zip';
    a.click();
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
          <h2>1. Upload Image</h2>
          <input type="file" accept="image/*" onChange={handleImageUpload} />
        </section>

        {imageUrl && (
          <>
            <section className="section">
              <h2>2. Remove Background</h2>
              <label>
                Tolerance: {bgRemovalTolerance}
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={bgRemovalTolerance}
                  onChange={(e) => setBgRemovalTolerance(Number(e.target.value))}
                />
              </label>
              <button onClick={handleRemoveBackground}>Remove Background</button>
              <button onClick={handleResetOriginal}>Reset Original</button>
            </section>

            <section className="section">
              <h2>3. Define Layers</h2>
              <label>
                Current Layer:
                <select value={currentLayer} onChange={(e) => setCurrentLayer(e.target.value)}>
                  {availableLayers.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <button onClick={handleAddLayer}>+ Add Layer</button>
              <p className="hint">Draw a box on the canvas to define region</p>
              <div className="regions-list">
                {regions.map((r) => (
                  <div key={r.name} className="region-item">
                    <span>{r.name}</span>
                    <button onClick={() => setRegions(regions.filter((reg) => reg.name !== r.name))}>
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </section>

            <section className="section">
              <h2>4. Export or Continue</h2>
              <button onClick={handleSendToRig} disabled={regions.length === 0}>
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
                if (isDrawing) {
                  setIsDrawing(false);
                  setStartPos(null);
                  redrawCanvas();
                }
              }}
            />
          </>
        )}
      </div>
    </div>
  );
}
