import { describe, expect, it } from 'vitest';
import { comparer } from './budget';
import type { Saisie } from './calc';
import type { PosteBudget } from './calc';

const postes: PosteBudget[] = [
  { cle: 'prod_mo', nom: "Main d'oeuvre", type: 'workforce', unite: 'h', qte: 28, prix: 40 },
  { cle: 'prod_pelle', nom: 'Mini-pelle 5T', type: 'material', unite: 'j', qte: 1.5, prix: 160 },
  { cle: 'prod_grave', nom: 'Grave 0/31.5c', type: 'supply', unite: 't', qte: 21, prix: 11.55 },
  { cle: 'nom:evacuation', nom: 'evacuation', type: 'supply', unite: 'Forfait', qte: 2, prix: 120 },
];
const saisies: Saisie[] = [
  { id: '1', chantier_id: 'c', type: 'mo', date: '2026-12-22', statut: 'Salarié', salarie: 'Noah', heures: 8, taux: 30 },
  { id: '2', chantier_id: 'c', type: 'mo', date: '2026-12-23', statut: 'Salarié', salarie: 'Noah', heures: 8, taux: 30 },
  { id: '3', chantier_id: 'c', type: 'loc', date: '2026-12-22', materiel: 'Mini-pelle 5T', produit: 'prod_pelle', duree: 2, lunite: 'jour', pu: 160 },
  { id: '4', chantier_id: 'c', type: 'mat', date: '2026-12-22', designation: 'Grave 0/31.5c', qte: 20, unite: 't', pu: 11.55 },
  { id: '5', chantier_id: 'c', type: 'mat', date: '2026-12-22', designation: 'Gravillons 8/14', qte: 3, unite: 't', pu: 30 },
];

describe('budget prévu / réel', () => {
  const c = comparer(postes, saisies, 6344.73);
  const l = Object.fromEntries(c.lignes.map(x => [x.nom, x]));
  it('rapproche saisies et postes du devis', () => {
    expect(l["Main d'oeuvre"]).toMatchObject({ qteReelle: 16, coutReel: 480 });
    expect(l['Mini-pelle 5T'].avancement).toBeCloseTo(2 / 1.5);
    expect(l['Grave 0/31.5c']).toMatchObject({ qteReelle: 20, coutReel: 231 });
    expect(l.evacuation.qteReelle).toBe(0);
  });
  it('isole les dépenses hors devis et calcule la marge', () => {
    expect(c.horsDevis).toEqual([{ nom: 'Gravillons 8/14', type: 'mat', coutReel: 90, quantite: '3 t' }]);
    expect(c.coutPrevu).toBeCloseTo(1120 + 240 + 242.55 + 240);
    expect(c.coutReel).toBeCloseTo(480 + 320 + 231 + 90);
    expect(c.margeActuelle).toBeCloseTo(6344.73 - 1121);
    expect(c.heuresPrevues).toBe(28);
    // pelle dépassée (320 > 240), le reste au prévu, + 90 hors devis
    expect(c.margeProjetee).toBeCloseTo(6344.73 - (1120 + 320 + 242.55 + 240) - 90);
  });
});

describe('alertes de dérapage', () => {
  it('signale 80 %, dépassement des heures et marge', async () => {
    const { alertesBudget } = await import('./budget');
    const budget = [{ cle: 'mo', nom: 'MO', type: 'workforce' as const, unite: 'h', qte: 10, prix: 40 }];
    const ch = [{ id: 'c', nom: 'Les Pins', statut: 'en cours', devis_id: 'q' }];
    const h = (n: number) => ({ id: String(n), chantier_id: 'c', type: 'mo' as const, date: '2026-12-01', heures: n, taux: 40 });
    const a = alertesBudget(ch, [{ id: 'q', montant_ht: 600, budget }], [h(8.5)]);
    expect(a.map(x => x.cle)).toEqual(['conso80']);
    const b = alertesBudget(ch, [{ id: 'q', montant_ht: 600, budget }], [h(14)]);
    expect(b.map(x => x.cle)).toEqual(['conso100', 'heures', 'marge50']);
    expect(b[0].message).toBe('Les Pins : budget dépassé (140 % du coût prévu, 560 € sur 400 €)');
    expect(alertesBudget([{ ...ch[0], statut: 'terminé' }], [{ id: 'q', budget }], [h(12)])).toEqual([]);
  });
});
