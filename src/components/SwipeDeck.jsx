import React, { useState, useEffect, useRef, useMemo } from 'react';
import { ThumbsUp, ThumbsDown, RotateCcw, SkipForward } from 'lucide-react';
import { FlatLay } from './FlatLay.jsx';
import {
  outfitGround,
  outfitPieces,
  colorPairKey,
  pickSwipeBatch,
  pickUncertainSwipes,
  summarizeTaste,
  DEFAULT_PROFILE,
} from '../lib/picker.js';

const OCCASION_LABEL = { work: 'College', gym: 'Gym day', weekend: 'Weekend', out: 'Going out' };

export function SwipeDeck({ closet, baseTempF, ratings, onAddRating, onUndoRating, onComplete, onSkipAll }) {
  const [deck, setDeck] = useState([]);
  const [index, setIndex] = useState(0);
  const [history, setHistory] = useState([]); // { item, action: 'up'|'down'|'skip' }
  const [phase2Loaded, setPhase2Loaded] = useState(false);
  const [done, setDone] = useState(false);

  // Drag / pointer tilt state
  const [drag, setDrag] = useState({ active: false, dx: 0, dy: 0 });
  const startRef = useRef({ x: 0, y: 0 });

  // Build initial 6 diverse outfits on mount
  useEffect(() => {
    const initial = pickSwipeBatch(closet, baseTempF, ratings, DEFAULT_PROFILE, 6);
    setDeck(initial);
    setIndex(0);
    setHistory([]);
    setPhase2Loaded(false);
    setDone(false);
  }, [closet.length]); // intentionally only re-init if closet length changes

  // After first 6 are rated/skipped, generate next 6 targeting uncertain pieces/color pairs
  useEffect(() => {
    if (!phase2Loaded && deck.length > 0 && index >= 6) {
      const shownKeys = deck.map((d) => d.key);
      const nextSix = pickUncertainSwipes(closet, baseTempF, ratings, shownKeys, DEFAULT_PROFILE, 6);
      setPhase2Loaded(true);
      if (nextSix.length > 0) {
        setDeck((prev) => [...prev, ...nextSix]);
      } else {
        setDone(true);
      }
    } else if (phase2Loaded && index >= deck.length && deck.length > 0) {
      setDone(true);
    }
  }, [index, phase2Loaded, deck.length]);

  const current = deck[index] || null;
  const totalTarget = 12;

  const commitVote = (vote) => {
    if (!current) return;
    const o = current.outfit;
    const vt = o.mid || o.top;
    const record = {
      outfitKey: current.key,
      pieceIds: outfitPieces(o).map((p) => p.id),
      slots: {
        top: o.top?.id || null,
        mid: o.mid?.id || null,
        dress: o.dress?.id || null,
        bottom: o.bottom?.id || null,
        layer: o.layer?.id || null,
        shoes: o.shoes?.id || null,
      },
      mainColorPair: vt && o.bottom ? colorPairKey(vt.colorFamily, o.bottom.colorFamily) : null,
      layerColorPair:
        o.layer && (vt || o.dress) ? colorPairKey(o.layer.colorFamily, (vt || o.dress).colorFamily) : null,
      occasion: current.occasion,
      vote,
      timestamp: Date.now(),
    };
    onAddRating(record);
    setHistory((h) => [...h, { item: current, action: vote > 0 ? 'up' : 'down' }]);
    setDrag({ active: false, dx: 0, dy: 0 });
    setIndex((i) => i + 1);
  };

  const handleSkip = () => {
    if (!current) return;
    setHistory((h) => [...h, { item: current, action: 'skip' }]);
    setDrag({ active: false, dx: 0, dy: 0 });
    setIndex((i) => i + 1);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const last = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    if (last.action === 'up' || last.action === 'down') {
      onUndoRating();
    }
    setDone(false);
    setIndex((i) => Math.max(0, i - 1));
  };

  // Arrow keys support
  useEffect(() => {
    if (done) return;
    const onKey = (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        commitVote(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        commitVote(-1);
      } else if (e.key === 'Backspace' || (e.key === 'z' && (e.metaKey || e.ctrlKey))) {
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const onPointerDown = (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    startRef.current = { x: e.clientX, y: e.clientY };
    setDrag({ active: true, dx: 0, dy: 0 });
  };

  const onPointerMove = (e) => {
    if (!drag.active) return;
    setDrag({
      active: true,
      dx: e.clientX - startRef.current.x,
      dy: (e.clientY - startRef.current.y) * 0.25,
    });
  };

  const onPointerUp = () => {
    if (!drag.active) return;
    if (drag.dx > 95) {
      commitVote(1);
    } else if (drag.dx < -95) {
      commitVote(-1);
    } else {
      setDrag({ active: false, dx: 0, dy: 0 });
    }
  };

  const learned = useMemo(() => summarizeTaste(ratings, closet), [ratings, closet]);

  if (done || (!current && deck.length > 0 && phase2Loaded)) {
    return (
      <div className="swipe-summary">
        <p className="eyebrow">Taste check complete</p>
        <h1>Here is what it learned</h1>
        <p className="swipe-summary-line">{learned.summary}</p>
        <div className="learned-lists">
          {learned.likedPieces.length > 0 && (
            <div>
              <h3>More of</h3>
              <ul>
                {learned.likedPieces.slice(0, 4).map(({ piece }) => (
                  <li key={piece.id}>
                    <img src={piece.thumb || piece.picture} alt={piece.name} />
                    <span>{piece.name}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {learned.dislikedPieces.length > 0 && (
            <div>
              <h3>Less of</h3>
              <ul>
                {learned.dislikedPieces.slice(0, 4).map(({ piece }) => (
                  <li key={piece.id}>
                    <img src={piece.thumb || piece.picture} alt={piece.name} />
                    <span>{piece.name}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="actions" style={{ marginTop: 28 }}>
          <button type="button" className="big" onClick={onComplete}>
            Open Today
          </button>
        </div>
      </div>
    );
  }

  if (!current) {
    return (
      <div className="empty-note">
        <p>Preparing outfits from your closet...</p>
      </div>
    );
  }

  const tiltDeg = Math.max(-18, Math.min(18, drag.dx * 0.08));
  const likeOpacity = Math.max(0, Math.min(1, (drag.dx - 24) / 80));
  const nopeOpacity = Math.max(0, Math.min(1, (-drag.dx - 24) / 80));
  const ground = outfitGround(current.outfit);
  const shownCount = Math.min(index + 1, totalTarget);

  return (
    <div className="swipe-wrap">
      <div className="swipe-top">
        <div>
          <p className="eyebrow">
            Outfit {shownCount} of {totalTarget} · {OCCASION_LABEL[current.occasion]}
          </p>
          <h1>Would you wear this?</h1>
        </div>
        <button type="button" className="quiet" onClick={onSkipAll}>
          Finish later
        </button>
      </div>

      <div className="swipe-grid">
        <div
          className="swipe-stage-holder"
          style={{
            transform: `translate3d(${drag.dx}px, ${drag.dy}px, 0) rotate(${tiltDeg}deg)`,
            transition: drag.active ? 'none' : 'transform 0.25s cubic-bezier(.2,.8,.2,1)',
            touchAction: 'none',
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div className="stage swipe-stage" style={{ '--ground': ground }}>
            <FlatLay outfit={current.outfit} />
            {likeOpacity > 0.05 && (
              <div className="swipe-badge like" style={{ opacity: likeOpacity }}>
                Like
              </div>
            )}
            {nopeOpacity > 0.05 && (
              <div className="swipe-badge nope" style={{ opacity: nopeOpacity }}>
                Not for me
              </div>
            )}
          </div>
        </div>

        <div className="swipe-side">
          <p className="swipe-hint">
            Drag right or press right arrow to like. Drag left or press left arrow to pass.
            {index >= 6 ? ' These last six test colors and pieces it is still unsure about.' : ''}
          </p>

          <ul className="pieces">
            {outfitPieces(current.outfit).map((p) => (
              <li key={p.id}>
                <img src={p.thumb || p.picture} alt={p.name} />
                <span>
                  {p.name}
                  <small>{p.colorFamily} · {p.fabric}</small>
                </span>
                <span />
              </li>
            ))}
          </ul>

          <div className="swipe-controls">
            <button type="button" className="plain swipe-btn-no" onClick={() => commitVote(-1)}>
              <ThumbsDown size={18} />
              Not for me
            </button>
            <button type="button" className="big swipe-btn-yes" onClick={() => commitVote(1)}>
              <ThumbsUp size={18} />
              Like
            </button>
          </div>

          <div className="swipe-foot">
            <button type="button" className="quiet" onClick={handleUndo} disabled={history.length === 0}>
              <RotateCcw size={15} />
              Undo
            </button>
            <button type="button" className="quiet" onClick={handleSkip}>
              <SkipForward size={15} />
              Skip this one
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
