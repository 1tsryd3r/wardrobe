// Shared outfit picker, scorer, taste learner, packing optimizer, and What-If / Missing engine.
// Pure JS (no AI, no keys, runs identically in main thread, Web Worker, and Vitest).

export const COLOR_FAMILIES = [
  'white', 'cream', 'beige', 'tan', 'brown', 'burgundy', 'red', 'orange',
  'yellow', 'pink', 'purple', 'olive', 'green', 'blue', 'navy', 'grey',
  'charcoal', 'black',
];

export const NEUTRAL_FAMILIES = new Set([
  'black', 'charcoal', 'grey', 'white', 'cream', 'beige',
]);

export const FLATLAY_GROUNDS = {
  black: '#d99a7c',
  navy: '#e2b26f',
  blue: '#e8bd85',
  brown: '#a8c0c6',
  tan: '#9fb9c4',
  green: '#e6b79c',
  olive: '#e3b58b',
  charcoal: '#d9a98a',
  grey: '#c3cb98',
  cream: '#96b0a2',
  beige: '#9db4ab',
  white: '#8fb0c4',
  pink: '#a9bccb',
  yellow: '#a9bccb',
  burgundy: '#c9cfae',
  red: '#c9cfae',
  orange: '#a8c0c6',
  purple: '#c3cb98',
};

export const WHATIF_COLORS = {
  white: '#f1efe8',
  cream: '#ebe3cd',
  beige: '#cbbda8',
  tan: '#b98f5c',
  brown: '#6b4a3f',
  burgundy: '#6d2433',
  pink: '#c08197',
  olive: '#6b6a4a',
  green: '#2c473d',
  blue: '#5f7fa3',
  navy: '#1f2d47',
  grey: '#8f8f92',
  charcoal: '#46464a',
  black: '#17171a',
};

// Default profile tailored for casual college weekdays, distinct weekends, and college-to-gym days
export const DEFAULT_PROFILE = {
  workTarget: 2.4,
  weekendTarget: 1.9,
  outTarget: 3.3,
  gymTarget: 1.2,
  casualWeekdays: true,
};

export const OFFICE_PROFILE = {
  workTarget: 3.2,
  weekendTarget: 2.1,
  outTarget: 3.5,
  gymTarget: 1.2,
  casualWeekdays: false,
};

// --- Color Pair Table ---
const PAIR_MAP = new Map();

function addPairs(score, list) {
  for (const pair of list) {
    const [a, b] = pair.split('+');
    const key = a < b ? `${a}+${b}` : `${b}+${a}`;
    PAIR_MAP.set(key, score);
  }
}

addPairs(6, [
  'navy+tan', 'navy+cream', 'green+tan', 'green+brown', 'brown+cream',
  'pink+navy', 'burgundy+navy', 'yellow+navy', 'orange+navy',
]);

addPairs(5, [
  'navy+brown', 'navy+beige', 'navy+white', 'blue+tan', 'blue+brown',
  'blue+white', 'blue+beige', 'blue+burgundy', 'green+cream', 'green+white',
  'olive+navy', 'olive+cream', 'olive+white', 'brown+beige', 'brown+white',
  'black+beige', 'black+cream', 'black+white', 'charcoal+tan', 'charcoal+cream',
  'charcoal+white', 'charcoal+pink', 'charcoal+burgundy', 'burgundy+tan',
  'burgundy+grey', 'white+tan', 'white+pink', 'red+navy', 'red+blue',
  'red+white', 'yellow+blue', 'orange+blue', 'purple+grey', 'purple+charcoal',
]);

addPairs(4, [
  'navy+grey', 'blue+charcoal', 'blue+cream', 'blue+green', 'blue+olive',
  'blue+pink', 'blue+purple', 'green+beige', 'olive+tan', 'olive+black',
  'olive+brown', 'olive+charcoal', 'olive+grey', 'olive+pink', 'olive+burgundy',
  'black+grey', 'black+tan', 'black+burgundy', 'black+pink', 'charcoal+beige',
  'pink+grey', 'pink+tan', 'pink+cream', 'pink+beige', 'white+grey',
  'cream+tan', 'cream+grey', 'grey+tan', 'red+black', 'red+grey',
  'red+charcoal', 'red+cream', 'red+tan', 'yellow+grey', 'yellow+charcoal',
  'yellow+white', 'orange+white', 'orange+cream', 'orange+brown', 'orange+olive',
  'purple+black', 'purple+white', 'purple+cream',
]);

addPairs(3, [
  'blue+navy', 'blue+grey', 'blue+black', 'green+black', 'green+navy',
  'brown+grey', 'brown+tan', 'brown+charcoal', 'brown+burgundy',
  'charcoal+grey', 'yellow+brown', 'yellow+olive', 'purple+navy',
]);

addPairs(2, ['cream+white']);
addPairs(1, ['beige+tan']);

// Clashes
PAIR_MAP.set('black+navy', -7);
PAIR_MAP.set('black+brown', -5.6);
PAIR_MAP.set('burgundy+pink', -5.6);
PAIR_MAP.set('green+olive', -4.2);
PAIR_MAP.set('burgundy+red', -4.2);
PAIR_MAP.set('orange+red', -4.2);
PAIR_MAP.set('purple+red', -4.2);
PAIR_MAP.set('orange+purple', -4.2);
PAIR_MAP.set('charcoal+navy', -2.8);
PAIR_MAP.set('pink+yellow', -2.8);
PAIR_MAP.set('orange+pink', -2.8);

// --- CIELAB Lightness (L*, 0..100) ---
const labCache = new Map();

export function hexToLightness(hex) {
  if (!hex || typeof hex !== 'string') return 50;
  const cached = labCache.get(hex);
  if (cached !== undefined) return cached;

  let clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
  }
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return 50;

  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;

  const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const y = 0.2126729 * lin(r) + 0.7151522 * lin(g) + 0.072175 * lin(b);
  const fy = y > 0.008856 ? Math.cbrt(y) : 7.787 * y + 16 / 116;
  const L = Math.max(0, Math.min(100, 116 * fy - 16));

  labCache.set(hex, L);
  return L;
}

export function colorPairKey(f1, f2) {
  return f1 < f2 ? `${f1}+${f2}` : `${f2}+${f1}`;
}

export function colorPairScore(p1, p2) {
  if (!p1 || !p2) return 0;
  if (p1.colorFamily === p2.colorFamily) {
    if (p1.colorFamily === 'black') return 1;
    const diff = Math.abs(hexToLightness(p1.color) - hexToLightness(p2.color));
    return diff < 9 ? -7 : 1;
  }
  return PAIR_MAP.get(colorPairKey(p1.colorFamily, p2.colorFamily)) ?? 0;
}

export function effectiveTempF(feelsHighF, feelsLowF) {
  return (2 * feelsHighF + feelsLowF) / 3;
}

export function outfitKey(outfit) {
  if (!outfit) return '';
  const parts = [];
  if (outfit.dress) parts.push(`d:${outfit.dress.id}`);
  if (outfit.top) parts.push(`t:${outfit.top.id}`);
  if (outfit.mid) parts.push(`m:${outfit.mid.id}`);
  if (outfit.bottom) parts.push(`b:${outfit.bottom.id}`);
  if (outfit.layer) parts.push(`l:${outfit.layer.id}`);
  if (outfit.shoes) parts.push(`s:${outfit.shoes.id}`);
  return parts.join('|');
}

export function outfitPieces(outfit) {
  if (!outfit) return [];
  const list = [];
  if (outfit.layer) list.push(outfit.layer);
  if (outfit.mid) list.push(outfit.mid);
  if (outfit.dress) list.push(outfit.dress);
  if (outfit.top) list.push(outfit.top);
  if (outfit.bottom) list.push(outfit.bottom);
  if (outfit.shoes) list.push(outfit.shoes);
  return list;
}

export function outerPiece(outfit) {
  if (!outfit) return null;
  return outfit.layer || outfit.mid || outfit.dress || outfit.top || outfit.bottom || null;
}

export function outfitGround(outfit) {
  const outer = outerPiece(outfit);
  if (!outer) return '#e2b26f';
  return FLATLAY_GROUNDS[outer.colorFamily] || '#e2b26f';
}

