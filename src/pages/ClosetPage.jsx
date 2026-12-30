import React, { useState, useMemo, useEffect } from 'react';
import { ArrowLeft, Pencil, Check, WashingMachine } from 'lucide-react';
import { FlatLay } from '../components/FlatLay.jsx';
import {
  COLOR_FAMILIES,
  FLATLAY_GROUNDS,
  outfitGround,
  rankOutfits,
  DEFAULT_PROFILE,
  buildTasteModel,
} from '../lib/picker.js';

const TYPES = [
  'tee', 'tank', 'henley', 'polo', 'shirt', 'blouse', 'sweater', 'sweatshirt',
  'quarter-zip', 'hoodie', 'dress', 'cardigan', 'blazer', 'jacket', 'vest',
  'coat', 'jean', 'chino', 'trouser', 'jogger', 'legging', 'short', 'skirt',
  'sneaker', 'boot', 'loafer', 'dress-shoe', 'heel', 'flat', 'sandal',
];

const SLOT_BY_TYPE = {
  tee: 'top', tank: 'top', henley: 'top', polo: 'top', shirt: 'top', blouse: 'top',
  sweater: 'top', sweatshirt: 'top', 'quarter-zip': 'top', hoodie: 'top',
  dress: 'dress',
  cardigan: 'layer', blazer: 'layer', jacket: 'layer', vest: 'layer', coat: 'layer',
  jean: 'bottom', chino: 'bottom', trouser: 'bottom', jogger: 'bottom',
  legging: 'bottom', short: 'bottom', skirt: 'bottom',
  sneaker: 'shoes', boot: 'shoes', loafer: 'shoes', 'dress-shoe': 'shoes',
  heel: 'shoes', flat: 'shoes', sandal: 'shoes',
};

const WEAR_TAGS = [
  { id: 'college', label: 'College' },
  { id: 'gym', label: 'Gym' },
  { id: 'weekend', label: 'Weekend' },
  { id: 'out', label: 'Going out' },
  { id: 'home', label: 'Home' },
];

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'top', label: 'Tops' },
  { id: 'layer', label: 'Layers' },
  { id: 'bottom', label: 'Bottoms' },
  { id: 'shoes', label: 'Shoes' },
  { id: 'dress', label: 'Dresses' },
  { id: 'laundry', label: 'In laundry' },
];

