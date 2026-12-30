// Open-Meteo geocoding, forecast, 3-year historical climate normals, timezone date helpers.
// Free, no API key, rounds lat/lon to 2 decimals before sending.

export function roundCoord(n) {
  return Math.round(Number(n) * 100) / 100;
}

export function cToF(c) {
  return (c * 9) / 5 + 32;
}

export function fToC(f) {
  return ((f - 32) * 5) / 9;
}

// Countries that use Fahrenheit
const FAHRENHEIT_COUNTRIES = new Set(['US', 'BS', 'KY', 'LR', 'PW', 'FM', 'MH']);

export function prefersFahrenheit(countryCode) {
  if (!countryCode) return false;
  return FAHRENHEIT_COUNTRIES.has(countryCode.toUpperCase());
}

export function formatTemp(tempF, useF) {
  if (tempF === null || tempF === undefined || Number.isNaN(tempF)) return '--';
  const v = useF ? Math.round(tempF) : Math.round(fToC(tempF));
  return `${v}°${useF ? 'F' : 'C'}`;
}

export function formatTempShort(tempF, useF) {
  if (tempF === null || tempF === undefined || Number.isNaN(tempF)) return '--';
  const v = useF ? Math.round(tempF) : Math.round(fToC(tempF));
  return `${v}°`;
}

// Real YYYY-MM-DD in a specific IANA timezone
export function getLocalDateStr(timeZone, date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || undefined,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function addDaysStr(dateStr, delta) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

export function parseDateUTC(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function daysBetween(d1, d2) {
  return Math.round((parseDateUTC(d2) - parseDateUTC(d1)) / 86400000);
}

export function defaultOccasionForDate(dateStr) {
  const dt = parseDateUTC(dateStr);
  const dow = dt.getUTCDay(); // 0=Sun, 6=Sat
  const md = dateStr.slice(5); // MM-DD
  if (dow === 0 || dow === 6 || md === '01-01' || md === '12-25') {
    return 'weekend';
  }
  return 'work';
}

export function formatLongDate(dateStr) {
  const dt = parseDateUTC(dateStr);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(dt);
}

export function formatShortDay(dateStr) {
  const dt = parseDateUTC(dateStr);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
  }).format(dt);
}

export function weatherLabelFromCode(code) {
  if (code === 0) return 'Clear';
  if (code <= 3) return 'Partly cloudy';
  if (code <= 48) return 'Foggy';
  if (code <= 57) return 'Drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Showers';
  if (code <= 86) return 'Snow showers';
  if (code >= 95) return 'Storms';
  return 'Fair';
}

