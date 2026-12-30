import React, { useState, useEffect, useMemo } from 'react';
import {
  Play,
  Pause,
  Pin,
  Check,
  RefreshCw,
  ThumbsUp,
  ThumbsDown,
  CloudRain,
} from 'lucide-react';
import { FlatLay } from '../components/FlatLay.jsx';
import { outfitGround, outfitPieces, explainOutfit } from '../lib/picker.js';
import {
  formatLongDate,
  formatTemp,
  formatTempShort,
  parseDateUTC,
  weatherLabelFromCode,
} from '../lib/weather.js';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const OCCASIONS = [
  { id: 'work', label: 'College' },
  { id: 'gym', label: 'Gym day' },
  { id: 'weekend', label: 'Weekend' },
  { id: 'out', label: 'Going out' },
];

export function CalendarPage({
  todayStr,
  calendarDays,
  useF,
  wornDays,
  pinnedDays,
  onSwapDay,
  onPinDay,
  onWearDay,
  onChangeDayOccasion,
  onThumbDay,
  ratings,
  lastUndo,
  onUndoThumb,
}) {
  const [selectedIdx, setSelectedIdx] = useState(() => {
    const idx = calendarDays.findIndex((d) => d.dateStr === todayStr);
    return idx >= 0 ? idx : 0;
  });
  const [playing, setPlaying] = useState(false);

  // Play button steps through days from today onward
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setSelectedIdx((prev) => {
        const next = prev + 1;
        if (next >= calendarDays.length) {
          setPlaying(false);
          return prev;
        }
        return next;
      });
    }, 900);
    return () => clearInterval(timer);
  }, [playing, calendarDays.length]);

  const handlePlayToggle = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    const startIdx = Math.max(0, calendarDays.findIndex((d) => d.dateStr === todayStr));
    if (selectedIdx >= calendarDays.length - 1 || selectedIdx < startIdx) {
      setSelectedIdx(startIdx);
    }
    setPlaying(true);
  };

  // Title counts days from today on and distinct outfits in them
  const { activeDayCount, uniqueCount } = useMemo(() => {
    const fromToday = calendarDays.filter((d) => d.dateStr >= todayStr);
    const keys = new Set(fromToday.map((d) => d.key).filter(Boolean));
    return { activeDayCount: fromToday.length, uniqueCount: keys.size };
  }, [calendarDays, todayStr]);

  const selected = calendarDays[selectedIdx] || calendarDays[0];
  const displayOutfit = selected?.outfit || null;
  const displayGround = outfitGround(displayOutfit);
  const isSelectedWorn = Boolean(selected && wornDays[selected.dateStr]);
  const isSelectedPinned = Boolean(selected && pinnedDays[selected.dateStr]);

  const reasons = useMemo(() => {
    if (!selected?.outfit || !selected?.weather) return [];
    return explainOutfit(
      selected.outfit,
      { tempF: selected.weather.tempF, occasion: selected.occasion, precipProb: selected.weather.precipProb },
      selected.score
    );
  }, [selected]);

  const currentVote = useMemo(() => {
    if (!selected?.key) return 0;
    for (let i = ratings.length - 1; i >= 0; i--) {
      if (ratings[i].outfitKey === selected.key) return ratings[i].vote;
    }
    return 0;
  }, [ratings, selected?.key]);

  return (
    <div className="calendar-page">
      <div className="cal-head">
        <div>
          <h1>
            {activeDayCount} days. {uniqueCount} {uniqueCount === 1 ? 'outfit' : 'outfits'}.
          </h1>
          <p>
            Five weeks planned from your forecast and seasonal norms. Weekdays stay shorts-free for college, and any day can be switched to Gym day, Weekend, or Going out.
          </p>
        </div>
      </div>

      <div className="cal-body">
        <div>
          <div className="cal-bar">
            <h2>Five weeks</h2>
            <button type="button" className="plain cal-play" onClick={handlePlayToggle}>
              {playing ? <Pause size={16} /> : <Play size={16} />}
              {playing ? 'Pause' : 'Play'}
            </button>
          </div>

          <div className="cal-week">
            {WEEKDAYS.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>

          <div className="cal-grid">
            {calendarDays.map((day, idx) => {
              const dt = parseDateUTC(day.dateStr);
              const dayNum = dt.getUTCDate();
              const isPast = day.dateStr < todayStr;
              const isToday = day.dateStr === todayStr;
              const isWorn = Boolean(wornDays[day.dateStr]);
              const isPinned = Boolean(pinnedDays[day.dateStr]);
              const showOutfit = !isPast || isWorn;
              const cellOutfit = day.outfit;
              const cellGround = outfitGround(cellOutfit);

              return (
                <button
                  key={day.dateStr}
                  type="button"
                  className={`cal-day${!showOutfit ? ' blank' : ''}${isPast && isWorn ? ' past' : ''}`}
                  aria-current={isToday ? 'date' : undefined}
                  aria-pressed={idx === selectedIdx}
                  disabled={!showOutfit}
                  onClick={() => {
                    setPlaying(false);
                    setSelectedIdx(idx);
                  }}
                >
                  <div className="cal-num">
                    <b>{dayNum}</b>
                    {day.weather && <i>{formatTempShort(day.weather.highF, useF)}</i>}
                  </div>
                  <div
                    className="cal-tile"
                    style={{ '--ground': cellGround, '--n': idx }}
                  >
                    {showOutfit && cellOutfit && <FlatLay outfit={cellOutfit} useThumb />}
                    {(isWorn || isPinned) && (
                      <span className="cal-mark" title={isWorn ? 'Worn' : 'Pinned'}>
                        {isWorn ? <Check size={12} /> : <Pin size={11} />}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {selected && (
          <aside className={`cal-panel${playing ? ' quick' : ''}`}>
            <div className="cal-panel-top">
              <h2>{formatLongDate(selected.dateStr)}</h2>
            </div>

            {selected.weather && (
              <p className="cal-weather">
                <b>
                  {formatTemp(selected.weather.highF, useF)} / {formatTemp(selected.weather.lowF, useF)}
                </b>{' '}
                · {weatherLabelFromCode(selected.weather.weatherCode)}
                {selected.weather.precipProb >= 50 && (
                  <span className="wet">
                    <CloudRain size={15} />
                    {Math.round(selected.weather.precipProb)}% rain
                  </span>
                )}
              </p>
            )}

            <div className="stage" style={{ '--ground': displayGround }}>
              {displayOutfit && <FlatLay key={`${selected.dateStr}-${selected.key}`} outfit={displayOutfit} animate />}
            </div>

            <div className="segmented" role="group" aria-label="Day occasion">
              {OCCASIONS.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={selected.occasion === o.id}
                  onClick={() => onChangeDayOccasion(selected.dateStr, o.id)}
                >
                  {o.label}
                </button>
              ))}
            </div>

            <div className="actions">
              <button type="button" className="big" onClick={() => onWearDay(selected.dateStr, selected)}>
                <Check size={16} />
                {isSelectedWorn ? 'Worn' : 'Mark worn'}
              </button>
              <button type="button" className="plain" onClick={() => onSwapDay(selected.dateStr)}>
                <RefreshCw size={15} />
                Swap
              </button>
              <button
                type="button"
                className="plain"
                aria-pressed={isSelectedPinned}
                onClick={() => onPinDay(selected.dateStr, selected)}
              >
                <Pin size={15} />
                {isSelectedPinned ? 'Pinned' : 'Pin'}
              </button>
            </div>

            <div className="rate">
              <button
                type="button"
                className="icon-button"
                aria-label="Thumbs up"
                aria-pressed={currentVote === 1}
                onClick={() => onThumbDay(selected.dateStr, selected, 1)}
              >
                <ThumbsUp size={18} />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="Thumbs down"
                aria-pressed={currentVote === -1}
                onClick={() => onThumbDay(selected.dateStr, selected, -1)}
              >
                <ThumbsDown size={18} />
              </button>
              {lastUndo && (
                <p>
                  Swapped out.{' '}
                  <button type="button" onClick={onUndoThumb}>
                    Undo
                  </button>
                </p>
              )}
            </div>

            <p className="why">{reasons.join(' ')}</p>

            {displayOutfit && (
              <ul className="cal-pieces">
                {outfitPieces(displayOutfit).map((p) => (
                  <li key={p.id}>
                    <img src={p.thumb || p.picture} alt={p.name} />
                    <span>{p.name}</span>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