// Deterministic hash -> [-4.5, 4.5]
export function datePieceNudge(dateStr, pieceId) {
  if (!dateStr) return 0;
  const s = `${dateStr}::${pieceId}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const u = (h >>> 0) / 4294967295; // [0, 1]
  return (u * 9) - 4.5;
}

function isSuede(piece) {
  return (piece?.fabric || '').toLowerCase().includes('suede');
}

function isLeather(piece) {
  return (piece?.fabric || '').toLowerCase().includes('leather');
}

/**
 * Compute detailed score for an outfit.
 * @param {object} outfit - { top?, mid?, dress?, bottom?, layer?, shoes? }
 * @param {object} day - { tempF, occasion: 'work'|'weekend'|'out', precipProb?: number }
 * @param {object} opts - { profile?, rotation?, dateStr?, tasteModel?, bestWeatherPoints? }
 */
export function scoreOutfit(outfit, day, opts = {}) {
  const profile = opts.profile || DEFAULT_PROFILE;
  const T = day.tempF;
  const occasion = day.occasion || 'work';
  const wet = (day.precipProb ?? 0) >= 50;

  const pieces = outfitPieces(outfit);
  const visibleTop = outfit.mid || outfit.top || null;

  // --- 1. COLOR & PATTERN POINTS ---
  let colorPoints = 0;
  if (outfit.dress) {
    colorPoints += outfit.layer ? 14 : 11;
    if (outfit.layer) {
      colorPoints += colorPairScore(outfit.layer, outfit.dress) * 0.9;
    }
    if (outfit.shoes) {
      colorPoints += outfit.shoes.type === 'sneaker'
        ? 1.5
        : colorPairScore(outfit.shoes, outfit.dress) * 0.9;
    }
  } else {
    if (visibleTop && outfit.bottom) {
      colorPoints += colorPairScore(visibleTop, outfit.bottom) * 1.4;
      const lDiff = Math.abs(hexToLightness(visibleTop.color) - hexToLightness(outfit.bottom.color));
      if (lDiff < 7) colorPoints -= 5;
      else if (lDiff > 20) colorPoints += 3;
    }
    if (outfit.layer && visibleTop) {
      colorPoints += colorPairScore(outfit.layer, visibleTop) * 0.9;
    }
    if (outfit.layer && outfit.bottom) {
      colorPoints += colorPairScore(outfit.layer, outfit.bottom) * 0.8;
    }
    if (outfit.mid && outfit.top) {
      colorPoints += colorPairScore(outfit.top, outfit.mid) * 0.7;
    }
    if (outfit.shoes && outfit.bottom) {
      colorPoints += outfit.shoes.type === 'sneaker'
        ? 1.5
        : colorPairScore(outfit.shoes, outfit.bottom) * 0.9;
    }
  }

  // Distinct non-neutral colors > 3 -> -6
  const nonNeutrals = new Set();
  let patternedCount = 0;
  for (const p of pieces) {
    if (!NEUTRAL_FAMILIES.has(p.colorFamily)) nonNeutrals.add(p.colorFamily);
    if (p.pattern && p.pattern !== 'solid' && p.pattern !== 'marled') patternedCount++;
  }
  if (nonNeutrals.size > 3) colorPoints -= 6;
  if (patternedCount >= 2) colorPoints -= 10;

  // --- 2. DRESS LEVEL POINTS ---
  let dressPoints = 0;
  const target =
    occasion === 'work'
      ? profile.workTarget
      : occasion === 'out'
        ? profile.outTarget
        : occasion === 'gym'
          ? (profile.gymTarget ?? 1.2)
          : profile.weekendTarget;

  let sumForm = 0;
  let minForm = Infinity;
  let maxForm = -Infinity;
  for (const p of pieces) {
    sumForm += p.formality;
    if (p.formality < minForm) minForm = p.formality;
    if (p.formality > maxForm) maxForm = p.formality;
  }
  const avgForm = pieces.length ? sumForm / pieces.length : target;
  dressPoints -= 8 * Math.abs(avgForm - target);

  const formGap = maxForm - minForm;
  if (formGap > 1.5) {
    dressPoints -= 6 * (formGap - 1.5);
  }

  const bottomType = outfit.bottom?.type;
  const topType = outfit.top?.type;
  const midType = outfit.mid?.type;
  const layerType = outfit.layer?.type;
  const shoeType = outfit.shoes?.type;

  const isAthleticBottom = bottomType === 'jogger' || bottomType === 'legging' || bottomType === 'short';
  const hasHoodie = topType === 'hoodie' || midType === 'hoodie';

  // Hard college no-shorts rule on Work (College) and Gym (College + Gym) days
  if ((occasion === 'work' || occasion === 'gym') && bottomType === 'short') {
    dressPoints -= 100;
  }

  // Work & Going out casual-piece penalties (relaxed on Work when casualWeekdays=true for college)
  const strictOccasion = occasion === 'out' || (occasion === 'work' && !profile.casualWeekdays);
  if (strictOccasion) {
    if (isAthleticBottom) dressPoints -= 18;
    if (hasHoodie) dressPoints -= 10;
  }
  if (occasion === 'work' && !profile.casualWeekdays) {
    if (!outfit.dress && visibleTop?.type === 'tee' && !outfit.layer) {
      dressPoints -= 6;
    }
  }

  // Distinct style differentiation across College, Weekend, Gym day, and Going out
  if (profile.casualWeekdays) {
    if (occasion === 'work') {
      // College: crisp smart-casual (solid/marled tees, henleys, polos, chinos/jeans)
      if (visibleTop && (visibleTop.pattern === 'solid' || visibleTop.pattern === 'marled')) {
        dressPoints += 3;
      }
      if (visibleTop && (visibleTop.type === 'polo' || visibleTop.type === 'henley' || visibleTop.type === 'shirt')) {
        dressPoints += 2.5;
      }
      if (visibleTop && visibleTop.pattern === 'print') {
        dressPoints -= 4;
      }
      if (bottomType === 'chino' || bottomType === 'jean') {
        dressPoints += 2;
      }
    } else if (occasion === 'weekend') {
      // Weekend: relaxed, expressive off-duty (graphic/printed/striped tops, cargos/jeans)
      if (visibleTop && (visibleTop.pattern === 'print' || visibleTop.pattern === 'stripe')) {
        dressPoints += 6;
      }
      if (visibleTop && visibleTop.type === 'polo') {
        dressPoints -= 4;
      }
      if (bottomType === 'jogger' || bottomType === 'jean') {
        dressPoints += 2.5;
      }
    } else if (occasion === 'gym') {
      // College + Gym day: dry-fit athletic tops + track pants
      const isDryFit = (visibleTop?.fabric || '').toLowerCase().includes('dry-fit');
      if (isDryFit) dressPoints += 5;
      if (bottomType === 'jogger') dressPoints += 4;
    } else if (occasion === 'out') {
      // Going out: sharp collared shirts & polos + clean chinos/jeans
      if (visibleTop && (visibleTop.type === 'shirt' || visibleTop.type === 'polo')) {
        dressPoints += 4;
      }
      if (visibleTop && visibleTop.type === 'tee' && visibleTop.pattern === 'print') {
        dressPoints -= 12;
      }
    }
  }

  // Joggers, leggings or shorts lose 20 without sneakers (except leggings+boots, shorts+sandals)
  // Only applies when shoes are part of the outfit
  if (isAthleticBottom && outfit.shoes) {
    const allowed =
      shoeType === 'sneaker' ||
      (bottomType === 'legging' && shoeType === 'boot') ||
      (bottomType === 'short' && shoeType === 'sandal');
    if (!allowed) dressPoints -= 20;
  }

  // Blazer rules
  if (layerType === 'blazer') {
    const badUnder =
      visibleTop?.type === 'hoodie' ||
      visibleTop?.type === 'sweatshirt' ||
      visibleTop?.type === 'quarter-zip' ||
      bottomType === 'jogger';
    if (badUnder) {
      dressPoints -= 25;
    } else if (occasion === 'work' || occasion === 'out') {
      dressPoints += 4;
    }
  }

  // Vest over warmth 1 top
  if (layerType === 'vest' && visibleTop && visibleTop.warmth === 1) {
    dressPoints -= 6;
  }

  // Cardigan rules
  if (layerType === 'cardigan') {
    const badCardigan =
      visibleTop?.type === 'hoodie' ||
      visibleTop?.type === 'quarter-zip' ||
      visibleTop?.type === 'cardigan' ||
      (outfit.mid && outfit.top);
    if (badCardigan) dressPoints -= 22;
  }

  // --- 3. WEATHER POINTS ---
  let weatherPoints = 0;
  const warmthNeeded = Math.max(1, Math.min(9, (82 - T) / 5.6));
  const baseTopWarmth = outfit.dress ? outfit.dress.warmth : (outfit.top?.warmth ?? 1);
  const warmthWorn =
    baseTopWarmth +
    (outfit.mid ? 0.9 * outfit.mid.warmth : 0) +
    (outfit.layer ? 1.3 * outfit.layer.warmth : 0);

  if (warmthWorn < warmthNeeded) {
    weatherPoints -= 6 * (warmthNeeded - warmthWorn);
  } else if (warmthWorn > warmthNeeded + 0.8) {
    weatherPoints -= 5 * (warmthWorn - warmthNeeded - 0.8);
  }

  if (T < 48 && layerType !== 'jacket' && layerType !== 'coat') {
    weatherPoints -= 16;
  }
  if (T < 38 && outfit.layer && outfit.layer.warmth >= 4) {
    weatherPoints += 3;
  }
  if (T > 72 && outfit.layer) {
    weatherPoints -= 14;
  }
  if (bottomType === 'short') {
    weatherPoints += T < 68 ? -40 : 5;
  }
  if ((outfit.dress || bottomType === 'skirt') && T < 48) {
    weatherPoints -= 10;
  }
  if (shoeType === 'sandal' && (T < 64 || wet)) {
    weatherPoints -= 30;
  }
  if (wet) {
    if (outfit.shoes) {
      const shoeSuede = isSuede(outfit.shoes);
      const leatherBoot = shoeType === 'boot' && isLeather(outfit.shoes);
      if (shoeSuede || leatherBoot) weatherPoints -= 60;
    }
    if (outfit.layer && (layerType === 'jacket' || layerType === 'coat')) {
      if (isSuede(outfit.layer) || isLeather(outfit.layer)) weatherPoints -= 60;
    }
  }

  // --- 4. ROTATION & DATE NUDGE (only when picking a day) ---
  let rotationPoints = 0;
  if (opts.rotation) {
    const { recentPieces, usedOutfitKeys } = opts.rotation;
    if (recentPieces) {
      const checkRecent = (piece, mult) => {
        if (!piece) return;
        const daysAgo = recentPieces.get(piece.id);
        if (daysAgo !== undefined && daysAgo > 0 && daysAgo < 7) {
          rotationPoints -= (7 - daysAgo) * mult;
        }
      };
      checkRecent(outfit.dress, 6);
      checkRecent(outfit.top, 6);
      checkRecent(outfit.mid, 6);
      checkRecent(outfit.bottom, 3);
      checkRecent(outfit.layer, 1.5);
      checkRecent(outfit.shoes, 0.8);
    }
    if (usedOutfitKeys && usedOutfitKeys.has(outfitKey(outfit))) {
      rotationPoints -= 8;
    }
  }

  let nudgePoints = 0;
  if (opts.dateStr) {
    for (const p of pieces) {
      nudgePoints += datePieceNudge(opts.dateStr, p.id);
    }
  }

  // --- 5. TASTE LEARNING ---
  let tastePoints = 0;
  let vetoed = false;
  if (opts.tasteModel) {
    const tr = scoreTaste(outfit, occasion, opts.tasteModel);
    if (tr.vetoed) {
      vetoed = true;
    } else {
      tastePoints = tr.points;
      if (
        opts.bestWeatherPoints !== undefined &&
        tastePoints > 0 &&
        weatherPoints < opts.bestWeatherPoints - 15
      ) {
        tastePoints = 0;
      }
    }
  }

  const baseScore = 60 + colorPoints + dressPoints + weatherPoints;
  const total = vetoed ? -Infinity : baseScore + rotationPoints + nudgePoints + tastePoints;

  return {
    total,
    baseScore,
    colorPoints,
    dressPoints,
    weatherPoints,
    rotationPoints,
    nudgePoints,
    tastePoints,
    vetoed,
  };
}

// --- Taste Model (Stage 4) ---
// ratings: Array<{ outfitKey, pieces: {top?, mid?, dress?, bottom?, layer?, shoes?}, colorPairs: { main?, layerTop? }, occasion, vote: 1 | -1, timestamp }>
export function buildTasteModel(ratings, closetById) {
  const pieceCounts = {
    work: new Map(),
    weekend: new Map(),
    out: new Map(),
    gym: new Map(),
  };
  const mainPairCounts = {
    work: new Map(),
    weekend: new Map(),
    out: new Map(),
    gym: new Map(),
  };
  const layerPairCounts = {
    work: new Map(),
    weekend: new Map(),
    out: new Map(),
    gym: new Map(),
  };
  const exactUp = new Set();
  const exactDown = new Set();

  const bump = (map, key, vote) => {
    let rec = map.get(key);
    if (!rec) {
      rec = { up: 0, down: 0 };
      map.set(key, rec);
    }
    if (vote > 0) rec.up += 1;
    else rec.down += 1;
  };

  for (const r of ratings || []) {
    if (!r || (r.vote !== 1 && r.vote !== -1)) continue;
    const occ =
      r.occasion === 'out' || r.occasion === 'weekend' || r.occasion === 'gym'
        ? r.occasion
        : 'work';

    if (r.outfitKey) {
      if (r.vote > 0) exactUp.add(r.outfitKey);
      else exactDown.add(r.outfitKey);
    }

    const ids = r.pieceIds || [];
    for (const id of ids) {
      bump(pieceCounts[occ], id, r.vote);
    }

    let mainPair = r.mainColorPair;
    let layerPair = r.layerColorPair;
    if (!mainPair && r.slots && closetById) {
      const vt = closetById.get(r.slots.mid || r.slots.top);
      const bt = closetById.get(r.slots.bottom);
      if (vt && bt) mainPair = colorPairKey(vt.colorFamily, bt.colorFamily);
    }
    if (!layerPair && r.slots && closetById) {
      const ly = closetById.get(r.slots.layer);
      const vt = closetById.get(r.slots.mid || r.slots.dress || r.slots.top);
      if (ly && vt) layerPair = colorPairKey(ly.colorFamily, vt.colorFamily);
    }
    if (mainPair) bump(mainPairCounts[occ], mainPair, r.vote);
    if (layerPair) bump(layerPairCounts[occ], layerPair, r.vote);
  }

  return { pieceCounts, mainPairCounts, layerPairCounts, exactUp, exactDown };
}

function weightedUpDown(occMaps, key, occasion) {
  let up = 0;
  let down = 0;
  for (const occ of ['work', 'weekend', 'out', 'gym']) {
    const rec = occMaps[occ]?.get(key);
    if (!rec) continue;
    const w = occ === occasion ? 1 : 0.5;
    up += rec.up * w;
    down += rec.down * w;
  }
  return { up, down };
}

function tasteContrib(maxPts, up, down) {
  if (up === 0 && down === 0) return 0;
  return (maxPts * (up - down)) / (up + down + 2);
}

export function scoreTaste(outfit, occasion, model) {
  if (!model) return { points: 0, vetoed: false };
  const key = outfitKey(outfit);
  if (model.exactDown.has(key)) {
    return { points: -Infinity, vetoed: true };
  }

  let points = 0;
  if (model.exactUp.has(key)) points += 4;

  const addPiece = (piece, maxPts) => {
    if (!piece) return;
    const { up, down } = weightedUpDown(model.pieceCounts, piece.id, occasion);
    points += tasteContrib(maxPts, up, down);
  };

  addPiece(outfit.dress, 11);
  addPiece(outfit.top, 11);
  addPiece(outfit.mid, 11);
  addPiece(outfit.bottom, 8);
  addPiece(outfit.layer, 7);
  addPiece(outfit.shoes, 5);

  const visibleTop = outfit.mid || outfit.top;
  if (visibleTop && outfit.bottom) {
    const pk = colorPairKey(visibleTop.colorFamily, outfit.bottom.colorFamily);
    const { up, down } = weightedUpDown(model.mainPairCounts, pk, occasion);
    points += tasteContrib(11, up, down);
  }
  if (outfit.layer && (visibleTop || outfit.dress)) {
    const base = visibleTop || outfit.dress;
    const lpk = colorPairKey(outfit.layer.colorFamily, base.colorFamily);
    const { up, down } = weightedUpDown(model.layerPairCounts, lpk, occasion);
    points += tasteContrib(5, up, down);
  }

  return { points, vetoed: false };
}

export function summarizeTaste(ratings, closet) {
  const byId = new Map(closet.map((p) => [p.id, p]));
  const model = buildTasteModel(ratings, byId);

  const pieceStats = [];
  for (const p of closet) {
    let up = 0;
    let down = 0;
    for (const occ of ['work', 'weekend', 'out', 'gym']) {
      const r = model.pieceCounts[occ]?.get(p.id);
      if (r) {
        up += r.up;
        down += r.down;
      }
    }
    if (up + down === 0) continue;
    const score = (up - down) / (up + down + 2);
    pieceStats.push({ piece: p, up, down, score });
  }

  const pairStats = [];
  const allPairs = new Set();
  for (const occ of ['work', 'weekend', 'out', 'gym']) {
    for (const k of model.mainPairCounts[occ]?.keys() || []) allPairs.add(k);
  }
  for (const k of allPairs) {
    let up = 0;
    let down = 0;
    for (const occ of ['work', 'weekend', 'out', 'gym']) {
      const r = model.mainPairCounts[occ]?.get(k);
      if (r) {
        up += r.up;
        down += r.down;
      }
    }
    if (up + down === 0) continue;
    const score = (up - down) / (up + down + 2);
    const [c1, c2] = k.split('+');
    pairStats.push({ key: k, c1, c2, label: `${c1} with ${c2}`, up, down, score });
  }

  const likedPieces = pieceStats.filter((s) => s.score > 0.1).sort((a, b) => b.score - a.score).slice(0, 6);
  const dislikedPieces = pieceStats.filter((s) => s.score < -0.1).sort((a, b) => a.score - b.score).slice(0, 6);
  const likedPairs = pairStats.filter((s) => s.score > 0.1).sort((a, b) => b.score - a.score).slice(0, 4);
  const dislikedPairs = pairStats.filter((s) => s.score < -0.1).sort((a, b) => a.score - b.score).slice(0, 4);

  const moreLabels = [
    ...likedPairs.slice(0, 2).map((p) => p.label),
    ...likedPieces.slice(0, 2).map((p) => p.piece.name.toLowerCase()),
  ];
  const lessLabels = [
    ...dislikedPairs.slice(0, 2).map((p) => p.label),
    ...dislikedPieces.slice(0, 2).map((p) => p.piece.name.toLowerCase()),
  ];

  let summary = '';
  if (moreLabels.length) summary += `More of: ${moreLabels.join(', ')}. `;
  if (lessLabels.length) summary += `Less of: ${lessLabels.join(', ')}.`;
  if (!summary) summary = 'Keep rating outfits to teach it what you reach for.';

  return {
    likedPieces,
    dislikedPieces,
    likedPairs,
    dislikedPairs,
    summary: summary.trim(),
    totalRatings: (ratings || []).length,
  };
}

// --- Piece Eligibility by Occasion & Laundry ---
export function isPieceEligibleForOccasion(piece, occasion, opts = {}) {
  if (!piece || piece.hidden || piece.inLaundry) return false;
  if (opts.ignoreClassification) return true;

  // Hard rule: college does not allow shorts (applies to College weekdays and College + Gym days)
  if ((occasion === 'work' || occasion === 'gym') && piece.type === 'short') {
    return false;
  }
  if (occasion === 'gym' && piece.type === 'tank') {
    return false;
  }
  if (occasion === 'out' && (piece.type === 'short' || piece.type === 'jogger' || piece.type === 'tank')) {
    return false;
  }

  // If the piece has wearFor classification tags, enforce them
  if (Array.isArray(piece.wearFor) && piece.wearFor.length > 0) {
    const tagNeeded =
      occasion === 'work'
        ? 'college'
        : occasion === 'gym'
          ? 'gym'
          : occasion === 'out'
            ? 'out'
            : 'weekend';
    return piece.wearFor.includes(tagNeeded);
  }

  return true;
}

// --- Candidate Generator ---
export function generateOutfits(closet, day, opts = {}) {
  const T = day.tempF;
  const occasion = day.occasion || 'work';
  const allowLayers = T <= 72;
  const allowMidLayer = T < 62;
  const locked = opts.locked || {}; // { top?, mid?, dress?, bottom?, layer?, shoes? }

  const tops = [];
  const shirts = [];
  const mids = [];
  const bottoms = [];
  const layers = [];
  const shoes = [];
  const dresses = [];

  for (const p of closet) {
    if (!isPieceEligibleForOccasion(p, occasion, opts)) continue;
    if (p.slot === 'top') {
      tops.push(p);
      if (p.type === 'shirt') shirts.push(p);
      if (p.type === 'sweater' || p.type === 'quarter-zip') mids.push(p);
    } else if (p.slot === 'bottom') {
      bottoms.push(p);
    } else if (p.slot === 'layer') {
      layers.push(p);
    } else if (p.slot === 'shoes') {
      shoes.push(p);
    } else if (p.slot === 'dress') {
      dresses.push(p);
    }
  }

  // Graceful fallback if closet has 0 shoes yet
  const shoeChoices = locked.shoes
    ? [locked.shoes]
    : shoes.length > 0
      ? shoes
      : [null];

  const layerChoices = locked.layer
    ? (allowLayers ? [locked.layer] : [null])
    : allowLayers
      ? [null, ...layers]
      : [null];

  const candidates = [];

  // 1. Dress outfits (unless locked to a top/bottom/mid)
  if (!locked.top && !locked.bottom && !locked.mid) {
    const dressChoices = locked.dress ? [locked.dress] : dresses;
    for (const dress of dressChoices) {
      for (const layer of layerChoices) {
        for (const shoe of shoeChoices) {
          candidates.push({ dress, layer, shoes: shoe });
        }
      }
    }
  }

  // 2. Top + Bottom outfits (unless locked to a dress)
  if (!locked.dress) {
    const bottomChoices = locked.bottom ? [locked.bottom] : bottoms;

    // 2a. Single top (when no mid is locked)
    if (!locked.mid) {
      const topChoices = locked.top ? [locked.top] : tops;
      for (const top of topChoices) {
        for (const bottom of bottomChoices) {
          for (const layer of layerChoices) {
            for (const shoe of shoeChoices) {
              candidates.push({ top, bottom, layer, shoes: shoe });
            }
          }
        }
      }
    }

    // 2b. Sweater / quarter-zip over button-up shirt when T < 62
    if (allowMidLayer && shirts.length && mids.length) {
      const shirtChoices = locked.top
        ? (locked.top.type === 'shirt' ? [locked.top] : [])
        : shirts;
      const midChoices = locked.mid ? [locked.mid] : mids;
      for (const shirt of shirtChoices) {
        for (const mid of midChoices) {
          for (const bottom of bottomChoices) {
            for (const layer of layerChoices) {
              for (const shoe of shoeChoices) {
                candidates.push({ top: shirt, mid, bottom, layer, shoes: shoe });
              }
            }
          }
        }
      }
    }
  }

  return candidates;
}

/**
 * Rank all candidate outfits for a day.
 */
export function rankOutfits(closet, day, opts = {}) {
  const candidates = generateOutfits(closet, day, opts);
  if (candidates.length === 0) return [];

  // First pass without taste to find bestWeatherPoints (so weather always wins)
  let bestWeatherPoints = -Infinity;
  const preliminary = candidates.map((outfit) => {
    const s = scoreOutfit(outfit, day, { ...opts, tasteModel: null });
    if (s.weatherPoints > bestWeatherPoints) bestWeatherPoints = s.weatherPoints;
    return { outfit, s };
  });

  const tasteModel = opts.tasteModel || null;
  const results = [];
  for (const { outfit, s } of preliminary) {
    let finalScore = s;
    if (tasteModel) {
      finalScore = scoreOutfit(outfit, day, { ...opts, tasteModel, bestWeatherPoints });
    }
    if (finalScore.vetoed) continue;
    results.push({
      key: outfitKey(outfit),
      outfit,
      score: finalScore,
    });
  }

  results.sort((a, b) => b.score.total - a.score.total);
  return results;
}

/**
 * Generate 1-2 plain human reasons why an outfit was picked.
 */
export function explainOutfit(outfit, day, score) {
  const reasons = [];
  const visibleTop = outfit.mid || outfit.top;
  const T = day.tempF;

  // Color reason
  if (outfit.dress) {
    if (outfit.layer) {
      const p = colorPairScore(outfit.layer, outfit.dress);
      if (p >= 4) reasons.push(`${cap(outfit.layer.colorFamily)} and ${outfit.dress.colorFamily} balance cleanly together.`);
    } else {
      reasons.push(`One easy ${outfit.dress.colorFamily} piece that carries the whole look.`);
    }
  } else if (visibleTop && outfit.bottom) {
    const p = colorPairScore(visibleTop, outfit.bottom);
    const lDiff = Math.abs(hexToLightness(visibleTop.color) - hexToLightness(outfit.bottom.color));
    if (p >= 5) {
      reasons.push(`${cap(visibleTop.colorFamily)} and ${outfit.bottom.colorFamily} is a high-contrast classic pairing.`);
    } else if (lDiff > 20) {
      reasons.push(`Clear light-and-dark contrast between the ${visibleTop.colorFamily} top and ${outfit.bottom.colorFamily} bottoms.`);
    } else if (p >= 3) {
      reasons.push(`${cap(visibleTop.colorFamily)} with ${outfit.bottom.colorFamily} keeps the palette calm and cohesive.`);
    }
  }

  // Weather reason
  if (day.precipProb >= 50) {
    reasons.push(`Keeps rain-sensitive fabrics out of the ${Math.round(day.precipProb)}% wet forecast.`);
  } else if (T >= 75) {
    reasons.push(`Light, breathable layers built for warm ${Math.round(T)}°F weather.`);
  } else if (T <= 50) {
    reasons.push(outfit.layer ? `Adds the ${outfit.layer.name.toLowerCase()} for the chilly ${Math.round(T)}°F forecast.` : `Warmest pairing available for ${Math.round(T)}°F.`);
  } else if (outfit.layer) {
    reasons.push(`Easy ${outfit.layer.name.toLowerCase()} on top handles shifting ${Math.round(T)}°F temperatures.`);
  } else if (day.occasion === 'gym') {
    reasons.push(`Dry-fit and track pants ready for college and a workout straight after.`);
  } else if (day.occasion === 'out') {
    reasons.push(`Steps up the formality for going out without feeling stiff.`);
  } else if (day.occasion === 'work') {
    reasons.push(`Clean, easy campus look with zero shorts.`);
  } else {
    reasons.push(`Relaxed, expressive weekend fit for ${Math.round(T)}°F.`);
  }

  if (score && score.tastePoints >= 3) {
    reasons[1] = `Matches colors and pieces you've given a thumbs up.`;
  }

  return reasons.slice(0, 2);
}

