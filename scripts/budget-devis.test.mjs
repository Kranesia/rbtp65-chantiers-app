import { describe, expect, it } from 'vitest';
import { budgetDevis } from './budget-devis.mjs';

// Extrait réel (simplifié) d'un devis Costructor : ouvrages détaillés répétés dans les groupes et à la racine.
const ouvrage = (id, q, supplies) => ({ id, type: 'product', productType: 'work_detailed', quantity: q, optional: false, accepted: false, lines: [], supplies });
const el = (id, name, type, unit, buyPrice) => ({ id, name: `<div>${name}</div>`, type, unit, buyPrice });
const demol = ouvrage('ql_1', 1, [
  { quantity: 0.5, element: el('prod_pelle', 'Mini-pelle 5T', 'material', 'unit_01fvj2wanmgytkxv65fzy8e7vz', 160) },
  { quantity: 8, element: el('prod_mo', "Main d'oeuvre", 'workforce', 'unit_01fvj2waedp4q64wy7zqyx3atq', 40) },
]);
const bateau = ouvrage('ql_2', 1, [
  { quantity: 13, element: el('prod_grave', 'Grave 0/31.5c', 'supply', 'unit_01fvj2wanmgytkxv65fzy4e7vh', 11.55) },
  { quantity: 2, element: el(null, 'evacuation', 'supply', 'unit_01kv3jj1pww7bg3919y880k1v2', 120) },
  { quantity: 1, element: el('prod_pelle', 'Mini-pelle 5T', 'material', 'unit_01fvj2wanmgytkxv65fzy8e7vz', 160) },
  { quantity: 20, element: el('prod_mo', "Main d'oeuvre", 'workforce', 'unit_01fvj2waedp4q64wy7zqyx3atq', 40) },
  { quantity: 26, element: el('prod_enrobe', 'Pose enrobé (<strong>&lt;100m²</strong>)', 'subcontract', 'unit_01fvj2wadbh7qc1784z1es0nke', 40) },
]);
const devis = { lines: [
  { type: 'group', id: 'g1', lines: [demol] }, demol, bateau,
  { type: 'group', id: 'g2', lines: [bateau] },
  { ...ouvrage('ql_opt', 1, [{ quantity: 5, element: el('prod_tv', 'Terre végétale', 'supply', 'unit_01fvj2wahmvbmnf8y0czmqjjep', 40) }]), optional: true },
] };

describe('budget du devis', () => {
  it('additionne les postes sans compter deux fois les ouvrages répétés, sans les options', () => {
    const b = Object.fromEntries(budgetDevis(devis).map((p) => [p.nom, p]));
    expect(b["Main d'oeuvre"]).toMatchObject({ qte: 28, unite: 'h', type: 'workforce', prix: 40 });
    expect(b['Mini-pelle 5T']).toMatchObject({ qte: 1.5, unite: 'j', type: 'material' });
    expect(b['Grave 0/31.5c']).toMatchObject({ qte: 13, unite: 't', cle: 'prod_grave' });
    expect(b.evacuation).toMatchObject({ qte: 2, unite: 'Forfait', cle: 'nom:evacuation' });
    expect(b['Pose enrobé ( <100m² )'] ?? b['Pose enrobé (<100m²)']).toBeTruthy();
    expect(b['Terre végétale']).toBeUndefined();
  });
});
