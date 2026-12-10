import React, { useState, useRef, useEffect } from 'react';
import { AvatarData, AvatarLayer, LoadedAvatar, Region, computeMouthState } from './types';
import { MotionEngine } from './MotionEngine';

interface RigEditorProps {
  initialRegions?: Region[];
  initialImageFile?: File;
  rigLoadId?: number;
}

export function RigEditor({ initialRegions, initialImageFile, rigLoadId }: RigEditorProps) {
  const [avatarData, setAvatarData] = useState<AvatarData | null>(null);
  const [layerImages, setLayerImages] = useState<{ [key: string]: HTMLImageElement }>({});
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [editMode, setEditMode] = useState<'layer' | 'pivot'>('layer');
  const [isDragging, setIsDragging] = useState(false);
  const [zoom, setZoom] = useState(1.0);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [isPanning, setIsPanning] = useState(false);
  const [panStartPos, setPanStartPos] = useState<{ x: number; y: number } | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [isMicActive, setIsMicActive] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [showPivots, setShowPivots] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const motionEngineRef = useRef<MotionEngine | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const animFrameRef = useRef<number | null>(null);

  useEffect(() => {
    if (initialRegions && initialImageFile && rigLoadId !== undefined && rigLoadId > 0) {
      loadFromCutter(initialRegions, initialImageFile);
    }
  }, [rigLoadId]);

  // Keyboard arrow-key nudge
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Track space key for panning
      if (e.key === ' ' && !spacePressed) {
        setSpacePressed(true);
        e.preventDefault();
        return;
      }

      // Skip if focus is in an input/select/textarea
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA') {
        return;
      }

      if (!selectedLayerId || !avatarData) return;

      const isArrowKey = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key);
      if (!isArrowKey) return;

      e.preventDefault();

      const delta = e.shiftKey ? 5 : 1;

      setAvatarData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          layers: prev.layers.map((layer) => {
            if (layer.id !== selectedLayerId) return layer;

            if (editMode === 'pivot') {
              // Move pivot by 0.01 (or 0.05 with Shift)
              const pivotDelta = e.shiftKey ? 0.05 : 0.01;
              let newPivotX = layer.pivotX;
              let newPivotY = layer.pivotY;

              if (e.key === 'ArrowLeft') newPivotX = Math.max(0, layer.pivotX - pivotDelta);
              if (e.key === 'ArrowRight') newPivotX = Math.min(1, layer.pivotX + pivotDelta);
              if (e.key === 'ArrowUp') newPivotY = Math.max(0, layer.pivotY - pivotDelta);
              if (e.key === 'ArrowDown') newPivotY = Math.min(1, layer.pivotY + pivotDelta);

              return { ...layer, pivotX: newPivotX, pivotY: newPivotY };
            } else {
              // Move layer position by delta pixels
              let newX = layer.x;
              let newY = layer.y;

              if (e.key === 'ArrowLeft') newX -= delta;
              if (e.key === 'ArrowRight') newX += delta;
              if (e.key === 'ArrowUp') newY -= delta;
              if (e.key === 'ArrowDown') newY += delta;

              return { ...layer, x: newX, y: newY };
            }
          }),
        };
      });
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        setSpacePressed(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [selectedLayerId, avatarData, editMode, spacePressed]);

  const loadFromCutter = async (regions: Region[], imageFile: File) => {
    setLoadError(null);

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

    if (!response.ok) {
      setLoadError(`Failed to cut layers: ${response.status} ${response.statusText}`);
      return;
    }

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
    motionEngineRef.current.setPan(panX, panY);
    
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
          // Redraw static view in ascending zIndex order
          const sortedLayers = [...avatarData.layers].sort((a, b) => a.zIndex - b.zIndex);
          for (const layer of sortedLayers) {
            if (!layer.visible) continue;
            const img = layerImages[layer.id];
            if (img) {
              ctx.save();
              
              // Apply pan and zoom around canvas center
              const w = canvas.width;
              const h = canvas.height;
              ctx.translate(w / 2 + panX, h / 2 + panY);
              ctx.scale(zoom, zoom);
              ctx.translate(-w / 2, -h / 2);
              
              // Apply layer scale (centered around pivot, matching MotionEngine.ts)
              const scale = layer.scale ?? 1.0;
              const pivotX = layer.x + layer.width * layer.pivotX;
              const pivotY = layer.y + layer.height * layer.pivotY;
              
              ctx.translate(pivotX, pivotY);
              ctx.scale(scale, scale);
              ctx.translate(-pivotX, -pivotY);
              
              ctx.drawImage(img, layer.x, layer.y, layer.width, layer.height);
              ctx.restore();
            }
          }
          // Draw pivots (only if showPivots is true)
          if (showPivots) {
            ctx.save();
            const w = canvas.width;
            const h = canvas.height;
            ctx.translate(w / 2 + panX, h / 2 + panY);
            ctx.scale(zoom, zoom);
            ctx.translate(-w / 2, -h / 2);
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
    }
  }, [avatarData, zoom, panX, panY, isPlaying, layerImages, showPivots]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current || !avatarData) return;

    // Start panning if space is held or on empty canvas
    if (spacePressed) {
      setIsPanning(true);
      setPanStartPos({ x: e.clientX - panX, y: e.clientY - panY });
      return;
    }

    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const canvasX = (e.clientX - rect.left) * (canvas.width / rect.width);
    const canvasY = (e.clientY - rect.top) * (canvas.height / rect.height);
    
    // Transform to world coordinates (accounting for pan and zoom)
    const w = canvas.width;
    const h = canvas.height;
    const x = (canvasX - w / 2 - panX) / zoom + w / 2;
    const y = (canvasY - h / 2 - panY) / zoom + h / 2;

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
        // Layer mode: check layer bounds with alpha test
        if (x >= layer.x && x <= layer.x + layer.width &&
            y >= layer.y && y <= layer.y + layer.height) {
          
          // Test pixel alpha for transparent parts (e.g., hair_front face cutout)
          const img = layerImages[layer.id];
          if (img) {
            const localX = Math.floor(x - layer.x);
            const localY = Math.floor(y - layer.y);
            
            // Create 1x1 offscreen canvas for pixel test
            const testCanvas = document.createElement('canvas');
            testCanvas.width = 1;
            testCanvas.height = 1;
            const testCtx = testCanvas.getContext('2d');
            if (testCtx) {
              testCtx.drawImage(img, localX, localY, 1, 1, 0, 0, 1, 1);
              const pixel = testCtx.getImageData(0, 0, 1, 1).data;
              const alpha = pixel[3];
              
              // If alpha > 15, this pixel is opaque enough to select
              if (alpha > 15) {
                setSelectedLayerId(layer.id);
                setIsDragging(true);
                return;
              }
              // Otherwise, continue checking layers below (for hair_front cutouts)
            }
          }
        }
      }
    }

    // No layer hit, start panning on empty canvas
    setIsPanning(true);
    setPanStartPos({ x: e.clientX - panX, y: e.clientY - panY });
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current || !avatarData) return;

    // Handle panning
    if (isPanning && panStartPos) {
      setPanX(e.clientX - panStartPos.x);
      setPanY(e.clientY - panStartPos.y);
      return;
    }

    if (!isDragging || !selectedLayerId) return;

    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const canvasX = (e.clientX - rect.left) * (canvas.width / rect.width);
    const canvasY = (e.clientY - rect.top) * (canvas.height / rect.height);
    
    // Transform to world coordinates (accounting for pan and zoom)
    const w = canvas.width;
    const h = canvas.height;
    const x = (canvasX - w / 2 - panX) / zoom + w / 2;
    const y = (canvasY - h / 2 - panY) / zoom + h / 2;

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
    setIsPanning(false);
    setPanStartPos(null);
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

  // Audio lip-sync functions
  const startAudioAnalysis = (audioSource: MediaElementAudioSourceNode | MediaStreamAudioSourceNode) => {
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContext();
    }
    
    const analyser = audioContextRef.current.createAnalyser();
    analyser.fftSize = 256;
    audioSource.connect(analyser);
    analyser.connect(audioContextRef.current.destination);
    analyserRef.current = analyser;

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    
    const updateLipSync = () => {
      if (!analyserRef.current || !motionEngineRef.current) return;
      
      analyserRef.current.getByteFrequencyData(dataArray);
      const rms = Math.sqrt(dataArray.reduce((sum, val) => sum + val * val, 0) / dataArray.length) / 255;
      
      const mouthState = computeMouthState(rms, 0.02);
      motionEngineRef.current.setMouthState(mouthState.isOpen, mouthState.openAmount);
      
      if (isAudioPlaying || isMicActive) {
        animFrameRef.current = requestAnimationFrame(updateLipSync);
      }
    };
    
    updateLipSync();
  };

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAudioFile(file);
  };

  const handlePlayAudio = async () => {
    if (!audioFile || !audioContextRef.current) {
      audioContextRef.current = new AudioContext();
    }
    
    if (!audioElementRef.current) {
      audioElementRef.current = new Audio(URL.createObjectURL(audioFile!));
    }
    
    const audioSource = audioContextRef.current!.createMediaElementSource(audioElementRef.current);
    startAudioAnalysis(audioSource);
    
    audioElementRef.current.play();
    setIsAudioPlaying(true);
    
    audioElementRef.current.onended = () => {
      setIsAudioPlaying(false);
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  };

  const handleStopAudio = () => {
    if (audioElementRef.current) {
      audioElementRef.current.pause();
      audioElementRef.current.currentTime = 0;
    }
    setIsAudioPlaying(false);
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
  };

  const handleToggleMic = async () => {
    if (isMicActive) {
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach(track => track.stop());
      }
      setIsMicActive(false);
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micStreamRef.current = stream;
        
        if (!audioContextRef.current) {
          audioContextRef.current = new AudioContext();
        }
        
        const micSource = audioContextRef.current.createMediaStreamSource(stream);
        startAudioAnalysis(micSource);
        setIsMicActive(true);
      } catch (err) {
        console.error('Microphone access denied:', err);
      }
    }
  };

  // Expression presets
  const applyExpression = (preset: 'neutral' | 'happy' | 'surprised' | 'cheer') => {
    if (!avatarData) return;

    const updates: { [key: string]: Partial<AvatarLayer> } = {};

    switch (preset) {
      case 'neutral':
        updates['eyes_open'] = { visible: true };
        updates['eyes_closed'] = { visible: false };
        updates['mouth_open'] = { visible: false };
        updates['mouth_closed'] = { visible: true };
        setAvatarData(prev => prev ? { ...prev, motion: { ...prev.motion, breathAmp: 0.015, headSwayDeg: 2.5 } } : prev);
        break;
      case 'happy':
        updates['eyes_open'] = { visible: true };
        updates['mouth_open'] = { visible: true };
        updates['mouth_closed'] = { visible: false };
        setAvatarData(prev => prev ? { ...prev, motion: { ...prev.motion, breathAmp: 0.02, headSwayDeg: 3.0 } } : prev);
        break;
      case 'surprised':
        updates['eyes_open'] = { visible: true };
        updates['mouth_open'] = { visible: true };
        updates['mouth_closed'] = { visible: false };
        setAvatarData(prev => prev ? { ...prev, motion: { ...prev.motion, breathAmp: 0.025, headSwayDeg: 3.0 } } : prev);
        break;
      case 'cheer':
        updates['eyes_open'] = { visible: true };
        updates['mouth_open'] = { visible: true };
        updates['mouth_closed'] = { visible: false };
        setAvatarData(prev => prev ? { ...prev, motion: { ...prev.motion, breathAmp: 0.03, breathSpeed: 3.0, headSwayDeg: 3.5 } } : prev);
        break;
    }

    setAvatarData(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        layers: prev.layers.map(layer => updates[layer.id] ? { ...layer, ...updates[layer.id] } : layer)
      };
    });
  };

  // WebM export
  const handleExportWebM = async () => {
    if (!canvasRef.current || !motionEngineRef.current) return;

    const canvas = canvasRef.current;
    const stream = canvas.captureStream(30);
    
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') 
      ? 'video/webm;codecs=vp9' 
      : 'video/webm';
    
    const mediaRecorder = new MediaRecorder(stream, { mimeType });
    const chunks: Blob[] = [];

    mediaRecorder.ondataavailable = (e) => chunks.push(e.data);
    mediaRecorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'avatar_loop.webm';
      a.click();
      URL.revokeObjectURL(url);
      setIsRecording(false);
    };

    setIsRecording(true);
    setIsPlaying(true);
    motionEngineRef.current.start();
    mediaRecorder.start();

    setTimeout(() => {
      mediaRecorder.stop();
      motionEngineRef.current?.stop();
      setIsPlaying(false);
    }, 3000);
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

  const handleSaveToOverlay = () => {
    if (!avatarData) return;

    // Convert layer images to base64
    const layersBase64: { [key: string]: string } = {};
    for (const [name, img] of Object.entries(layerImages)) {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      layersBase64[name] = canvas.toDataURL('image/png').split(',')[1];
    }

    const overlayData = {
      avatar: avatarData,
      layers: layersBase64,
    };

    localStorage.setItem('overlay_avatar', JSON.stringify(overlayData));
    alert('Avatar saved! Open /overlay in a new window.');
  };

  const selectedLayer = avatarData?.layers.find((l) => l.id === selectedLayerId);
  const availableParents = avatarData?.layers.map((l) => l.id) || [];

  return (
    <div className="container">
      <div className="sidebar">
        <section className="section">
          <h2>Load Avatar</h2>
          <input type="file" accept=".zip" onChange={handleLoadZip} />
          {loadError && (
            <p style={{ color: '#f44', fontSize: '0.85rem', marginTop: '0.5rem' }}>
              {loadError}
            </p>
          )}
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
                      <span className="layer-name">{layer.id}</span>
                      <div className="layer-actions">
                        <label className="checkbox-label" style={{ gap: 0 }}>
                          <input
                            type="checkbox"
                            checked={layer.visible}
                            onChange={(e) => updateLayer(layer.id, { visible: e.target.checked })}
                            onClick={(e) => e.stopPropagation()}
                          />
                        </label>
                      </div>
                    </div>
                  ))}
              </div>
            </section>

            {selectedLayer && (
              <section className="section">
                <h2>Layer: {selectedLayer.id}</h2>
                <label>
                  Z-Index
                  <input
                    type="number"
                    value={selectedLayer.zIndex}
                    onChange={(e) => updateLayer(selectedLayer.id, { zIndex: Number(e.target.value) })}
                  />
                </label>
                <label>
                  Parent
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
                        <option key={id} value={id}>{id}</option>
                      ))}
                  </select>
                </label>
                <label>
                  Pivot
                  <span style={{ fontSize: 11, color: 'var(--text-dim)', fontVariantNumeric: 'tabular-nums' }}>
                    X {selectedLayer.pivotX.toFixed(2)} · Y {selectedLayer.pivotY.toFixed(2)}
                  </span>
                </label>
                <label>
                  Scale
                  <div className="value-row">
                    <input
                      type="range" min="0.10" max="2.00" step="0.01"
                      value={selectedLayer.scale ?? 1.0}
                      onChange={(e) => updateLayer(selectedLayer.id, { scale: Number(e.target.value) })}
                    />
                    <input
                      type="number" min="0.10" max="3.00" step="0.01"
                      style={{ width: 62, textAlign: 'right' }}
                      value={Number((selectedLayer.scale ?? 1.0).toFixed(2))}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!Number.isNaN(v) && v > 0) updateLayer(selectedLayer.id, { scale: v });
                      }}
                    />
                  </div>
                </label>
                <p className="hint">Drag pivot crosshair on canvas · Arrow keys nudge</p>
              </section>
            )}

            <section className="section">
              <h2>Expressions</h2>
              <div className="chip-grid">
                <button className="chip" onClick={() => applyExpression('neutral')}>😐 Neutral</button>
                <button className="chip" onClick={() => applyExpression('happy')}>😊 Happy</button>
                <button className="chip" onClick={() => applyExpression('surprised')}>😮 Surprised</button>
                <button className="chip" onClick={() => applyExpression('cheer')}>🎉 Cheer</button>
              </div>
            </section>

            <section className="section">
              <h2>Audio Lip-Sync</h2>
              <input type="file" accept="audio/*" onChange={handleAudioUpload} />
              {audioFile && (
                <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.25rem' }}>
                  <button style={{ flex: 1 }} onClick={handlePlayAudio} disabled={isAudioPlaying}>▶ Play</button>
                  <button style={{ flex: 1 }} onClick={handleStopAudio} disabled={!isAudioPlaying}>⏹ Stop</button>
                </div>
              )}
              <button
                onClick={handleToggleMic}
                className={isMicActive ? 'mic-active' : ''}
              >
                {isMicActive ? '🎤 Stop Mic' : '🎤 Start Mic'}
              </button>
            </section>

            <section className="section">
              <h2>Motion</h2>
              <label>
                Breath Amp
                <div className="value-row">
                  <input type="range" min="0" max="0.05" step="0.001"
                    value={avatarData.motion.breathAmp}
                    onChange={(e) => updateMotion('breathAmp', Number(e.target.value))}
                  />
                  <span className="value-badge">{avatarData.motion.breathAmp.toFixed(3)}</span>
                </div>
              </label>
              <label>
                Breath Speed
                <div className="value-row">
                  <input type="range" min="0.5" max="5" step="0.1"
                    value={avatarData.motion.breathSpeed}
                    onChange={(e) => updateMotion('breathSpeed', Number(e.target.value))}
                  />
                  <span className="value-badge">{avatarData.motion.breathSpeed.toFixed(1)}</span>
                </div>
              </label>
              <label>
                Head Sway
                <div className="value-row">
                  <input type="range" min="0" max="10" step="0.5"
                    value={avatarData.motion.headSwayDeg}
                    onChange={(e) => updateMotion('headSwayDeg', Number(e.target.value))}
                  />
                  <span className="value-badge">{avatarData.motion.headSwayDeg.toFixed(1)}°</span>
                </div>
              </label>
              <label>
                Blink Interval
                <div className="value-row">
                  <input type="range" min="1" max="10" step="0.5"
                    value={avatarData.motion.blinkIntervalSec}
                    onChange={(e) => updateMotion('blinkIntervalSec', Number(e.target.value))}
                  />
                  <span className="value-badge">{avatarData.motion.blinkIntervalSec.toFixed(1)}s</span>
                </div>
              </label>
              <label>
                Hair Lag
                <div className="value-row">
                  <input type="range" min="0" max="0.5" step="0.01"
                    value={avatarData.motion.hairLag}
                    onChange={(e) => updateMotion('hairLag', Number(e.target.value))}
                  />
                  <span className="value-badge">{avatarData.motion.hairLag.toFixed(2)}</span>
                </div>
              </label>
            </section>

            <section className="section">
              <h2>Edit Mode</h2>
              <button className="btn-primary" onClick={handleAutoAssemble}>⚡ Auto-Assemble</button>
              <div className="seg-toggle">
                <button
                  className={editMode === 'layer' ? 'active' : ''}
                  onClick={() => setEditMode('layer')}
                >
                  Move Layer
                </button>
                <button
                  className={editMode === 'pivot' ? 'active' : ''}
                  onClick={() => setEditMode('pivot')}
                >
                  Move Pivot
                </button>
              </div>
              <label>
                Zoom
                <div className="value-row">
                  <input
                    type="range" min="0.5" max="2" step="0.1"
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                  />
                  <span className="value-badge">{zoom.toFixed(1)}×</span>
                  <button
                    onClick={() => { setZoom(1); setPanX(0); setPanY(0); }}
                    title="Reset View"
                    style={{ padding: '2px 6px', fontSize: '11px', flexShrink: 0 }}
                  >
                    ⌂
                  </button>
                </div>
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={showPivots}
                  onChange={(e) => setShowPivots(e.target.checked)}
                />
                Show Pivots
              </label>
            </section>

            <section className="section">
              <h2>Preview</h2>
              <button className="btn-primary" onClick={() => setIsPlaying(!isPlaying)}>
                {isPlaying ? '⏸ Pause' : '▶ Play'}
              </button>
            </section>

            <section className="section">
              <h2>Export</h2>
              <button onClick={handleExport}>Download Rigged Avatar</button>
              <button onClick={handleExportWebM} disabled={isRecording}>
                {isRecording ? '⏺ Recording…' : '🎬 Export WebM (3s)'}
              </button>
              <button onClick={handleSaveToOverlay}>💾 Save to Overlay</button>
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
