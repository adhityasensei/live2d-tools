export interface Region {
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AvatarLayer {
  id: string;
  file: string;
  zIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  pivotX: number;
  pivotY: number;
  parent: string | null;
  visible: boolean;
  scale?: number;
}

export interface MotionConfig {
  breathAmp: number;
  breathSpeed: number;
  headSwayDeg: number;
  blinkIntervalSec: number;
  hairLag: number;
}

export interface AvatarData {
  layers: AvatarLayer[];
  motion: MotionConfig;
}

export interface LoadedAvatar {
  avatar: AvatarData;
  layers: { [key: string]: string }; // base64 encoded images
}

export interface MouthState {
  isOpen: boolean;
  openAmount: number; // 0..1
}

export function computeMouthState(rms: number, threshold: number = 0.02): MouthState {
  const isOpen = rms > threshold;
  const openAmount = isOpen ? Math.min(1, rms / 0.15) : 0;
  return { isOpen, openAmount };
}
