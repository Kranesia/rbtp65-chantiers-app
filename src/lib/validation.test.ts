import { describe, expect, it } from 'vitest';
import type { Saisie } from './calc';
import { aValider, avecValidation, parPersonne } from './validation';

const base: Saisie = { id: 'a', chantier_id: 'c', type: 'mo', date: '2026-12-21', salarie: 'Jean', heures: 8, debut: '07:30', fin: '16:30' };
const chef = { nom: 'Chef', role: 'chef' };
const admin = { nom: 'Bastien', role: 'admin' };

describe('validation des heures', () => {
  it('le responsable valide en saisissant', () => {
    expect(avecValidation(base, undefined, admin, 'T').valide).toEqual({ par: 'Bastien', le: 'T' });
  });
  it("une saisie de chef n'est pas validée", () => {
    expect(avecValidation(base, undefined, chef).valide).toBeUndefined();
  });
  it('une modification du chef fait tomber la validation, pas un simple réenregistrement', () => {
    const v = { ...base, valide: { par: 'Bastien', le: 'T' } };
    expect(avecValidation({ ...base, heures: 9 }, v, chef).valide).toBeUndefined();
    expect(avecValidation({ ...base, updated_at: 'x' }, v, chef).valide).toEqual(v.valide);
  });
  it('les matériaux ne sont pas concernés', () => {
    expect(avecValidation({ ...base, type: 'mat' }, undefined, admin).valide).toBeUndefined();
  });
  it('regroupe par personne, à valider en premier', () => {
    const l = [base, { ...base, id: 'b', salarie: 'Paul', valide: { par: 'B', le: 'T' } }, { ...base, id: 'c', date: '2026-12-22' }];
    expect(aValider(l).length).toBe(2);
    const g = parPersonne(l, '2026-12-21', '2026-12-27');
    expect(g.map(x => [x.nom, x.heures, x.aValider])).toEqual([['Jean', 16, 2], ['Paul', 8, 0]]);
  });
});
