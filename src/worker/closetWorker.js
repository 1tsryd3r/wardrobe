// Background Web Worker for heavy outfit counting (What-If, Missing, Rare Pieces, Pack, Looks)
// Keeps UI instant even with 100+ pieces.
import {
  countStrongOutfits,
  evaluateHypotheticalPiece,
  getWhatIfCatalog,
  makeHypotheticalPiece,
  userOwnsKindColor,
  computeMissingReport,
  estimateAnnualPicks,
  optimizePacking,
  generateLooks,
  buildTasteModel,
  DEFAULT_PROFILE,
} from '../lib/picker.js';

self.onmessage = (e) => {
  const { id, type, payload } = e.data;
  try {
    let result;
    const profile = payload?.profile || DEFAULT_PROFILE;

    if (type === 'missing') {
      result = computeMissingReport(payload.closet, profile);
    } else if (type === 'whatif-kind') {
      const { closet, kind } = payload;
      const catalog = getWhatIfCatalog(closet);
      const kindDef = catalog.find((k) => k.kind === kind) || catalog[0];
      const baseline = countStrongOutfits(closet, profile);
      const byColor = kindDef.colors.map((colorFamily) => {
        const hypo = makeHypotheticalPiece(kindDef, colorFamily);
        const owned = userOwnsKindColor(closet, kindDef, colorFamily);
        const res = evaluateHypotheticalPiece(closet, hypo, profile);
        return {
          colorFamily,
          color: hypo.color,
          owned,
          added: res.added,
          total: baseline + res.added,
          topPartners: res.topPartners,
          sampleOutfits: res.sampleOutfits,
          piece: hypo,
        };
      });
      result = { baseline, kindDef, byColor };
    } else if (type === 'rare') {
      const byId = new Map(payload.closet.map((p) => [p.id, p]));
      const tasteModel = buildTasteModel(payload.ratings || [], byId);
      result = estimateAnnualPicks(payload.closet, profile, tasteModel);
    } else if (type === 'looks') {
      const byId = new Map(payload.closet.map((p) => [p.id, p]));
      const tasteModel = buildTasteModel(payload.ratings || [], byId);
      result = generateLooks(
        payload.closet,
        payload.occasion,
        payload.baseTempF,
        profile,
        tasteModel,
        20
      );
    } else {
      throw new Error(`Unknown worker job: ${type}`);
    }

    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err?.message || String(err) });
  }
};