function cap(str) {
  return str ? str[0].toUpperCase() + str.slice(1) : '';
}

// --- Swipes: Pick 12 diverse outfits (Stage 4) ---
export function pickSwipeBatch(closet, baseTempF, ratings, profile = DEFAULT_PROFILE, count = 12) {
  const byId = new Map(closet.map((p) => [p.id, p]));
  const tasteModel = buildTasteModel(ratings, byId);

  const occasions = ['work', 'weekend', 'out'];
  const pools = {};
  for (const occ of occasions) {
    pools[occ] = rankOutfits(
      closet,
      { tempF: baseTempF, occasion: occ, precipProb: 0 },
      { profile, tasteModel }
    ).slice(0, 120);
  }

  const chosen = [];
  const chosenKeys = new Set();
  const usedTops = new Set();
  const usedBottoms = new Set();
  const usedColorPairs = new Set();
  const usedTypes = new Set();

  for (let i = 0; i < count; i++) {
    const occ = occasions[i % occasions.length];
    const pool = pools[occ] || [];
    let best = null;
    let bestScore = -Infinity;

    for (const item of pool) {
      if (chosenKeys.has(item.key)) continue;
      const o = item.outfit;
      const vt = o.mid || o.top || o.dress;
      const pair = vt && o.bottom ? colorPairKey(vt.colorFamily, o.bottom.colorFamily) : '';

      // Encourage wide diversity across color pairs, garment types, pieces, and formality
      let diversity = item.score.baseScore * 0.35;
      if (vt && !usedTops.has(vt.id)) diversity += 14;
      if (o.bottom && !usedBottoms.has(o.bottom.id)) diversity += 8;
      if (pair && !usedColorPairs.has(pair)) diversity += 10;
      if (vt && !usedTypes.has(vt.type)) diversity += 7;
      if (o.layer) diversity += 3;

      if (diversity > bestScore) {
        bestScore = diversity;
        best = { ...item, occasion: occ };
      }
    }

    if (best) {
      chosen.push(best);
      chosenKeys.add(best.key);
      const vt = best.outfit.mid || best.outfit.top || best.outfit.dress;
      if (vt) {
        usedTops.add(vt.id);
        usedTypes.add(vt.type);
      }
      if (best.outfit.bottom) usedBottoms.add(best.outfit.bottom.id);
      if (vt && best.outfit.bottom) {
        usedColorPairs.add(colorPairKey(vt.colorFamily, best.outfit.bottom.colorFamily));
      }
    }
  }

  return chosen;
}

