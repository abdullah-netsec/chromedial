import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CURATED_BAND_STATIONS } from '../data/curatedStations';
import { detectUserLocation, type DetectedLocation } from '../services/locationService';
import { initNativeShell, triggerHaptic } from '../services/nativeBridge';
import { fetchLocalStations } from '../services/radioApi';
import { soundEffects } from '../services/soundEffects';
import { loadRadioState, saveRadioState } from '../services/storage';
import { streamPlayer, type StreamStatus } from '../services/streamPlayer';
import type { BandId, PresetMap, RadioStation, SkinId } from '../types/radio';
import {
  BAND_CONFIGS,
  findLockedStation,
  findNextStation,
  formatFrequency,
  frequencyToPercent,
  nextBand,
  roundForBand,
  snapFrequencyToStep,
  stepFrequency,
} from '../utils/dialMath';
import { AnalogDialDisplay } from './AnalogDialDisplay';
import { DeckTransportControls } from './DeckTransportControls';
import { GloveboxDrawer } from './GloveboxDrawer';
import { PresetButtonsRow } from './PresetButtonsRow';
import { RotaryKnob } from './RotaryKnob';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const SKIN_OPTIONS: { id: SkinId; label: string }[] = [
  { id: 'chrome74', label: "'74 Chrome & Walnut" },
  { id: 'amber85', label: "'85 Euro Amber" },
  { id: 'emerald91', label: "'91 Emerald VFD" },
];

