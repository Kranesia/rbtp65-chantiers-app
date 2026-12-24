import { describe, expect, it } from 'vitest';
import type { Saisie } from './calc';
import { chantiersEnCours, heuresParSemaine, journee, lundi, salutation } from './accueil';

const s = (o: Partial<Saisie>): Saisie => ({ id: Math.random().toString(), chantier_id: 'c', type: 'mo', date: '2026-12-21', heures: 8, salarie: 'Jean', ...o });

describe('accueil', () => {
  it('trouve le lundi', () => { expect(lundi('2026-12-24')).toBe('2026-12-21'); expect(lundi('2026-12-21')).toBe('2026-12-21'); });

  it('heures par semaine', () => {
    const r = heuresParSemaine([s({}), s({ date: '2026-12-23' }), s({ date: '2026-12-15' }), s({ type: 'mat' }), s({ date: '2025-01-01' })], '2026-12-24', 3);
    expect(r).toEqual([{ lundi: '2026-12-07', heures: 0 }, { lundi: '2026-12-14', heures: 8 }, { lundi: '2026-12-21', heures: 16 }]);
  });

  it('journée d\'un chantier', () => {
    const j = journee([s({}), s({ salarie: 'Luc', statut: 'Intérimaire', heures: 7 }), s({ type: 'mat', qte: 2, pu: 10 }), s({ date: '2026-12-22' })], 'c', '2026-12-21');
    expect(j).toMatchObject({ heures: 15, livraisons: 1, locations: 0, cout: 20 });
    expect(j.personnes.map(p => p.nom)).toEqual(['Jean', 'Luc']);
  });

  it('chantiers en cours, les plus consommés d\'abord', () => {
    const ch = [{ id: 'a', nom: 'A', statut: 'en cours' as const }, { id: 'b', nom: 'B', statut: 'en cours' as const, devis_id: 'q' }, { id: 'c', nom: 'C', statut: 'terminé' as const }];
    const r = chantiersEnCours(ch, [s({ chantier_id: 'b', taux: 40 })], [{ id: 'q', numero: 'D1', montant_ht: 1000, budget: [{ cle: 'mo', nom: 'MO', type: 'workforce', unite: 'h', qte: 10, prix: 40 }] }], '2026-12-24');
    expect(r.map(x => [x.chantier.id, x.consomme, x.heuresSemaine])).toEqual([['b', 0.8, 8], ['a', null, 0]]);
  });

  it('salutation', () => { expect(salutation(9)).toBe('Bonjour'); expect(salutation(19)).toBe('Bonsoir'); });
});
