import { describe, expect, it } from 'vitest';
import { coutInterim, pointagesVoulus, prenomPropre, zoneCostructor } from './costructor.mjs';

const chantier = { costructor_id: 'pj_x', km: 18.3 };
const base = { date: '2026-12-22', debut: '07:30', fin: '16:30', pause: '1', panier: true, tache: 'Terrassement' };

describe('pointages Costructor', () => {
  it('coupe la journée à 12 h avec la pause', () => {
    const p = pointagesVoulus(base, chantier);
    expect(p.travail1).toMatchObject({ startTime: '07:30', endTime: '12:00', packedLunch: true, projectId: 'pj_x', type: 'work' });
    expect(p.travail2).toMatchObject({ startTime: '13:00', endTime: '16:30', packedLunch: false });
    expect(p.deplacement).toMatchObject({ type: 'travel', zone: 'z2' });
  });
  it('sans pause ou après-midi seul : un seul pointage de même durée', () => {
    expect(pointagesVoulus({ ...base, pause: '0' }, chantier).travail2).toBeUndefined();
    const p = pointagesVoulus({ ...base, debut: '13:00', fin: '19:00', pause: '0.5' }, chantier);
    expect(p.travail1).toMatchObject({ startTime: '13:00', endTime: '18:30' });
    expect(p.travail2).toBeUndefined();
  });
  it('zones', () => {
    expect([3, 5, 7, 10, 10.1, 20, 45, 120].map(zoneCostructor)).toEqual(['z1a', 'z1a', 'z1b', 'z1b', 'z2', 'z2', 'z5', null]);
    expect(pointagesVoulus(base, { costructor_id: 'pj_x', km: null }).deplacement).toBeUndefined();
  });
  it('horaires invalides', () => {
    expect(pointagesVoulus({ ...base, fin: '07:00' }, chantier)).toBeNull();
  });
  it('coût intérim comme l\'application', () => {
    expect(coutInterim({ heures: '8', taux: '15', coef: '2.02', panier: true, panierMt: 14.1, trajetMt: 4.37, transportMt: 7.25 })).toBeCloseTo(268.12, 2);
  });
});

describe('équipe Costructor', () => {
  it("répare un prénom saisi avec l'e-mail", () => {
    expect(prenomPropre('Jeandupont@exemple.fr', 'DUPONT')).toBe('Jean');
    expect(prenomPropre('jean.martin@x.fr', 'DURAND')).toBe('Jean');
    expect(prenomPropre('Bastien', 'REDONDO')).toBe('Bastien');
  });
});
