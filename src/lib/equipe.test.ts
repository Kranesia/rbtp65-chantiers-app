import { describe, expect, it } from 'vitest';
import { REGLAGES_DEFAUT, type Chantier, type Saisie } from './calc';
import { dejaSaisi, equipeHabituelle, personnesConnues, saisiesEquipe } from './equipe';

const equipe = [{ id: 'usr_a', prenom: 'Jean', nom: 'DUPONT' }, { id: 'usr_b', prenom: 'Paul', nom: 'MARTIN' }];
const s = (o: Partial<Saisie>): Saisie => ({ id: Math.random().toString(), chantier_id: 'c1', type: 'mo', date: '2026-12-21', ...o });
const saisies = [
  s({ costructor_user: 'usr_a', salarie: 'Jean DUPONT', statut: 'Salarié', taux: 32, heures: 8 }),
  s({ salarie: 'Luc Interim', statut: 'Intérimaire', agence: 'Crit', coef: 2.05, taux: 13, heures: 8 }),
  s({ salarie: 'Vieux', statut: 'Intérimaire', date: '2026-01-01' }),
];
const chantier: Chantier = { id: 'c1', nom: 'Les Pins', km: 18.3, statut: 'en cours' };

describe('saisie équipe', () => {
  it('liste salariés Costructor et intérimaires récents', () => {
    const p = personnesConnues(equipe, saisies, '2026-10-01');
    expect(p.map(x => [x.nom, x.statut, x.taux])).toEqual([
      ['Jean DUPONT', 'Salarié', 32], ['Paul MARTIN', 'Salarié', undefined], ['Luc Interim', 'Intérimaire', 13],
    ]);
  });

  it("pré-coche l'équipe du dernier jour sur ce chantier", () => {
    const p = personnesConnues(equipe, saisies, '2026-10-01');
    expect(equipeHabituelle(saisies, 'c1', '2026-12-22', p)).toEqual(['usr_a', 'nom:Luc Interim']);
  });

  it('crée une saisie par personne avec zone, panier et exception', () => {
    const p = personnesConnues(equipe, saisies, '2026-10-01');
    const r = saisiesEquipe(chantier, REGLAGES_DEFAUT, { date: '2026-12-22', debut: '07:30', fin: '16:30', pause: 1, tache: 'Réseaux' },
      [{ personne: p[0] }, { personne: p[2], fin: '13:30' }]);
    expect(r[0]).toMatchObject({ salarie: 'Jean DUPONT', costructor_user: 'usr_a', heures: 8, panier: true, zone: '2', trajetMt: 4.37, taux: 32, tache: 'Réseaux' });
    expect(r[1]).toMatchObject({ salarie: 'Luc Interim', statut: 'Intérimaire', agence: 'Crit', coef: 2.05, fin: '13:30', heures: 5, panier: false });
    expect(r[1].costructor_user).toBeUndefined();
  });

  it('repère les doublons du jour', () => {
    const p = personnesConnues(equipe, saisies, '2026-10-01');
    expect(dejaSaisi(saisies, p[0], '2026-12-21')).toBe(8);
    expect(dejaSaisi(saisies, p[1], '2026-12-21')).toBe(0);
  });
});
