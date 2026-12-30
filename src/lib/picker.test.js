import { describe, it, expect } from 'vitest';
import {
  hexToLightness,
  colorPairScore,
  effectiveTempF,
  scoreOutfit,
  rankOutfits,
  buildTasteModel,
  countStrongOutfits,
  evaluateHypotheticalPiece,
  optimizePacking,
  OFFICE_PROFILE,
  DEFAULT_PROFILE,
  outfitKey,
  outfitGround,
  outfitPieces,
  outerPiece,
} from './picker.js';

const P = {
  navyShirt: { id: 's1', name: 'Navy Oxford', type: 'shirt', slot: 'top', color: '#1f2d47', colorFamily: 'navy', pattern: 'solid', fabric: 'cotton', warmth: 2, formality: 3 },
  whiteTee: { id: 't1', name: 'White Tee', type: 'tee', slot: 'top', color: '#f1efe8', colorFamily: 'white', pattern: 'solid', fabric: 'cotton', warmth: 1, formality: 2 },
  blackTee: { id: 't2', name: 'Black Tee', type: 'tee', slot: 'top', color: '#17171a', colorFamily: 'black', pattern: 'solid', fabric: 'cotton', warmth: 1, formality: 2 },
  greyHoodie: { id: 'h1', name: 'Grey Hoodie', type: 'hoodie', slot: 'top', color: '#8f8f92', colorFamily: 'grey', pattern: 'solid', fabric: 'fleece', warmth: 3, formality: 1 },
  creamSweater: { id: 'sw1', name: 'Cream Sweater', type: 'sweater', slot: 'top', color: '#ebe3cd', colorFamily: 'cream', pattern: 'solid', fabric: 'wool', warmth: 3, formality: 3 },
  stripedTop: { id: 'st1', name: 'Striped Tee', type: 'tee', slot: 'top', color: '#ebe3cd', colorFamily: 'cream', pattern: 'stripe', fabric: 'cotton', warmth: 1, formality: 2 },

  tanChinos: { id: 'b1', name: 'Tan Chinos', type: 'chino', slot: 'bottom', color: '#b98f5c', colorFamily: 'tan', pattern: 'solid', fabric: 'cotton twill', warmth: 2, formality: 3 },
  blackJeans: { id: 'b2', name: 'Black Jeans', type: 'jean', slot: 'bottom', color: '#17171a', colorFamily: 'black', pattern: 'solid', fabric: 'denim', warmth: 2, formality: 3 },
  greyShorts: { id: 'b3', name: 'Grey Shorts', type: 'short', slot: 'bottom', color: '#8f8f92', colorFamily: 'grey', pattern: 'solid', fabric: 'cotton', warmth: 1, formality: 1 },
  camoJoggers: { id: 'b4', name: 'Camo Joggers', type: 'jogger', slot: 'bottom', color: '#6b6a4a', colorFamily: 'olive', pattern: 'print', fabric: 'cotton', warmth: 2, formality: 1 },
  navyChinos: { id: 'b5', name: 'Navy Chinos', type: 'chino', slot: 'bottom', color: '#21304b', colorFamily: 'navy', pattern: 'solid', fabric: 'cotton', warmth: 2, formality: 3 },

  navyBlazer: { id: 'l1', name: 'Navy Blazer', type: 'blazer', slot: 'layer', color: '#1f2d47', colorFamily: 'navy', pattern: 'solid', fabric: 'wool', warmth: 2, formality: 5 },
  suedeJacket: { id: 'l2', name: 'Tan Suede Jacket', type: 'jacket', slot: 'layer', color: '#b98f5c', colorFamily: 'tan', pattern: 'solid', fabric: 'suede', warmth: 3, formality: 3 },
  woolCoat: { id: 'l3', name: 'Charcoal Coat', type: 'coat', slot: 'layer', color: '#46464a', colorFamily: 'charcoal', pattern: 'solid', fabric: 'wool', warmth: 4, formality: 4 },
  cardigan: { id: 'l4', name: 'Brown Cardigan', type: 'cardigan', slot: 'layer', color: '#6b4a3f', colorFamily: 'brown', pattern: 'solid', fabric: 'wool', warmth: 3, formality: 3 },
  vest: { id: 'l5', name: 'Olive Vest', type: 'vest', slot: 'layer', color: '#6b6a4a', colorFamily: 'olive', pattern: 'solid', fabric: 'nylon', warmth: 2, formality: 2 },

  whiteSneakers: { id: 'sh1', name: 'White Sneakers', type: 'sneaker', slot: 'shoes', color: '#f1efe8', colorFamily: 'white', pattern: 'solid', fabric: 'leather', warmth: 1, formality: 2 },
  leatherBoots: { id: 'sh2', name: 'Brown Leather Boots', type: 'boot', slot: 'shoes', color: '#6b4a3f', colorFamily: 'brown', pattern: 'solid', fabric: 'leather', warmth: 2, formality: 4 },
  suedeLoafers: { id: 'sh3', name: 'Tan Suede Loafers', type: 'loafer', slot: 'shoes', color: '#b98f5c', colorFamily: 'tan', pattern: 'solid', fabric: 'suede', warmth: 1, formality: 4 },
  sandals: { id: 'sh4', name: 'Brown Sandals', type: 'sandal', slot: 'shoes', color: '#6b4a3f', colorFamily: 'brown', pattern: 'solid', fabric: 'leather', warmth: 1, formality: 1 },
  dressShoes: { id: 'sh5', name: 'Black Dress Shoes', type: 'dress-shoe', slot: 'shoes', color: '#17171a', colorFamily: 'black', pattern: 'solid', fabric: 'leather', warmth: 1, formality: 5 },

  navyDress: { id: 'd1', name: 'Navy Dress', type: 'dress', slot: 'dress', color: '#1f2d47', colorFamily: 'navy', pattern: 'solid', fabric: 'cotton', warmth: 2, formality: 3 },
};