/**
 * After the first 6 swipes, pick the next 6 outfits to probe pieces & color pairs
 * with the least certainty (fewest votes so far).
 */
export function pickUncertainSwipes(closet, baseTempF, ratings, alreadyShownKeys, profile = DEFAULT_PROFILE, count = 6) {
  const byId = new Map(closet.map((p) => [p.id, p]));
  const model = buildTasteModel(ratings, byId);
  const occasions = ['work', 'weekend', 'out'];
  const shown = new Set(alreadyShownKeys || []);
  const chosen = [];
  const usedTops = new Set();

  const totalPieceVotes = (id) => {
    let n = 0;
    for (const occ of occasions) {
      const r = model.pieceCounts[occ].get(id);
      if (r) n += r.up + r.down;
    }
    return n;
  };
  const totalPairVotes = (pk) => {
    let n = 0;
    for (const occ of occasions) {
      const r = model.mainPairCounts[occ].get(pk);
      if (r) n += r.up + r.down;
    }
    return n;
  };

  for (let i = 0; i < count; i++) {
    const occ = occasions[i % occasions.length];
    const pool = rankOutfits(
      closet,
      { tempF: baseTempF, occasion: occ, precipProb: 0 },
      { profile, tasteModel: model }
    ).slice(0, 120);

    let best = null;
    let bestVal = -Infinity;
    for (const item of pool) {
      if (shown.has(item.key)) continue;
      const o = item.outfit;
      const vt = o.mid || o.top || o.dress;
      const pk = vt && o.bottom ? colorPairKey(vt.colorFamily, o.bottom.colorFamily) : '';
      const uncertainty =
        (vt ? 12 / (1 + totalPieceVotes(vt.id)) : 0) +
        (o.bottom ? 8 / (1 + totalPieceVotes(o.bottom.id)) : 0) +
        (pk ? 10 / (1 + totalPairVotes(pk)) : 0) +
        (vt && !usedTops.has(vt.id) ? 8 : 0) +
        item.score.baseScore * 0.25;

      if (uncertainty > bestVal) {
        bestVal = uncertainty;
        best = { ...item, occasion: occ };
      }
    }

    if (best) {
      chosen.push(best);
      shown.add(best.key);
      const vt = best.outfit.mid || best.outfit.top || best.outfit.dress;
      if (vt) usedTops.add(vt.id);
    }
  }

  return chosen;
}