export function ClosetPage({
  closet,
  ratings,
  annualPicks,
  baseTempF,
  onUpdatePiece,
  onToggleLaundry,
  onClearLaundry,
  initialFilter = null,
}) {
  const [slotFilter, setSlotFilter] = useState(initialFilter || 'all');
  const [tagFilter, setTagFilter] = useState('all');
  const [rareOnly, setRareOnly] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(null);

  useEffect(() => {
    if (initialFilter) setSlotFilter(initialFilter);
  }, [initialFilter]);

  const laundryCount = useMemo(() => closet.filter((p) => p.inLaundry).length, [closet]);

  const rareIds = useMemo(() => {
    const s = new Set();
    if (!annualPicks) return s;
    for (const p of closet) {
      // Don't flag home-only pieces as "rarely picked" since user doesn't want outfit suggestions for them
      const isHomeOnly = Array.isArray(p.wearFor) && p.wearFor.length === 1 && p.wearFor[0] === 'home';
      if (!isHomeOnly && (annualPicks[p.id] ?? 0) < 6) s.add(p.id);
    }
    return s;
  }, [annualPicks, closet]);

  const visiblePieces = useMemo(() => {
    return closet.filter((p) => {
      if (slotFilter === 'laundry') {
        if (!p.inLaundry) return false;
      } else if (slotFilter !== 'all' && p.slot !== slotFilter) {
        return false;
      }
      if (tagFilter !== 'all') {
        if (!Array.isArray(p.wearFor) || !p.wearFor.includes(tagFilter)) return false;
      }
      if (rareOnly && !rareIds.has(p.id)) return false;
      return true;
    });
  }, [closet, slotFilter, tagFilter, rareOnly, rareIds]);

  const selectedPiece = useMemo(
    () => closet.find((p) => p.id === selectedId) || null,
    [closet, selectedId]
  );

  const bestOutfitsForPiece = useMemo(() => {
    if (!selectedPiece || selectedPiece.inLaundry) return [];
    const byId = new Map(closet.map((p) => [p.id, p]));
    const tasteModel = buildTasteModel(ratings, byId);
    const locked = { [selectedPiece.slot]: selectedPiece };
    const seen = new Set();
    const out = [];
    for (const day of [
      { tempF: baseTempF, occasion: 'work', precipProb: 0 },
      { tempF: baseTempF, occasion: 'gym', precipProb: 0 },
      { tempF: baseTempF, occasion: 'weekend', precipProb: 0 },
      { tempF: Math.min(68, baseTempF), occasion: 'out', precipProb: 0 },
    ]) {
      const ranked = rankOutfits(closet, day, { profile: DEFAULT_PROFILE, tasteModel, locked });
      for (const item of ranked.slice(0, 3)) {
        if (!seen.has(item.key)) {
          seen.add(item.key);
          out.push({ ...item, occasion: day.occasion });
        }
      }
    }
    return out.slice(0, 9);
  }, [selectedPiece, closet, ratings, baseTempF]);

  const startEdit = (piece) => {
    setForm({
      name: piece.name,
      color: piece.color,
      colorFamily: piece.colorFamily,
      type: piece.type,
      warmth: piece.warmth,
      formality: piece.formality,
      fabric: piece.fabric,
      pattern: piece.pattern,
      wearFor: Array.isArray(piece.wearFor) ? [...piece.wearFor] : ['college', 'weekend'],
    });
    setEditing(true);
  };

  const toggleFormTag = (tagId) => {
    setForm((prev) => {
      const has = prev.wearFor.includes(tagId);
      const next = has ? prev.wearFor.filter((t) => t !== tagId) : [...prev.wearFor, tagId];
      return { ...prev, wearFor: next.length ? next : ['home'] };
    });
  };

  const saveEdit = (e) => {
    e.preventDefault();
    if (!selectedPiece || !form) return;
    onUpdatePiece(selectedPiece.id, {
      ...form,
      slot: SLOT_BY_TYPE[form.type] || selectedPiece.slot,
      warmth: Number(form.warmth),
      formality: Number(form.formality),
    });
    setEditing(false);
  };

  const tagLabels = (wearFor) => {
    if (!Array.isArray(wearFor) || wearFor.length === 0) return '';
    return wearFor
      .map((t) => WEAR_TAGS.find((w) => w.id === t)?.label || t)
      .join(' · ');
  };

  if (selectedPiece) {
    const daysYr = annualPicks ? annualPicks[selectedPiece.id] ?? 0 : null;
    const isRare = rareIds.has(selectedPiece.id);

    return (
      <div className="piece-view-inline">
        <div className="piece-bar">
          <button
            type="button"
            onClick={() => {
              setSelectedId(null);
              setEditing(false);
            }}
          >
            <ArrowLeft size={18} />
            Back to closet
          </button>
          {!editing && (
            <button type="button" onClick={() => startEdit(selectedPiece)}>
              <Pencil size={16} />
              Edit details
            </button>
          )}
        </div>

        <section className="piece-hero">
          <div
            className="piece-art"
            style={{ '--ground': FLATLAY_GROUNDS[selectedPiece.colorFamily] || '#e2b26f' }}
          >
            <img
              src={selectedPiece.picture}
              alt={selectedPiece.name}
              style={{ opacity: selectedPiece.inLaundry ? 0.5 : 1 }}
            />
          </div>

          <div className="piece-brief">
            {!editing ? (
              <>
                <div>
                  <h1>{selectedPiece.name}</h1>
                  <p className="piece-tags">
                    {selectedPiece.type} · {selectedPiece.colorFamily} · {selectedPiece.pattern} · {selectedPiece.fabric}
                  </p>
                  {selectedPiece.wearFor?.length > 0 && (
                    <p className="piece-wearfor">
                      Worn for: <b>{tagLabels(selectedPiece.wearFor)}</b>
                    </p>
                  )}
                </div>

                {selectedPiece.inLaundry && (
                  <p className="piece-rare">
                    Currently in laundry — removed from all outfit suggestions until you mark it clean.
                  </p>
                )}

                {!selectedPiece.inLaundry && isRare && (
                  <p className="piece-rare">
                    Rarely picked — estimated under 6 days in a normal year ({daysYr} days/yr).
                  </p>
                )}

                <dl className="piece-numbers">
                  <div>
                    <dd>{selectedPiece.warmth}/5</dd>
                    <dt>Warmth</dt>
                  </div>
                  <div>
                    <dd>{selectedPiece.formality}/5</dd>
                    <dt>Dressiness</dt>
                  </div>
                </dl>

                {selectedPiece.press && <p className="piece-why">{selectedPiece.press}</p>}

                <div className="actions">
                  <button
                    type="button"
                    className={selectedPiece.inLaundry ? 'big' : 'plain'}
                    onClick={() => onToggleLaundry(selectedPiece.id)}
                  >
                    <WashingMachine size={16} />
                    {selectedPiece.inLaundry ? 'Back from laundry' : 'Mark in laundry'}
                  </button>
                  <button type="button" className="plain" onClick={() => startEdit(selectedPiece)}>
                    <Pencil size={16} />
                    Edit details &amp; tags
                  </button>
                </div>
              </>
            ) : (
              <form className="piece-edit-form" onSubmit={saveEdit}>
                <h2>Edit piece</h2>
                <label className="edit-field">
                  <span>Name</span>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                  />
                </label>

                <div className="edit-field">
                  <span>Wear for</span>
                  <div className="segmented" style={{ marginTop: 4 }}>
                    {WEAR_TAGS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        aria-pressed={form.wearFor.includes(t.id)}
                        onClick={() => toggleFormTag(t.id)}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="edit-row">
                  <label className="edit-field">
                    <span>Type</span>
                    <select
                      value={form.type}
                      onChange={(e) => setForm({ ...form, type: e.target.value })}
                    >
                      {TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </label>

                  <label className="edit-field">
                    <span>Color family</span>
                    <select
                      value={form.colorFamily}
                      onChange={(e) => setForm({ ...form, colorFamily: e.target.value })}
                    >
                      {COLOR_FAMILIES.map((cf) => (
                        <option key={cf} value={cf}>{cf}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="edit-row">
                  <label className="edit-field">
                    <span>Color hex</span>
                    <div className="color-pick-row">
                      <input
                        type="color"
                        value={form.color}
                        onChange={(e) => setForm({ ...form, color: e.target.value })}
                      />
                      <input
                        type="text"
                        value={form.color}
                        onChange={(e) => setForm({ ...form, color: e.target.value })}
                      />
                    </div>
                  </label>

                  <label className="edit-field">
                    <span>Fabric</span>
                    <input
                      type="text"
                      value={form.fabric}
                      onChange={(e) => setForm({ ...form, fabric: e.target.value })}
                    />
                  </label>
                </div>

                <div className="edit-row">
                  <label className="edit-field">
                    <span>Warmth (1–5)</span>
                    <select
                      value={form.warmth}
                      onChange={(e) => setForm({ ...form, warmth: Number(e.target.value) })}
                    >
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </label>

                  <label className="edit-field">
                    <span>Dressiness (1–5)</span>
                    <select
                      value={form.formality}
                      onChange={(e) => setForm({ ...form, formality: Number(e.target.value) })}
                    >
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="actions">
                  <button type="submit" className="big">
                    <Check size={16} />
                    Save changes
                  </button>
                  <button type="button" className="plain" onClick={() => setEditing(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>

        <section className="piece-outfits">
          <div className="page-head">
            <h2>Best outfits with this piece</h2>
          </div>
          {selectedPiece.inLaundry ? (
            <p className="piece-note">Mark this piece back from laundry to see outfit suggestions for it.</p>
          ) : bestOutfitsForPiece.length > 0 ? (
            <div className="look-grid">
              {bestOutfitsForPiece.map((item) => (
                <article key={item.key}>
                  <div className="look-art" style={{ '--ground': outfitGround(item.outfit) }}>
                    <FlatLay outfit={item.outfit} useThumb />
                  </div>
                  <div className="look-text">
                    <h3>
                      {item.occasion === 'out'
                        ? 'Going out'
                        : item.occasion === 'gym'
                          ? 'Gym day'
                          : item.occasion === 'weekend'
                            ? 'Weekend'
                            : 'College'}
                    </h3>
                    <p>Score {Math.round(item.score.baseScore)}</p>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="piece-note">
              {selectedPiece.type === 'short'
                ? 'Tagged for home / off-campus wear (excluded from college and everyday suggestions).'
                : 'No matching outfits for this piece at today\'s temperature.'}
            </p>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="closet-page">
      <header className="gallery-header">
        <div className="gallery-meta-row">
          <h1 className="piece-count">
            {closet.length} pieces
            {laundryCount > 0 && <small className="laundry-sub"> · {laundryCount} in laundry</small>}
          </h1>
          <div className="gallery-meta-actions">
            {laundryCount > 0 && (
              <button type="button" className="plain" onClick={onClearLaundry}>
                <WashingMachine size={16} />
                Wash day (clear laundry)
              </button>
            )}
            {rareIds.size > 0 && (
              <button
                type="button"
                className="rare-toggle"
                aria-pressed={rareOnly}
                onClick={() => setRareOnly((v) => !v)}
              >
                {rareOnly ? `Showing rarely picked (${rareIds.size})` : `${rareIds.size} rarely picked`}
              </button>
            )}
          </div>
        </div>

        <div className="category-nav" role="tablist" aria-label="Filter closet by category">
          {FILTERS.map((f) => {
            const count =
              f.id === 'all'
                ? closet.length
                : f.id === 'laundry'
                  ? laundryCount
                  : closet.filter((p) => p.slot === f.id).length;
            if (f.id !== 'all' && f.id !== 'laundry' && count === 0) return null;
            return (
              <button
                key={f.id}
                type="button"
                className={slotFilter === f.id ? 'active' : ''}
                onClick={() => setSlotFilter(f.id)}
              >
                {f.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="tag-filter-row" role="group" aria-label="Filter by usage">
          <button
            type="button"
            className={tagFilter === 'all' ? 'active' : ''}
            onClick={() => setTagFilter('all')}
          >
            All uses
          </button>
          {WEAR_TAGS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={tagFilter === t.id ? 'active' : ''}
              onClick={() => setTagFilter(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <div className="gallery-grid">
        {visiblePieces.map((piece) => {
          const isRare = rareIds.has(piece.id);
          return (
            <div key={piece.id} className={`gallery-cell${piece.inLaundry ? ' is-laundry' : ''}`}>
              <button
                type="button"
                className={`laundry-corner${piece.inLaundry ? ' active' : ''}`}
                aria-label={piece.inLaundry ? `Return ${piece.name} from laundry` : `Put ${piece.name} in laundry`}
                aria-pressed={Boolean(piece.inLaundry)}
                title={piece.inLaundry ? 'In laundry (click to return)' : 'Mark in laundry'}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleLaundry(piece.id);
                }}
              >
                <WashingMachine size={15} />
              </button>

              <button
                type="button"
                className="gallery-item"
                onClick={() => setSelectedId(piece.id)}
                title={piece.name}
              >
                <img src={piece.thumb || piece.picture} alt={piece.name} loading="lazy" />
                <span className="gallery-caption">{piece.name}</span>
                <span className="gallery-tags">{tagLabels(piece.wearFor)}</span>
                {piece.inLaundry ? (
                  <span className="laundry-tag">In laundry</span>
                ) : isRare ? (
                  <span className="rare-tag">Rarely picked</span>
                ) : null}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
