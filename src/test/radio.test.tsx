import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CarRadioUnit } from '../components/CarRadioUnit';
import { CURATED_BAND_STATIONS } from '../data/curatedStations';
import { detectUserLocation } from '../services/locationService';
import { fetchLocalStations, fetchStationsByTag, searchStations } from '../services/radioApi';
import {
  findLockedStation,
  findNextStation,
  nextBand,
  stepFrequency,
} from '../utils/dialMath';

describe('ChromeDial dial math and band logic', () => {
  it('cycles bands in exact order FM1 -> FM2 -> FM3 -> AM -> FM1', () => {
    expect(nextBand('FM1')).toBe('FM2');
    expect(nextBand('FM2')).toBe('FM3');
    expect(nextBand('FM3')).toBe('AM');
    expect(nextBand('AM')).toBe('FM1');
  });

  it('steps FM by 0.2 MHz and AM by 10 kHz with band wraparound', () => {
    expect(stepFrequency(88.5, 1, 'FM1')).toBe(88.7);
    expect(stepFrequency(107.9, 1, 'FM1')).toBe(87.5);
    expect(stepFrequency(87.5, -1, 'FM1')).toBe(107.9);

    expect(stepFrequency(580, 1, 'AM')).toBe(590);
    expect(stepFrequency(1700, 1, 'AM')).toBe(530);
    expect(stepFrequency(530, -1, 'AM')).toBe(1700);
  });

  it('detects station lock within ±0.2 MHz on FM and ±20 kHz on AM', () => {
    const fmStations = CURATED_BAND_STATIONS.FM1;
    // Exact lock on 88.5 MHz (Radio Paradise)
    const exactFm = findLockedStation(88.5, fmStations, 'FM1');
    expect(exactFm.station?.id).toBe('rp-main');
    expect(exactFm.clarity).toBe(1);
    expect(exactFm.signalStrength).toBe(5);

    // Edge lock at +0.2 MHz
    const edgeFm = findLockedStation(88.7, fmStations, 'FM1');
    expect(edgeFm.station?.id).toBe('rp-main');
    expect(edgeFm.clarity).toBeGreaterThanOrEqual(0.55);

    // Between stations -> pure static (no lock)
    const staticFm = findLockedStation(89.9, fmStations, 'FM1');
    expect(staticFm.station).toBeNull();
    expect(staticFm.clarity).toBe(0);

    // AM ±20 kHz lock around 580 kHz
    const amStations = CURATED_BAND_STATIONS.AM;
    expect(findLockedStation(580, amStations, 'AM').station?.id).toBe('am-oldtime');
    expect(findLockedStation(600, amStations, 'AM').station?.id).toBe('am-oldtime');
    expect(findLockedStation(650, amStations, 'AM').station).toBeNull();
  });

  it('seeks forward and backward across band stations cleanly', () => {
    const stations = CURATED_BAND_STATIONS.FM1;
    const next = findNextStation(88.5, stations, 'FM1', 1);
    expect(next?.assignedFreq).toBe(91.3);
    const wrappedPrev = findNextStation(88.5, stations, 'FM1', -1);
    expect(wrappedPrev?.assignedFreq).toBe(106.7);
  });
});

describe('Radio Browser API graceful fallback', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('falls back to curated stations when fetch rejects', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('Network offline')) as unknown as typeof fetch;

    const searchResult = await searchStations({ query: '80s' });
    expect(searchResult.fromFallback).toBe(true);
    expect(searchResult.stations.length).toBeGreaterThan(0);

    const tagResult = await fetchStationsByTag('ambient', 10, 'FM1');
    expect(tagResult.fromFallback).toBe(true);
    expect(tagResult.stations.length).toBeGreaterThan(0);

    const loc = await detectUserLocation();
    expect(loc.source).toBe('timezone');
    expect(loc.countryCode.length).toBe(2);

    const localFallback = await fetchLocalStations(loc.countryCode, loc.city, 'FM1');
    expect(localFallback.fromFallback).toBe(true);
    expect(localFallback.stations.length).toBeGreaterThan(0);
  });

  it('auto-detects city/country from IP endpoint when online', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, city: 'Riyadh', country_code: 'SA', country: 'Saudi Arabia' }),
    }) as unknown as typeof fetch;

    const loc = await detectUserLocation();
    expect(loc).toEqual({
      city: 'Riyadh',
      countryCode: 'SA',
      countryName: 'Saudi Arabia',
      source: 'ip',
    });
  });
});

describe('ChromeDial CarRadioUnit UI interactions', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('powers on, cycles bands, recalls preset on short tap, and saves preset on 1.2s hold', () => {
    render(<CarRadioUnit />);

    // Initially powered off: shows standby clock / prompt
    expect(screen.getByTestId('rds-station-name')).toHaveTextContent(/UNIT OFF/i);

    // Press left power cap
    fireEvent.click(screen.getByRole('button', { name: /VOLUME push button/i }));
    expect(screen.getByTestId('freq-readout')).toHaveTextContent('88.5');
    expect(screen.getByTestId('rds-station-name')).toHaveTextContent(/Radio Paradise/i);

    // Short press preset 3 (94.7 MHz Heart 80s)
    const p3 = screen.getByTestId('preset-btn-3');
    fireEvent.pointerDown(p3);
    act(() => {
      vi.advanceTimersByTime(150);
    });
    fireEvent.pointerUp(p3);
    expect(screen.getByTestId('freq-readout')).toHaveTextContent('94.7');

    // Seek forward to 98.1 MHz (Classic Vinyl HD), then hold preset 2 for 1.2s to store it
    fireEvent.click(screen.getByTestId('seek-next-btn'));
    expect(screen.getByTestId('freq-readout')).toHaveTextContent('98.1');

    const p2 = screen.getByTestId('preset-btn-2');
    fireEvent.pointerDown(p2);
    act(() => {
      vi.advanceTimersByTime(1250);
    });
    fireEvent.pointerUp(p2);

    // Preset 2 button now shows 98.1 and persisted to localStorage
    expect(p2).toHaveTextContent('98.1');
    const saved = JSON.parse(window.localStorage.getItem('chromedial_state_v2') || '{}');
    expect(saved.presets.FM1[1].assignedFreq).toBe(98.1);

    // Cycle bands: FM1 -> FM2 -> FM3 -> AM
    const bandBtn = screen.getByTestId('band-btn');
    fireEvent.click(bandBtn);
    expect(bandBtn).toHaveTextContent('FM2');
    fireEvent.click(bandBtn);
    expect(bandBtn).toHaveTextContent('FM3');
    fireEvent.click(bandBtn);
    expect(bandBtn).toHaveTextContent('AM');
    expect(screen.getByTestId('freq-readout')).toHaveTextContent('580');
  });
});
