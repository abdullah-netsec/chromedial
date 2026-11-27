import React, { useEffect, useRef, useState } from 'react';
import type { BandId, RadioStation } from '../types/radio';
import {
  BAND_CONFIGS,
  formatFrequency,
  frequencyToPercent,
  percentToFrequency,
} from '../utils/dialMath';
import type { StreamStatus } from '../services/streamPlayer';

interface AnalogDialDisplayProps {
  powered: boolean;
  band: BandId;
  frequency: number;
  stations: RadioStation[];
  lockedStation: RadioStation | null;
  signalStrength: number;
  streamStatus: StreamStatus;
  streamMessage?: string;
  loudness: boolean;
  muted: boolean;
  scanning: boolean;
  staticEnabled: boolean;
  toastMessage: string | null;
  onTuneFrequency: (freq: number) => void;
}

function getClockString(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export const AnalogDialDisplay: React.FC<AnalogDialDisplayProps> = ({
  powered,
  band,
  frequency,
  stations,
  lockedStation,
  signalStrength,
  streamStatus,
  streamMessage,
  loudness,
  muted,
  scanning,
  staticEnabled,
  toastMessage,
  onTuneFrequency,
}) => {
  const scaleRef = useRef<HTMLDivElement | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const [clock, setClock] = useState(getClockString);

  useEffect(() => {
    const id = setInterval(() => setClock(getClockString()), 15000);
    return () => clearInterval(id);
  }, []);

  const cfg = BAND_CONFIGS[band];
  const isAm = band === 'AM';
  const needlePct = frequencyToPercent(frequency, band);

  const tuneFromClientX = (clientX: number) => {
    const el = railRef.current ?? scaleRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    const nextFreq = percentToFrequency(pct, band);
    onTuneFrequency(nextFreq);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!powered) return;
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    tuneFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || !powered) return;
    tuneFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const rdsTitle = (() => {
    if (!powered) return 'UNIT OFF — PRESS LEFT KNOB TO POWER ON';
    if (toastMessage) return toastMessage;
    if (!lockedStation) {
      return staticEnabled ? 'TUNING BETWEEN STATIONS · INTER-STATION STATIC' : 'NO CARRIER · TURN TUNING DIAL TO SEEK';
    }
    if (streamStatus === 'error') {
      return `${lockedStation.name} — ${streamMessage || 'SIGNAL INTERRUPTED'}`;
    }
    if (streamStatus === 'loading') {
      return `LOCKING SIGNAL: ${lockedStation.name}...`;
    }
    return lockedStation.name;
  })();

  const rdsMeta = (() => {
    if (!powered) return `LOCAL TIME ${clock}`;
    if (!lockedStation) return `${cfg.label} · ${stations.length} STATIONS ON BAND`;
    const tags = lockedStation.tags.slice(0, 3).join(' · ').toUpperCase();
    return `${lockedStation.country} · ${lockedStation.codec} ${lockedStation.bitrate}K${tags ? ` · ${tags}` : ''}`;
  })();

  return (
    <div className={`dial-bezel ${powered ? 'is-powered' : 'is-off'}`}>
      <div className="dial-glass">
        <div className="dial-glass-glare" aria-hidden="true" />

        {/* Upper Digital / VFD Status Strip */}
        <div className="dial-top-strip">
          <div className="dial-badges-left">
            <span className={`led-pill ${powered ? 'is-lit' : ''}`}>{cfg.label}</span>
            <span className={`led-pill stereo ${powered && lockedStation && !isAm ? 'is-lit' : ''}`}>
              STEREO
            </span>
            <span className={`led-pill tuned ${powered && lockedStation ? 'is-lit' : ''}`}>
              TUNED
            </span>
          </div>

          <div className="dial-freq-readout" data-testid="freq-readout">
            {powered ? (
              <>
                <span className="freq-digits">{formatFrequency(frequency, band)}</span>
                <span className="freq-unit">{cfg.unit}</span>
              </>
            ) : (
              <>
                <span className="freq-digits standby-clock">{clock}</span>
                <span className="freq-unit">CLK</span>
              </>
            )}
          </div>

          <div className="dial-badges-right">
            <span className={`led-flag ${powered && loudStatus(loudness) ? 'is-lit' : ''}`}>LOUD</span>
            <span className={`led-flag ${powered && scanning ? 'is-lit blink' : ''}`}>SCAN</span>
            <span className={`led-flag warn ${powered && muted ? 'is-lit' : ''}`}>MUTE</span>
            <div className="signal-meter" aria-label={`Signal strength ${signalStrength} of 5`}>
              {[1, 2, 3, 4, 5].map((bar) => (
                <span
                  key={bar}
                  className={`signal-bar ${powered && signalStrength >= bar ? 'is-lit' : ''}`}
                  style={{ height: `${bar * 3 + 3}px` }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Analog Frequency Ruler Scale with Draggable Needle */}
        <div
          ref={scaleRef}
          className="analog-scale-track"
          role="slider"
          aria-label="Analog Radio Frequency Scale"
          aria-valuemin={cfg.min}
          aria-valuemax={cfg.max}
          aria-valuenow={frequency}
          tabIndex={0}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          data-testid="analog-scale"
        >
          {/* FM Scale Row */}
          <div className={`scale-row fm-row ${!isAm ? 'is-active-band' : 'is-dim-band'}`}>
            <span className="scale-band-tag">FM</span>
            <div className="scale-ticks">
              {BAND_CONFIGS.FM1.ticks.map((t) => {
                const pos = frequencyToPercent(Math.min(BAND_CONFIGS.FM1.max, t), 'FM1');
                return (
                  <div key={t} className="scale-tick-mark" style={{ left: `${pos}%` }}>
                    <span className="tick-num">{t}</span>
                    <span className="tick-line major" />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Station Marker Dots along Baseline */}
          <div className="scale-station-dots" aria-hidden="true">
            {stations.map((st) => {
              const pos = frequencyToPercent(st.assignedFreq, band);
              const isNear = lockedStation?.id === st.id;
              return (
                <span
                  key={st.id}
                  className={`station-dot ${isNear && powered ? 'is-locked' : ''}`}
                  style={{ left: `${pos}%` }}
                  title={`${st.name} (${formatFrequency(st.assignedFreq, band)} ${cfg.unit})`}
                />
              );
            })}
          </div>

          {/* AM Scale Row */}
          <div className={`scale-row am-row ${isAm ? 'is-active-band' : 'is-dim-band'}`}>
            <span className="scale-band-tag">AM</span>
            <div className="scale-ticks">
              {BAND_CONFIGS.AM.ticks.map((t) => {
                const pos = frequencyToPercent(t, 'AM');
                return (
                  <div key={t} className="scale-tick-mark" style={{ left: `${pos}%` }}>
                    <span className="tick-line minor" />
                    <span className="tick-num">{t}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Illuminated Physical Tuning Needle */}
          <div ref={railRef} className="dial-needle-rail" aria-hidden="true">
            <div
              className={`dial-needle ${powered ? 'is-lit' : ''}`}
              style={{ left: `${needlePct}%` }}
            >
              <span className="needle-cap" />
              <span className="needle-filament" />
            </div>
          </div>
        </div>

        {/* Lower RDS / Station Info Marquee Strip */}
        <div className="dial-rds-strip">
          <div className="rds-primary" data-testid="rds-station-name">
            {rdsTitle}
          </div>
          <div className="rds-secondary">{rdsMeta}</div>
        </div>
      </div>
    </div>
  );
};

function loudStatus(loudness: boolean): boolean {
  return loudness;
}
