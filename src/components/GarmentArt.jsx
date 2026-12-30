import React from 'react';
import { hexToLightness } from '../lib/picker.js';

function strokeFor(hex) {
  return hexToLightness(hex) < 28 ? 'rgba(255,255,255,0.22)' : 'rgba(25,25,25,0.28)';
}

function shadeFor(hex) {
  return hexToLightness(hex) < 28 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
}

/**
 * Clean editorial flat-lay SVG silhouettes for What-If, Missing, and Steve Jobs mode.
 */
export function GarmentSvg({ kind, color = '#1f2d47', className = '', title = '' }) {
  const stroke = strokeFor(color);
  const shade = shadeFor(color);
  const k = (kind || 'tee').toLowerCase();

  const renderShape = () => {
    if (k === 'mock-turtleneck') {
      // Steve Jobs black mock turtleneck
      return (
        <g>
          <path
            d="M82 28 L118 28 L120 44 L158 56 L178 136 L154 143 L142 86 L142 174 L58 174 L58 86 L46 143 L22 136 L42 56 L80 44 Z"
            fill={color}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="81" y="26" width="38" height="16" rx="4" fill={color} stroke={stroke} strokeWidth="2" />
          <line x1="58" y1="165" x2="142" y2="165" stroke={stroke} strokeWidth="1.5" />
        </g>
      );
    }

    if (k === 'oxford-shirt' || k === 'shirt') {
      return (
        <g>
          <path
            d="M78 34 L122 34 L158 52 L178 140 L156 146 L142 88 L142 174 Q100 182 58 174 L58 88 L44 146 L22 140 L42 52 Z"
            fill={color}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Collar */}
          <path d="M78 34 L100 56 L82 58 Z M122 34 L100 56 L118 58 Z" fill={shade} stroke={stroke} strokeWidth="1.5" />
          {/* Placket & buttons */}
          <line x1="100" y1="54" x2="100" y2="177" stroke={stroke} strokeWidth="1.5" />
          {[72, 92, 112, 132, 152].map((y) => (
            <circle key={y} cx="100" cy={y} r="2.2" fill={stroke} />
          ))}
          {/* Chest pocket */}
          <path d="M114 78 H132 V96 L123 101 L114 96 Z" fill={shade} stroke={stroke} strokeWidth="1.3" />
        </g>
      );
    }

    if (k === 'polo') {
      return (
        <g>
          <path
            d="M76 36 L124 36 L158 52 L172 96 L146 105 L140 84 L140 174 L60 174 L60 84 L54 105 L28 96 L42 52 Z"
            fill={color}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M76 36 L100 56 L80 58 Z M124 36 L100 56 L120 58 Z" fill={shade} stroke={stroke} strokeWidth="1.5" />
          <line x1="100" y1="55" x2="100" y2="88" stroke={stroke} strokeWidth="1.8" />
          <circle cx="100" cy="68" r="2.2" fill={stroke} />
          <circle cx="100" cy="80" r="2.2" fill={stroke} />
        </g>
      );
    }

    if (k === 'crew-sweater' || k === 'sweater') {
      return (
        <g>
          <path
            d="M76 38 Q100 52 124 38 L158 54 L178 142 L154 148 L142 90 L142 174 L58 174 L58 90 L46 148 L22 142 L42 54 Z"
            fill={color}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M76 38 Q100 52 124 38" fill="none" stroke={stroke} strokeWidth="4" />
          <rect x="58" y="162" width="84" height="12" fill={shade} stroke={stroke} strokeWidth="1.4" />
        </g>
      );
    }

    if (k === 'quarter-zip') {
      return (
        <g>
          <path
            d="M80 28 L120 28 L122 44 L158 56 L178 142 L154 148 L142 90 L142 174 L58 174 L58 90 L46 148 L22 142 L42 56 L78 44 Z"
            fill={color}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="80" y="28" width="40" height="16" rx="3" fill={shade} stroke={stroke} strokeWidth="1.6" />
          <line x1="100" y1="36" x2="100" y2="88" stroke={stroke} strokeWidth="2.4" />
          <rect x="97" y="84" width="6" height="8" rx="1.5" fill={stroke} />
          <rect x="58" y="162" width="84" height="12" fill={shade} stroke={stroke} strokeWidth="1.4" />
        </g>
      );
    }

    if (k === 'hoodie') {
      return (
        <g>
          <path d="M76 48 Q72 16 100 16 Q128 16 124 48 Z" fill={shade} stroke={stroke} strokeWidth="2" />
          <path
            d="M76 44 L124 44 L158 58 L178 144 L154 150 L142 92 L142 174 L58 174 L58 92 L46 150 L22 144 L42 58 Z"
            fill={color}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M74 128 L126 128 L134 160 L66 160 Z" fill={shade} stroke={stroke} strokeWidth="1.5" />
          <line x1="93" y1="48" x2="91" y2="82" stroke={stroke} strokeWidth="2" />
          <line x1="107" y1="48" x2="109" y2="82" stroke={stroke} strokeWidth="2" />
        </g>
      );
    }

    if (k === 'wool-coat' || k === 'coat') {
      return (
        <g>
          <path
            d="M74 26 L126 26 L160 44 L176 138 L154 144 L144 84 L148 186 L52 186 L56 84 L46 144 L24 138 L40 44 Z"
            fill={color}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Lapels */}
          <path d="M74 26 L100 76 L72 68 Z M126 26 L100 76 L128 68 Z" fill={shade} stroke={stroke} strokeWidth="1.6" />
          <line x1="100" y1="76" x2="100" y2="186" stroke={stroke} strokeWidth="1.6" />
          {[92, 114, 136].map((y) => (
            <circle key={y} cx="94" cy={y} r="3" fill={stroke} />
          ))}
          <line x1="62" y1="128" x2="86" y2="128" stroke={stroke} strokeWidth="2" />
          <line x1="114" y1="128" x2="138" y2="128" stroke={stroke} strokeWidth="2" />
        </g>
      );
    }

    if (k === 'blazer') {
      return (
        <g>
          <path
            d="M74 32 L126 32 L160 48 L176 138 L154 144 L142 84 L144 166 Q122 174 100 166 Q78 174 56 166 L58 84 L46 144 L24 138 L40 48 Z"
            fill={color}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M74 32 L100 92 L74 72 Z M126 32 L100 92 L126 72 Z" fill={shade} stroke={stroke} strokeWidth="1.6" />
          <line x1="100" y1="92" x2="100" y2="166" stroke={stroke} strokeWidth="1.5" />
          <circle cx="94" cy="108" r="3" fill={stroke} />
          <circle cx="94" cy="128" r="3" fill={stroke} />
          <rect x="64" y="132" width="24" height="6" fill={shade} stroke={stroke} strokeWidth="1.4" />
          <rect x="112" y="132" width="24" height="6" fill={shade} stroke={stroke} strokeWidth="1.4" />
        </g>
      );
    }

    if (k === 'light-jacket' || k === 'jacket') {
      return (
        <g>
          <path
            d="M76 34 L124 34 L158 50 L176 138 L154 144 L142 86 L142 168 L58 168 L58 86 L46 144 L24 138 L42 50 Z"
            fill={color}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M76 34 L94 46 L76 52 Z M124 34 L106 46 L124 52 Z" fill={shade} stroke={stroke} strokeWidth="1.5" />
          <line x1="100" y1="44" x2="100" y2="168" stroke={stroke} strokeWidth="2" />
          <line x1="66" y1="126" x2="82" y2="146" stroke={stroke} strokeWidth="2" />
          <line x1="134" y1="126" x2="118" y2="146" stroke={stroke} strokeWidth="2" />
        </g>
      );
    }

    if (k === 'cardigan') {
      return (
        <g>
          <path
            d="M76 34 L124 34 L158 52 L176 140 L154 146 L142 88 L142 174 L58 174 L58 88 L46 146 L24 140 L42 52 Z"
            fill={color}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M76 34 L100 84 L124 34" fill="#f4f0e8" stroke={stroke} strokeWidth="1.6" />
          <line x1="100" y1="84" x2="100" y2="174" stroke={stroke} strokeWidth="1.6" />
          {[96, 114, 132, 150].map((y) => (
            <circle key={y} cx="100" cy={y} r="2.6" fill={stroke} />
          ))}
        </g>
      );
    }

    if (k === 'jeans' || k === 'jean' || k === 'chinos' || k === 'chino' || k === 'wool-trousers' || k === 'trouser') {
      return (
        <g>
          <path
            d="M58 22 H142 L150 182 H112 L100 76 L88 182 H50 Z"
            fill={color}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line x1="58" y1="34" x2="142" y2="34" stroke={stroke} strokeWidth="1.5" />
          <line x1="100" y1="34" x2="100" y2="70" stroke={stroke} strokeWidth="1.6" />
          <circle cx="100" cy="28" r="2.5" fill={stroke} />
          {/* Pockets */}
          <path d="M62 34 Q68 54 80 54" fill="none" stroke={stroke} strokeWidth="1.5" />
          <path d="M138 34 Q132 54 120 54" fill="none" stroke={stroke} strokeWidth="1.5" />
        </g>
      );
    }

    if (k === 'shorts' || k === 'short') {
      return (
        <g>
          <path
            d="M52 44 H148 L158 148 H108 L100 104 L92 148 H42 Z"
            fill={color}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line x1="52" y1="56" x2="148" y2="56" stroke={stroke} strokeWidth="1.5" />
          <line x1="100" y1="56" x2="100" y2="96" stroke={stroke} strokeWidth="1.6" />
        </g>
      );
    }

    if (k === 'skirt') {
      return (
        <g>
          <path
            d="M66 36 H134 L156 164 H44 Z"
            fill={color}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line x1="66" y1="48" x2="134" y2="48" stroke={stroke} strokeWidth="1.6" />
        </g>
      );
    }

    if (k === 'dress') {
      return (
        <g>
          <path
            d="M78 24 Q100 38 122 24 L136 42 L126 88 L154 180 H46 L74 88 L64 42 Z"
            fill={color}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line x1="74" y1="88" x2="126" y2="88" stroke={stroke} strokeWidth="1.5" />
        </g>
      );
    }

    if (k === 'chelsea-boots' || k === 'boot') {
      return (
        <g>
          {/* Left boot */}
          <path
            d="M36 52 H74 V114 L96 128 Q102 134 98 144 H32 V52 Z"
            fill={color}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="48" y="66" width="16" height="36" rx="6" fill={shade} stroke={stroke} strokeWidth="1.4" />
          <rect x="32" y="144" width="66" height="9" rx="2" fill="#2a2622" />
          {/* Right boot */}
          <path
            d="M112 62 H150 V124 L172 138 Q178 144 174 154 H108 V62 Z"
            fill={color}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="124" y="76" width="16" height="36" rx="6" fill={shade} stroke={stroke} strokeWidth="1.4" />
          <rect x="108" y="154" width="66" height="9" rx="2" fill="#2a2622" />
        </g>
      );
    }

    if (k === 'sneakers' || k === 'sneaker' || k === 'flats' || k === 'flat' || k === 'heels' || k === 'heel') {
      // Pair of classic sneakers (used for What-If sneakers AND Steve Jobs grey sneakers)
      return (
        <g>
          {/* Back sneaker */}
          <path
            d="M28 74 L54 74 L76 92 L120 100 Q130 103 128 114 H26 Z"
            fill={color}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="24" y="114" width="106" height="10" rx="4" fill="#ece8df" stroke={stroke} strokeWidth="1.4" />
          {/* Front sneaker */}
          <path
            d="M66 106 L94 106 L118 124 L166 132 Q176 135 174 146 H64 Z"
            fill={color}
            stroke={stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="62" y="146" width="114" height="11" rx="4" fill="#ece8df" stroke={stroke} strokeWidth="1.4" />
          {/* Laces */}
          <line x1="106" y1="116" x2="118" y2="112" stroke="#f4f0e8" strokeWidth="2.2" />
          <line x1="115" y1="122" x2="127" y2="118" stroke="#f4f0e8" strokeWidth="2.2" />
          <line x1="125" y1="128" x2="137" y2="124" stroke="#f4f0e8" strokeWidth="2.2" />
        </g>
      );
    }

    // Default: tee
    return (
      <g>
        <path
          d="M76 38 Q100 54 124 38 L158 52 L172 96 L146 105 L140 84 L140 174 L60 174 L60 84 L54 105 L28 96 L42 52 Z"
          fill={color}
          stroke={stroke}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M76 38 Q100 54 124 38" fill="none" stroke={stroke} strokeWidth="3.5" />
      </g>
    );
  };

  return (
    <svg
      viewBox="0 0 200 200"
      className={className}
      role="img"
      aria-label={title || `${k} illustration`}
    >
      {renderShape()}
    </svg>
  );
}

// Steve Jobs mode outfit pieces (drawn with simple SVG pictures as requested in Stage 5)
export const STEVE_JOBS_OUTFIT = {
  top: {
    id: 'sj-top',
    name: 'Black Mock Turtleneck',
    type: 'sweater',
    slot: 'top',
    color: '#17171a',
    colorFamily: 'black',
    svgKind: 'mock-turtleneck',
  },
  bottom: {
    id: 'sj-bottom',
    name: 'Blue 501 Jeans',
    type: 'jean',
    slot: 'bottom',
    color: '#537396',
    colorFamily: 'blue',
    svgKind: 'jeans',
  },
  shoes: {
    id: 'sj-shoes',
    name: 'Grey 991 Sneakers',
    type: 'sneaker',
    slot: 'shoes',
    color: '#9c9e9f',
    colorFamily: 'grey',
    svgKind: 'sneakers',
  },
};