describe('CIELAB lightness & color pairs', () => {
  it('computes accurate L* for black and white', () => {
    expect(hexToLightness('#000000')).toBeCloseTo(0, 1);
    expect(hexToLightness('#ffffff')).toBeCloseTo(100, 1);
  });

  it('scores known color pairs and clashes accurately', () => {
    expect(colorPairScore(P.navyShirt, P.tanChinos)).toBe(6);
    expect(colorPairScore(P.navyShirt, P.blackJeans)).toBe(-7);
    expect(colorPairScore(P.blackTee, P.blackJeans)).toBe(1); // both black -> 1
    // Same color family (navy) within 9 lightness -> -7
    expect(colorPairScore(P.navyShirt, P.navyChinos)).toBe(-7);
  });

  it('computes effective temperature (2*high + low)/3', () => {
    expect(effectiveTempF(75, 60)).toBe(70);
  });

  it('handles null outfits safely without throwing', () => {
    expect(outfitKey(null)).toBe('');
    expect(outfitPieces(null)).toEqual([]);
    expect(outerPiece(null)).toBeNull();
    expect(typeof outfitGround(null)).toBe('string');
  });
});

describe('Stage 3 exact scoring rules', () => {
  it('scores classic navy shirt + tan chinos + brown boots on a mild office workday', () => {
    const outfit = { top: P.navyShirt, bottom: P.tanChinos, shoes: P.leatherBoots };
    const s = scoreOutfit(outfit, { tempF: 70, occasion: 'work', precipProb: 0 }, { profile: OFFICE_PROFILE });
    // Color: navy+tan = 6 * 1.4 = 8.4; lightness diff > 20 => +3; brown+tan = 3 * 0.9 = 2.7 => 14.1
    expect(s.colorPoints).toBeCloseTo(14.1, 1);
    expect(s.baseScore).toBeGreaterThanOrEqual(72);

    // Sneakers get flat +1.5 instead of color pair * 0.9
    const sneak = scoreOutfit({ top: P.navyShirt, bottom: P.tanChinos, shoes: P.whiteSneakers }, { tempF: 70, occasion: 'work', precipProb: 0 }, { profile: OFFICE_PROFILE });
    expect(sneak.colorPoints).toBeCloseTo(12.9, 1);
  });

  it('applies double-pattern penalty (-10)', () => {
    const outfit = { top: P.stripedTop, bottom: P.camoJoggers, shoes: P.whiteSneakers };
    const s = scoreOutfit(outfit, { tempF: 70, occasion: 'weekend', precipProb: 0 }, { profile: OFFICE_PROFILE });
    const solidTop = { ...P.stripedTop, pattern: 'solid' };
    const s2 = scoreOutfit({ top: solidTop, bottom: P.camoJoggers, shoes: P.whiteSneakers }, { tempF: 70, occasion: 'weekend', precipProb: 0 }, { profile: OFFICE_PROFILE });
    expect(s2.colorPoints - s.colorPoints).toBeCloseTo(10, 5);
  });

  it('penalizes dress level rules (office tee no layer, blazer over hoodie, vest over warmth 1, cardigan over sweater+shirt)', () => {
    const teeNoLayer = scoreOutfit({ top: P.whiteTee, bottom: P.tanChinos, shoes: P.whiteSneakers }, { tempF: 70, occasion: 'work' }, { profile: OFFICE_PROFILE });
    const teeCasual = scoreOutfit({ top: P.whiteTee, bottom: P.tanChinos, shoes: P.whiteSneakers }, { tempF: 70, occasion: 'work' }, { profile: DEFAULT_PROFILE });
    expect(teeCasual.dressPoints).toBeGreaterThan(teeNoLayer.dressPoints);

    const blazerHoodie = scoreOutfit({ top: P.greyHoodie, bottom: P.tanChinos, layer: P.navyBlazer, shoes: P.whiteSneakers }, { tempF: 55, occasion: 'work' }, { profile: OFFICE_PROFILE });
    const blazerShirt = scoreOutfit({ top: P.navyShirt, bottom: P.tanChinos, layer: P.navyBlazer, shoes: P.whiteSneakers }, { tempF: 55, occasion: 'work' }, { profile: OFFICE_PROFILE });
    expect(blazerShirt.dressPoints - blazerHoodie.dressPoints).toBeGreaterThan(30);

    const vestWarmth1 = scoreOutfit({ top: P.whiteTee, bottom: P.tanChinos, layer: P.vest, shoes: P.whiteSneakers }, { tempF: 62, occasion: 'weekend' }, { profile: OFFICE_PROFILE });
    const vestWarmth2 = scoreOutfit({ top: { ...P.whiteTee, warmth: 2 }, bottom: P.tanChinos, layer: P.vest, shoes: P.whiteSneakers }, { tempF: 62, occasion: 'weekend' }, { profile: OFFICE_PROFILE });
    expect(vestWarmth2.dressPoints - vestWarmth1.dressPoints).toBeCloseTo(6, 5);

    const cardiLayered = scoreOutfit({ top: P.navyShirt, mid: P.creamSweater, bottom: P.tanChinos, layer: P.cardigan, shoes: P.leatherBoots }, { tempF: 45, occasion: 'work' }, { profile: OFFICE_PROFILE });
    const cardiSingle = scoreOutfit({ top: P.navyShirt, bottom: P.tanChinos, layer: P.cardigan, shoes: P.leatherBoots }, { tempF: 45, occasion: 'work' }, { profile: OFFICE_PROFILE });
    // -22 cardigan penalty, plus 0.4 avg-formality shift (3.25 -> 3.20) = 21.6 net
    expect(cardiSingle.dressPoints - cardiLayered.dressPoints).toBeCloseTo(21.6, 5);
  });

  it('enforces weather rules (cold coat, hot no layer, shorts under 68, rain suede/leather)', () => {
    // Shorts under 68 -> -40 vs >=68 -> +5 (45 pt swing in weather minus warmth delta)
    const shortsCold = scoreOutfit({ top: P.whiteTee, bottom: P.greyShorts, shoes: P.whiteSneakers }, { tempF: 60, occasion: 'weekend', precipProb: 0 });
    const shortsWarm = scoreOutfit({ top: P.whiteTee, bottom: P.greyShorts, shoes: P.whiteSneakers }, { tempF: 75, occasion: 'weekend', precipProb: 0 });
    expect(shortsWarm.weatherPoints - shortsCold.weatherPoints).toBeGreaterThan(45);

    // Rain >= 50%: suede jacket, leather boots, suede loafers lose 60; leather sneakers & dress shoes don't
    const dryBoots = scoreOutfit({ top: P.navyShirt, bottom: P.tanChinos, shoes: P.leatherBoots }, { tempF: 65, occasion: 'work', precipProb: 20 });
    const wetBoots = scoreOutfit({ top: P.navyShirt, bottom: P.tanChinos, shoes: P.leatherBoots }, { tempF: 65, occasion: 'work', precipProb: 60 });
    expect(dryBoots.weatherPoints - wetBoots.weatherPoints).toBeCloseTo(60, 5);

    const drySneakers = scoreOutfit({ top: P.navyShirt, bottom: P.tanChinos, shoes: P.whiteSneakers }, { tempF: 65, occasion: 'work', precipProb: 20 });
    const wetSneakers = scoreOutfit({ top: P.navyShirt, bottom: P.tanChinos, shoes: P.whiteSneakers }, { tempF: 65, occasion: 'work', precipProb: 60 });
    expect(drySneakers.weatherPoints).toBe(wetSneakers.weatherPoints);

    const wetDressShoes = scoreOutfit({ top: P.navyShirt, bottom: P.tanChinos, shoes: P.dressShoes }, { tempF: 65, occasion: 'work', precipProb: 80 });
    const dryDressShoes = scoreOutfit({ top: P.navyShirt, bottom: P.tanChinos, shoes: P.dressShoes }, { tempF: 65, occasion: 'work', precipProb: 0 });
    expect(wetDressShoes.weatherPoints).toBe(dryDressShoes.weatherPoints);

    // Suede jacket loses 60 in rain
    const wetSuedeJkt = scoreOutfit({ top: P.navyShirt, bottom: P.tanChinos, layer: P.suedeJacket, shoes: P.whiteSneakers }, { tempF: 55, occasion: 'work', precipProb: 70 });
    const drySuedeJkt = scoreOutfit({ top: P.navyShirt, bottom: P.tanChinos, layer: P.suedeJacket, shoes: P.whiteSneakers }, { tempF: 55, occasion: 'work', precipProb: 10 });
    expect(drySuedeJkt.weatherPoints - wetSuedeJkt.weatherPoints).toBeCloseTo(60, 5);

    // Sandals in rain -> -30
    const wetSandals = scoreOutfit({ top: P.whiteTee, bottom: P.greyShorts, shoes: P.sandals }, { tempF: 78, occasion: 'weekend', precipProb: 60 });
    const drySandals = scoreOutfit({ top: P.whiteTee, bottom: P.greyShorts, shoes: P.sandals }, { tempF: 78, occasion: 'weekend', precipProb: 0 });
    expect(drySandals.weatherPoints - wetSandals.weatherPoints).toBeCloseTo(30, 5);
  });

  it('allows sweater over shirt when T < 62 and omits layers when T > 72', () => {
    const closet = [P.navyShirt, P.creamSweater, P.tanChinos, P.woolCoat, P.whiteSneakers];
    const coldRanked = rankOutfits(closet, { tempF: 48, occasion: 'work', precipProb: 0 }, { profile: OFFICE_PROFILE });
    expect(coldRanked.some((r) => r.outfit.mid?.id === P.creamSweater.id && r.outfit.top?.id === P.navyShirt.id)).toBe(true);

    const hotRanked = rankOutfits(closet, { tempF: 78, occasion: 'work', precipProb: 0 }, { profile: OFFICE_PROFILE });
    expect(hotRanked.every((r) => !r.outfit.layer && !r.outfit.mid)).toBe(true);
  });

  it('scores dresses cleanly with and without a layer', () => {
    const d1 = scoreOutfit({ dress: P.navyDress, shoes: P.whiteSneakers }, { tempF: 70, occasion: 'weekend', precipProb: 0 });
    expect(d1.colorPoints).toBeCloseTo(12.5, 1); // 11 + 1.5 sneakers
    const d2 = scoreOutfit({ dress: P.navyDress, layer: P.suedeJacket, shoes: P.whiteSneakers }, { tempF: 55, occasion: 'weekend', precipProb: 0 });
    // 14 + navy+tan(6)*0.9(5.4) + 1.5 = 20.9
    expect(d2.colorPoints).toBeCloseTo(20.9, 1);
  });
});

