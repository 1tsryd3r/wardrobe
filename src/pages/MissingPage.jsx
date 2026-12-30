import React, { useEffect, useState, useMemo } from 'react';
import { GarmentSvg } from '../components/GarmentArt.jsx';
import { WHATIF_COLORS, FLATLAY_GROUNDS } from '../lib/picker.js';
import { runWorkerJob } from '../lib/workerClient.js';

const SPECTRUM_COLORS = [
  'white', 'cream', 'beige', 'tan', 'brown', 'burgundy', 'pink',
  'olive', 'green', 'blue', 'navy', 'grey', 'charcoal', 'black',
];

export function MissingPage({ closet, onJumpToWhatIf }) {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const closetById = useMemo(() => new Map(closet.map((p) => [p.id, p])), [closet]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    runWorkerJob('missing', { closet })
      .then((res) => {
        if (alive) {
          setReport(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [closet]);

  const byColor = useMemo(() => {
    const map = new Map(SPECTRUM_COLORS.map((c) => [c, []]));
    for (const p of closet) {
      const target = map.has(p.colorFamily) ? p.colorFamily : 'grey';
      map.get(target).push(p);
    }
    return SPECTRUM_COLORS.map((cf) => ({
      colorFamily: cf,
      hex: WHATIF_COLORS[cf],
      pieces: map.get(cf) || [],
    }));
  }, [closet]);

  const maxAdded = report?.top5?.[0]?.added || 1;

  return (
    <div className="missing-page">
      <div className="page-head wide">
        <h1>What&apos;s missing</h1>
        <p>
          Your closet stacked by color, followed by the five additions that unlock the most new strong outfits across the year.
        </p>
      </div>

      <section className="spectrum" style={{ '--colors': SPECTRUM_COLORS.length }} aria-label="Clothes by color">
        {byColor.map((col) => (
          <div key={col.colorFamily} className={`column${col.pieces.length === 0 ? ' none' : ''}`}>
            <div className="stack">
              {col.pieces.map((p) => (
                <img key={p.id} src={p.thumb || p.picture} alt={p.name} title={p.name} loading="lazy" />
              ))}
            </div>
            <span className="swatch" style={{ background: col.hex }} />
            <div className="count">
              <b>{col.pieces.length}</b>
              <span>{col.colorFamily}</span>
            </div>
          </div>
        ))}
      </section>

      <section className="buy">
        <div className="section-head">
          <h2>Five pieces to buy, in order</h2>
          <p>
            Each piece is counted on its own across eight seasonal test days (32°F to 78°F, work, weekend, and going out), one per kind, leaving out kinds and colors you already own.
          </p>
        </div>

        {loading ? (
          <p className="empty-note">Counting combinations across your closet...</p>
        ) : report?.top5?.length ? (
          <ol>
            {report.top5.map((rec, idx) => (
              <li key={`${rec.kind}-${rec.colorFamily}`}>
                <div
                  className="idea"
                  style={{ '--tone': FLATLAY_GROUNDS[rec.colorFamily] || '#e2b26f' }}
                >
                  <GarmentSvg kind={rec.kind} color={rec.color} title={`${rec.colorFamily} ${rec.label}`} />
                </div>
                <div className="idea-text">
                  <h3>
                    {idx + 1}. {rec.colorFamily[0].toUpperCase() + rec.colorFamily.slice(1)} {rec.label.toLowerCase()}
                  </h3>
                  <div className="unlock">
                    <b>+{rec.added} new strong outfits</b>
                    <span className="bar">
                      <i style={{ width: `${Math.max(8, (rec.added / maxAdded) * 100)}%` }} />
                    </span>
                  </div>
                  <p className="spec">
                    Goes with {rec.topPartners.length} of your pieces right away:
                  </p>
                  <div className="partners">
                    {rec.topPartners.slice(0, 6).map(({ id }) => {
                      const partner = closetById.get(id);
                      if (!partner) return null;
                      return (
                        <img
                          key={id}
                          src={partner.thumb || partner.picture}
                          alt={partner.name}
                          title={partner.name}
                        />
                      );
                    })}
                  </div>
                  {onJumpToWhatIf && (
                    <button
                      type="button"
                      className="quiet"
                      onClick={() => onJumpToWhatIf(rec.kind, rec.colorFamily)}
                    >
                      Compare colors in What if
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p>Your closet is already well covered across every tested category.</p>
        )}
      </section>

      {report?.tips?.length > 0 && (
        <section className="elevate">
          <div className="section-head">
            <h2>Three ways to wear what you already have</h2>
            <p>No shopping required — just combinations your closet already supports.</p>
          </div>
          <div className="elevate-grid">
            {report.tips.map((tip, i) => (
              <article key={i}>
                <h3>{tip.title}</h3>
                <p>{tip.body}</p>
                <div className="partners">
                  {(tip.partnerIds || []).map((id) => {
                    const p = closetById.get(id);
                    if (!p) return null;
                    return (
                      <img key={id} src={p.thumb || p.picture} alt={p.name} title={p.name} />
                    );
                  })}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