// --- 8 Test Days for What-If & Missing (Stage 5) ---
export const EIGHT_TEST_DAYS = [
  { tempF: 32, occasion: 'work', precipProb: 0 },
  { tempF: 32, occasion: 'weekend', precipProb: 0 },
  { tempF: 45, occasion: 'out', precipProb: 0 },
  { tempF: 58, occasion: 'work', precipProb: 0 },
  { tempF: 58, occasion: 'weekend', precipProb: 0 },
  { tempF: 66, occasion: 'out', precipProb: 0 },
  { tempF: 78, occasion: 'work', precipProb: 0 },
  { tempF: 78, occasion: 'weekend', precipProb: 0 },
];

export function countStrongOutfits(closet, profile = DEFAULT_PROFILE) {
  const strongKeys = new Set();
  for (const day of EIGHT_TEST_DAYS) {
    const candidates = generateOutfits(closet, day);
    for (const outfit of candidates) {
      const s = scoreOutfit(outfit, day, { profile });
      if (s.baseScore >= 72) {
        strongKeys.add(outfitKey(outfit));
      }
    }
  }
  return strongKeys.size;
}

/**
 * Count unique strong outfits across the 8 test days that REQUIRE the hypothetical piece.
 * Also returns top partner pieces from the closet that pair with it.
 */
