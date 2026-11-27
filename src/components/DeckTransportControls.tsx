import React from 'react';
import type { BandId } from '../types/radio';

interface DeckTransportControlsProps {
  powered: boolean;
  band: BandId;
  scanning: boolean;
  staticEnabled: boolean;
  loudness: boolean;
  muted: boolean;
  localActive: boolean;
  localLabel: string;
  gloveboxOpen: boolean;
  stationCount: number;
  onCycleBand: () => void;
  onSeek: (dir: -1 | 1) => void;
  onToggleScan: () => void;
  onToggleStatic: () => void;
  onToggleLoudness: () => void;
  onToggleMute: () => void;
  onToggleLocal: () => void;
  onToggleGlovebox: () => void;
}

export const DeckTransportControls: React.FC<DeckTransportControlsProps> = ({
  powered,
  band,
  scanning,
  staticEnabled,
  loudness,
  muted,
  localActive,
  localLabel,
  gloveboxOpen,
  stationCount,
  onCycleBand,
  onSeek,
  onToggleScan,
  onToggleStatic,
  onToggleLoudness,
  onToggleMute,
  onToggleLocal,
  onToggleGlovebox,
}) => {
  return (
    <div className="transport-strip" role="toolbar" aria-label="Car Stereo Deck Controls">
      <button
        type="button"
        className="rocker-btn"
        onClick={onCycleBand}
        data-testid="band-btn"
        title="Cycle Band (FM1 / FM2 / FM3 / AM)"
      >
        <span className="rocker-label">BAND</span>
        <span className="rocker-sub">{band}</span>
      </button>

      <div className="seek-pair">
        <button
          type="button"
          className="rocker-btn seek-btn"
          onClick={() => onSeek(-1)}
          data-testid="seek-prev-btn"
          title="Seek Previous Station"
        >
          ◄◄ SEEK
        </button>
        <button
          type="button"
          className="rocker-btn seek-btn"
          onClick={() => onSeek(1)}
          data-testid="seek-next-btn"
          title="Seek Next Station"
        >
          SEEK ►►
        </button>
      </div>

      <button
        type="button"
        className={`rocker-btn ${powered && scanning ? 'is-engaged' : ''}`}
        onClick={onToggleScan}
        aria-pressed={powered && scanning}
        data-testid="scan-btn"
        title="Auto-scan stations on current band"
      >
        SCAN
      </button>

      <button
        type="button"
        className={`rocker-btn ${staticEnabled ? 'is-engaged' : ''}`}
        onClick={onToggleStatic}
        aria-pressed={staticEnabled}
        data-testid="static-btn"
        title="Toggle analog tuning static sound"
      >
        STATIC
      </button>

      <button
        type="button"
        className={`rocker-btn ${loudness ? 'is-engaged' : ''}`}
        onClick={onToggleLoudness}
        aria-pressed={loudness}
        data-testid="loud-btn"
        title="Toggle car stereo Loudness boost"
      >
        LOUD
      </button>

      <button
        type="button"
        className={`rocker-btn ${powered && muted ? 'is-engaged warn' : ''}`}
        onClick={onToggleMute}
        aria-pressed={powered && muted}
        data-testid="mute-btn"
        title="Mute audio"
      >
        MUTE
      </button>

      <button
        type="button"
        className={`rocker-btn ${localActive ? 'is-engaged' : ''}`}
        onClick={onToggleLocal}
        aria-pressed={localActive}
        data-testid="local-btn"
        title={`Auto-detect local city radio (${localLabel})`}
      >
        LOCAL
      </button>

      <button
        type="button"
        className={`rocker-btn glovebox-btn ${gloveboxOpen ? 'is-engaged' : ''}`}
        onClick={onToggleGlovebox}
        aria-expanded={gloveboxOpen}
        data-testid="glovebox-btn"
        title="Open Glovebox Worldwide Station Guide"
      >
        <span>GLOVEBOX</span>
        <span className="glovebox-count">{stationCount}</span>
      </button>
    </div>
  );
};
