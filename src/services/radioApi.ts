import { CURATED_BAND_STATIONS } from '../data/curatedStations';
import type { BandId, RadioStation } from '../types/radio';
import { assignStationsToDial } from '../utils/dialMath';

const MIRRORS = [
  'https://de1.api.radio-browser.info',
  'https://fi1.api.radio-browser.info',
  'https://at1.api.radio-browser.info',
];

interface RawRadioBrowserStation {
  stationuuid?: string;
  name?: string;
  url_resolved?: string;
  url?: string;
  favicon?: string;
  countrycode?: string;
  tags?: string;
  bitrate?: number;
  codec?: string;
}

export interface SearchOptions {
  query?: string;
  tag?: string;
  countrycode?: string;
  limit?: number;
}

function normalizeStations(raw: RawRadioBrowserStation[]): Omit<RadioStation, 'assignedFreq'>[] {
  const seen = new Set<string>();
  const normalized: Omit<RadioStation, 'assignedFreq'>[] = [];

  for (const item of raw) {
    const streamUrl = (item.url_resolved || item.url || '').trim();
    if (!streamUrl.startsWith('https://')) continue;
    const cleanName = (item.name || '').trim().replace(/\s+/g, ' ');
    if (!cleanName) continue;

    const dedupeKey = `${cleanName.toLowerCase()}::${streamUrl}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const tags = (item.tags || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 4);

    normalized.push({
      id: item.stationuuid || dedupeKey,
      name: cleanName,
      url: streamUrl,
      favicon: item.favicon && item.favicon.startsWith('https://') ? item.favicon : undefined,
      country: (item.countrycode || 'INTL').toUpperCase(),
      tags,
      bitrate: Number(item.bitrate) || 128,
      codec: (item.codec || 'MP3').toUpperCase(),
    });
  }

  return normalized;
}

async function fetchFromMirrors(pathAndQuery: string, timeoutMs = 6000): Promise<RawRadioBrowserStation[]> {
  let lastErr: unknown = null;

  for (const base of MIRRORS) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const response = await fetch(`${base}${pathAndQuery}`, {
        signal: controller?.signal,
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} from ${base}`);
      }
      const data = (await response.json()) as RawRadioBrowserStation[];
      if (Array.isArray(data)) {
        return data;
      }
    } catch (err) {
      lastErr = err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  throw lastErr ?? new Error('All Radio Browser mirrors unreachable');
}

function curatedSearchFallback(opts: SearchOptions): RadioStation[] {
  const allCurated = Object.values(CURATED_BAND_STATIONS).flat();
  const q = (opts.query || '').trim().toLowerCase();
  const tag = (opts.tag || '').trim().toLowerCase();
  const country = (opts.countrycode || '').trim().toLowerCase();

  const filtered = allCurated.filter((s) => {
    const matchesQ =
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.tags.some((t) => t.toLowerCase().includes(q)) ||
      s.country.toLowerCase().includes(q);
    const matchesTag = !tag || s.tags.some((t) => t.toLowerCase().includes(tag)) || s.name.toLowerCase().includes(tag);
    const matchesCountry = !country || s.country.toLowerCase() === country;
    return matchesQ && matchesTag && matchesCountry;
  });

  return filtered.length > 0 ? filtered : allCurated;
}

export async function searchStations(options: SearchOptions): Promise<{ stations: RadioStation[]; fromFallback: boolean }> {
  const limit = options.limit ?? 30;
  const params = new URLSearchParams({
    limit: String(limit),
    is_https: 'true',
    hidebroken: 'true',
    order: 'clickcount',
    reverse: 'true',
  });

  if (options.query?.trim()) {
    params.set('name', options.query.trim());
  }
  if (options.tag?.trim()) {
    params.set('tag', options.tag.trim());
  }
  if (options.countrycode?.trim()) {
    params.set('countrycode', options.countrycode.trim().toUpperCase());
  }

  try {
    const raw = await fetchFromMirrors(`/json/stations/search?${params.toString()}`);
    const normalized = normalizeStations(raw);
    if (normalized.length > 0) {
      return {
        stations: assignStationsToDial(normalized, 'FM1'),
        fromFallback: false,
      };
    }
  } catch {
    // Fall back to curated stations below
  }

  return {
    stations: curatedSearchFallback(options),
    fromFallback: true,
  };
}

export async function fetchStationsByTag(
  tag: string,
  limit = 24,
  band: BandId = 'FM1',
): Promise<{ stations: RadioStation[]; fromFallback: boolean }> {
  const params = new URLSearchParams({
    limit: String(limit),
    is_https: 'true',
    hidebroken: 'true',
    order: 'clickcount',
    reverse: 'true',
    tag: tag.trim(),
  });

  try {
    const raw = await fetchFromMirrors(`/json/stations/search?${params.toString()}`);
    const normalized = normalizeStations(raw);
    if (normalized.length > 0) {
      return {
        stations: assignStationsToDial(normalized, band),
        fromFallback: false,
      };
    }
  } catch {
    // Fallback handled below
  }

  return {
    stations: curatedSearchFallback({ tag }),
    fromFallback: true,
  };
}

export async function fetchTopStations(
  limit = 24,
  band: BandId = 'FM1',
): Promise<{ stations: RadioStation[]; fromFallback: boolean }> {
  try {
    const raw = await fetchFromMirrors(
      `/json/stations/search?limit=${limit}&is_https=true&hidebroken=true&order=votes&reverse=true`,
    );
    const normalized = normalizeStations(raw);
    if (normalized.length > 0) {
      return {
        stations: assignStationsToDial(normalized, band),
        fromFallback: false,
      };
    }
  } catch {
    // Fallback handled below
  }

  return {
    stations: CURATED_BAND_STATIONS[band],
    fromFallback: true,
  };
}

export async function fetchLocalStations(
  countryCode: string,
  city = '',
  band: BandId = 'FM1',
  limit = 18,
): Promise<{ stations: RadioStation[]; fromFallback: boolean }> {
  const cc = countryCode.trim().toUpperCase();
  const cityLower = city.trim().toLowerCase();

  try {
    const params = new URLSearchParams({
      countrycode: cc,
      limit: String(Math.max(limit, 24)),
      is_https: 'true',
      hidebroken: 'true',
      order: 'clickcount',
      reverse: 'true',
    });
    const raw = await fetchFromMirrors(`/json/stations/search?${params.toString()}`);
    const normalized = normalizeStations(raw);

    if (normalized.length > 0) {
      if (cityLower) {
        normalized.sort((a, b) => {
          const aMatch =
            a.name.toLowerCase().includes(cityLower) ||
            a.tags.some((t) => t.toLowerCase().includes(cityLower))
              ? 1
              : 0;
          const bMatch =
            b.name.toLowerCase().includes(cityLower) ||
            b.tags.some((t) => t.toLowerCase().includes(cityLower))
              ? 1
              : 0;
          return bMatch - aMatch;
        });
      }
      return {
        stations: assignStationsToDial(normalized.slice(0, limit), band),
        fromFallback: false,
      };
    }
  } catch {
    // Fallback handled below
  }

  return {
    stations: CURATED_BAND_STATIONS[band],
    fromFallback: true,
  };
}