describe('Stage 4 taste learning & weather guardrail', () => {
  it('boosts liked pieces/pairs, vetoes thumbs-down exact outfits, and respects weather guardrail', () => {
    const closet = [P.navyShirt, P.whiteTee, P.tanChinos, P.greyShorts, P.woolCoat, P.whiteSneakers];
    const byId = new Map(closet.map((p) => [p.id, p]));
    const likedOutfit = { top: P.navyShirt, bottom: P.tanChinos, shoes: P.whiteSneakers };
    const dislikedOutfit = { top: P.whiteTee, bottom: P.tanChinos, shoes: P.whiteSneakers };

    const ratings = [
      {
        outfitKey: outfitKey(likedOutfit),
        pieceIds: [P.navyShirt.id, P.tanChinos.id, P.whiteSneakers.id],
        mainColorPair: 'navy+tan',
        occasion: 'work',
        vote: 1,
      },
      {
        outfitKey: outfitKey(dislikedOutfit),
        pieceIds: [P.whiteTee.id, P.tanChinos.id, P.whiteSneakers.id],
        mainColorPair: 'tan+white',
        occasion: 'work',
        vote: -1,
      },
    ];
    const model = buildTasteModel(ratings, byId);

    const ranked = rankOutfits(closet, { tempF: 70, occasion: 'work', precipProb: 0 }, { profile: OFFICE_PROFILE, tasteModel: model });
    expect(ranked.some((r) => r.key === outfitKey(dislikedOutfit))).toBe(false);
    const likedRes = ranked.find((r) => r.key === outfitKey(likedOutfit));
    expect(likedRes.score.tastePoints).toBeGreaterThan(4);

    // Weather guardrail: thumbs never help an outfit > 15 weather pts worse than best
    const shortsBadWeather = scoreOutfit(
      { top: P.navyShirt, bottom: P.greyShorts, shoes: P.whiteSneakers },
      { tempF: 40, occasion: 'work', precipProb: 0 },
      { profile: OFFICE_PROFILE, tasteModel: model, bestWeatherPoints: 0 }
    );
    expect(shortsBadWeather.tastePoints).toBe(0);
  });
});

