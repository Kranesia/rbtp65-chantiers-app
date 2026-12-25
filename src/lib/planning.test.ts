import { describe, expect, it } from 'vitest';
import { affectationDe, conflits, copier, joursSemaine, lundiDe, messagePersonne, messageResponsable, nonPlanifies, prochainJourOuvre, type Affectation } from './planning';

const jean = { cle: 'usr_j', nom: 'Jean DUPONT', statut: 'Salarié' as const };
const luc = { cle: 'nom:Luc', nom: 'Luc', statut: 'Intérimaire' as const };
const a = (o: Partial<Affectation>): Affectation => ({ id: Math.random().toString(), date: '2026-12-15', chantier_id: 'c1', personnes: [], vehicules: [], ...o });

describe('planning', () => {
  it('semaine et jours ouvrés', () => {
    expect(lundiDe('2026-12-17')).toBe('2026-12-14');
    expect(joursSemaine('2026-12-14')).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']);
    expect(prochainJourOuvre('2026-12-18')).toBe('2026-12-21');
    expect(prochainJourOuvre('2026-12-15')).toBe('2026-12-16');
  });

  it('repère les conflits de personnes et d\'engins', () => {
    const l = [a({ personnes: [jean], vehicules: ['v1'] }), a({ chantier_id: 'c2', personnes: [jean, luc], vehicules: ['v1'] }), a({ date: '2026-12-16', personnes: [luc] }), a({ chantier_id: 'c3', personnes: [jean], supprime: true })];
    expect(conflits(l, id => id === 'v1' ? 'Camion 6x4' : id).map(c => [c.type, c.nom, c.chantiers.length])).toEqual([['vehicule', 'Camion 6x4', 2], ['personne', 'Jean DUPONT', 2]]);
  });

  it('personnes sans affectation et affectation d\'une personne', () => {
    const l = [a({ personnes: [jean] })];
    expect(nonPlanifies([jean, luc], l, '2026-12-15').map(p => p.nom)).toEqual(['Luc']);
    expect(affectationDe(l, '2026-12-15', ['usr_j'])?.chantier_id).toBe('c1');
    expect(affectationDe(l, '2026-12-15', [], 'jean dupont')?.chantier_id).toBe('c1');
    expect(affectationDe(l, '2026-12-16', ['usr_j'])).toBeUndefined();
  });

  it('copie un jour sur le suivant sans écraser', () => {
    let n = 0;
    const l = [a({ personnes: [jean] }), a({ chantier_id: 'c2' }), a({ date: '2026-12-16', chantier_id: 'c2' })];
    const c = copier(l, ['2026-12-15'], () => '2026-12-16', () => `n${++n}`);
    expect(c.map(x => [x.id, x.date, x.chantier_id])).toEqual([['n1', '2026-12-16', 'c1']]);
  });

  it('messages du rappel de la veille', () => {
    const l = [a({ date: '2026-12-16', personnes: [jean], vehicules: ['v1'], debut: '07:30' }), a({ date: '2026-12-16', chantier_id: 'c2', personnes: [jean] })];
    expect(messagePersonne(l[0], '2026-12-16', () => 'Les Pins', () => 'Camion 6x4')).toBe('Planning mercredi 16/12 : Les Pins à 07 h 30, avec Camion 6x4.');
    expect(messageResponsable(l, '2026-12-16', [jean, { cle: 'usr_p', nom: 'Paul' }], id => id)).toBe('Planning mercredi 16/12 : 2 chantiers, 1 personne(s) · 1 conflit (Jean DUPONT) · sans affectation : Paul.');
    expect(messageResponsable([], '2026-12-16', [], id => id)).toBe("Planning mercredi 16/12 : rien n'est planifié.");
  });
});
