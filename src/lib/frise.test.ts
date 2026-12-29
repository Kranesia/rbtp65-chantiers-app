import { describe, expect, it } from 'vitest';
import { friseDuJour, heureDecimale } from './frise';
import type { Saisie } from './calc';

const s = (x: Partial<Saisie>): Saisie => ({ id: Math.random().toString(), chantier_id: 'c', date: '2026-12-29', type: 'mo', salarie: 'Luc', statut: 'Salarié', debut: '07:30', fin: '16:30', heures: 8, ...x } as Saisie);

describe('frise de la journée', () => {
  it('lit les heures', () => {
    expect(heureDecimale('07:30')).toBe(7.5);
    expect(heureDecimale('')).toBeNull();
    expect(heureDecimale('abc')).toBeNull();
  });
  it('regroupe les plages par personne et ignore les autres jours et chantiers', () => {
    const f = friseDuJour([s({ debut: '08:00', fin: '12:00', heures: 4 }), s({ debut: '13:00', fin: '17:00', heures: 4 }), s({ date: '2026-12-28' }), s({ chantier_id: 'x' }), s({ type: 'mat' })], 'c', '2026-12-29');
    expect(f.lignes).toEqual([{ nom: 'Luc', heures: 8, interim: false, prevu: false, plages: [{ debut: 8, fin: 12 }, { debut: 13, fin: 17 }] }]);
    expect([f.de, f.a]).toEqual([7, 18]);
  });
  it('élargit la règle et ajoute les prévus non pointés', () => {
    const f = friseDuJour([s({ debut: '05:30', fin: '19:15' })], 'c', '2026-12-29', ['Luc', 'Paul']);
    expect([f.de, f.a]).toEqual([5, 20]);
    expect(f.lignes.map(l => [l.nom, l.prevu])).toEqual([['Luc', false], ['Paul', true]]);
  });
  it('garde une personne sans horaires', () => {
    expect(friseDuJour([s({ debut: undefined, fin: undefined })], 'c', '2026-12-29').lignes[0]).toMatchObject({ heures: 8, plages: [] });
  });
});
