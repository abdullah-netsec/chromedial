import { createDefaultPresets, CURATED_BAND_STATIONS } from '../data/curatedStations';
import type { BandId, PresetMap, RadioStation, SkinId } from '../types/radio';

const STORAGE_KEY = 'chromedial_state_v2';

export interface PersistedRadioState {
  skin: SkinId;
  band: BandId;
  frequencies: Record<BandId, number>;
  volume: number;
  loudness: boolean;
  staticEnabled: boolean;
  presets: PresetMap;
  bandStations: Record<BandId, RadioStation[]>;
}

export function getDefaultRadioState(): PersistedRadioState {
  return {
    skin: 'chrome74',
    band: 'FM1',
    frequencies: {
      FM1: 88.5,
      FM2: 89.1,
      FM3: 88.9,
      AM: 580,
    },
    volume: 0.72,
    loudness: true,
    staticEnabled: true,
    presets: createDefaultPresets(),
    bandStations: {
      FM1: [...CURATED_BAND_STATIONS.FM1],
      FM2: [...CURATED_BAND_STATIONS.FM2],
      FM3: [...CURATED_BAND_STATIONS.FM3],
      AM: [...CURATED_BAND_STATIONS.AM],
    },
  };
}

export function loadRadioState(): PersistedRadioState {
  const defaults = getDefaultRadioState();
  if (typeof window === 'undefined' || !window.localStorage) return defaults;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedRadioState>;
    return {
      skin: parsed.skin && ['chrome74', 'amber85', 'emerald91'].includes(parsed.skin) ? parsed.skin : defaults.skin,
      band: parsed.band && ['FM1', 'FM2', 'FM3', 'AM'].includes(parsed.band) ? parsed.band : defaults.band,
      frequencies: { ...defaults.frequencies, ...(parsed.frequencies ?? {}) },
      volume: typeof parsed.volume === 'number' ? Math.max(0, Math.min(1, parsed.volume)) : defaults.volume,
      loudness: typeof parsed.loudness === 'boolean' ? parsed.loudness : defaults.loudness,
      staticEnabled: typeof parsed.staticEnabled === 'boolean' ? parsed.staticEnabled : defaults.staticEnabled,
      presets: { ...defaults.presets, ...(parsed.presets ?? {}) },
      bandStations: { ...defaults.bandStations, ...(parsed.bandStations ?? {}) },
    };
  } catch {
    return defaults;
  }
}

export function saveRadioState(state: PersistedRadioState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}