// Parse "Portland, ME" -> query "Portland", regionHint "ME"
export async function searchCities(rawQuery) {
  const cleaned = rawQuery.trim();
  if (!cleaned) return [];
  const parts = cleaned.split(',').map((s) => s.trim()).filter(Boolean);
  const cityOnly = parts[0];
  const hint = parts.slice(1).join(' ').toLowerCase();

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityOnly)}&count=10&language=en&format=json`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error('Geocoding failed');
  const data = await resp.json();
  let results = (data.results || []).map((r) => ({
    name: r.name,
    admin1: r.admin1 || '',
    country: r.country || '',
    countryCode: r.country_code || '',
    lat: roundCoord(r.latitude),
    lon: roundCoord(r.longitude),
    timezone: r.timezone || 'UTC',
    label: [r.name, r.admin1, r.country].filter(Boolean).join(', '),
  }));

  if (hint && results.length > 1) {
    const US_STATES = {
      al: 'alabama', ak: 'alaska', az: 'arizona', ar: 'arkansas', ca: 'california',
      co: 'colorado', ct: 'connecticut', de: 'delaware', fl: 'florida', ga: 'georgia',
      hi: 'hawaii', id: 'idaho', il: 'illinois', in: 'indiana', ia: 'iowa', ks: 'kansas',
      ky: 'kentucky', la: 'louisiana', me: 'maine', md: 'maryland', ma: 'massachusetts',
      mi: 'michigan', mn: 'minnesota', ms: 'mississippi', mo: 'missouri', mt: 'montana',
      ne: 'nebraska', nv: 'nevada', nh: 'new hampshire', nj: 'new jersey', nm: 'new mexico',
      ny: 'new york', nc: 'north carolina', nd: 'north dakota', oh: 'ohio', ok: 'oklahoma',
      or: 'oregon', pa: 'pennsylvania', ri: 'rhode island', sc: 'south carolina', sd: 'south dakota',
      tn: 'tennessee', tx: 'texas', ut: 'utah', vt: 'vermont', va: 'virginia', wa: 'washington',
      wv: 'west virginia', wi: 'wisconsin', wy: 'wyoming', dc: 'district of columbia',
    };
    const expanded = US_STATES[hint] || hint;
    results.sort((a, b) => {
      const am = `${a.admin1} ${a.country} ${a.countryCode}`.toLowerCase();
      const bm = `${b.admin1} ${b.country} ${b.countryCode}`.toLowerCase();
      const aHit = am.includes(expanded) || am.includes(hint) ? 1 : 0;
      const bHit = bm.includes(expanded) || bm.includes(hint) ? 1 : 0;
      return bHit - aHit;
    });
  }

  return results;
}

export async function fetchForecast(lat, lon) {
  const rLat = roundCoord(lat);
  const rLon = roundCoord(lon);
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${rLat}&longitude=${rLon}` +
    `&daily=temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,weather_code` +
    `&temperature_unit=fahrenheit&timezone=auto&forecast_days=16`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error('Forecast failed');
  const data = await resp.json();
  const d = data.daily || {};
  const days = {};
  for (let i = 0; i < (d.time || []).length; i++) {
    const dateStr = d.time[i];
    const highF = d.temperature_2m_max[i];
    const lowF = d.temperature_2m_min[i];
    const feelsHighF = d.apparent_temperature_max[i] ?? highF;
    const feelsLowF = d.apparent_temperature_min[i] ?? lowF;
    days[dateStr] = {
      dateStr,
      highF,
      lowF,
      feelsHighF,
      feelsLowF,
      tempF: (2 * feelsHighF + feelsLowF) / 3,
      precipProb: d.precipitation_probability_max[i] ?? 0,
      weatherCode: d.weather_code[i] ?? 0,
      source: 'forecast',
    };
  }
  return {
    timezone: data.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    days,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Fetch 3-year weekly climate normals for a location (cached on server in data/weather.json).
 * Returns map of weekIndex (0..52) -> { feelsHighF, feelsLowF, highF, lowF, tempF }
 */
export async function fetchClimateNormals(lat, lon) {
  const rLat = roundCoord(lat);
  const rLon = roundCoord(lon);
  const now = new Date();
  const endYear = now.getUTCFullYear() - 1;
  const startYear = endYear - 2; // 3 full years
  const start = `${startYear}-01-01`;
  const end = `${endYear}-12-31`;

  const url =
    `https://archive-api.open-meteo.com/v1/archive?latitude=${rLat}&longitude=${rLon}` +
    `&start_date=${start}&end_date=${end}` +
    `&daily=apparent_temperature_max,apparent_temperature_min,temperature_2m_max,temperature_2m_min` +
    `&temperature_unit=fahrenheit&timezone=auto`;

  const resp = await fetch(url);
  if (!resp.ok) throw new Error('Archive weather failed');
  const data = await resp.json();
  const d = data.daily || {};

  const buckets = {};
  for (let i = 0; i < (d.time || []).length; i++) {
    const dt = parseDateUTC(d.time[i]);
    const jan1 = Date.UTC(dt.getUTCFullYear(), 0, 1);
    const doy = Math.floor((dt - jan1) / 86400000);
    const week = Math.min(52, Math.floor(doy / 7));
    if (!buckets[week]) buckets[week] = { fh: [], fl: [], h: [], l: [] };
    const fh = d.apparent_temperature_max[i];
    const fl = d.apparent_temperature_min[i];
    const h = d.temperature_2m_max[i];
    const l = d.temperature_2m_min[i];
    if (fh != null) buckets[week].fh.push(fh);
    if (fl != null) buckets[week].fl.push(fl);
    if (h != null) buckets[week].h.push(h);
    if (l != null) buckets[week].l.push(l);
  }

  const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 68);
  const normals = {};
  for (let w = 0; w <= 52; w++) {
    const b = buckets[w] || { fh: [70], fl: [56], h: [70], l: [56] };
    const feelsHighF = avg(b.fh);
    const feelsLowF = avg(b.fl);
    normals[w] = {
      feelsHighF,
      feelsLowF,
      highF: avg(b.h),
      lowF: avg(b.l),
      tempF: (2 * feelsHighF + feelsLowF) / 3,
      precipProb: 0,
      weatherCode: 1,
      source: 'normal',
    };
  }
  return normals;
}

export function getWeatherForDate(dateStr, forecastDays, normals, fallbackTempF = 70) {
  if (forecastDays && forecastDays[dateStr]) {
    return forecastDays[dateStr];
  }
  if (normals) {
    const dt = parseDateUTC(dateStr);
    const jan1 = Date.UTC(dt.getUTCFullYear(), 0, 1);
    const doy = Math.floor((dt - jan1) / 86400000);
    const week = Math.min(52, Math.floor(doy / 7));
    if (normals[week]) {
      return { ...normals[week], dateStr };
    }
  }
  return {
    dateStr,
    highF: fallbackTempF + 5,
    lowF: fallbackTempF - 8,
    feelsHighF: fallbackTempF + 5,
    feelsLowF: fallbackTempF - 8,
    tempF: fallbackTempF,
    precipProb: 0,
    weatherCode: 1,
    source: 'fallback',
  };
}