describe('Stage 5 What-If & Packing', () => {
  it('evaluates hypothetical pieces and adds strong outfits', () => {
    const closet = [P.navyShirt, P.whiteTee, P.tanChinos, P.leatherBoots, P.whiteSneakers];
    const base = countStrongOutfits(closet, OFFICE_PROFILE);
    const res = evaluateHypotheticalPiece(closet, P.woolCoat, OFFICE_PROFILE);
    expect(base).toBeGreaterThan(0);
    expect(res.added).toBeGreaterThan(0);
  });

  it('optimizes packing and loosens limits if closet is too small', () => {
    const closet = [P.navyShirt, P.whiteTee, P.tanChinos, P.blackJeans, P.whiteSneakers];
    const days = Array.from({ length: 5 }, (_, i) => ({
      dateStr: `2026-06-0${i + 1}`,
      tempF: 72,
      occasion: 'work',
      precipProb: 0,
    }));
    const res = optimizePacking(closet, days, 'fresh');
    expect(res.dayOutfits.length).toBe(5);
    expect(res.loosened).toBe(true); // only 2 tops for 5 fresh-top days -> loosened!
  });
});

describe('Classification, no-shorts college rule, gym day, and in-laundry', () => {
  const realishCloset = [
    { ...P.whiteTee, id: 'c1', wearFor: ['college', 'weekend'], inLaundry: false },
    { ...P.stripedTop, id: 'c2', name: 'Graphic Tee', pattern: 'print', wearFor: ['weekend'], inLaundry: false },
    { ...P.navyShirt, id: 'c3', name: 'Dry-Fit Tee', type: 'tee', fabric: 'dry-fit polyester', formality: 1, warmth: 1, wearFor: ['gym'], inLaundry: false },
    { ...P.tanChinos, id: 'b1', wearFor: ['college', 'weekend', 'out'], inLaundry: false },
    { ...P.greyShorts, id: 'b2', wearFor: ['home', 'gym'], inLaundry: false },
    { ...P.camoJoggers, id: 'b3', name: 'Track Pants', pattern: 'solid', colorFamily: 'black', color: '#17171a', wearFor: ['gym'], inLaundry: false },
    { ...P.whiteSneakers, id: 's1', wearFor: ['college', 'weekend', 'out', 'gym'], inLaundry: false },
  ];

  it('never recommends shorts on College (work) or Gym day, even in hot weather', () => {
    const collegeHot = rankOutfits(realishCloset, { tempF: 85, occasion: 'work', precipProb: 0 }, { profile: DEFAULT_PROFILE });
    expect(collegeHot.length).toBeGreaterThan(0);
    expect(collegeHot.every((r) => r.outfit.bottom?.type !== 'short')).toBe(true);

    const gymHot = rankOutfits(realishCloset, { tempF: 85, occasion: 'gym', precipProb: 0 }, { profile: DEFAULT_PROFILE });
    expect(gymHot.length).toBeGreaterThan(0);
    expect(gymHot.every((r) => r.outfit.bottom?.type !== 'short')).toBe(true);
    expect(gymHot[0].outfit.top.id).toBe('c3'); // dry-fit tee
    expect(gymHot[0].outfit.bottom.id).toBe('b3'); // track pants
  });

  it('excludes home-only shorts from Weekend and separates Weekend from College looks', () => {
    const weekend = rankOutfits(realishCloset, { tempF: 82, occasion: 'weekend', precipProb: 0 }, { profile: DEFAULT_PROFILE });
    expect(weekend.every((r) => r.outfit.bottom?.type !== 'short')).toBe(true);
    // Weekend prefers expressive printed/graphic tee over plain college tee
    expect(weekend[0].outfit.top.id).toBe('c2');
  });

  it('completely removes inLaundry items from recommendations', () => {
    const withLaundry = realishCloset.map((p) => (p.id === 'c1' ? { ...p, inLaundry: true } : p));
    const college = rankOutfits(withLaundry, { tempF: 75, occasion: 'work', precipProb: 0 }, { profile: DEFAULT_PROFILE });
    expect(college.every((r) => r.outfit.top?.id !== 'c1')).toBe(true);
  });
});
