import React, { useState } from 'react';
import { CURATED_BAND_STATIONS } from '../data/curatedStations';
import type { DetectedLocation } from '../services/locationService';
import { fetchLocalStations, fetchStationsByTag, searchStations } from '../services/radioApi';
import type { BandId, RadioStation } from '../types/radio';
import { formatFrequency } from '../utils/dialMath';

interface GloveboxDrawerProps {
  open: boolean;
  activeBand: BandId;
  bandStations: RadioStation[];
  lockedStationId: string | null;
  detectedLocation: DetectedLocation | null;
  onTuneStation: (station: RadioStation) => void;
  onAssignPreset: (station: RadioStation, slotIndex: number) => void;
  onClose: () => void;
}

const GENRE_CHIPS = [
  { id: 'curated', label: 'Roadtrip Curated', tag: '' },
  { id: '80s', label: '70s / 80s Retro', tag: '80s' },
  { id: 'rock', label: 'Classic Rock', tag: 'classic rock' },
  { id: 'synthwave', label: 'Night Drive Synth', tag: 'synthwave' },
  { id: 'jazz', label: 'Late Night Jazz', tag: 'jazz' },
  { id: 'classical', label: 'Classical', tag: 'classical' },
  { id: 'country', label: 'Highway Country', tag: 'country' },
  { id: 'lofi', label: 'Lo-Fi / Chill', tag: 'chillout' },
  { id: 'news', label: 'News / Talk', tag: 'news' },
];

export const GloveboxDrawer: React.FC<GloveboxDrawerProps> = ({
  open,
  activeBand,
  bandStations,
  lockedStationId,
  detectedLocation,
  onTuneStation,
  onAssignPreset,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [activeChip, setActiveChip] = useState('curated');
  const [results, setResults] = useState<RadioStation[]>(bandStations);
  const [loading, setLoading] = useState(false);
  const [fromFallback, setFromFallback] = useState(false);

  if (!open) return null;

  const displayList = activeChip === 'curated' && !query.trim() ? bandStations : results;

  const handleLocalChip = async () => {
    setActiveChip('local');
    setLoading(true);
    const cc = detectedLocation?.countryCode || 'US';
    const city = detectedLocation?.city || '';
    const res = await fetchLocalStations(cc, city, activeBand, 24);
    setResults(res.stations);
    setFromFallback(res.fromFallback);
    setLoading(false);
  };

  const handleChipClick = async (chipId: string, tag: string) => {
    setActiveChip(chipId);
    if (chipId === 'curated') {
      setResults(CURATED_BAND_STATIONS[activeBand]);
      setFromFallback(false);
      return;
    }

    setLoading(true);
    const res = await fetchStationsByTag(tag, 24, activeBand);
    setResults(res.stations);
    setFromFallback(res.fromFallback);
    setLoading(false);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      setActiveChip('curated');
      setResults(bandStations);
      return;
    }
    setActiveChip('search');
    setLoading(true);
    const res = await searchStations({ query: query.trim(), limit: 28 });
    setResults(res.stations);
    setFromFallback(res.fromFallback);
    setLoading(false);
  };

  return (
    <section className="glovebox-drawer" aria-label="Glovebox Radio Directory" data-testid="glovebox-drawer">
      <div className="glovebox-header">
        <div>
          <h2 className="glovebox-title">GLOVEBOX STATION GUIDE</h2>
          <p className="glovebox-sub">
            {fromFallback
              ? 'Offline / fallback curated lineup — all stations ready for highway cruising'
              : 'Browse curated classics or search 20,000+ live HTTPS stations worldwide'}
          </p>
        </div>
        <button type="button" className="glovebox-close" onClick={onClose} aria-label="Close Glovebox">
          ✕ CLOSE
        </button>
      </div>

      <form className="glovebox-search-bar" onSubmit={handleSearch}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search worldwide stations (e.g. Tokyo, BBC, Jazz, Synthwave)..."
          aria-label="Search worldwide radio stations"
        />
        <button type="submit" disabled={loading}>
          {loading ? 'SEARCHING...' : 'FIND STATIONS'}
        </button>
      </form>

      <div className="glovebox-chips" role="tablist" aria-label="Radio Genres">
        {detectedLocation && (
          <button
            type="button"
            className={`genre-chip ${activeChip === 'local' ? 'is-selected' : ''}`}
            onClick={() => void handleLocalChip()}
          >
            📍 Local ({detectedLocation.city})
          </button>
        )}
        {GENRE_CHIPS.map((chip) => (
          <button
            key={chip.id}
            type="button"
            className={`genre-chip ${activeChip === chip.id ? 'is-selected' : ''}`}
            onClick={() => void handleChipClick(chip.id, chip.tag)}
          >
            {chip.label}
          </button>
        ))}
      </div>

      <div className="glovebox-list">
        {loading ? (
          <div className="glovebox-empty">Scanning international frequencies...</div>
        ) : displayList.length === 0 ? (
          <div className="glovebox-empty">No stations matched your search. Try another tag or keyword.</div>
        ) : (
          displayList.map((station) => {
            const isLocked = station.id === lockedStationId;
            return (
              <div key={station.id} className={`station-card ${isLocked ? 'is-playing' : ''}`}>
                <div className="station-card-info">
                  <div className="station-card-name">
                    <span className="station-freq-badge">
                      {formatFrequency(station.assignedFreq, activeBand)}
                    </span>
                    <span>{station.name}</span>
                  </div>
                  <div className="station-card-meta">
                    {station.country} · {station.codec} {station.bitrate}kbps
                    {station.tags.length > 0 ? ` · ${station.tags.slice(0, 3).join(', ')}` : ''}
                  </div>
                </div>

                <div className="station-card-actions">
                  <button
                    type="button"
                    className="tune-now-btn"
                    onClick={() => onTuneStation(station)}
                  >
                    {isLocked ? '▶ PLAYING' : 'TUNE IN'}
                  </button>
                  <div className="preset-quick-assign" title="Assign directly to Preset 1-6">
                    {[0, 1, 2, 3, 4, 5].map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        className="mini-slot-btn"
                        onClick={() => onAssignPreset(station, slot)}
                        aria-label={`Save ${station.name} to preset ${slot + 1}`}
                      >
                        P{slot + 1}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
