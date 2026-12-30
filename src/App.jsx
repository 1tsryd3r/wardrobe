import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Sun,
  Calendar as CalIcon,
  Shirt,
  Sparkles,
  MoreHorizontal,
  Search,
  Layers,
  MapPin,
} from 'lucide-react';
import { fetchBootstrap, saveDataFile } from './lib/api.js';
import {
  buildTasteModel,
  rankOutfits,
  outfitPieces,
  colorPairKey,
  isPieceEligibleForOccasion,
  DEFAULT_PROFILE,
} from './lib/picker.js';
import {
  fetchForecast,
  fetchClimateNormals,
  getLocalDateStr,
  getWeatherForDate,
  addDaysStr,
  parseDateUTC,
  defaultOccasionForDate,
  prefersFahrenheit,
  roundCoord,
} from './lib/weather.js';
import { runWorkerJob } from './lib/workerClient.js';
import { LocationGate } from './components/LocationGate.jsx';
import { SwipeDeck } from './components/SwipeDeck.jsx';
import { TodayPage } from './pages/TodayPage.jsx';
import { CalendarPage } from './pages/CalendarPage.jsx';
import { ClosetPage } from './pages/ClosetPage.jsx';
import { LooksPage } from './pages/LooksPage.jsx';
import { MissingPage } from './pages/MissingPage.jsx';
import { WhatIfPage } from './pages/WhatIfPage.jsx';

const PAGES = [
  { id: 'today', label: 'Today' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'closet', label: 'Closet' },
  { id: 'looks', label: 'Looks' },
  { id: 'missing', label: 'Missing' },
  { id: 'whatif', label: 'What if' },
];

function serializeSlots(outfit) {
  if (!outfit) return null;
  return {
    top: outfit.top?.id || null,
    mid: outfit.mid?.id || null,
    dress: outfit.dress?.id || null,
    bottom: outfit.bottom?.id || null,
    layer: outfit.layer?.id || null,
    shoes: outfit.shoes?.id || null,
  };
}

function hydrateOutfit(slots, byId, checkOccasion = null) {
  if (!slots) return null;
  const o = {
    top: slots.top ? byId.get(slots.top) || null : null,
    mid: slots.mid ? byId.get(slots.mid) || null : null,
    dress: slots.dress ? byId.get(slots.dress) || null : null,
    bottom: slots.bottom ? byId.get(slots.bottom) || null : null,
    layer: slots.layer ? byId.get(slots.layer) || null : null,
    shoes: slots.shoes ? byId.get(slots.shoes) || null : null,
  };
  if (!o.top && !o.dress) return null;
  if (!o.dress && !o.bottom) return null;
  if (checkOccasion) {
    for (const p of outfitPieces(o)) {
      if (!isPieceEligibleForOccasion(p, checkOccasion)) return null;
    }
  }
  return o;
}

