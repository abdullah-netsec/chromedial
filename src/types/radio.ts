export type BandId = 'FM1' | 'FM2' | 'FM3' | 'AM';

export type SkinId = 'chrome74' | 'amber85' | 'emerald91';

export type PlaybackState = 'off' | 'tuning' | 'buffering' | 'playing' | 'error';

export interface RadioStation {
  id: string;
  name: string;
  url: string;
  favicon?: string;
  country: string;
  tags: string[];
  bitrate: number;
  codec: string;
  assignedFreq: number;
  band?: BandId;
}

export interface BandConfig {
  id: BandId;
  label: string;
  unit: 'MHz' | 'kHz';
  min: number;
  max: number;
  step: number;
  lockTolerance: number;
  decimals: number;
  ticks: number[];
}

export type PresetMap = Record<BandId, (RadioStation | null)[]>;

export interface DialLockResult {
  station: RadioStation | null;
  signalStrength: number; // 0..5 LED bars
  clarity: number; // 0..1 (1 = dead-center locked, 0 = pure static)
  distance: number;
}
