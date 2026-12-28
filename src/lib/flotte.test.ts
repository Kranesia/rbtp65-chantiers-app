import { describe, expect, it } from 'vitest';
import { alertes, messageFlotte, rentabilite, compteurActuel, consommation, couts, prochaineEcheance, type Evenement, type Vehicule } from './flotte';

const master: Vehicule = { id: 'v1', nom: 'Master benne', categorie: 'Utilitaire', compteur: 'km', compteurInitial: 80000, echeances: { ct: '2027-01-10', assurance: '2026-12-01' }, entretienCompteur: 90000, actif: true };
const pelle: Vehicule = { id: 'v2', nom: 'Pelle 8 t', categorie: 'Engin', compteur: 'h', echeances: { vgp: '2027-06-01' }, actif: true };
const ev = (o: Partial<Evenement>): Evenement => ({ id: Math.random().toString(), vehicule_id: 'v1', date: '2026-12-01', type: 'plein', ...o });

describe('flotte', () => {
  it('prend le relevé le plus récent du carnet', () => {
    const j = [ev({ compteur: 81000, date: '2026-12-01' }), ev({ compteur: 89500, type: 'releve', date: '2026-12-10' }), ev({ vehicule_id: 'v2', compteur: 99999 })];
    expect(compteurActuel(master, j)).toBe(89500);
    expect(compteurActuel(pelle, [])).toBeNull();
    expect(compteurActuel({ ...pelle, compteurInitial: 3120 }, [])).toBe(3120);
  });

  it("corrige une erreur de saisie trop haute avec le relevé suivant", () => {
    const p = { ...pelle, compteurInitial: 3120 };
    const j = [ev({ vehicule_id: 'v2', type: 'releve', compteur: 31680, date: '2026-12-20', updated_at: '2026-12-20T10:00' }),
      ev({ vehicule_id: 'v2', type: 'releve', compteur: 3168, date: '2026-12-20', updated_at: '2026-12-20T11:00' })];
    expect(compteurActuel(p, j)).toBe(3168);
    expect(compteurActuel(p, [...j, ev({ vehicule_id: 'v2', type: 'releve', compteur: 3175, date: '2026-12-28' })])).toBe(3175);
    expect(compteurActuel(p, [ev({ vehicule_id: 'v2', type: 'releve', compteur: 9999, supprime: true })])).toBe(3120);
  });

  it('signale échéances dépassées, proches, révision et pannes', () => {
    const j = [ev({ type: 'releve', compteur: 89500 }), ev({ vehicule_id: 'v2', type: 'panne', note: 'Fuite vérin' }), ev({ vehicule_id: 'v2', type: 'panne', resolu: true })];
    const a = alertes([master, pelle], j, '2026-12-22');
    expect(a.map(x => [x.vehicule.id, x.cle, x.etat])).toEqual([
      ['v2', 'panne', 'depasse'],
      ['v1', 'assurance', 'depasse'],
      ['v1', 'entretien', 'bientot'],
      ['v1', 'ct', 'bientot'],
    ]);
    expect(a[1].detail).toBe('dépassé depuis 21 jours');
    expect(a[2].detail).toBe('dans 500 km');
    expect(a[3].detail).toBe('dans 19 jours');
  });

  it('ignore les véhicules sortis du parc', () => {
    expect(alertes([{ ...master, actif: false }], [], '2026-12-22')).toEqual([]);
  });

  it('calcule la consommation entre pleins', () => {
    const j = [ev({ compteur: 80000, litres: 50 }), ev({ compteur: 80500, litres: 45 }), ev({ compteur: 81000, litres: 40 })];
    expect(consommation(master, j)).toBeCloseTo(8.5);
    const h = [ev({ vehicule_id: 'v2', compteur: 100, litres: 60 }), ev({ vehicule_id: 'v2', compteur: 110, litres: 70 })];
    expect(consommation(pelle, h)).toBe(7);
    expect(consommation(master, j.slice(0, 1))).toBeNull();
  });

  it('totalise les dépenses sur la période', () => {
    const j = [ev({ montant: 90, litres: 50 }), ev({ type: 'reparation', montant: 300 }), ev({ date: '2026-11-30', montant: 1000 }), ev({ vehicule_id: 'v2', type: 'entretien', montant: 200 })];
    expect(couts(j, 'v1', '2026-12-01', '2026-12-31')).toEqual({ carburant: 90, litres: 50, entretien: 300, total: 390 });
    expect(couts(j, null, '2026-12-01', '2026-12-31').total).toBe(590);
  });

  it('donne la prochaine échéance', () => {
    expect(prochaineEcheance(master)).toEqual({ libelle: 'Assurance', date: '2026-12-01' });
  });

  it('rappel de 16 h 30 : paliers, pannes du jour, récap du lundi', () => {
    const j = [ev({ type: 'releve', compteur: 89500 }), ev({ vehicule_id: 'v2', type: 'panne', date: '2026-12-22', note: 'Fuite' })];
    const pel = { ...pelle, echeances: { vgp: '2026-12-29' } }; // dans 7 jours
    const a = alertes([master, pel], j, '2026-12-22');
    // mardi : panne du jour + VGP à 7 jours ; l'assurance dépassée et le CT à 19 jours attendent
    expect(messageFlotte(a, '2026-12-22', false)).toBe("Flotte : Pelle 8 t en panne (signalée aujourd'hui) ; Pelle 8 t : VGP dans 7 jours.");
    // le lendemain, la panne n'est plus nouvelle et la VGP est à 6 jours : rien
    expect(messageFlotte(alertes([master, pel], j, '2026-12-23'), '2026-12-23', false)).toBeNull();
    // lundi : tout le récapitulatif
    const l = messageFlotte(alertes([master, pel], j, '2026-12-28'), '2026-12-28', true)!;
    expect(l.startsWith('Flotte : Pelle 8 t en panne ; Master benne : Assurance dépassé depuis 27 jours')).toBe(true);
    expect(l).toContain('et 1 autre');
  });

  it("rentabilité d'un engin : imputé aux chantiers face au coût réel", () => {
    const p = { ...pelle, coutJour: 180, coutFixeAn: 3650 };
    const loc = (o: object) => ({ id: Math.random().toString(), chantier_id: 'c', type: 'loc' as const, date: '2026-12-10', vehicule: 'v2', duree: 2, lunite: 'jour', pu: 180, ...o });
    const j = [ev({ vehicule_id: 'v2', litres: 100, montant: 150, date: '2026-12-05' }), ev({ vehicule_id: 'v2', type: 'reparation', montant: 400, date: '2026-12-12' })];
    const r = rentabilite(p, j, [loc({}), loc({ duree: 1, lunite: '½ journée' }), loc({ vehicule: 'autre' })], '2026-12-01', '2026-12-10');
    expect(r).toEqual({ jours: 2.5, recettes: 540, carburant: 150, entretien: 0, fixe: 100, depenses: 250, resultat: 290, coutReelJour: 100, utilisation: 0.35 });
  });

  it('départage deux relevés du même jour par l\'heure de saisie sur le téléphone', () => {
    const p = { ...pelle };
    const j = [ev({ vehicule_id: 'v2', type: 'releve', compteur: 31680, date: '2026-12-28', saisi_le: '2026-12-28T08:00:00Z' }),
      ev({ vehicule_id: 'v2', type: 'releve', compteur: 3200, date: '2026-12-28', saisi_le: '2026-12-28T08:05:00Z' })];
    expect(compteurActuel(p, j)).toBe(3200);
  });
});