export function evaluateHypotheticalPiece(closet, hypoPiece, profile = DEFAULT_PROFILE) {
  const newStrongKeys = new Set();
  const partnerCounts = new Map();
  const sampleOutfits = [];

  // Pre-split closet by slot for fast targeted generation
  const tops = [];
  const shirts = [];
  const mids = [];
  const bottoms = [];
  const layers = [];
  const shoes = [];
  const dresses = [];

  for (const p of closet) {
    if (p.hidden || p.inLaundry) continue;
    if (p.slot === 'top') {
      tops.push(p);
      if (p.type === 'shirt') shirts.push(p);
      if (p.type === 'sweater' || p.type === 'quarter-zip') mids.push(p);
    } else if (p.slot === 'bottom') bottoms.push(p);
    else if (p.slot === 'layer') layers.push(p);
    else if (p.slot === 'shoes') shoes.push(p);
    else if (p.slot === 'dress') dresses.push(p);
  }

  const shoeChoices = shoes.length > 0 ? shoes : [null];
  const canBeMid = hypoPiece.type === 'sweater' || hypoPiece.type === 'quarter-zip';

  const check = (outfit, day) => {
    const key = outfitKey(outfit);
    if (newStrongKeys.has(key)) return;
    const s = scoreOutfit(outfit, day, { profile });
    if (s.baseScore >= 72) {
      newStrongKeys.add(key);
      for (const p of outfitPieces(outfit)) {
        if (p.id !== hypoPiece.id) {
          partnerCounts.set(p.id, (partnerCounts.get(p.id) || 0) + 1);
        }
      }
      if (sampleOutfits.length < 6) {
        sampleOutfits.push({ outfit, day, score: s.baseScore });
      }
    }
  };

  for (const day of EIGHT_TEST_DAYS) {
    const allowLayers = day.tempF <= 72;
    const allowMid = day.tempF < 62;
    const layerChoices = allowLayers ? [null, ...layers] : [null];

    if (hypoPiece.slot === 'top') {
      // As main top
      for (const bottom of bottoms) {
        for (const layer of layerChoices) {
          for (const shoe of shoeChoices) {
            check({ top: hypoPiece, bottom, layer, shoes: shoe }, day);
          }
        }
      }
      // If shirt, under existing sweaters/quarter-zips when T < 62
      if (allowMid && hypoPiece.type === 'shirt') {
        for (const mid of mids) {
          for (const bottom of bottoms) {
            for (const layer of layerChoices) {
              for (const shoe of shoeChoices) {
                check({ top: hypoPiece, mid, bottom, layer, shoes: shoe }, day);
              }
            }
          }
        }
      }
      // If sweater or quarter-zip, over existing shirts when T < 62
      if (allowMid && canBeMid) {
        for (const shirt of shirts) {
          for (const bottom of bottoms) {
            for (const layer of layerChoices) {
              for (const shoe of shoeChoices) {
                check({ top: shirt, mid: hypoPiece, bottom, layer, shoes: shoe }, day);
              }
            }
          }
        }
      }
    } else if (hypoPiece.slot === 'bottom') {
      for (const top of tops) {
        for (const layer of layerChoices) {
          for (const shoe of shoeChoices) {
            check({ top, bottom: hypoPiece, layer, shoes: shoe }, day);
          }
        }
      }
      if (allowMid) {
        for (const shirt of shirts) {
          for (const mid of mids) {
            for (const layer of layerChoices) {
              for (const shoe of shoeChoices) {
                check({ top: shirt, mid, bottom: hypoPiece, layer, shoes: shoe }, day);
              }
            }
          }
        }
      }
    } else if (hypoPiece.slot === 'layer') {
      if (!allowLayers) continue;
      for (const dress of dresses) {
        for (const shoe of shoeChoices) {
          check({ dress, layer: hypoPiece, shoes: shoe }, day);
        }
      }
      for (const top of tops) {
        for (const bottom of bottoms) {
          for (const shoe of shoeChoices) {
            check({ top, bottom, layer: hypoPiece, shoes: shoe }, day);
          }
        }
      }
      if (allowMid) {
        for (const shirt of shirts) {
          for (const mid of mids) {
            for (const bottom of bottoms) {
              for (const shoe of shoeChoices) {
                check({ top: shirt, mid, bottom, layer: hypoPiece, shoes: shoe }, day);
              }
            }
          }
        }
      }
    } else if (hypoPiece.slot === 'shoes') {
      for (const dress of dresses) {
        for (const layer of layerChoices) {
          check({ dress, layer, shoes: hypoPiece }, day);
        }
      }
      for (const top of tops) {
        for (const bottom of bottoms) {
          for (const layer of layerChoices) {
            check({ top, bottom, layer, shoes: hypoPiece }, day);
          }
        }
      }
      if (allowMid) {
        for (const shirt of shirts) {
          for (const mid of mids) {
            for (const bottom of bottoms) {
              for (const layer of layerChoices) {
                check({ top: shirt, mid, bottom, layer, shoes: hypoPiece }, day);
              }
            }
          }
        }
      }
    } else if (hypoPiece.slot === 'dress') {
      for (const layer of layerChoices) {
        for (const shoe of shoeChoices) {
          check({ dress: hypoPiece, layer, shoes: shoe }, day);
        }
      }
    }
  }

  const topPartners = [...partnerCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([id, count]) => ({ id, count }));

  return {
    added: newStrongKeys.size,
    topPartners,
    sampleOutfits,
  };
}

// --- What-If Catalog (exact kinds, warmth/formality, colors from PLAN.md) ---
export function getWhatIfCatalog(closet) {
  const hasType = (t) => closet.some((p) => p.type === t);
  const catalog = [
    {
      kind: 'oxford-shirt', label: 'Oxford shirt', type: 'shirt', slot: 'top',
      warmth: 2, formality: 3, fabric: 'cotton oxford',
      colors: ['white', 'cream', 'tan', 'pink', 'burgundy', 'olive', 'green', 'blue', 'navy', 'grey', 'black'],
    },
    {
      kind: 'chelsea-boots', label: 'Chelsea boots', type: 'boot', slot: 'shoes',
      warmth: 2, formality: 4, fabric: 'leather',
      colors: ['tan', 'brown', 'burgundy', 'black'],
    },
    {
      kind: 'chinos', label: 'Chinos', type: 'chino', slot: 'bottom',
      warmth: 2, formality: 3, fabric: 'cotton twill',
      colors: ['cream', 'beige', 'tan', 'brown', 'burgundy', 'olive', 'green', 'navy', 'grey', 'charcoal', 'black'],
    },
    {
      kind: 'jeans', label: 'Jeans', type: 'jean', slot: 'bottom',
      warmth: 2, formality: 2, formalityByColor: { navy: 3, charcoal: 3, black: 3 }, fabric: 'cotton denim',
      colors: ['white', 'cream', 'brown', 'blue', 'navy', 'grey', 'charcoal', 'black'],
    },
    {
      kind: 'wool-trousers', label: 'Wool trousers', type: 'trouser', slot: 'bottom',
      warmth: 3, formality: 4, fabric: 'wool',
      colors: ['cream', 'beige', 'tan', 'brown', 'olive', 'navy', 'grey', 'charcoal', 'black'],
    },
    {
      kind: 'crew-sweater', label: 'Crew sweater', type: 'sweater', slot: 'top',
      warmth: 3, formality: 3, fabric: 'wool knit',
      colors: ['white', 'cream', 'beige', 'brown', 'burgundy', 'pink', 'olive', 'green', 'blue', 'navy', 'grey', 'charcoal', 'black'],
    },
    {
      kind: 'quarter-zip', label: 'Quarter-zip', type: 'quarter-zip', slot: 'top',
      warmth: 3, formality: 3, fabric: 'cotton knit',
      colors: ['white', 'cream', 'beige', 'brown', 'burgundy', 'pink', 'olive', 'green', 'blue', 'navy', 'grey', 'charcoal', 'black'],
    },
    {
      kind: 'polo', label: 'Polo', type: 'polo', slot: 'top',
      warmth: 1, formality: 3, fabric: 'cotton pique',
      colors: ['white', 'cream', 'beige', 'brown', 'burgundy', 'pink', 'olive', 'green', 'blue', 'navy', 'grey', 'charcoal', 'black'],
    },
    {
      kind: 'tee', label: 'Tee', type: 'tee', slot: 'top',
      warmth: 1, formality: 2, fabric: 'cotton',
      colors: ['white', 'cream', 'beige', 'brown', 'burgundy', 'pink', 'olive', 'green', 'blue', 'navy', 'grey', 'charcoal', 'black'],
    },
    {
      kind: 'hoodie', label: 'Hoodie', type: 'hoodie', slot: 'top',
      warmth: 3, formality: 1, fabric: 'cotton fleece',
      colors: ['white', 'cream', 'beige', 'brown', 'burgundy', 'pink', 'olive', 'green', 'blue', 'navy', 'grey', 'charcoal', 'black'],
    },
    {
      kind: 'wool-coat', label: 'Wool coat', type: 'coat', slot: 'layer',
      warmth: 4, formality: 4, fabric: 'wool',
      colors: ['cream', 'tan', 'brown', 'olive', 'navy', 'grey', 'charcoal', 'black'],
    },
    {
      kind: 'light-jacket', label: 'Light jacket', type: 'jacket', slot: 'layer',
      warmth: 2, formality: 2, fabric: 'cotton twill',
      colors: ['cream', 'beige', 'tan', 'brown', 'burgundy', 'olive', 'green', 'blue', 'navy', 'grey', 'charcoal', 'black'],
    },
    {
      kind: 'cardigan', label: 'Cardigan', type: 'cardigan', slot: 'layer',
      warmth: 3, formality: 3, fabric: 'wool knit',
      colors: ['cream', 'beige', 'brown', 'burgundy', 'olive', 'green', 'blue', 'navy', 'grey', 'charcoal', 'black'],
    },
    {
      kind: 'blazer', label: 'Blazer', type: 'blazer', slot: 'layer',
      warmth: 2, formality: 5, fabric: 'wool',
      colors: ['cream', 'beige', 'tan', 'brown', 'burgundy', 'olive', 'green', 'blue', 'navy', 'grey', 'charcoal', 'black'],
    },
    {
      kind: 'shorts', label: 'Shorts', type: 'short', slot: 'bottom',
      warmth: 1, formality: 2, fabric: 'cotton twill',
      colors: ['white', 'beige', 'tan', 'olive', 'green', 'blue', 'navy', 'grey', 'black'],
    },
  ];

  // Add sneakers if user has 0 shoes so they can see how sneakers unlock outfits too
  if (!closet.some((p) => p.slot === 'shoes')) {
    catalog.splice(2, 0, {
      kind: 'sneakers', label: 'Sneakers', type: 'sneaker', slot: 'shoes',
      warmth: 1, formality: 2, fabric: 'leather',
      colors: ['white', 'cream', 'grey', 'navy', 'black', 'green', 'brown'],
    });
  }

  if (hasType('dress')) {
    catalog.push({
      kind: 'dress', label: 'Dress', type: 'dress', slot: 'dress',
      warmth: 2, formality: 3, fabric: 'cotton',
      colors: ['white', 'cream', 'beige', 'brown', 'burgundy', 'pink', 'olive', 'green', 'blue', 'navy', 'grey', 'black'],
    });
  }
  if (hasType('skirt')) {
    catalog.push({
      kind: 'skirt', label: 'Skirt', type: 'skirt', slot: 'bottom',
      warmth: 2, formality: 3, fabric: 'cotton',
      colors: ['cream', 'beige', 'tan', 'brown', 'burgundy', 'olive', 'navy', 'grey', 'charcoal', 'black'],
    });
  }
  if (hasType('heel')) {
    catalog.push({
      kind: 'heels', label: 'Heels', type: 'heel', slot: 'shoes',
      warmth: 1, formality: 4, fabric: 'leather',
      colors: ['beige', 'tan', 'brown', 'burgundy', 'black'],
    });
  }
  if (hasType('flat')) {
    catalog.push({
      kind: 'flats', label: 'Flats', type: 'flat', slot: 'shoes',
      warmth: 1, formality: 3, fabric: 'leather',
      colors: ['beige', 'tan', 'brown', 'navy', 'black'],
    });
  }

  return catalog;
}

