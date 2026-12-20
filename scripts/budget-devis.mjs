// Budget prévu d'un devis Costructor : additionne fournitures, engins, main-d'œuvre et sous-traitance
// de toutes les lignes (ouvrages détaillés compris), en prix d'achat HT.
export const UNITES = {
  unit_01fvj2wanmgytkxv65fzy4e7vh: 't', unit_01fvj2wanmgytkxv65fzy8e7vz: 'j', unit_01fvj2waedp4q64wy7zqyx3atq: 'h',
  unit_01fvj2wa9fgmx3th3na873ccws: 'u', unit_01fvj2wadbh7qc1784z1es0nke: 'm²', unit_01fvj2wahmvbmnf8y0czmqjjep: 'm³',
  unit_01fvj2wafhw41w7hpaeb3ywfg5: 'ml', unit_01kv3jj1pww7bg3919y880k1v2: 'Forfait', unit_01m2v29repp2hb8sava2c56t7k: 'SEM',
  unit_01kv2q4q6y6nzqsft0ppmh562y: 'mois',
};
const TYPES = new Set(['supply', 'material', 'workforce', 'subcontract']);
export const texte = (v) => String(v ?? '').replace(/<[^>]*>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const norm = (v) => texte(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Postes du budget à partir des lignes d'un devis (résultat de quote_get). `unites` : id d'article → unité du catalogue. */
export function budgetDevis(devis, unites = {}) {
  const vus = new Set();
  const postes = new Map();
  const ajouter = (el, qte) => {
    if (!el || !qte) return;
    const type = TYPES.has(el.type) ? el.type : 'autre';
    const nom = texte(el.name ?? el.description);
    const cle = el.id || `nom:${norm(nom)}`;
    const p = postes.get(cle) ?? { cle, nom, type, unite: unites[el.id] ?? UNITES[typeof el.unit === 'string' ? el.unit : el.unit?.id] ?? el.unit?.symbol ?? '', qte: 0, prix: Number(el.buyPrice) || 0 };
    p.qte += qte;
    postes.set(cle, p);
  };
  const parcourir = (lignes, mult = 1) => {
    for (const l of lignes ?? []) {
      if (l.optional && !l.accepted) continue;
      if (l.type === 'group') { parcourir(l.lines, mult); continue; }
      if (l.type !== 'product' || vus.has(l.id)) continue;
      vus.add(l.id);
      const q = (Number(l.quantity) || 0) * mult;
      if (l.supplies?.length) for (const s of l.supplies) ajouter(s.element, q * (Number(s.quantity) || 0));
      else ajouter({ id: l.product?.id ?? l.productId, name: l.description, type: l.productType, unit: l.unit, buyPrice: l.buyPrice }, q);
    }
  };
  parcourir(devis.lines);
  return [...postes.values()].map((p) => ({ ...p, qte: Math.round(p.qte * 1000) / 1000 }));
}
