import React, { useEffect, useRef, useState } from 'react';
import type { BandId, RadioStation } from '../types/radio';
import { formatFrequency } from '../utils/dialMath';

interface PresetButtonsRowProps {
  powered: boolean;
  band: BandId;
  presets: (RadioStation | null)[];
  activePresetIndex: number | null;
  onRecallPreset: (index: number) => void;
  onSavePreset: (index: number) => void;
}

const HOLD_SAVE_MS = 1200;

export const PresetButtonsRow: React.FC<PresetButtonsRowProps> = ({
  powered,
  band,
  presets,
  activePresetIndex,
  onRecallPreset,
  onSavePreset,
}) => {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTriggeredRef = useRef<boolean>(false);
  const activeIndexRef = useRef<number | null>(null);
  const [holdingIndex, setHoldingIndex] = useState<number | null>(null);

  const clearHold = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setHoldingIndex(null);
  };

  useEffect(() => clearHold, []);

  const handlePointerDown = (index: number) => {
    clearHold();
    holdTriggeredRef.current = false;
    activeIndexRef.current = index;
    setHoldingIndex(index);

    timerRef.current = setTimeout(() => {
      holdTriggeredRef.current = true;
      setHoldingIndex(null);
      onSavePreset(index);
    }, HOLD_SAVE_MS);
  };

  const handlePointerUp = (index: number) => {
    const wasTriggered = holdTriggeredRef.current;
    const startedIdx = activeIndexRef.current;
    clearHold();
    activeIndexRef.current = null;

    if (!wasTriggered && startedIdx === index) {
      onRecallPreset(index);
    }
  };

  const handlePointerCancel = () => {
    clearHold();
    activeIndexRef.current = null;
  };

  return (
    <div className="presets-section">
      <div className="presets-engraving">
        <span>STATION MEMORY</span>
        <span className="presets-hint">TAP: RECALL · HOLD 1.2s: STORE</span>
      </div>

      <div className="presets-grid" role="group" aria-label="Radio Station Presets 1 to 6">
        {presets.map((station, idx) => {
          const isDepressed = powered && activePresetIndex === idx;
          const isHolding = holdingIndex === idx;
          const freqLabel = station ? formatFrequency(station.assignedFreq, band) : 'EMPTY';

          return (
            <button
              key={idx}
              type="button"
              className={`preset-plunger ${isDepressed ? 'is-depressed' : ''} ${isHolding ? 'is-holding' : ''}`}
              onPointerDown={() => handlePointerDown(idx)}
              onPointerUp={() => handlePointerUp(idx)}
              onPointerLeave={handlePointerCancel}
              onPointerCancel={handlePointerCancel}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onRecallPreset(idx);
                }
              }}
              aria-pressed={isDepressed}
              aria-label={`Preset ${idx + 1}: ${station ? `${station.name} at ${freqLabel}` : 'Empty slot'}`}
              title={station ? `${station.name} (${freqLabel}) — Hold 1.2s to overwrite` : 'Empty slot — Hold 1.2s to save'}
              data-testid={`preset-btn-${idx + 1}`}
            >
              <span className="plunger-lamp" aria-hidden="true" />
              <span className="plunger-num">{idx + 1}</span>
              <span className="plunger-freq">{freqLabel}</span>
              <span className="plunger-hold-bar" aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </div>
  );
};