export function makeHypotheticalPiece(kindDef, colorFamily) {
  const formality = kindDef.formalityByColor?.[colorFamily] ?? kindDef.formality;
  return {
    id: `hypo_${kindDef.kind}_${colorFamily}`,
    name: `${cap(colorFamily)} ${kindDef.label}`,
    type: kindDef.type,
    slot: kindDef.slot,
    color: WHATIF_COLORS[colorFamily] || '#808080',
    colorFamily,
    pattern: 'solid',
    fabric: kindDef.fabric,
    warmth: kindDef.warmth,
    formality,
  };
}

export function userOwnsKindColor(closet, kindDef, colorFamily) {
  return closet.some(
    (p) => !p.hidden && p.type === kindDef.type && p.colorFamily === colorFamily
  );
}

/**
 * Compute top 5 pieces to buy (Missing page), one of each kind, skipping what user owns.
 */
export function computeMissingReport(closet, profile = DEFAULT_PROFILE) {
  const baseline = countStrongOutfits(closet, profile);
  const catalog = getWhatIfCatalog(closet);
  const bestByKind = [];

  for (const kindDef of catalog) {
    let bestForKind = null;
    for (const colorFamily of kindDef.colors) {
      if (userOwnsKindColor(closet, kindDef, colorFamily)) continue;
      const hypo = makeHypotheticalPiece(kindDef, colorFamily);
      const res = evaluateHypotheticalPiece(closet, hypo, profile);
      if (!bestForKind || res.added > bestForKind.added) {
        bestForKind = {
          kind: kindDef.kind,
          label: kindDef.label,
          type: kindDef.type,
          slot: kindDef.slot,
          colorFamily,
          color: hypo.color,
          piece: hypo,
          added: res.added,
          topPartners: res.topPartners,
        };
      }
    }
    if (bestForKind && bestForKind.added > 0) {
      bestByKind.push(bestForKind);
    }
  }

  bestByKind.sort((a, b) => b.added - a.added);
  const top5 = bestByKind.slice(0, 5);

  // 3 actionable tips for wearing what the user already has
  const tips = generateClosetTips(closet, profile);

  return { baseline, top5, tips };
}

function generateClosetTips(closet, profile) {
  const tips = [];
  const bySlot = { top: [], bottom: [], layer: [], shoes: [], dress: [] };
  for (const p of closet) if (bySlot[p.slot]) bySlot[p.slot].push(p);

  // Tip 1: Strongest underused pairing or contrast insight
  const creamBottom = bySlot.bottom.find((b) => b.colorFamily === 'cream' || b.colorFamily === 'beige' || b.colorFamily === 'tan');
  const darkTops = bySlot.top.filter((t) => ['navy', 'black', 'green', 'brown', 'olive'].includes(t.colorFamily));
  if (creamBottom && darkTops.length >= 2) {
    tips.push({
      title: `Anchor dark tops with your ${creamBottom.name.toLowerCase()}`,
      body: `High light-and-dark contrast earns extra balance points. Pair ${creamBottom.name.toLowerCase()} with ${darkTops.slice(0, 3).map((t) => t.name.toLowerCase()).join(', ')}.`,
      partnerIds: [creamBottom.id, ...darkTops.slice(0, 3).map((t) => t.id)],
    });
  }

  // Tip 2: Pattern discipline
  const patterned = closet.filter((p) => p.pattern !== 'solid' && p.pattern !== 'marled');
  const solids = bySlot.bottom.filter((b) => b.pattern === 'solid');
  if (patterned.length >= 2 && solids.length >= 1) {
    tips.push({
      title: 'Keep graphic and printed pieces to one per outfit',
      body: `You have ${patterned.length} printed or striped pieces. Let one take the lead against solid bottoms like ${solids.slice(0, 2).map((b) => b.name.toLowerCase()).join(' or ')}.`,
      partnerIds: [...patterned.slice(0, 2).map((p) => p.id), ...solids.slice(0, 2).map((b) => b.id)],
    });
  }

  // Tip 3: Step up formality with polos & shirts
  const dressierTops = bySlot.top.filter((t) => t.formality >= 3);
  if (dressierTops.length >= 2) {
    tips.push({
      title: 'Reach for collared polos and shirts when going out',
      body: `Your ${dressierTops.slice(0, 3).map((t) => t.name.toLowerCase()).join(', ')} lift jeans and chinos cleanly into evening territory.`,
      partnerIds: dressierTops.slice(0, 4).map((t) => t.id),
    });
  }

  // Fallback tip if fewer than 3
  while (tips.length < 3) {
    tips.push({
      title: 'Rotate neutrals to keep your week feeling fresh',
      body: 'Switching between navy, grey, cream, and black bottoms multiplies your favorite tees without repeating the same silhouette.',
      partnerIds: closet.slice(0, 4).map((p) => p.id),
    });
  }

  return tips.slice(0, 3);
}

