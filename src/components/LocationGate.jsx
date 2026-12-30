import React, { useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import { searchCities, roundCoord } from '../lib/weather.js';

export function LocationGate({ onSelect, onCancel = null, offlineNoData = false, onManualTemp = null }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [geoBusy, setGeoBusy] = useState(false);
  const [err, setErr] = useState('');

  const handleGeolocate = () => {
    if (!navigator.geolocation) {
      setErr('Your browser cannot share location here. Type a city instead.');
      return;
    }
    setGeoBusy(true);
    setErr('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoBusy(false);
        onSelect({
          mode: 'geo',
          label: 'Your location',
          lat: roundCoord(pos.coords.latitude),
          lon: roundCoord(pos.coords.longitude),
          countryCode: '',
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        });
      },
      () => {
        setGeoBusy(false);
        setErr('Location access was denied. Type your city below instead.');
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setErr('');
    try {
      const list = await searchCities(query);
      setResults(list);
      if (list.length === 0) setErr('No matching city found. Try just the city name.');
    } catch {
      setErr('Could not reach the city lookup service. Check your connection or pick a rough temperature below.');
    } finally {
      setSearching(false);
    }
  };

  const tempPresets = [
    { label: 'Freezing (32°F / 0°C)', tempF: 32 },
    { label: 'Chilly (48°F / 9°C)', tempF: 48 },
    { label: 'Mild (62°F / 17°C)', tempF: 62 },
    { label: 'Warm (74°F / 23°C)', tempF: 74 },
    { label: 'Hot (86°F / 30°C)', tempF: 86 },
  ];

  return (
    <div className="gate-wrap">
      <div className="gate-inner">
        {onCancel && (
          <button type="button" className="icon-button gate-close" onClick={onCancel} aria-label="Close">
            <X size={22} />
          </button>
        )}
        <p className="eyebrow">Weather &amp; season</p>
        <h1>Where are you today?</h1>
        <p className="gate-sub">
          Your city or rounded coordinates are sent only to Open-Meteo for the forecast and local timezone. Nothing else leaves this computer.
        </p>

        <div className="gate-actions">
          <button type="button" className="big" onClick={handleGeolocate} disabled={geoBusy}>
            <MapPin size={18} />
            {geoBusy ? 'Checking location...' : 'Use my location'}
          </button>
        </div>

        <form className="gate-search" onSubmit={handleSearch}>
          <label htmlFor="city-input">Or type a city</label>
          <div className="gate-input-row">
            <input
              id="city-input"
              type="text"
              placeholder="e.g. Mumbai, London, or Portland, ME"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoComplete="off"
            />
            <button type="submit" className="plain" disabled={searching}>
              <Search size={16} />
              {searching ? 'Searching...' : 'Find'}
            </button>
          </div>
        </form>

        {err && <p className="gate-error" role="alert">{err}</p>}

        {results.length > 0 && (
          <ul className="gate-results">
            {results.slice(0, 6).map((c, idx) => (
              <li key={`${c.lat}-${c.lon}-${idx}`}>
                <button
                  type="button"
                  onClick={() =>
                    onSelect({
                      mode: 'city',
                      label: c.label,
                      name: c.name,
                      lat: c.lat,
                      lon: c.lon,
                      countryCode: c.countryCode,
                      timezone: c.timezone,
                    })
                  }
                >
                  <b>{c.name}</b>
                  <span>{[c.admin1, c.country].filter(Boolean).join(', ')}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {(offlineNoData || (err && onManualTemp)) && onManualTemp && (
          <div className="gate-offline">
            <p className="eyebrow">No internet right now?</p>
            <p>Pick roughly how warm it is today to keep going offline:</p>
            <div className="segmented chips">
              {tempPresets.map((tp) => (
                <button key={tp.tempF} type="button" onClick={() => onManualTemp(tp.tempF)}>
                  {tp.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
