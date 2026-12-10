import React, { useState, useRef, useEffect } from 'react';
import { AvatarData, AvatarLayer, LoadedAvatar, Region } from './types';
import { MotionEngine } from './MotionEngine';

interface RigEditorProps {
  initialRegions?: Region[];
  initialImageFile?: File;
}

export function RigEditor({ initialRegions, initialImageFile }: RigEditorProps) {
  const [avatarData, setAvatarData] = useState<AvatarData | null>(null);
  const [layerImages, setLayerImages] = useState<{ [key: string]: HTMLImageElement }>({});
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [editMode, setEditMode] = useState<'layer' | 'pivot'>('layer');
  const [isDragging, setIsDragging] = useState(false);
  const [zoom, setZoom] = useState(1.0);
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const motionEngineRef = useRef<MotionEngine | null>(null);

  useEffect(() => {
    if (initialRegions && initialImageFile) {
      loadFromCutter(initialRegions, initialImageFile);
    }
  }, [initialRegions, initialImageFile]);

  const loadFromCutter = async (regions: Region[], imageFile: File) => {
    const formData = new FormData();
    formData.append('file', imageFile);
    
    const regionsObj: { [key: string]: any } = {};
    regions.forEach((r) => {
      regionsObj[r.name] = { x: r.x, y: r.y, width: r.width, height: r.height };
    });
    formData.append('regions', JSON.stringify(regionsObj));

    const response = await fetch('/api/cut-layers', {
      method: 'POST',
      body: formData,
    });

    const blob = await response.blob();
    await loadAvatarZip(blob);
  };

  const handleLoadZip = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await loadAvatarZip(file);
  };

  const loadAvatarZip = async (zipBlob: Blob) => {
    const formData = new FormData();
    formData.append('file', zipBlob);

    const response = await fetch('/api/load-avatar', {
      method: 'POST',
      body: formData,
    });

    const data: LoadedAvatar = await response.json();
    setAvatarData(data.avatar);

    // Load images
    const imgs: { [key: string]: HTMLImageElement } = {};
    for (const [name, base64] of Object.entries(data.layers)) {
      const img = new Image();
      img.src = `data:image/png;base64,${base64}`;
      await new Promise((resolve) => {
        img.onload = resolve;
      });
      imgs[name] = img;
    }
    setLayerImages(imgs);

    // Initialize canvas
    if (canvasRef.current) {
      const canvas = canvasRef.current;
      canvas.width = 800;
      canvas.height = 800;
    }
  };

  useEffect(() => {
    if (!avatarData || !canvasRef.current || Object.keys(layerImages).length === 0) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Create motion engine
    motionEngineRef.current = new MotionEngine(canvas, avatarData, layerImages, zoom);
    motionEngineRef.current.updateAvatarData(avatarData);

    return () => {
      motionEngineRef.current?.stop();
    };
  }, [avatarData, layerImages, zoom]);

  useEffect(() => {
    if (!motionEngineRef.current || !avatarData) return;
    
    motionEngineRef.current.updateAvatarData(avatarData);
    motionEngineRef.current.setZoom(zoom);
    
    if (isPlaying) {
      // Start animation
      motionEngineRef.current.start();
    } else {
      // Stop and redraw static view
      motionEngineRef.current.stop();
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          // Redraw static view
          const sortedLayers = [...avatarData.layers].sort((a, b) => a.zIndex - b.zIndex);
          for (const layer of sortedLayers) {
            if (!layer.visible) continue;
            const img = layerImages[layer.id];
            if (img) {
              ctx.save();
              ctx.scale(zoom, zoom);
              ctx.drawImage(img, layer.x, layer.y, layer.width, layer.height);
              ctx.restore();
            }
          }
          // Draw pivots
          ctx.save();
          ctx.scale(zoom, zoom);
          sortedLayers.forEach(layer => {
            if (!layer.visible) return;
            const x = layer.x + layer.width * layer.pivotX;
            const y = layer.y + layer.height * layer.pivotY;
            ctx.strokeStyle = '#ff0';
            ctx.lineWidth = 2 / zoom;
            ctx.beginPath();
            ctx.moveTo(x - 10 / zoom, y);
            ctx.lineTo(x + 10 / zoom, y);
            ctx.moveTo(x, y - 10 / zoom);
            ctx.lineTo(x, y + 10 / zoom);
            ctx.stroke();
            ctx.fillStyle = '#ff0';
            ctx.font = `${12 / zoom}px sans-serif`;
            ctx.fillText(layer.id, x + 12 / zoom, y - 5 / zoom);
          });
          ctx.restore();
        }
      }
    }
  }, [avatarData, zoom, isPlaying, layerImages]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current || !avatarData) return;

    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (canvas.height / rect.height);

    // Check if clicking on a layer (reverse order for top-most first)
    const sortedLayers = [...avatarData.layers].sort((a, b) => b.zIndex - a.zIndex);
    
    for (const layer of sortedLayers) {
      if (!layer.visible) continue;
      
      if (editMode === 'pivot') {
        // Pivot mode: check crosshair
        const layerX = layer.x + layer.width * layer.pivotX;
        const layerY = layer.y + layer.height * layer.pivotY;
        const dist = Math.sqrt((x - layerX) ** 2 + (y - layerY) ** 2);
        if (dist < 10) {
          setSelectedLayerId(layer.id);
          setIsDragging(true);
          return;
        }
      } else {
        // Layer mode: check layer bounds
        if (x >= layer.x && x <= layer.x + layer.width &&
            y >= layer.y && y <= layer.y + layer.height) {
          setSelectedLayerId(layer.id);
          setIsDragging(true);
          return;
        }
      }
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDragging || !selectedLayerId || !canvasRef.current || !avatarData) return;

    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (canvas.height / rect.height);

    setAvatarData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        layers: prev.layers.map((layer) => {
          if (layer.id === selectedLayerId) {
            if (editMode === 'pivot') {
              const pivotX = Math.max(0, Math.min(1, (x - layer.x) / layer.width));
              const pivotY = Math.max(0, Math.min(1, (y - layer.y) / layer.height));
              return { ...layer, pivotX, pivotY };
            } else {
              // Move layer position
              const newX = x - layer.width * layer.pivotX;
              const newY = y - layer.height * layer.pivotY;
              return { ...layer, x: newX, y: newY };
            }
          }
          return layer;
        }),
      };
    });
  };
  const handleCanvasMouseUp = () => {
    setIsDragging(false);
  };

  const updateLayer = (id: string, updates: Partial<AvatarLayer>) => {
    setAvatarData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        layers: prev.layers.map((layer) => (layer.id === id ? { ...layer, ...updates } : layer)),
      };
    });
  };

  const updateMotion = (key: string, value: number) => {
    setAvatarData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        motion: { ...prev.motion, [key]: value },
      };
    });
  };

  const handleAutoAssemble = async () => {
    if (!avatarData) return;

    const response = await fetch('/api/auto-assemble', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(avatarData),
    });

    const assembled = await response.json();
    setAvatarData(assembled);
  };

  const handleExport = async () => {
    if (!avatarData) return;

    // Create zip with updated avatar.json
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();

    // Add layer images
    for (const [name, img] of Object.entries(layerImages)) {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      
      const blob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b!), 'image/png')
      );
      zip.file(`layers/${name}.png`, blob);
    }

    // Add avatar.json
    zip.file('avatar.json', JSON.stringify(avatarData, null, 2));

    // Download
    const content = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(content);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'avatar_rigged.zip';
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedLayer = avatarData?.layers.find((l) => l.id === selectedLayerId);
  const availableParents = avatarData?.layers.map((l) => l.id) || [];

  return (
    <div className="container">
      <div className="sidebar">
        <section className="section">
          <h2>Load Avatar</h2>
          <input type="file" accept=".zip" onChange={handleLoadZip} />
        </section>

        {avatarData && (
          <>
            <section className="section">
              <h2>Layers</h2>
              <div className="layers-list">
                {avatarData.layers
                  .sort((a, b) => b.zIndex - a.zIndex)
                  .map((layer) => (
                    <div
                      key={layer.id}
                      className={`layer-item ${selectedLayerId === layer.id ? 'selected' : ''}`}
                      onClick={() => setSelectedLayerId(layer.id)}
                    >
                      <span>{layer.id}</span>
                      <label className="checkbox-label">
                        <input
                          type="checkbox"
                          checked={layer.visible}
                          onChange={(e) => updateLayer(layer.id, { visible: e.target.checked })}
                          onClick={(e) => e.stopPropagation()}
                        />
                        👁
                      </label>
                    </div>
                  ))}
              </div>
            </section>

            {selectedLayer && (
              <section className="section">
                <h2>Layer: {selectedLayer.id}</h2>
                <label>
                  Z-Index: {selectedLayer.zIndex}
                  <input
                    type="number"
                    value={selectedLayer.zIndex}
                    onChange={(e) => updateLayer(selectedLayer.id, { zIndex: Number(e.target.value) })}
                  />
                </label>
                <label>
                  Parent:
                  <select
                    value={selectedLayer.parent || ''}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { parent: e.target.value || null })
                    }
                  >
                    <option value="">None</option>
                    {availableParents
                      .filter((id) => id !== selectedLayer.id)
                      .map((id) => (
                        <option key={id} value={id}>
                          {id}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  Pivot X: {selectedLayer.pivotX.toFixed(2)}
                </label>
                <label>
                  Pivot Y: {selectedLayer.pivotY.toFixed(2)}
                </label>
                <p className="hint">Click and drag pivot crosshair on canvas</p>
              </section>
            )}

            <section className="section">
              <h2>Motion</h2>
              <label>
                Breath Amp: {avatarData.motion.breathAmp.toFixed(3)}
                <input
                  type="range"
                  min="0"
                  max="0.05"
                  step="0.001"
                  value={avatarData.motion.breathAmp}
                  onChange={(e) => updateMotion('breathAmp', Number(e.target.value))}
                />
              </label>
              <label>
                Breath Speed: {avatarData.motion.breathSpeed.toFixed(1)}
                <input
                  type="range"
                  min="0.5"
                  max="5"
                  step="0.1"
                  value={avatarData.motion.breathSpeed}
                  onChange={(e) => updateMotion('breathSpeed', Number(e.target.value))}
                />
              </label>
              <label>
                Head Sway: {avatarData.motion.headSwayDeg.toFixed(1)}°
                <input
                  type="range"
                  min="0"
                  max="10"
                  step="0.5"
                  value={avatarData.motion.headSwayDeg}
                  onChange={(e) => updateMotion('headSwayDeg', Number(e.target.value))}
                />
              </label>
              <label>
                Blink Interval: {avatarData.motion.blinkIntervalSec.toFixed(1)}s
                <input
                  type="range"
                  min="1"
                  max="10"
                  step="0.5"
                  value={avatarData.motion.blinkIntervalSec}
                  onChange={(e) => updateMotion('blinkIntervalSec', Number(e.target.value))}
                />
              </label>
              <label>
                Hair Lag: {avatarData.motion.hairLag.toFixed(2)}
                <input
                  type="range"
                  min="0"
                  max="0.5"
                  step="0.01"
                  value={avatarData.motion.hairLag}
                  onChange={(e) => updateMotion('hairLag', Number(e.target.value))}
                />
              </label>
            </section>

            <section className="section">
              <h2>Edit Mode</h2>
              <button onClick={handleAutoAssemble}>⚡ Auto-Assemble</button>
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button 
                  onClick={() => setEditMode('layer')}
                  style={{ flex: 1, background: editMode === 'layer' ? '#4a90e2' : '#555' }}
                >
                  Move Layer
                </button>
                <button 
                  onClick={() => setEditMode('pivot')}
                  style={{ flex: 1, background: editMode === 'pivot' ? '#4a90e2' : '#555' }}
                >
                  Move Pivot
                </button>
              </div>
              <label>
                Zoom: {zoom.toFixed(1)}x
                <input
                  type="range"
                  min="0.5"
                  max="2"
                  step="0.1"
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                />
              </label>
            </section>

            <section className="section">
              <h2>Preview</h2>
              <button onClick={() => setIsPlaying(!isPlaying)}>
                {isPlaying ? '⏸ Pause' : '▶ Play'}
              </button>
            </section>

            <section className="section">
              <h2>Export</h2>
              <button onClick={handleExport}>Download Rigged Avatar</button>
            </section>
          </>
        )}
      </div>

      <div className="canvas-container">
        <canvas
          ref={canvasRef}
          className="canvas"
          onMouseDown={handleCanvasClick}
          onMouseMove={handleCanvasMouseMove}
          onMouseUp={handleCanvasMouseUp}
          onMouseLeave={handleCanvasMouseUp}
        />
      </div>
    </div>
  );
}
