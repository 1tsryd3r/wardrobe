import React, { useMemo, useState } from 'react';
import {
  MapPin,
  Lock,
  Unlock,
  Heart,
  ThumbsUp,
  ThumbsDown,
  CloudRain,
  RefreshCw,
  Check,
  Sparkles,
  WashingMachine,
} from 'lucide-react';
import { FlatLay } from '../components/FlatLay.jsx';
import {
  outfitGround,
  explainOutfit,
  summarizeTaste,
  WHATIF_COLORS,
} from '../lib/picker.js';
import {
  formatLongDate,
  formatShortDay,
  formatTemp,
  formatTempShort,
  weatherLabelFromCode,
} from '../lib/weather.js';

const OCCASIONS = [
  { id: 'work', label: 'College' },
  { id: 'gym', label: 'Gym day' },
  { id: 'weekend', label: 'Weekend' },
  { id: 'out', label: 'Going out' },
];

export function TodayPage({
  todayStr,
  selectedDate,
  onSelectDate,
  location,
  useF,
  weatherOffline,
  onOpenLocation,
  dayWeather,
  occasion,
  onChangeOccasion,
  currentEntry,
  lockedSlots,
  onToggleLock,
  onToggleLaundry,
  laundryCount,
  onOpenLaundryCloset,
  isWorn,
  isSaved,
  onWear,
  onShowAnother,
  onToggleSave,
  onThumb,
  lastUndo,
  onUndoThumb,
  weekDays,
  closet,
  ratings,
  onStartSwipes,
  noShoesNotice,
}) {
  const [animKey, setAnimKey] = useState(0);
  const outfit = currentEntry?.outfit || null;
  const score = currentEntry?.score || null;
  const ground = outfitGround(outfit);

  const reasons = useMemo(() => {
    if (!outfit || !dayWeather) return [];
    return explainOutfit(outfit, { tempF: dayWeather.tempF, occasion, precipProb: dayWeather.precipProb }, score);
  }, [outfit, dayWeather, occasion, score]);

  const learned = useMemo(() => summarizeTaste(ratings, closet), [ratings, closet]);

  const handleSwap = () => {
    setAnimKey((k) => k + 1);
    onShowAnother();
  };

  const handleThumbDown = () => {
    setAnimKey((k) => k + 1);
    onThumb(-1);
  };

  const piecesWithSlot = useMemo(() => {
    if (!outfit) return [];
    const list = [];
    if (outfit.layer) list.push({ slot: 'layer', piece: outfit.layer });
    if (outfit.mid) list.push({ slot: 'mid', piece: outfit.mid });
    if (outfit.dress) list.push({ slot: 'dress', piece: outfit.dress });
    if (outfit.top) list.push({ slot: 'top', piece: outfit.top });
    if (outfit.bottom) list.push({ slot: 'bottom', piece: outfit.bottom });
    if (outfit.shoes) list.push({ slot: 'shoes', piece: outfit.shoes });
    return list;
  }, [outfit]);

  const currentVote = useMemo(() => {
    if (!currentEntry) return 0;
    for (let i = ratings.length - 1; i >= 0; i--) {
      if (ratings[i].outfitKey === currentEntry.key) return ratings[i].vote;
    }
    return 0;
  }, [ratings, currentEntry]);

  return (
    <div className="today-page">
      <section className="today-main" style={{ '--ground': ground }}>
        <div className="stage">
          {outfit ? (
            <FlatLay key={`${selectedDate}-${currentEntry?.key}-${animKey}`} outfit={outfit} animate />
          ) : (
            <p className="empty-note">
              No available outfit matches this mode right now. Unlock a piece or take items out of laundry in Closet.
            </p>
          )}
        </div>

        <div className="brief">
          <div className="brief-top">
            <h1>{formatLongDate(selectedDate)}</h1>

            <p className="weather">
              {dayWeather ? (
                <>
                  <b>
                    {formatTemp(dayWeather.highF, useF)} / {formatTemp(dayWeather.lowF, useF)}
                  </b>{' '}
                  · {weatherLabelFromCode(dayWeather.weatherCode)}
                  {dayWeather.precipProb >= 50 && (
                    <span className="wet">
                      <CloudRain size={16} />
                      {Math.round(dayWeather.precipProb)}% rain
                    </span>
                  )}
                  {dayWeather.source === 'normal' && ' · Typical for this week'}
                  {dayWeather.source === 'fallback' && ' · Estimated temperature'}
                </>
              ) : (
                'Loading weather...'
              )}
            </p>

            <div className="locate-row">
              <button type="button" className="locate" onClick={onOpenLocation}>
                <MapPin size={15} />
                {location?.label || 'Your location'} · Change
              </button>
              {laundryCount > 0 && (
                <button type="button" className="locate laundry-link" onClick={onOpenLaundryCloset}>
                  <WashingMachine size={15} />
                  {laundryCount} in laundry · Manage
                </button>
              )}
              {weatherOffline && (
                <p className="locate-note">Offline — using last saved weather.</p>
              )}
              {noShoesNotice && (
                <p className="locate-note">No shoes in your photos yet — showing tops, layers, and bottoms.</p>
              )}
            </div>

            <div className="segmented" role="group" aria-label="Occasion">
              {OCCASIONS.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={occasion === o.id}
                  onClick={() => onChangeOccasion(o.id)}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          <div className="actions">
            <button
              type="button"
              className="big"
              onClick={onWear}
              disabled={!outfit}
            >
              {isWorn ? <Check size={18} /> : null}
              {isWorn ? 'Worn' : 'Wear this'}
            </button>
            <button type="button" className="plain" onClick={handleSwap} disabled={!outfit}>
              <RefreshCw size={16} />
              Show another
            </button>
            <button
              type="button"
              className="icon-button heart"
              aria-label={isSaved ? 'Remove from saved' : 'Save outfit'}
              aria-pressed={isSaved}
              onClick={onToggleSave}
              disabled={!outfit}
            >
              <Heart size={22} fill={isSaved ? 'currentColor' : 'none'} />
            </button>
          </div>

          <div className="rate">
            <button
              type="button"
              className="icon-button"
              aria-label="Thumbs up"
              aria-pressed={currentVote === 1}
              onClick={() => onThumb(1)}
              disabled={!outfit}
            >
              <ThumbsUp size={19} />
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label="Thumbs down"
              aria-pressed={currentVote === -1}
              onClick={handleThumbDown}
              disabled={!outfit}
            >
              <ThumbsDown size={19} />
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

          {reasons.length > 0 && (
            <p className="why">{reasons.join(' ')}</p>
          )}

          {piecesWithSlot.length > 0 && (
            <ul className="pieces">
              {piecesWithSlot.map(({ slot, piece }) => {
                const locked = Boolean(lockedSlots[slot]);
                return (
                  <li key={`${slot}-${piece.id}`}>
                    <img src={piece.thumb || piece.picture} alt={piece.name} />
                    <span>
                      {piece.name}
                      <small>
                        {piece.colorFamily} · {piece.fabric}
                      </small>
                    </span>
                    <div className="piece-row-btns">
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`Mark ${piece.name} in laundry`}
                        onClick={() => {
                          setAnimKey((k) => k + 1);
                          onToggleLaundry(piece.id);
                        }}
                        title="In laundry (remove from suggestions)"
                      >
                        <WashingMachine size={17} />
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={locked ? `Unlock ${piece.name}` : `Lock ${piece.name}`}
                        aria-pressed={locked}
                        onClick={() => onToggleLock(slot, piece)}
                        title={locked ? 'Unlock piece' : 'Lock piece'}
                      >
                        {locked ? <Lock size={17} /> : <Unlock size={17} />}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <section className="week">
        <h2>The week ahead</h2>
        <div className="week-row">
          {weekDays.map((wd) => {
            const isSel = wd.dateStr === selectedDate;
            const isToday = wd.dateStr === todayStr;
            return (
              <button
                key={wd.dateStr}
                type="button"
                className="week-day"
                aria-current={isSel ? 'date' : undefined}
                onClick={() => onSelectDate(wd.dateStr)}
              >
                <div className="flatlay-box" style={{ '--ground': outfitGround(wd.outfit) }}>
                  {wd.outfit && <FlatLay outfit={wd.outfit} useThumb />}
                </div>
                <span>
                  <b>{isToday ? 'Today' : formatShortDay(wd.dateStr)}</b>{' '}
                  <small>{formatTempShort(wd.weather?.highF, useF)}</small>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="learned">
        <div className="learned-head">
          <div>
            <h2>What your thumbs have taught it</h2>
            <p>{learned.summary}</p>
          </div>
          <button type="button" className="plain" onClick={onStartSwipes}>
            <Sparkles size={16} />
            Do another swipe round
          </button>
        </div>

        {(learned.likedPieces.length > 0 ||
          learned.dislikedPieces.length > 0 ||
          learned.likedPairs.length > 0 ||
          learned.dislikedPairs.length > 0) && (
          <div className="learned-lists">
            <div>
              <h3>More of</h3>
              <ul>
                {learned.likedPairs.map((pair) => (
                  <li key={pair.key}>
                    <span className="learned-colors">
                      <i style={{ background: WHATIF_COLORS[pair.c1] || '#888' }} />
                      <i style={{ background: WHATIF_COLORS[pair.c2] || '#888' }} />
                    </span>
                    <span>
                      {pair.label}
                      <small>{pair.up} up</small>
                    </span>
                  </li>
                ))}
                {learned.likedPieces.map(({ piece, up }) => (
                  <li key={piece.id}>
                    <img src={piece.thumb || piece.picture} alt={piece.name} />
                    <span>
                      {piece.name}
                      <small>{up} up</small>
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3>Less of</h3>
              <ul>
                {learned.dislikedPairs.map((pair) => (
                  <li key={pair.key}>
                    <span className="learned-colors">
                      <i style={{ background: WHATIF_COLORS[pair.c1] || '#888' }} />
                      <i style={{ background: WHATIF_COLORS[pair.c2] || '#888' }} />
                    </span>
                    <span>
                      {pair.label}
                      <small>{pair.down} down</small>
                    </span>
                  </li>
                ))}
                {learned.dislikedPieces.map(({ piece, down }) => (
                  <li key={piece.id}>
                    <img src={piece.thumb || piece.picture} alt={piece.name} />
                    <span>
                      {piece.name}
                      <small>{down} down</small>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
