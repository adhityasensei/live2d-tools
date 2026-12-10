import { AvatarData, AvatarLayer } from './types';

export class MotionEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private avatarData: AvatarData;
  private layerImages: { [key: string]: HTMLImageElement };
  private animationId: number | null = null;
  private startTime: number = 0;
  private lastBlinkTime: number = 0;
  private eyesOpen: boolean = true;
  private headSwayOffset: { x: number; y: number } = { x: 0, y: 0 };
  private hairSwayOffset: { x: number; y: number } = { x: 0, y: 0 };
  private zoom: number = 1.0;
  private panX: number = 0;
  private panY: number = 0;
  private mouthOpen: boolean = false;
  private mouthOpenAmount: number = 0;

  constructor(
    canvas: HTMLCanvasElement,
    avatarData: AvatarData,
    layerImages: { [key: string]: HTMLImageElement },
    zoom: number = 1.0
  ) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.avatarData = avatarData;
    this.layerImages = layerImages;
    this.zoom = zoom;
  }

  updateAvatarData(avatarData: AvatarData) {
    this.avatarData = avatarData;
  }

  setZoom(zoom: number) {
    this.zoom = zoom;
  }

  setPan(panX: number, panY: number) {
    this.panX = panX;
    this.panY = panY;
  }

  setMouthState(isOpen: boolean, openAmount: number) {
    this.mouthOpen = isOpen;
    this.mouthOpenAmount = openAmount;
  }

  start() {
    if (this.animationId !== null) return;
    this.startTime = performance.now();
    this.lastBlinkTime = this.startTime;
    this.animate();
  }

  stop() {
    if (this.animationId !== null) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
  }

  private animate = () => {
    const now = performance.now();
    const elapsed = (now - this.startTime) / 1000;

    this.updateMotion(now, elapsed);
    this.render(elapsed);

    this.animationId = requestAnimationFrame(this.animate);
  };

  private updateMotion(now: number, elapsed: number) {
    const { motion } = this.avatarData;

    // Blinking logic
    if (now - this.lastBlinkTime > motion.blinkIntervalSec * 1000) {
      this.eyesOpen = false;
      setTimeout(() => {
        this.eyesOpen = true;
      }, 150); // Blink duration
      this.lastBlinkTime = now;
    }

    // Head sway (smooth sine wave)
    const swaySpeed = 1.5;
    const swayX = Math.sin(elapsed * swaySpeed) * motion.headSwayDeg * 0.5;
    const swayY = Math.sin(elapsed * swaySpeed * 0.7) * motion.headSwayDeg * 0.3;
    this.headSwayOffset = { x: swayX, y: swayY };

    // Hair sway (lagged behind head)
    const lagFactor = motion.hairLag;
    this.hairSwayOffset.x += (this.headSwayOffset.x - this.hairSwayOffset.x) * lagFactor;
    this.hairSwayOffset.y += (this.headSwayOffset.y - this.hairSwayOffset.y) * lagFactor;
  }

  private render(elapsed: number) {
    const { layers } = this.avatarData;

    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // Sort layers by zIndex
    const sortedLayers = [...layers].sort((a, b) => a.zIndex - b.zIndex);

    // Render each layer with hierarchical transforms
    for (const layer of sortedLayers) {
      // Compute effective visibility FIRST (before checking layer.visible)
      let shouldRender = layer.visible;
      
      // Eyes: force eyes_closed visible when blinking, eyes_open when not
      if (layer.id === 'eyes_closed') {
        shouldRender = !this.eyesOpen;
      } else if (layer.id === 'eyes_open') {
        shouldRender = this.eyesOpen;
      }
      
      // Mouth: force mouth_open visible when talking/open expression, mouth_closed when not
      if (layer.id === 'mouth_open') {
        shouldRender = this.mouthOpen;
      } else if (layer.id === 'mouth_closed') {
        shouldRender = !this.mouthOpen;
      }
      
      if (!shouldRender) continue;

      this.renderLayer(layer, elapsed);
    }

    // Don't draw pivot points while animating
  }

  private renderLayer(layer: AvatarLayer, elapsed: number) {
    const img = this.layerImages[layer.id];
    if (!img) return;

    this.ctx.save();

    // Apply pan and zoom around canvas center
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.ctx.translate(w / 2 + this.panX, h / 2 + this.panY);
    this.ctx.scale(this.zoom, this.zoom);
    this.ctx.translate(-w / 2, -h / 2);

    // Calculate world position based on parent hierarchy
    const worldTransform = this.getWorldTransform(layer, elapsed);

    // Apply transform
    this.ctx.translate(worldTransform.x, worldTransform.y);
    this.ctx.rotate(worldTransform.rotation);
    this.ctx.scale(worldTransform.scaleX, worldTransform.scaleY);

    // Draw image centered on pivot
    const pivotPixelX = layer.width * layer.pivotX;
    const pivotPixelY = layer.height * layer.pivotY;
    
    this.ctx.drawImage(
      img,
      -pivotPixelX,
      -pivotPixelY,
      layer.width,
      layer.height
    );

    this.ctx.restore();
  }

  private getWorldTransform(layer: AvatarLayer, elapsed: number): {
    x: number;
    y: number;
    rotation: number;
    scaleX: number;
    scaleY: number;
  } {
    const { motion } = this.avatarData;
    
    let x = layer.x + layer.width * layer.pivotX;
    let y = layer.y + layer.height * layer.pivotY;
    let rotation = 0;
    let scaleX = layer.scale ?? 1.0;
    let scaleY = layer.scale ?? 1.0;

    // Apply breathing to body
    if (layer.id === 'body') {
      const breathCycle = Math.sin(elapsed * motion.breathSpeed);
      scaleY *= 1 + breathCycle * motion.breathAmp;
      y += breathCycle * motion.breathAmp * 10; // Slight vertical bob
    }

    // Apply mouth lip-sync modulation
    if (layer.id === 'mouth_open' && this.mouthOpen) {
      scaleY *= 0.7 + this.mouthOpenAmount * 0.6;
    }

    // Apply head sway
    if (layer.id === 'head' || layer.parent === 'head') {
      x += this.headSwayOffset.x;
      y += this.headSwayOffset.y;
      
      if (layer.id === 'head') {
        rotation = this.headSwayOffset.x * 0.02; // Slight rotation
      }
    }

    // Apply hair lag
    if (layer.id.includes('hair')) {
      // Keep hair_front tightly locked to head (0 extra lag)
      // while hair_back gets full hairLag for natural flowing
      const hairMultiplier = layer.id === 'hair_front' ? 0.0 : 1.0;
      x += this.hairSwayOffset.x * hairMultiplier;
      y += this.hairSwayOffset.y * hairMultiplier;
    }

    // Apply parent transform recursively
    if (layer.parent) {
      const parentLayer = this.avatarData.layers.find((l) => l.id === layer.parent);
      if (parentLayer) {
        const parentTransform = this.getWorldTransform(parentLayer, elapsed);
        
        // Apply parent's rotation to this layer's position
        const cos = Math.cos(parentTransform.rotation);
        const sin = Math.sin(parentTransform.rotation);
        const relX = x - (parentLayer.x + parentLayer.width * parentLayer.pivotX);
        const relY = y - (parentLayer.y + parentLayer.height * parentLayer.pivotY);
        
        x = parentTransform.x + relX * cos - relY * sin;
        y = parentTransform.y + relX * sin + relY * cos;
        rotation += parentTransform.rotation;
        scaleX *= parentTransform.scaleX;
        scaleY *= parentTransform.scaleY;
      }
    }

    return { x, y, rotation, scaleX, scaleY };
  }
}
