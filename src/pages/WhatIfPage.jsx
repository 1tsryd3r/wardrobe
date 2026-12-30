import React, { useState, useEffect, useMemo } from 'react';
import { GarmentSvg } from '../components/GarmentArt.jsx';
import { FlatLay } from '../components/FlatLay.jsx';
import { getWhatIfCatalog, FLATLAY_GROUNDS, outfitGround } from '../lib/picker.js';
import { runWorkerJob } from '../lib/workerClient.js';

export function WhatIfPage({ closet, initialKind = null, initialColor = null }) {
  const catalog = useMemo(() => getWhatIfCatalog(closet), [closet]);
  const [selectedKind, setSelectedKind] = useState(initialKind || catalog[0]?.kind || 'oxford-shirt');
  const [selectedColor, setSelectedColor] = useState(initialColor || null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (initialKind) setSelectedKind(initialKind);
    if (initialColor) setSelectedColor(initialColor);
  }, [initialKind, initialColor]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    runWorkerJob('whatif-kind', { closet, kind: selectedKind })
      .then((res) => {
        if (!alive) return;
        setData(res);
        setLoading(false);
        if (res?.byColor?.length) {
          setSelectedColor((prev) => {
            if (prev && res.byColor.some((c) => c.colorFamily === prev)) return prev;
            const best = [...res.byColor].sort((a, b) => b.added - a.added)[0];
            return best?.colorFamily || res.byColor[0].colorFamily;
          });
        }
      })
      .catch(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [closet, selectedKind]);

  const activeColorObj = useMemo(() => {
    if (!data?.byColor?.length) return null;
    return data.byColor.find((c) => c.colorFamily === selectedColor) || data.byColor[0];
  }, [data, selectedColor]);

  const maxAdded = useMemo(() => {
    if (!data?.byColor?.length) return 1;
    return Math.max(1, ...data.byColor.map((c) => c.added));
  }, [data]);

  const ground = activeColorObj
    ? FLATLAY_GROUNDS[activeColorObj.colorFamily] || '#e2b26f'
    : '#e2b26f';

  return (
    <div className="whatif">
      <div className="kinds" role="tablist" aria-label="Clothing kind">
        {catalog.map((item) => (
          <button
            key={item.kind}
            type="button"
            aria-pressed={selectedKind === item.kind}
            onClick={() => {
              setSelectedKind(item.kind);
              setSelectedColor(null);
            }}
          >
            <GarmentSvg kind={item.kind} color="#3a3936" className="kind-icon" />
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      <section className="try">
        <div className="try-stage" style={{ '--ground': ground }}>
          <p className="huge">
            {loading || !activeColorObj ? '...' : `+${activeColorObj.added}`}
          </p>
          <p className="huge-label">
            {activeColorObj
              ? `new strong ${activeColorObj.added === 1 ? 'outfit' : 'outfits'}`
              : 'counting...'}
          </p>
          <div className="try-picture">
            {activeColorObj && (
              <GarmentSvg
                kind={selectedKind}
                color={activeColorObj.color}
                title={activeColorObj.piece.name}
                className="try-svg"
              />
            )}
          </div>
        </div>

        <div className="try-side">
          <h1>
            {activeColorObj
              ? `${activeColorObj.colorFamily[0].toUpperCase() + activeColorObj.colorFamily.slice(1)} ${data.kindDef.label.toLowerCase()}`
              : 'What if'}
          </h1>

          <p className="try-text">
            {data && activeColorObj ? (
              <>
                You have <b>{data.baseline}</b> strong outfits now. Adding this brings your closet to{' '}
                <b>{activeColorObj.total}</b> strong outfits across eight seasonal test days.
                {activeColorObj.owned ? ' You already own one in this kind and color.' : ''}
              </>
            ) : (
              'Calculating combinations across eight test days...'
            )}
          </p>

          {data?.byColor && (
            <div className="colors" style={{ '--n': data.byColor.length }} role="group" aria-label="Compare colors">
              {data.byColor.map((c) => {
                const pct = Math.max(6, Math.round((c.added / maxAdded) * 100));
                const pressed = activeColorObj?.colorFamily === c.colorFamily;
                return (
                  <button
                    key={c.colorFamily}
                    type="button"
                    aria-pressed={pressed}
                    onClick={() => setSelectedColor(c.colorFamily)}
                    title={`${c.colorFamily}: +${c.added} outfits${c.owned ? ' (already owned)' : ''}`}
                  >
                    <span className="tall">
                      <b>+{c.added}</b>
                      <i
                        style={{
                          height: `${pct}%`,
                          background: c.color,
                          opacity: c.owned ? 0.45 : 1,
                        }}
                      />
                    </span>
                    <span className="color-name">{c.colorFamily}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {activeColorObj?.sampleOutfits?.length > 0 && (
        <section className="whatif-part">
          <div className="section-head">
            <h2>Sample outfits it unlocks</h2>
            <p>Each scores 72 or higher across work, weekend, or going out.</p>
          </div>
          <div className="examples">
            {activeColorObj.sampleOutfits.map((ex, idx) => {
              // Render hypothetical piece with its SVG inside FlatLay
              const patchedOutfit = {};
              for (const [k, v] of Object.entries(ex.outfit)) {
                if (!v) continue;
                patchedOutfit[k] = v.id === activeColorObj.piece.id
                  ? { ...v, svgKind: selectedKind }
                  : v;
              }
              return (
                <figure key={idx}>
                  <div className="look-art" style={{ '--ground': outfitGround(ex.outfit) }}>
                    <FlatLay outfit={patchedOutfit} useThumb />
                  </div>
                  <figcaption>
                    <b>{ex.day.tempF}°F · {ex.day.occasion === 'out' ? 'Going out' : ex.day.occasion === 'weekend' ? 'Weekend' : 'Work'}</b>
                    <span>Score {Math.round(ex.score)}</span>
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
