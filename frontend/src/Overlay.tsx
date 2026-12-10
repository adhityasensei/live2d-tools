import { useState, useRef, useEffect } from 'react';
import { AvatarData, LoadedAvatar, computeMouthState } from './types';
import { MotionEngine } from './MotionEngine';

export function Overlay() {
  const [avatarData, setAvatarData] = useState<AvatarData | null>(null);
  const [layerImages, setLayerImages] = useState<{ [key: string]: HTMLImageElement }>({});
  const [currentEmotion, setCurrentEmotion] = useState<string>('neutral');
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const motionEngineRef = useRef<MotionEngine | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);

  // Load avatar from localStorage or default
  useEffect(() => {
    const loadAvatar = async () => {
      // Try to load from localStorage first
      const savedAvatar = localStorage.getItem('overlay_avatar');
      if (savedAvatar) {
        try {
          const data: LoadedAvatar = JSON.parse(savedAvatar);
          setAvatarData(data.avatar);
          
          // Load images
          const imgs: { [key: string]: HTMLImageElement } = {};
          for (const [name, base64] of Object.entries(data.layers)) {
            const img = new Image();
            img.src = `data:image/png;base64,${base64}`;
            await new Promise((resolve) => { img.onload = resolve; });
            imgs[name] = img;
          }
          setLayerImages(imgs);
        } catch (err) {
          console.error('Failed to load saved avatar:', err);
        }
      }
    };

    loadAvatar();
  }, []);

  // Initialize canvas and motion engine
  useEffect(() => {
    if (!avatarData || !canvasRef.current || Object.keys(layerImages).length === 0) return;

    const canvas = canvasRef.current;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    
    motionEngineRef.current = new MotionEngine(canvas, avatarData, layerImages, 1.0);
    motionEngineRef.current.start();

    return () => {
      motionEngineRef.current?.stop();
    };
  }, [avatarData, layerImages]);

  // Connect to WebSocket
  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.hostname}:8000/ws/avatar`;
    
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      
      if (message.type === 'speak') {
        handleSpeak(message.audio_url, message.emotion, message.text);
      }
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    return () => {
      ws.close();
    };
  }, []);

  const handleSpeak = async (audioUrl: string | null, emotion: string, _text: string) => {
    // Apply expression
    if (emotion && emotion !== currentEmotion) {
      applyExpression(emotion);
      setCurrentEmotion(emotion);
    }

    // Play audio with lip-sync
    if (audioUrl) {
      try {
        const audio = new Audio(audioUrl);
        
        if (!audioContextRef.current) {
          audioContextRef.current = new AudioContext();
        }
        
        const audioSource = audioContextRef.current.createMediaElementSource(audio);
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
          
          if (!audio.paused) {
            animFrameRef.current = requestAnimationFrame(updateLipSync);
          }
        };

        audio.onended = () => {
          if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
          motionEngineRef.current?.setMouthState(false, 0);
        };

        await audio.play();
        updateLipSync();
      } catch (err) {
        console.error('Audio playback failed:', err);
      }
    }
  };

  const applyExpression = (emotion: string) => {
    if (!avatarData) return;

    const updates: { [key: string]: { visible: boolean } } = {};
    let motionUpdates = {};

    switch (emotion) {
      case 'happy':
        updates['eyes_open'] = { visible: true };
        updates['mouth_open'] = { visible: true };
        updates['mouth_closed'] = { visible: false };
        motionUpdates = { breathAmp: 0.02, headSwayDeg: 3.0 };
        break;
      case 'surprised':
        updates['eyes_open'] = { visible: true };
        updates['mouth_open'] = { visible: true };
        updates['mouth_closed'] = { visible: false };
        motionUpdates = { breathAmp: 0.025, headSwayDeg: 4.0 };
        break;
      case 'cheer':
        updates['eyes_open'] = { visible: true };
        updates['mouth_open'] = { visible: true };
        updates['mouth_closed'] = { visible: false };
        motionUpdates = { breathAmp: 0.03, breathSpeed: 3.0, headSwayDeg: 5.0 };
        break;
      default: // neutral
        updates['eyes_open'] = { visible: true };
        updates['eyes_closed'] = { visible: false };
        updates['mouth_open'] = { visible: false };
        updates['mouth_closed'] = { visible: true };
        motionUpdates = { breathAmp: 0.015, headSwayDeg: 2.5 };
    }

    const newData = {
      ...avatarData,
      layers: avatarData.layers.map(layer => 
        updates[layer.id] ? { ...layer, ...updates[layer.id] } : layer
      ),
      motion: { ...avatarData.motion, ...motionUpdates }
    };

    setAvatarData(newData);
    motionEngineRef.current?.updateAvatarData(newData);
  };

  return (
    <div style={{
      width: '100vw',
      height: '100vh',
      margin: 0,
      padding: 0,
      overflow: 'hidden',
      background: 'transparent',
    }}>
      <canvas
        ref={canvasRef}
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          background: 'transparent',
        }}
      />
    </div>
  );
}
