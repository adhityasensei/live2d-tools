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