export const CarRadioUnit: React.FC = () => {
  const initial = useMemo(() => loadRadioState(), []);

  const [powered, setPowered] = useState(false);
  const [skin, setSkin] = useState<SkinId>(initial.skin);
  const [band, setBand] = useState<BandId>(initial.band);
  const [frequencies, setFrequencies] = useState<Record<BandId, number>>(initial.frequencies);
  const [volume, setVolume] = useState(initial.volume);
  const [loudness, setLoudness] = useState(initial.loudness);
  const [staticEnabled, setStaticEnabled] = useState(initial.staticEnabled);
  const [muted, setMuted] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [presets, setPresets] = useState<PresetMap>(initial.presets);
  const [bandStations, setBandStations] = useState<Record<BandId, RadioStation[]>>(initial.bandStations);
  const [gloveboxOpen, setGloveboxOpen] = useState(false);
  const [streamStatus, setStreamStatus] = useState<StreamStatus>('idle');
  const [streamMessage, setStreamMessage] = useState<string | undefined>(undefined);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [detectedLocation, setDetectedLocation] = useState<DetectedLocation | null>(null);
  const [localMode, setLocalMode] = useState(false);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentFreq = frequencies[band];
  const currentStations = bandStations[band] ?? CURATED_BAND_STATIONS[band];
  const lock = useMemo(
    () => findLockedStation(currentFreq, currentStations, band),
    [currentFreq, currentStations, band],
  );

  const activePresetIndex = useMemo(() => {
    const list = presets[band];
    const idx = list.findIndex(
      (p) => p && Math.abs(p.assignedFreq - currentFreq) <= BAND_CONFIGS[band].lockTolerance * 0.5,
    );
    return idx >= 0 ? idx : null;
  }, [presets, band, currentFreq]);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage(msg);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 1800);
  }, []);

  // Persist user preferences and station memory
  useEffect(() => {
    saveRadioState({
      skin,
      band,
      frequencies,
      volume,
      loudness,
      staticEnabled,
      presets,
      bandStations,
    });
  }, [skin, band, frequencies, volume, loudness, staticEnabled, presets, bandStations]);

  useEffect(() => {
    void initNativeShell();
  }, []);

  // Auto-detect user's city/country and load local stations onto FM1
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const loc = await detectUserLocation();
      if (cancelled) return;
      setDetectedLocation(loc);

      const res = await fetchLocalStations(loc.countryCode, loc.city, 'FM1', 12);
      if (cancelled || res.fromFallback || res.stations.length === 0) return;

      setBandStations((prev) => ({ ...prev, FM1: res.stations }));
      setPresets((prev) => ({
        ...prev,
        FM1: Array.from({ length: 6 }, (_, i) => res.stations[i] ?? null),
      }));
      setFrequencies((prev) => ({ ...prev, FM1: res.stations[0].assignedFreq }));
      setLocalMode(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Capture PWA install prompt if browser offers it
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const setBandFrequency = useCallback(
    (targetBand: BandId, nextFreq: number) => {
      const snapped = snapFrequencyToStep(nextFreq, targetBand);
      setFrequencies((prev) => ({ ...prev, [targetBand]: snapped }));
    },
    [],
  );

  const handleTogglePower = useCallback(() => {
    soundEffects.unlock();
    soundEffects.playMechanicalButton(true);
    triggerHaptic(true);
    setPowered((prev) => {
      const next = !prev;
      if (!next) {
        setScanning(false);
      }
      return next;
    });
  }, []);

  const handleSeek = useCallback(
    (dir: -1 | 1) => {
      soundEffects.unlock();
      soundEffects.playMechanicalButton(false);
      triggerHaptic(false);
      setPowered(true);
      const next = findNextStation(currentFreq, currentStations, band, dir);
      if (next) {
        setBandFrequency(band, next.assignedFreq);
      } else {
        showToast('NO STATIONS ON BAND');
      }
    },
    [band, currentFreq, currentStations, setBandFrequency, showToast],
  );

  // Sync HTML5 stream player + Web Audio inter-station static
  useEffect(() => {
    if (!powered) {
      streamPlayer.stop();
      soundEffects.setStaticLevel(0, band === 'AM', 0);
      return;
    }

    const effectiveVol = muted ? 0 : Math.min(1, volume * (loudness ? 1.15 : 1));

    if (lock.station) {
      streamPlayer.setVolume(effectiveVol * lock.clarity);
      void streamPlayer.playStation(lock.station);
      const bleedStatic = staticEnabled && !muted ? (1 - lock.clarity) * 0.55 : 0;
      const bufferingStatic = staticEnabled && !muted && streamStatus === 'loading' ? 0.22 : 0;
      soundEffects.setStaticLevel(Math.max(bleedStatic, bufferingStatic), band === 'AM', volume);
    } else {
      streamPlayer.stop();
      const interStatic = staticEnabled && !muted ? 0.72 : 0;
      soundEffects.setStaticLevel(interStatic, band === 'AM', volume);
    }
  }, [powered, lock.station, lock.clarity, band, volume, loudness, muted, staticEnabled, streamStatus]);

  // Bind stream status and Media Session hardware controls
  useEffect(() => {
    streamPlayer.setHandlers({
      onStatusChange: (status, msg) => {
        setStreamStatus(status);
        setStreamMessage(msg);
      },
      onNextStation: () => handleSeek(1),
      onPrevStation: () => handleSeek(-1),
      onTogglePlay: handleTogglePower,
    });
  }, [handleSeek, handleTogglePower]);

  // Auto-scan mode: hops to next station every 4 seconds
  useEffect(() => {
    if (!powered || !scanning) return;
    const id = setInterval(() => {
      const next = findNextStation(frequencies[band], currentStations, band, 1);
      if (next) {
        soundEffects.playKnobTick();
        setBandFrequency(band, next.assignedFreq);
      }
    }, 4000);
    return () => clearInterval(id);
  }, [powered, scanning, band, currentStations, frequencies, setBandFrequency]);

  const handleVolumeSteps = useCallback(
    (steps: number) => {
      soundEffects.unlock();
      soundEffects.playKnobTick();
      if (!powered && steps > 0) {
        setPowered(true);
      }
      setMuted(false);
      setVolume((prev) => Math.max(0, Math.min(1, Math.round((prev + steps * 0.04) * 100) / 100)));
    },
    [powered],
  );

  const handleTuningSteps = useCallback(
    (steps: number) => {
      soundEffects.unlock();
      soundEffects.playKnobTick();
      if (!powered) setPowered(true);
      setScanning(false);
      setFrequencies((prev) => ({
        ...prev,
        [band]: stepFrequency(prev[band], steps, band),
      }));
    },
    [band, powered],
  );

  const handleCycleBand = useCallback(() => {
    soundEffects.unlock();
    soundEffects.playMechanicalButton(true);
    triggerHaptic(true);
    setPowered(true);
    setScanning(false);
    setBand((prev) => nextBand(prev));
  }, []);

  const handleRecallPreset = useCallback(
    (index: number) => {
      soundEffects.unlock();
      soundEffects.playMechanicalButton(true);
      triggerHaptic(true);
      setPowered(true);
      setScanning(false);

      const station = presets[band][index];
      if (!station) {
        showToast(`SLOT ${index + 1} EMPTY — HOLD 1.2s TO STORE`);
        return;
      }

      // Ensure station exists on current band's dial list
      setBandStations((prev) => {
        const list = prev[band] ?? [];
        const exists = list.some((s) => s.id === station.id);
        return exists ? prev : { ...prev, [band]: [...list, station] };
      });
      setBandFrequency(band, station.assignedFreq);
      showToast(`PRESET ${index + 1} · ${formatFrequency(station.assignedFreq, band)}`);
    },
    [band, presets, setBandFrequency, showToast],
  );

  const handleSavePreset = useCallback(
    (index: number) => {
      soundEffects.unlock();
      soundEffects.playPresetSaveBeep();
      triggerHaptic(true);

      const stationToStore: RadioStation = lock.station ?? {
        id: `custom-${band}-${currentFreq}`,
        name: `Manual ${formatFrequency(currentFreq, band)} ${BAND_CONFIGS[band].unit}`,
        url: '',
        country: 'FM',
        tags: ['custom'],
        bitrate: 128,
        codec: 'MP3',
        assignedFreq: currentFreq,
        band,
      };

      if (!lock.station) {
        showToast('TUNE TO A STATION FIRST TO SAVE');
        return;
      }

      setPresets((prev) => {
        const updatedBand = [...prev[band]];
        updatedBand[index] = { ...stationToStore, assignedFreq: roundForBand(stationToStore.assignedFreq, band) };
        return { ...prev, [band]: updatedBand };
      });
      showToast(`MEMO ${index + 1} SAVED: ${stationToStore.name.toUpperCase()}`);
    },
    [band, currentFreq, lock.station, showToast],
  );

  const handleTuneGloveboxStation = useCallback(
    (station: RadioStation) => {
      soundEffects.unlock();
      soundEffects.playMechanicalButton(true);
      triggerHaptic(true);
      setPowered(true);
      setScanning(false);

      const existing = currentStations.find((s) => s.id === station.id || s.url === station.url);
      let targetFreq = existing?.assignedFreq ?? station.assignedFreq;

      if (!existing) {
        // Park it cleanly at an open dial slot or current frequency if clear
        const occupied = new Set(currentStations.map((s) => formatFrequency(s.assignedFreq, band)));
        if (
          targetFreq < BAND_CONFIGS[band].min ||
          targetFreq > BAND_CONFIGS[band].max ||
          occupied.has(formatFrequency(targetFreq, band))
        ) {
          let candidate = snapFrequencyToStep(currentFreq, band);
          for (let tries = 0; tries < 45 && occupied.has(formatFrequency(candidate, band)); tries++) {
            candidate = stepFrequency(candidate, 3, band);
          }
          targetFreq = candidate;
        }
        const parked: RadioStation = { ...station, assignedFreq: targetFreq, band };
        setBandStations((prev) => ({
          ...prev,
          [band]: [...(prev[band] ?? []), parked],
        }));
      }

      setBandFrequency(band, targetFreq);
      showToast(`TUNED TO ${station.name.toUpperCase()}`);
    },
    [band, currentFreq, currentStations, setBandFrequency, showToast],
  );

  const handleAssignGloveboxPreset = useCallback(
    (station: RadioStation, slotIndex: number) => {
      soundEffects.unlock();
      soundEffects.playPresetSaveBeep();
      triggerHaptic(true);

      let targetFreq = station.assignedFreq;
      if (targetFreq < BAND_CONFIGS[band].min || targetFreq > BAND_CONFIGS[band].max) {
        targetFreq = snapFrequencyToStep(88.5 + slotIndex * 3.2, band);
      }
      const parked: RadioStation = { ...station, assignedFreq: targetFreq, band };

      setBandStations((prev) => {
        const list = prev[band] ?? [];
        const exists = list.some((s) => s.id === parked.id);
        return exists ? prev : { ...prev, [band]: [...list, parked] };
      });
      setPresets((prev) => {
        const copy = [...prev[band]];
        copy[slotIndex] = parked;
        return { ...prev, [band]: copy };
      });
      setPowered(true);
      setBandFrequency(band, targetFreq);
      showToast(`SAVED TO P${slotIndex + 1}: ${station.name.toUpperCase()}`);
    },
    [band, setBandFrequency, showToast],
  );

  const handleToggleLocal = useCallback(async () => {
    soundEffects.unlock();
    soundEffects.playMechanicalButton(true);
    triggerHaptic(true);

    if (localMode) {
      setLocalMode(false);
      setBandStations((prev) => ({ ...prev, FM1: [...CURATED_BAND_STATIONS.FM1] }));
      setPresets((prev) => ({
        ...prev,
        FM1: Array.from({ length: 6 }, (_, i) => CURATED_BAND_STATIONS.FM1[i] ?? null),
      }));
      setBand('FM1');
      setBandFrequency('FM1', CURATED_BAND_STATIONS.FM1[0].assignedFreq);
      showToast('CURATED CLASSIC LINEUP');
      return;
    }

    showToast('DETECTING LOCAL CITY...');
    const loc = await detectUserLocation();
    setDetectedLocation(loc);
    const res = await fetchLocalStations(loc.countryCode, loc.city, 'FM1', 12);
    if (!res.fromFallback && res.stations.length > 0) {
      setLocalMode(true);
      setBandStations((prev) => ({ ...prev, FM1: res.stations }));
      setPresets((prev) => ({
        ...prev,
        FM1: Array.from({ length: 6 }, (_, i) => res.stations[i] ?? null),
      }));
      setBand('FM1');
      setBandFrequency('FM1', res.stations[0].assignedFreq);
      setPowered(true);
      showToast(`LOCAL FM: ${loc.city.toUpperCase()}, ${loc.countryCode}`);
    } else {
      showToast(`NO LOCAL HTTPS STREAMS FOR ${loc.city.toUpperCase()}`);
    }
  }, [localMode, setBandFrequency, showToast]);

  // Desktop keyboard shortcuts (ignored when typing in search input)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.key === ' ') {
        e.preventDefault();
        handleTogglePower();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (e.shiftKey) handleSeek(1);
        else handleTuningSteps(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (e.shiftKey) handleSeek(-1);
        else handleTuningSteps(-1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleVolumeSteps(1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleVolumeSteps(-1);
      } else if (e.key >= '1' && e.key <= '6') {
        handleRecallPreset(Number(e.key) - 1);
      } else if (e.key.toLowerCase() === 'b') {
        handleCycleBand();
      } else if (e.key.toLowerCase() === 'g') {
        setGloveboxOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleCycleBand, handleRecallPreset, handleSeek, handleTogglePower, handleTuningSteps, handleVolumeSteps]);

  const volAngle = -135 + volume * 270;
  const tuneAngle = -135 + (frequencyToPercent(currentFreq, band) / 100) * 270;

  return (
    <div className={`dashboard-shell skin-${skin}`}>
      {/* Subtle Top Dashboard Trim & Skin Switcher */}
      <header className="dash-header">
        <div className="brand-badge">
          <span className="brand-chrome-mark">CHROMEDIAL</span>
          <span className="brand-model">DELUXE AUTO STEREO · MODEL CD-74</span>
          {detectedLocation && (
            <span className="location-pill" data-testid="location-pill" title="Auto-detected city">
              📍 {detectedLocation.city.toUpperCase()}, {detectedLocation.countryCode}
            </span>
          )}
        </div>

        <div className="dash-header-tools">
          <div className="skin-switcher" role="group" aria-label="Car Stereo Era Skin">
            {SKIN_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`skin-btn ${skin === opt.id ? 'is-active' : ''}`}
                onClick={() => {
                  soundEffects.playMechanicalButton(false);
                  setSkin(opt.id);
                }}
                data-testid={`skin-${opt.id}`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {installPrompt && (
            <button
              type="button"
              className="install-pwa-btn"
              onClick={() => {
                void installPrompt.prompt();
                setInstallPrompt(null);
              }}
            >
              INSTALL APP
            </button>
          )}
        </div>
      </header>

      {/* Main Car In-Dash Head Unit Chassis */}
      <main className="head-unit-chassis" aria-label="ChromeDial Car Radio Head Unit">
        <div className="chassis-bolts" aria-hidden="true">
          <span className="bolt tl" />
          <span className="bolt tr" />
          <span className="bolt bl" />
          <span className="bolt br" />
        </div>

        <div className="head-unit-grid">
          {/* Left Rotary Knob: Power + Volume */}
          <div className="knob-col left-knob">
            <RotaryKnob
              label="VOLUME"
              subLabel={`${Math.round(volume * 100)}%`}
              pushLabel={powered ? 'OFF' : 'PWR'}
              angleDeg={volAngle}
              active={powered}
              ariaLabel="Power and Volume Knob"
              ariaValueText={`${powered ? 'On' : 'Off'}, Volume ${Math.round(volume * 100)} percent`}
              onRotateSteps={handleVolumeSteps}
              onPush={handleTogglePower}
              testId="volume-knob"
            />
          </div>

          {/* Center Glass Dial, Deck Controls & 6 Preset Plungers */}
          <div className="center-deck">
            <AnalogDialDisplay
              powered={powered}
              band={band}
              frequency={currentFreq}
              stations={currentStations}
              lockedStation={lock.station}
              signalStrength={lock.signalStrength}
              streamStatus={streamStatus}
              streamMessage={streamMessage}
              loudness={loudness}
              muted={muted}
              scanning={scanning}
              staticEnabled={staticEnabled}
              toastMessage={toastMessage}
              onTuneFrequency={(f) => {
                soundEffects.unlock();
                if (!powered) setPowered(true);
                setScanning(false);
                setBandFrequency(band, f);
              }}
            />

            <DeckTransportControls
              powered={powered}
              band={band}
              scanning={scanning}
              staticEnabled={staticEnabled}
              loudness={loudness}
              muted={muted}
              localActive={localMode}
              localLabel={detectedLocation ? `${detectedLocation.city}, ${detectedLocation.countryCode}` : 'Auto'}
              gloveboxOpen={gloveboxOpen}
              stationCount={currentStations.length}
              onCycleBand={handleCycleBand}
              onSeek={handleSeek}
              onToggleScan={() => {
                soundEffects.unlock();
                soundEffects.playMechanicalButton(false);
                if (!powered) setPowered(true);
                setScanning((s) => !s);
              }}
              onToggleStatic={() => {
                soundEffects.unlock();
                soundEffects.playMechanicalButton(false);
                setStaticEnabled((s) => !s);
              }}
              onToggleLoudness={() => {
                soundEffects.unlock();
                soundEffects.playMechanicalButton(false);
                setLoudness((l) => !l);
              }}
              onToggleMute={() => {
                soundEffects.unlock();
                soundEffects.playMechanicalButton(false);
                setMuted((m) => !m);
              }}
              onToggleLocal={() => void handleToggleLocal()}
              onToggleGlovebox={() => {
                soundEffects.unlock();
                soundEffects.playMechanicalButton(false);
                setGloveboxOpen((o) => !o);
              }}
            />

            <PresetButtonsRow
              powered={powered}
              band={band}
              presets={presets[band]}
              activePresetIndex={activePresetIndex}
              onRecallPreset={handleRecallPreset}
              onSavePreset={handleSavePreset}
            />
          </div>

          {/* Right Rotary Knob: Analog Tuning + Quick Seek Push */}
          <div className="knob-col right-knob">
            <RotaryKnob
              label="TUNING"
              subLabel={`${formatFrequency(currentFreq, band)} ${BAND_CONFIGS[band].unit}`}
              pushLabel="SEEK"
              angleDeg={tuneAngle}
              active={Boolean(powered && lock.station)}
              ariaLabel="Analog Tuning Knob"
              ariaValueText={`${formatFrequency(currentFreq, band)} ${BAND_CONFIGS[band].unit}`}
              onRotateSteps={handleTuningSteps}
              onPush={() => handleSeek(1)}
              testId="tuning-knob"
            />
          </div>
        </div>
      </main>

      {/* Collapsible Worldwide Radio Directory */}
      <GloveboxDrawer
        open={gloveboxOpen}
        activeBand={band}
        bandStations={currentStations}
        lockedStationId={powered && lock.station ? lock.station.id : null}
        detectedLocation={detectedLocation}
        onTuneStation={handleTuneGloveboxStation}
        onAssignPreset={handleAssignGloveboxPreset}
        onClose={() => setGloveboxOpen(false)}
      />

      <footer className="dash-footer">
        <span className="shortcut-hints">
          SPACE: Power · ←/→: Tune · Shift+←/→: Seek · ↑/↓: Volume · 1–6: Presets · B: Band · G: Glovebox
        </span>
      </footer>
    </div>
  );
};
