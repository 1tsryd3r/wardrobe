import React, { useState, useEffect, useMemo } from 'react';
import { Heart, Check } from 'lucide-react';
import { FlatLay } from '../components/FlatLay.jsx';
import { outfitGround, outfitPieces } from '../lib/picker.js';
import { runWorkerJob } from '../lib/workerClient.js';

const FILTERS = [
  { id: 'work', label: 'College' },
  { id: 'gym', label: 'Gym day' },
  { id: 'weekend', label: 'Weekend' },
  { id: 'out', label: 'Going out' },
  { id: 'saved', label: 'Saved' },
];

export function LooksPage({
  closet,
  ratings,
  baseTempF,
  savedLooks,
  onToggleSave,
  onWearLookToday,
}) {
  const [filter, setFilter] = useState('work');
  const [looks, setLooks] = useState([]);
  const [loading, setLoading] = useState(false);

  const closetById = useMemo(() => new Map(closet.map((p) => [p.id, p])), [closet]);
  const savedSet = useMemo(() => new Set(savedLooks.map((s) => s.key)), [savedLooks]);

  useEffect(() => {
    if (filter === 'saved') return;
    let alive = true;
    setLoading(true);
    runWorkerJob('looks', { closet, ratings, occasion: filter, baseTempF })
      .then((res) => {
        if (alive) {
          setLooks(res || []);
          setLoading(false);
        }
      })
      .catch(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [closet, ratings, filter, baseTempF]);

  const displayed = useMemo(() => {
    if (filter !== 'saved') return looks;
    return savedLooks
      .map((s) => {
        const outfit = {
          top: s.slots?.top ? closetById.get(s.slots.top) : null,
          mid: s.slots?.mid ? closetById.get(s.slots.mid) : null,
          dress: s.slots?.dress ? closetById.get(s.slots.dress) : null,
          bottom: s.slots?.bottom ? closetById.get(s.slots.bottom) : null,
          layer: s.slots?.layer ? closetById.get(s.slots.layer) : null,
          shoes: s.slots?.shoes ? closetById.get(s.slots.shoes) : null,
        };
        if (!outfit.top && !outfit.dress) return null;
        return {
          key: s.key,
          outfit,
          title: s.title || 'Saved look',
          note: s.note || outfitPieces(outfit).map((p) => p.name).join(' · '),
        };
      })
      .filter(Boolean);
  }, [filter, looks, savedLooks, closetById]);

  return (
    <div className="looks-page">
      <div className="page-head">
        <div>
          <h1>Looks</h1>
          <p className="page-sub">Distinct outfits for College, Gym day (dry-fit + track pants), Weekend, and Going out.</p>
        </div>
        <div className="segmented" role="group" aria-label="Look occasion">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
              {f.id === 'saved' && savedLooks.length > 0 ? ` (${savedLooks.length})` : ''}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="empty-note">Scoring outfits from your closet...</p>
      ) : displayed.length === 0 ? (
        <p className="empty-note">
          {filter === 'saved'
            ? 'No saved outfits yet. Tap the heart on Today or any look here to keep it.'
            : 'No available outfits for this mode right now (check if key pieces are marked in laundry).'}
        </p>
      ) : (
        <div className="look-grid">
          {displayed.map((item) => {
            const isSaved = savedSet.has(item.key);
            return (
              <article key={item.key}>
                <div className="look-art" style={{ '--ground': outfitGround(item.outfit) }}>
                  <FlatLay outfit={item.outfit} useThumb />
                </div>
                <div className="look-text">
                  <h3>{item.title}</h3>
                  <p>{item.note}</p>
                  <div className="actions">
                    <button
                      type="button"
                      className="plain"
                      onClick={() => onWearLookToday(item)}
                    >
                      <Check size={15} />
                      Wear today
                    </button>
                    <button
                      type="button"
                      className="icon-button heart"
                      aria-label={isSaved ? 'Unsave look' : 'Save look'}
                      aria-pressed={isSaved}
                      onClick={() => onToggleSave(item)}
                    >
                      <Heart size={20} fill={isSaved ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
