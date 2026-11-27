export interface DetectedLocation {
  city: string;
  countryCode: string;
  countryName: string;
  source: 'ip' | 'timezone';
}

const TIMEZONE_COUNTRY_HINTS: Record<string, { countryCode: string; countryName: string }> = {
  'Asia/Riyadh': { countryCode: 'SA', countryName: 'Saudi Arabia' },
  'Asia/Dubai': { countryCode: 'AE', countryName: 'United Arab Emirates' },
  'Asia/Kuwait': { countryCode: 'KW', countryName: 'Kuwait' },
  'Asia/Qatar': { countryCode: 'QA', countryName: 'Qatar' },
  'Asia/Bahrain': { countryCode: 'BH', countryName: 'Bahrain' },
  'Asia/Muscat': { countryCode: 'OM', countryName: 'Oman' },
  'Africa/Cairo': { countryCode: 'EG', countryName: 'Egypt' },
  'Europe/London': { countryCode: 'GB', countryName: 'United Kingdom' },
  'Europe/Paris': { countryCode: 'FR', countryName: 'France' },
  'Europe/Berlin': { countryCode: 'DE', countryName: 'Germany' },
  'Europe/Zurich': { countryCode: 'CH', countryName: 'Switzerland' },
  'Europe/Madrid': { countryCode: 'ES', countryName: 'Spain' },
  'Europe/Rome': { countryCode: 'IT', countryName: 'Italy' },
  'Asia/Tokyo': { countryCode: 'JP', countryName: 'Japan' },
  'Asia/Seoul': { countryCode: 'KR', countryName: 'South Korea' },
  'America/New_York': { countryCode: 'US', countryName: 'United States' },
  'America/Chicago': { countryCode: 'US', countryName: 'United States' },
  'America/Denver': { countryCode: 'US', countryName: 'United States' },
  'America/Los_Angeles': { countryCode: 'US', countryName: 'United States' },
  'America/Toronto': { countryCode: 'CA', countryName: 'Canada' },
  'Australia/Sydney': { countryCode: 'AU', countryName: 'Australia' },
};

export function inferLocationFromTimezone(): DetectedLocation {
  let tz = '';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    tz = '';
  }

  const parts = tz.split('/');
  const rawCity = parts.length > 1 ? parts[parts.length - 1].replace(/_/g, ' ') : 'Local';
  const hint = TIMEZONE_COUNTRY_HINTS[tz];

  let langCountry = '';
  if (typeof navigator !== 'undefined' && navigator.language) {
    const segs = navigator.language.split('-');
    if (segs.length > 1 && segs[1].length === 2) {
      langCountry = segs[1].toUpperCase();
    }
  }

  return {
    city: rawCity || 'Local',
    countryCode: hint?.countryCode || langCountry || 'US',
    countryName: hint?.countryName || '',
    source: 'timezone',
  };
}

export async function detectUserLocation(timeoutMs = 5000): Promise<DetectedLocation> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const resp = await fetch('https://ipwho.is/', {
      signal: controller?.signal,
      headers: { Accept: 'application/json' },
    });
    if (resp.ok) {
      const data = (await resp.json()) as {
        success?: boolean;
        city?: string;
        country_code?: string;
        country?: string;
      };
      if (data.success !== false && data.country_code) {
        return {
          city: (data.city || '').trim() || inferLocationFromTimezone().city,
          countryCode: data.country_code.trim().toUpperCase(),
          countryName: (data.country || '').trim(),
          source: 'ip',
        };
      }
    }
  } catch {
    // Fall through to timezone inference
  } finally {
    if (timer) clearTimeout(timer);
  }

  return inferLocationFromTimezone();
}
