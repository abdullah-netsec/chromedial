import type { BandConfig, BandId, DialLockResult, RadioStation } from '../types/radio';

export const BAND_ORDER: BandId[] = ['FM1', 'FM2', 'FM3', 'AM'];

export const BAND_CONFIGS: Record<BandId, BandConfig> = {
  FM1: {
    id: 'FM1',
    label: 'FM 1',
    unit: 'MHz',
    min: 87.5,
    max: 107.9,
    step: 0.2,
    lockTolerance: 0.2,
    decimals: 1,
    ticks: [88, 90, 92, 94, 96, 98, 100, 102, 104, 106, 108],
  },
  FM2: {
    id: 'FM2',
    label: 'FM 2',
    unit: 'MHz',
    min: 87.5,
    max: 107.9,
    step: 0.2,
    lockTolerance: 0.2,
    decimals: 1,
    ticks: [88, 90, 92, 94, 96, 98, 100, 102, 104, 106, 108],
  },
  FM3: {
    id: 'FM3',
    label: 'FM 3',
    unit: 'MHz',
    min: 87.5,
    max: 107.9,
    step: 0.2,
    lockTolerance: 0.2,
    decimals: 1,
    ticks: [88, 90, 92, 94, 96, 98, 100, 102, 104, 106, 108],
  },
  AM: {
    id: 'AM',
    label: 'AM',
    unit: 'kHz',
    min: 530,
    max: 1700,
    step: 10,
    lockTolerance: 20,
    decimals: 0,
    ticks: [530, 700, 900, 1100, 1300, 1500, 1700],
  },
};

export function roundForBand(freq: number, band: BandId): number {
  const { decimals } = BAND_CONFIGS[band];
  const factor = Math.pow(10, decimals);
  return Math.round(freq * factor) / factor;
}

export function snapFrequencyToStep(freq: number, band: BandId): number {
  const cfg = BAND_CONFIGS[band];
  const clamped = Math.min(cfg.max, Math.max(cfg.min, freq));
  const steps = Math.round((clamped - cfg.min) / cfg.step);
  return roundForBand(Math.min(cfg.max, cfg.min + steps * cfg.step), band);
}

export function stepFrequency(freq: number, deltaSteps: number, band: BandId): number {
  const cfg = BAND_CONFIGS[band];
  const raw = freq + deltaSteps * cfg.step;
  if (raw > cfg.max + 1e-6) {
    return cfg.min;
  }
  if (raw < cfg.min - 1e-6) {
    return cfg.max;
  }
  return snapFrequencyToStep(raw, band);
}

export function nextBand(current: BandId): BandId {
  const idx = BAND_ORDER.indexOf(current);
  return BAND_ORDER[(idx + 1) % BAND_ORDER.length];
}

export function formatFrequency(freq: number, band: BandId): string {
  const cfg = BAND_CONFIGS[band];
  return roundForBand(freq, band).toFixed(cfg.decimals);
}

export function frequencyToPercent(freq: number, band: BandId): number {
  const cfg = BAND_CONFIGS[band];
  const pct = ((freq - cfg.min) / (cfg.max - cfg.min)) * 100;
  return Math.min(100, Math.max(0, pct));
}

export function percentToFrequency(percent: number, band: BandId): number {
  const cfg = BAND_CONFIGS[band];
  const clamped = Math.min(100, Math.max(0, percent));
  const raw = cfg.min + (clamped / 100) * (cfg.max - cfg.min);
  return snapFrequencyToStep(raw, band);
}

export function findLockedStation(
  freq: number,
  stations: RadioStation[],
  band: BandId,
): DialLockResult {
  if (stations.length === 0) {
    return { station: null, signalStrength: 0, clarity: 0, distance: Infinity };
  }

  const cfg = BAND_CONFIGS[band];
  let closest: RadioStation | null = null;
  let minDistance = Infinity;

  for (const s of stations) {
    const dist = Math.abs(freq - s.assignedFreq);
    if (dist < minDistance) {
      minDistance = dist;
      closest = s;
    }
  }

  // Float tolerance epsilon so 0.2 MHz comparisons never fail from IEEE 754 noise
  const eps = band === 'AM' ? 0.5 : 0.005;
  if (closest && minDistance <= cfg.lockTolerance + eps) {
    const ratio = Math.min(1, minDistance / cfg.lockTolerance);
    const clarity = Math.max(0.55, Math.min(1, 1 - ratio * 0.45));
    const signalStrength = ratio < 0.25 ? 5 : ratio < 0.65 ? 4 : 3;
    return {
      station: closest,
      signalStrength,
      clarity,
      distance: roundForBand(minDistance, band),
    };
  }

  const fringe = minDistance <= cfg.lockTolerance * 2.2 ? 1 : 0;
  return {
    station: null,
    signalStrength: fringe,
    clarity: 0,
    distance: minDistance,
  };
}

export function findNextStation(
  freq: number,
  stations: RadioStation[],
  band: BandId,
  direction: 1 | -1,
): RadioStation | null {
  if (stations.length === 0) return null;
  const sorted = [...stations].sort((a, b) => a.assignedFreq - b.assignedFreq);
  const eps = band === 'AM' ? 1 : 0.05;

  if (direction === 1) {
    const next = sorted.find((s) => s.assignedFreq > freq + eps);
    return next ?? sorted[0];
  }

  const prev = [...sorted].reverse().find((s) => s.assignedFreq < freq - eps);
  return prev ?? sorted[sorted.length - 1];
}

export function assignStationsToDial(
  stations: Array<Omit<RadioStation, 'assignedFreq'> & { assignedFreq?: number }>,
  band: BandId,
): RadioStation[] {
  if (stations.length === 0) return [];
  const start = band === 'AM' ? 560 : 88.1;
  const end = band === 'AM' ? 1640 : 107.7;
  const total = stations.length;
  const used = new Set<number>();

  return stations.map((station, idx) => {
    const cfg = BAND_CONFIGS[band];
    if (
      typeof station.assignedFreq === 'number' &&
      station.assignedFreq >= cfg.min &&
      station.assignedFreq <= cfg.max &&
      !used.has(station.assignedFreq)
    ) {
      const snapped = snapFrequencyToStep(station.assignedFreq, band);
      used.add(snapped);
      return { ...station, assignedFreq: snapped, band };
    }

    const t = total === 1 ? 0.5 : idx / (total - 1);
    const raw = start + t * (end - start);
    let candidate = snapFrequencyToStep(raw, band);

    // Ensure FM channels sit on odd tenths (88.1, 88.3, 88.5...) like real North American FM dial
    if (band !== 'AM') {
      const tenths = Math.round(candidate * 10);
      if (tenths % 2 === 0) {
        candidate = snapFrequencyToStep(candidate + 0.1, band);
      }
    }

    while (used.has(candidate) && candidate < cfg.max) {
      candidate = stepFrequency(candidate, 1, band);
    }
    used.add(candidate);

    return {
      ...station,
      assignedFreq: candidate,
      band,
    };
  });
}
