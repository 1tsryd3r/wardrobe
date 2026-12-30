import React from 'react';
import { GarmentSvg } from './GarmentArt.jsx';

/**
 * Renders an outfit laid out like clothes on a bed (matching PLAN.md & reference site):
 * - With layer + top + bottom + shoes: layer top-left, top top-right, bottom bottom-right, shoes bottom-left
 * - With no layer & mid+top: sweater(mid) top-left, shirt(top) top-right, bottom bottom-right, shoes bottom-left
 * - With no layer & single top: top top-left, bottom bottom-right, shoes bottom-left (class "three")
 * - With layer + mid + top: three in a row across the top (class "five")
 * - With dress: dress takes whole right side, layer top-left, shoes bottom-left
 * - No boxes around the clothes; soft shadow on each piece.
 */
function PieceImg({ piece, className, useThumb = false }) {
  if (!piece) return null;
  if (piece.svgKind) {
    return (
      <GarmentSvg
        kind={piece.svgKind}
        color={piece.color}
        title={piece.name}
        className={`fl-svg ${className}`}
      />
    );
  }
  const src = useThumb && piece.thumb ? piece.thumb : piece.picture;
  return (
    <img
      src={src}
      alt={piece.name}
      className={className}
      loading="lazy"
      decoding="async"
      draggable={false}
    />
  );
}

export function FlatLay({ outfit, useThumb = false, animate = false }) {
  if (!outfit) return null;
  const hasLayer = Boolean(outfit.layer);
  const hasMid = Boolean(outfit.mid);
  const hasDress = Boolean(outfit.dress);
  const hasShoes = Boolean(outfit.shoes);

  if (hasDress) {
    const cls = `flatlay fl-dress-layout${!hasLayer ? ' no-layer' : ''}${!hasShoes ? ' no-shoes' : ''}${animate ? ' enter' : ''}`;
    return (
      <div className={cls}>
        {outfit.layer && <PieceImg piece={outfit.layer} className="fl-layer" useThumb={useThumb} />}
        <PieceImg piece={outfit.dress} className="fl-dress" useThumb={useThumb} />
        {outfit.shoes && <PieceImg piece={outfit.shoes} className="fl-shoes" useThumb={useThumb} />}
      </div>
    );
  }

  // Layer + sweater + shirt -> row of three across the top
  if (hasLayer && hasMid) {
    return (
      <div className={`flatlay five${!hasShoes ? ' no-shoes' : ''}${animate ? ' enter' : ''}`}>
        <PieceImg piece={outfit.layer} className="fl-layer" useThumb={useThumb} />
        <PieceImg piece={outfit.mid} className="fl-mid" useThumb={useThumb} />
        <PieceImg piece={outfit.top} className="fl-top" useThumb={useThumb} />
        <PieceImg piece={outfit.bottom} className="fl-bottom" useThumb={useThumb} />
        {outfit.shoes && <PieceImg piece={outfit.shoes} className="fl-shoes" useThumb={useThumb} />}
      </div>
    );
  }

  // No layer, sweater + shirt -> sweater takes top-left, shirt takes top-right
  if (!hasLayer && hasMid) {
    return (
      <div className={`flatlay${!hasShoes ? ' no-shoes' : ''}${animate ? ' enter' : ''}`}>
        <PieceImg piece={outfit.mid} className="fl-layer" useThumb={useThumb} />
        <PieceImg piece={outfit.top} className="fl-top" useThumb={useThumb} />
        <PieceImg piece={outfit.bottom} className="fl-bottom" useThumb={useThumb} />
        {outfit.shoes && <PieceImg piece={outfit.shoes} className="fl-shoes" useThumb={useThumb} />}
      </div>
    );
  }

  // Layer + single top + bottom (+ shoes)
  if (hasLayer) {
    return (
      <div className={`flatlay${!hasShoes ? ' no-shoes' : ''}${animate ? ' enter' : ''}`}>
        <PieceImg piece={outfit.layer} className="fl-layer" useThumb={useThumb} />
        <PieceImg piece={outfit.top} className="fl-top" useThumb={useThumb} />
        <PieceImg piece={outfit.bottom} className="fl-bottom" useThumb={useThumb} />
        {outfit.shoes && <PieceImg piece={outfit.shoes} className="fl-shoes" useThumb={useThumb} />}
      </div>
    );
  }

  // No layer, no mid -> top takes top-left, bottom bottom-right, shoes bottom-left
  return (
    <div className={`flatlay three${!hasShoes ? ' no-shoes' : ''}${animate ? ' enter' : ''}`}>
      <PieceImg piece={outfit.top} className="fl-top" useThumb={useThumb} />
      <PieceImg piece={outfit.bottom} className="fl-bottom" useThumb={useThumb} />
      {outfit.shoes && <PieceImg piece={outfit.shoes} className="fl-shoes" useThumb={useThumb} />}
    </div>
  );
}