// --- Rare Pieces Estimate (picked < ~6 days in a normal year) ---
export function estimateAnnualPicks(closet, profile = DEFAULT_PROFILE, tasteModel = null) {
  // Simulate 12 representative days across a year (every month, mix of work/weekend/out, seasonal temps)
  // Scale to 365 days cleanly and fast.
  const monthTemps = [38, 42, 50, 58, 67, 75, 81, 80, 72, 61, 50, 41];
  const counts = new Map(closet.map((p) => [p.id, 0]));
  const recentPieces = new Map();
  const usedOutfitKeys = new Set();

  // Simulate 52 representative days (1 per week across seasons, 5/7 work, 2/7 weekend)
  const simDays = 52;
  for (let w = 0; w < simDays; w++) {
    const mIdx = Math.floor((w / simDays) * 12);
    const baseT = monthTemps[mIdx];
    const occ = w % 7 === 5 ? 'out' : w % 7 === 6 ? 'weekend' : 'work';
    const day = { tempF: baseT, occasion: occ, precipProb: w % 5 === 0 ? 60 : 10 };
    const dateStr = `2026-${String(mIdx + 1).padStart(2, '0')}-${String((w % 28) + 1).padStart(2, '0')}`;

    const ranked = rankOutfits(closet, day, {
      profile,
      tasteModel,
      dateStr,
      rotation: { recentPieces, usedOutfitKeys },
    });

    // Age recent pieces by 1 step (each sim step represents ~7/2 days -> clear quickly so rotation feels natural)
    for (const [id, age] of [...recentPieces.entries()]) {
      if (age >= 2) recentPieces.delete(id);
      else recentPieces.set(id, age + 1);
    }

    if (ranked.length > 0) {
      const picked = ranked[0];
      for (const p of outfitPieces(picked.outfit)) {
        counts.set(p.id, (counts.get(p.id) || 0) + 1);
        recentPieces.set(p.id, 1);
      }
      usedOutfitKeys.add(picked.key);
      if (usedOutfitKeys.size > 14) {
        const first = usedOutfitKeys.values().next().value;
        usedOutfitKeys.delete(first);
      }
    }
  }

  const annual = {};
  const scale = 365 / simDays;
  for (const [id, c] of counts.entries()) {
    annual[id] = Math.round(c * scale);
  }
  return annual;
}

// --- Packing Optimizer (Stage 5 Page 5) ---
export function getWearLimit(piece, mode) {
  if (piece.slot === 'layer' || piece.slot === 'shoes') return Infinity;
  const t = piece.type;
  const fresh = {
    tee: 1, tank: 1, henley: 1, polo: 1, shirt: 1, blouse: 1,
    sweater: 2, sweatshirt: 2, 'quarter-zip': 2, hoodie: 2, short: 2, jogger: 2, legging: 2,
    dress: 2,
    trouser: 3, chino: 3, skirt: 3,
    jean: 4,
  };
  const light = {
    tee: 2, tank: 2, henley: 2, polo: 2, shirt: 2, blouse: 2,
    sweater: 3, sweatshirt: 3, 'quarter-zip': 3, hoodie: 3, short: 3, jogger: 3, legging: 3,
    dress: 3,
    trouser: 5, chino: 5, skirt: 5,
    jean: 6,
  };
  if (mode === 'light') return light[t] ?? 2;
  return fresh[t] ?? 1;
}

/**
 * Find the smallest set of clothes from `closet` that produces a good outfit for every trip day.
 * days: Array<{ dateStr, tempF, occasion, precipProb }>
 * mode: 'fresh' | 'light' | 'laundry'
 */
export function optimizePacking(closet, days, mode = 'fresh', opts = {}) {
  const profile = opts.profile || DEFAULT_PROFILE;
  const tasteModel = opts.tasteModel || null;
  const excludeIds = new Set(opts.excludeIds || []);
  const includeIds = new Set(opts.includeIds || []);

  const available = closet.filter((p) => !p.hidden && !excludeIds.has(p.id));
  if (!days || days.length === 0 || available.length === 0) {
    return { packedIds: [], dayOutfits: [], loosened: false, laundryDays: [] };
  }

  const runWithMultiplier = (limitMult) => {
    const packedIds = new Set(includeIds);
    const wearCounts = new Map();
    const dayOutfits = [];
    const laundryDays = [];

    for (let i = 0; i < days.length; i++) {
      // Laundry every 7 days resets wear counts
      if (mode === 'laundry' && i > 0 && i % 7 === 0) {
        wearCounts.clear();
        laundryDays.push(i);
      }

      const day = days[i];
      // Filter available pieces that haven't exceeded their wear limit
      const eligible = available.filter((p) => {
        const lim = getWearLimit(p, mode);
        if (!Number.isFinite(lim)) return true;
        return (wearCounts.get(p.id) || 0) < Math.ceil(lim * limitMult);
      });

      const ranked = rankOutfits(eligible, day, {
        profile,
        tasteModel,
        dateStr: day.dateStr,
      });

      if (ranked.length === 0) return null;

      // Prefer reusing already-packed pieces when outfit quality stays strong (within 6 pts of best)
      const bestScore = ranked[0].score.total;
      let chosen = ranked[0];
      let bestPackValue = -Infinity;

      for (const cand of ranked.slice(0, 60)) {
        if (cand.score.total < bestScore - 8) break;
        const pieces = outfitPieces(cand.outfit);
        let newCount = 0;
        for (const p of pieces) {
          if (!packedIds.has(p.id)) newCount++;
        }
        // Favor fewer new items added to suitcase while keeping strong quality
        const val = cand.score.total - newCount * 4.5;
        if (val > bestPackValue) {
          bestPackValue = val;
          chosen = cand;
        }
      }

      dayOutfits.push({ day, ...chosen });
      for (const p of outfitPieces(chosen.outfit)) {
        packedIds.add(p.id);
        wearCounts.set(p.id, (wearCounts.get(p.id) || 0) + 1);
      }
    }

    return {
      packedIds: [...packedIds],
      dayOutfits,
      laundryDays,
    };
  };

  let res = runWithMultiplier(1);
  if (res) return { ...res, loosened: false };

  // Loosen limits progressively if user doesn't own enough for the trip
  for (const mult of [2, 3, 5, 100]) {
    res = runWithMultiplier(mult);
    if (res) return { ...res, loosened: true };
  }

  return { packedIds: [], dayOutfits: [], loosened: true, laundryDays: [] };
}

// --- Looks: Up to 20 good outfits with short name and one-line note ---
export function generateLooks(closet, occasion, baseTempF, profile = DEFAULT_PROFILE, tasteModel = null, maxCount = 20) {
  const temps = occasion === 'out' ? [baseTempF, Math.min(62, baseTempF)] : [baseTempF, Math.max(48, baseTempF - 14), Math.min(78, baseTempF + 12)];
  const seenKeys = new Set();
  const topCounts = new Map();
  const bottomCounts = new Map();
  const results = [];

  for (const tempF of temps) {
    const ranked = rankOutfits(
      closet,
      { tempF, occasion, precipProb: 0 },
      { profile, tasteModel }
    );
    for (const item of ranked) {
      if (results.length >= maxCount) break;
      if (seenKeys.has(item.key)) continue;
      if (item.score.baseScore < 65 && results.length >= 6) continue;

      const o = item.outfit;
      const vt = o.mid || o.top || o.dress;
      if (vt && (topCounts.get(vt.id) || 0) >= 3) continue;
      if (o.bottom && (bottomCounts.get(o.bottom.id) || 0) >= 5) continue;

      seenKeys.add(item.key);
      if (vt) topCounts.set(vt.id, (topCounts.get(vt.id) || 0) + 1);
      if (o.bottom) bottomCounts.set(o.bottom.id, (bottomCounts.get(o.bottom.id) || 0) + 1);

      results.push({
        ...item,
        occasion,
        tempF,
        title: makeLookTitle(o),
        note: explainOutfit(o, { tempF, occasion, precipProb: 0 }, item.score)[0] || 'Clean, balanced proportions.',
      });
    }
  }

  return results;
}

function makeLookTitle(outfit) {
  const vt = outfit.mid || outfit.top;
  if (outfit.dress) {
    return outfit.layer
      ? `${cap(outfit.layer.colorFamily)} Over ${cap(outfit.dress.colorFamily)}`
      : `${cap(outfit.dress.colorFamily)} ${cap(outfit.dress.type)}`;
  }
  if (outfit.layer && vt) {
    return `${cap(outfit.layer.colorFamily)} ${cap(outfit.layer.type)} + ${cap(vt.colorFamily)}`;
  }
  if (vt && outfit.bottom) {
    return `${cap(vt.colorFamily)} ${cap(vt.type)} + ${cap(outfit.bottom.colorFamily)} ${cap(outfit.bottom.type)}`;
  }
  return 'Styled Look';
}