export default function App() {
  const [bootLoaded, setBootLoaded] = useState(false);
  const [closet, setCloset] = useState([]);
  const [ratings, setRatings] = useState([]);
  const [appState, setAppState] = useState(null);
  const [weatherCache, setWeatherCache] = useState({});

  const [page, setPage] = useState('today');
  const [closetPresetFilter, setClosetPresetFilter] = useState(null);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [showSwipes, setShowSwipes] = useState(false);
  const [weatherOffline, setWeatherOffline] = useState(false);
  const [offlineNeedsTemp, setOfflineNeedsTemp] = useState(false);

  const [selectedDate, setSelectedDate] = useState(null);
  const [lockedSlots, setLockedSlots] = useState({});
  const [swapOffsets, setSwapOffsets] = useState({});
  const [lastUndo, setLastUndo] = useState(null);
  const [annualPicks, setAnnualPicks] = useState(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [whatIfPreset, setWhatIfPreset] = useState({ kind: null, color: null });

  const [nowTick, setNowTick] = useState(() => Date.now());
  const stateRef = useRef(appState);
  stateRef.current = appState;

  // Midnight rollover check every 30 seconds
  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  // Load initial data from Node server
  useEffect(() => {
    fetchBootstrap()
      .then((boot) => {
        setCloset(boot.closet || []);
        setRatings(boot.ratings || []);
        setAppState(boot.state || {});
        setWeatherCache(boot.weather || {});
        setBootLoaded(true);
      })
      .catch((err) => {
        console.error(err);
        setBootLoaded(true);
      });
  }, []);

  const persistState = useCallback((updater) => {
    setAppState((prev) => {
      const next = typeof updater === 'function' ? updater(prev || {}) : { ...(prev || {}), ...updater };
      saveDataFile('state.json', next).catch(console.error);
      return next;
    });
  }, []);

  const persistRatings = useCallback((updater) => {
    setRatings((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      saveDataFile('ratings.json', next).catch(console.error);
      return next;
    });
  }, []);

  const persistCloset = useCallback((updater) => {
    setCloset((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      saveDataFile('closet.json', next).catch(console.error);
      return next;
    });
  }, []);

  const persistWeather = useCallback((next) => {
    setWeatherCache(next);
    saveDataFile('weather.json', next).catch(console.error);
  }, []);

  // Refresh geolocation silently on subsequent opens if user previously chose "Use my location"
  const geoRefreshed = useRef(false);
  useEffect(() => {
    if (!bootLoaded || geoRefreshed.current) return;
    if (appState?.location?.mode === 'geo' && navigator.geolocation) {
      geoRefreshed.current = true;
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = roundCoord(pos.coords.latitude);
          const lon = roundCoord(pos.coords.longitude);
          if (lat !== appState.location.lat || lon !== appState.location.lon) {
            persistState((s) => ({
              ...s,
              location: { ...s.location, lat, lon },
            }));
          }
        },
        () => {},
        { enableHighAccuracy: false, timeout: 6000 }
      );
    }
  }, [bootLoaded, appState?.location?.mode]);

  // Fetch forecast & 3-year normals whenever location changes
  const loc = appState?.location || null;
  const locKey = loc ? `${loc.lat},${loc.lon}` : null;

  useEffect(() => {
    if (!bootLoaded || !loc || !loc.lat) return;
    let alive = true;

    const loadWeather = async () => {
      const existing = weatherCache[locKey] || {};
      try {
        const fc = await fetchForecast(loc.lat, loc.lon);
        let normals = existing.normals || null;
        if (!normals) {
          normals = await fetchClimateNormals(loc.lat, loc.lon).catch(() => null);
        }
        if (!alive) return;
        setWeatherOffline(false);
        setOfflineNeedsTemp(false);
        const updated = {
          ...weatherCache,
          [locKey]: {
            timezone: fc.timezone,
            days: fc.days,
            normals,
            fetchedAt: fc.fetchedAt,
          },
        };
        persistWeather(updated);
        if (fc.timezone && fc.timezone !== loc.timezone) {
          persistState((s) => ({
            ...s,
            location: { ...s.location, timezone: fc.timezone },
          }));
        }
      } catch {
        if (!alive) return;
        if (existing.days || existing.normals) {
          setWeatherOffline(true);
        } else if (!appState?.fallbackTempF) {
          setWeatherOffline(true);
          setOfflineNeedsTemp(true);
        }
      }
    };

    loadWeather();
    return () => {
      alive = false;
    };
  }, [bootLoaded, locKey]);

  const activeWeather = locKey ? weatherCache[locKey] || {} : {};
  const timeZone = activeWeather.timezone || loc?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const todayStr = useMemo(() => getLocalDateStr(timeZone, new Date(nowTick)), [timeZone, nowTick]);

  const prevTodayRef = useRef(todayStr);
  useEffect(() => {
    if (!selectedDate) {
      setSelectedDate(todayStr);
    } else if (prevTodayRef.current !== todayStr && selectedDate === prevTodayRef.current) {
      setSelectedDate(todayStr);
    }
    prevTodayRef.current = todayStr;
  }, [todayStr, selectedDate]);

  const useF = useMemo(() => {
    if (loc?.countryCode) return prefersFahrenheit(loc.countryCode);
    if (timeZone && timeZone.startsWith('America/') && !timeZone.includes('Toronto') && !timeZone.includes('Vancouver') && !timeZone.includes('Mexico') && !timeZone.includes('Sao_Paulo') && !timeZone.includes('Buenos_Aires')) {
      return true;
    }
    return false;
  }, [loc?.countryCode, timeZone]);

  const closetById = useMemo(() => new Map(closet.map((p) => [p.id, p])), [closet]);
  const tasteModel = useMemo(() => buildTasteModel(ratings, closetById), [ratings, closetById]);
  const laundryCount = useMemo(() => closet.filter((p) => p.inLaundry).length, [closet]);

  // Background calculation of rare pieces (< 6 days/year)
  useEffect(() => {
    if (!bootLoaded || closet.length === 0) return;
    let alive = true;
    runWorkerJob('rare', { closet, ratings })
      .then((res) => {
        if (alive) setAnnualPicks(res);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [bootLoaded, closet, ratings]);

  // Build 5-week calendar starting on this week's Sunday (35 days)
  const calendarStartSunday = useMemo(() => {
    const dt = parseDateUTC(todayStr);
    const dow = dt.getUTCDay();
    return addDaysStr(todayStr, -dow);
  }, [todayStr]);

  const { calendarDays, newPlannedToSave } = useMemo(() => {
    if (!bootLoaded || closet.length === 0) return { calendarDays: [], newPlannedToSave: null };

    const plannedMap = appState?.plannedDays || {};
    const wornMap = appState?.wornDays || {};
    const occOverrides = appState?.occasionOverrides || {};
    const fallbackT = appState?.fallbackTempF ?? 70;

    const days = [];
    const recentPieces = new Map();
    const usedOutfitKeys = new Set();
    const pendingSaves = {};

    for (const [dStr, entry] of Object.entries(wornMap)) {
      if (dStr < calendarStartSunday) {
        const o = hydrateOutfit(entry.slots, closetById);
        if (o) {
          for (const p of outfitPieces(o)) recentPieces.set(p.id, dStr);
          if (entry.key) usedOutfitKeys.add(entry.key);
        }
      }
    }

    for (let i = 0; i < 35; i++) {
      const dateStr = addDaysStr(calendarStartSunday, i);
      const weather = getWeatherForDate(dateStr, activeWeather.days, activeWeather.normals, fallbackT);
      const occasion = occOverrides[dateStr] || defaultOccasionForDate(dateStr);
      const isPast = dateStr < todayStr;

      const recentDaysAgo = new Map();
      for (const [pid, lastStr] of recentPieces.entries()) {
        const diff = Math.round((parseDateUTC(dateStr) - parseDateUTC(lastStr)) / 86400000);
        if (diff > 0 && diff < 7) recentDaysAgo.set(pid, diff);
      }

      const wornEntry = wornMap[dateStr];
      const savedPlan = plannedMap[dateStr];

      let chosen = null;

      if (wornEntry) {
        const o = hydrateOutfit(wornEntry.slots, closetById);
        if (o) chosen = { key: wornEntry.key, outfit: o, score: null };
      }

      if (!chosen && !isPast && savedPlan && !swapOffsets[dateStr] && savedPlan.occasion === occasion) {
        // Re-check eligibility & laundry status so marking an item in laundry immediately refreshes saved plans
        const o = hydrateOutfit(savedPlan.slots, closetById, occasion);
        if (o && !tasteModel.exactDown.has(savedPlan.key)) {
          chosen = { key: savedPlan.key, outfit: o, score: null };
        }
      }

      if (!chosen && !isPast) {
        const ranked = rankOutfits(
          closet,
          { tempF: weather.tempF, occasion, precipProb: weather.precipProb },
          {
            profile: DEFAULT_PROFILE,
            tasteModel,
            dateStr,
            rotation: { recentPieces: recentDaysAgo, usedOutfitKeys },
          }
        );
        const offset = swapOffsets[dateStr] || 0;
        if (ranked.length > 0) {
          chosen = ranked[offset % ranked.length];
          pendingSaves[dateStr] = {
            key: chosen.key,
            slots: serializeSlots(chosen.outfit),
            occasion,
          };
        }
      }

      if (chosen?.outfit) {
        for (const p of outfitPieces(chosen.outfit)) {
          recentPieces.set(p.id, dateStr);
        }
        if (chosen.key) usedOutfitKeys.add(chosen.key);
      }

      days.push({
        dateStr,
        weather,
        occasion,
        outfit: chosen?.outfit || null,
        key: chosen?.key || null,
        score: chosen?.score || null,
      });
    }

    const hasNew = Object.keys(pendingSaves).length > 0;
    return { calendarDays: days, newPlannedToSave: hasNew ? pendingSaves : null };
  }, [
    bootLoaded,
    closet,
    closetById,
    tasteModel,
    calendarStartSunday,
    todayStr,
    activeWeather.days,
    activeWeather.normals,
    appState?.plannedDays,
    appState?.wornDays,
    appState?.occasionOverrides,
    appState?.fallbackTempF,
    swapOffsets,
  ]);

  useEffect(() => {
    if (!newPlannedToSave || !appState?.location) return;
    persistState((s) => ({
      ...s,
      plannedDays: { ...(s.plannedDays || {}), ...newPlannedToSave },
    }));
  }, [newPlannedToSave, Boolean(appState?.location)]);

  const activeDateStr = selectedDate || todayStr;
  const activeCalDay = calendarDays.find((d) => d.dateStr === activeDateStr) || calendarDays[0] || null;
  const activeOccasion = activeCalDay?.occasion || defaultOccasionForDate(activeDateStr);
  const activeDayWeather = activeCalDay?.weather || getWeatherForDate(activeDateStr, activeWeather.days, activeWeather.normals, appState?.fallbackTempF ?? 70);

  const hasLocks = Object.keys(lockedSlots).length > 0;

  const todayDisplayEntry = useMemo(() => {
    if (!hasLocks) return activeCalDay;
    // Remove any locked slot whose piece is now in laundry
    const cleanLocks = {};
    for (const [k, v] of Object.entries(lockedSlots)) {
      const fresh = closetById.get(v.id);
      if (fresh && !fresh.inLaundry) cleanLocks[k] = fresh;
    }
    if (Object.keys(cleanLocks).length === 0) return activeCalDay;
    const ranked = rankOutfits(
      closet,
      { tempF: activeDayWeather.tempF, occasion: activeOccasion, precipProb: activeDayWeather.precipProb },
      {
        profile: DEFAULT_PROFILE,
        tasteModel,
        dateStr: activeDateStr,
        locked: cleanLocks,
      }
    );
    if (ranked.length === 0) return null;
    const offset = swapOffsets[activeDateStr] || 0;
    return ranked[offset % ranked.length];
  }, [hasLocks, activeCalDay, closet, closetById, activeDayWeather, activeOccasion, tasteModel, activeDateStr, lockedSlots, swapOffsets]);

  const weekDays = useMemo(() => {
    const startIdx = calendarDays.findIndex((d) => d.dateStr === todayStr);
    if (startIdx < 0) return calendarDays.slice(0, 7);
    return calendarDays.slice(startIdx, startIdx + 7);
  }, [calendarDays, todayStr]);

  const handleSelectLocation = (newLoc) => {
    persistState((s) => ({
      ...s,
      location: newLoc,
      fallbackTempF: null,
    }));
    setShowLocationModal(false);
    setOfflineNeedsTemp(false);
    if (!appState?.onboardingDone) {
      setShowSwipes(true);
    }
  };

  const handleManualTemp = (tempF) => {
    persistState((s) => ({
      ...s,
      location: s.location || { mode: 'manual', label: 'Offline estimate', lat: null, lon: null, timezone: timeZone },
      fallbackTempF: tempF,
    }));
    setOfflineNeedsTemp(false);
    setShowLocationModal(false);
    if (!appState?.onboardingDone) {
      setShowSwipes(true);
    }
  };

  const recordRating = (outfitObj, key, occ, vote) => {
    const vt = outfitObj.mid || outfitObj.top;
    const rec = {
      outfitKey: key,
      pieceIds: outfitPieces(outfitObj).map((p) => p.id),
      slots: serializeSlots(outfitObj),
      mainColorPair: vt && outfitObj.bottom ? colorPairKey(vt.colorFamily, outfitObj.bottom.colorFamily) : null,
      layerColorPair:
        outfitObj.layer && (vt || outfitObj.dress)
          ? colorPairKey(outfitObj.layer.colorFamily, (vt || outfitObj.dress).colorFamily)
          : null,
      occasion: occ,
      vote,
      timestamp: Date.now(),
    };
    persistRatings((prev) => [...prev, rec]);
  };

  const handleThumbDay = (dateStr, entry, vote) => {
    if (!entry?.outfit) return;
    const occ = appState?.occasionOverrides?.[dateStr] || defaultOccasionForDate(dateStr);
    recordRating(entry.outfit, entry.key, occ, vote);
    if (vote === -1) {
      setLastUndo({ dateStr, prevPlan: appState?.plannedDays?.[dateStr] || null });
      persistState((s) => {
        const nextPlanned = { ...(s.plannedDays || {}) };
        delete nextPlanned[dateStr];
        return { ...s, plannedDays: nextPlanned };
      });
    } else {
      setLastUndo(null);
    }
  };

  const handleUndoThumb = () => {
    if (!lastUndo) return;
    persistRatings((prev) => prev.slice(0, -1));
    if (lastUndo.prevPlan) {
      persistState((s) => ({
        ...s,
        plannedDays: { ...(s.plannedDays || {}), [lastUndo.dateStr]: lastUndo.prevPlan },
      }));
    }
    setLastUndo(null);
  };

  const handleSwapDay = (dateStr) => {
    setSwapOffsets((prev) => ({ ...prev, [dateStr]: (prev[dateStr] || 0) + 1 }));
    persistState((s) => {
      const nextPlanned = { ...(s.plannedDays || {}) };
      delete nextPlanned[dateStr];
      return { ...s, plannedDays: nextPlanned };
    });
  };

  const handleWearDay = (dateStr, entry) => {
    if (!entry?.outfit) return;
    persistState((s) => {
      const worn = { ...(s.wornDays || {}) };
      if (worn[dateStr]?.key === entry.key) {
        delete worn[dateStr];
      } else {
        worn[dateStr] = {
          key: entry.key,
          slots: serializeSlots(entry.outfit),
          wornAt: new Date().toISOString(),
        };
      }
      return { ...s, wornDays: worn };
    });
  };

  const handlePinDay = (dateStr, entry) => {
    if (!entry?.outfit) return;
    persistState((s) => {
      const pinned = { ...(s.pinnedDays || {}) };
      if (pinned[dateStr]) delete pinned[dateStr];
      else pinned[dateStr] = true;
      return {
        ...s,
        pinnedDays: pinned,
        plannedDays: {
          ...(s.plannedDays || {}),
          [dateStr]: {
            key: entry.key,
            slots: serializeSlots(entry.outfit),
            occasion: entry.occasion || defaultOccasionForDate(dateStr),
          },
        },
      };
    });
  };

  const handleChangeDayOccasion = (dateStr, newOcc) => {
    persistState((s) => {
      const nextPlanned = { ...(s.plannedDays || {}) };
      delete nextPlanned[dateStr];
      return {
        ...s,
        occasionOverrides: { ...(s.occasionOverrides || {}), [dateStr]: newOcc },
        plannedDays: nextPlanned,
      };
    });
    setSwapOffsets((prev) => ({ ...prev, [dateStr]: 0 }));
  };

  const handleToggleSave = (entry) => {
    if (!entry?.outfit) return;
    persistState((s) => {
      const list = s.savedLooks || [];
      const exists = list.some((x) => x.key === entry.key);
      const next = exists
        ? list.filter((x) => x.key !== entry.key)
        : [
            {
              key: entry.key,
              slots: serializeSlots(entry.outfit),
              title: entry.title || outfitPieces(entry.outfit).slice(0, 2).map((p) => p.name).join(' + '),
              note: entry.note || '',
              savedAt: new Date().toISOString(),
            },
            ...list,
          ];
      return { ...s, savedLooks: next };
    });
  };

  const handleToggleLock = (slot, piece) => {
    setLockedSlots((prev) => {
      const next = { ...prev };
      if (next[slot]) delete next[slot];
      else next[slot] = piece;
      return next;
    });
  };

  const handleUpdatePiece = (id, patch) => {
    persistCloset((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleToggleLaundry = (id) => {
    persistCloset((prev) =>
      prev.map((p) => (p.id === id ? { ...p, inLaundry: !p.inLaundry } : p))
    );
    // Clear lock if that locked piece went into laundry
    setLockedSlots((prev) => {
      const next = { ...prev };
      for (const [slot, piece] of Object.entries(next)) {
        if (piece?.id === id) delete next[slot];
      }
      return next;
    });
  };

  const handleClearLaundry = () => {
    persistCloset((prev) => prev.map((p) => (p.inLaundry ? { ...p, inLaundry: false } : p)));
  };

  if (!bootLoaded) {
    return (
      <div className="app-shell">
        <p className="empty-note">Opening your closet...</p>
      </div>
    );
  }

  if (!appState?.location || showLocationModal || offlineNeedsTemp) {
    return (
      <div className="app-shell">
        <LocationGate
          onSelect={handleSelectLocation}
          onCancel={appState?.location && !offlineNeedsTemp ? () => setShowLocationModal(false) : null}
          offlineNoData={offlineNeedsTemp}
          onManualTemp={handleManualTemp}
        />
      </div>
    );
  }

  if (!appState?.onboardingDone || showSwipes) {
    return (
      <div className="app-shell">
        <SwipeDeck
          closet={closet}
          baseTempF={activeDayWeather?.tempF ?? 70}
          ratings={ratings}
          onAddRating={(rec) => persistRatings((prev) => [...prev, rec])}
          onUndoRating={() => persistRatings((prev) => prev.slice(0, -1))}
          onComplete={() => {
            persistState({ onboardingDone: true });
            setShowSwipes(false);
            setPage('today');
          }}
          onSkipAll={() => {
            persistState({ onboardingDone: true });
            setShowSwipes(false);
            setPage('today');
          }}
        />
      </div>
    );
  }

  const isSavedToday = Boolean(
    todayDisplayEntry && (appState?.savedLooks || []).some((s) => s.key === todayDisplayEntry.key)
  );
  const isWornToday = Boolean(
    todayDisplayEntry && appState?.wornDays?.[activeDateStr]?.key === todayDisplayEntry.key
  );
  const noShoesNotice = !closet.some((p) => p.slot === 'shoes');
  const isMoreActive = page === 'looks' || page === 'missing';

  return (
    <div className="app-shell">
      <nav className="site-nav" aria-label="Main navigation">
        {PAGES.map((p) => {
          const tucked = p.id === 'looks' || p.id === 'missing';
          const Icon =
            p.id === 'today' ? Sun :
            p.id === 'calendar' ? CalIcon :
            p.id === 'closet' ? Shirt :
            p.id === 'whatif' ? Sparkles : null;
          return (
            <a
              key={p.id}
              href={`#${p.id}`}
              className={`${tucked ? 'tucked' : ''}${p.id === 'whatif' ? ' tab-whatif' : ''}`}
              aria-current={page === p.id ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                setClosetPresetFilter(null);
                setPage(p.id);
                setMoreOpen(false);
                window.scrollTo(0, 0);
              }}
            >
              {Icon && <Icon size={20} strokeWidth={1.8} />}
              <span>{p.label}</span>
            </a>
          );
        })}

        <button
          type="button"
          className={`tab-more${isMoreActive ? ' here' : ''}`}
          onClick={() => setMoreOpen((v) => !v)}
          aria-expanded={moreOpen}
        >
          <MoreHorizontal size={20} strokeWidth={1.8} />
          <span>More</span>
        </button>
      </nav>

      {moreOpen && (
        <div className="more-backdrop" onClick={() => setMoreOpen(false)}>
          <div className="more-sheet" onClick={(e) => e.stopPropagation()}>
            <ul>
              <li>
                <a
                  href="#looks"
                  onClick={(e) => {
                    e.preventDefault();
                    setPage('looks');
                    setMoreOpen(false);
                  }}
                >
                  <Layers size={22} />
                  <span>
                    <b>Looks</b>
                    <small>Outfits by College, Gym day, Weekend &amp; Going out</small>
                  </span>
                </a>
              </li>
              <li>
                <a
                  href="#missing"
                  onClick={(e) => {
                    e.preventDefault();
                    setPage('missing');
                    setMoreOpen(false);
                  }}
                >
                  <Search size={22} />
                  <span>
                    <b>Missing</b>
                    <small>Gaps by color and top 5 pieces to add</small>
                  </span>
                </a>
              </li>
              <li>
                <a
                  href="#location"
                  onClick={(e) => {
                    e.preventDefault();
                    setMoreOpen(false);
                    setShowLocationModal(true);
                  }}
                >
                  <MapPin size={22} />
                  <span>
                    <b>Change location</b>
                    <small>{loc?.label || 'Your location'}</small>
                  </span>
                </a>
              </li>
            </ul>
            <button type="button" onClick={() => setMoreOpen(false)}>
              Close
            </button>
          </div>
        </div>
      )}

      <main className="site-main">
        {page === 'today' && (
          <TodayPage
            todayStr={todayStr}
            selectedDate={activeDateStr}
            onSelectDate={(d) => {
              setSelectedDate(d);
              setLockedSlots({});
            }}
            location={loc}
            useF={useF}
            weatherOffline={weatherOffline}
            onOpenLocation={() => setShowLocationModal(true)}
            dayWeather={activeDayWeather}
            occasion={activeOccasion}
            onChangeOccasion={(occ) => handleChangeDayOccasion(activeDateStr, occ)}
            currentEntry={todayDisplayEntry}
            lockedSlots={lockedSlots}
            onToggleLock={handleToggleLock}
            onToggleLaundry={handleToggleLaundry}
            laundryCount={laundryCount}
            onOpenLaundryCloset={() => {
              setClosetPresetFilter('laundry');
              setPage('closet');
              window.scrollTo(0, 0);
            }}
            isWorn={isWornToday}
            isSaved={isSavedToday}
            onWear={() => handleWearDay(activeDateStr, todayDisplayEntry)}
            onShowAnother={() => handleSwapDay(activeDateStr)}
            onToggleSave={() => handleToggleSave(todayDisplayEntry)}
            onThumb={(v) => handleThumbDay(activeDateStr, todayDisplayEntry, v)}
            lastUndo={lastUndo}
            onUndoThumb={handleUndoThumb}
            weekDays={weekDays}
            closet={closet}
            ratings={ratings}
            onStartSwipes={() => setShowSwipes(true)}
            noShoesNotice={noShoesNotice}
          />
        )}

        {page === 'calendar' && (
          <CalendarPage
            todayStr={todayStr}
            calendarDays={calendarDays}
            useF={useF}
            wornDays={appState?.wornDays || {}}
            pinnedDays={appState?.pinnedDays || {}}
            onSwapDay={handleSwapDay}
            onPinDay={handlePinDay}
            onWearDay={handleWearDay}
            onChangeDayOccasion={handleChangeDayOccasion}
            onThumbDay={handleThumbDay}
            ratings={ratings}
            lastUndo={lastUndo}
            onUndoThumb={handleUndoThumb}
          />
        )}

        {page === 'closet' && (
          <ClosetPage
            closet={closet}
            ratings={ratings}
            annualPicks={annualPicks}
            baseTempF={activeDayWeather?.tempF ?? 70}
            onUpdatePiece={handleUpdatePiece}
            onToggleLaundry={handleToggleLaundry}
            onClearLaundry={handleClearLaundry}
            initialFilter={closetPresetFilter}
          />
        )}

        {page === 'looks' && (
          <LooksPage
            closet={closet}
            ratings={ratings}
            baseTempF={activeDayWeather?.tempF ?? 70}
            savedLooks={appState?.savedLooks || []}
            onToggleSave={handleToggleSave}
            onWearLookToday={(item) => {
              handleWearDay(todayStr, item);
              setSelectedDate(todayStr);
              setPage('today');
            }}
          />
        )}

        {page === 'missing' && (
          <MissingPage
            closet={closet}
            onJumpToWhatIf={(kind, color) => {
              setWhatIfPreset({ kind, color });
              setPage('whatif');
              window.scrollTo(0, 0);
            }}
          />
        )}

        {page === 'whatif' && (
          <WhatIfPage
            closet={closet}
            initialKind={whatIfPreset.kind}
            initialColor={whatIfPreset.color}
          />
        )}
      </main>
    </div>
  );
}
