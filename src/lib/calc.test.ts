import { describe, expect, it } from 'vitest';
import {
  cout, distanceKm, heuresTravaillees, kindOfProduct, montantsZone, panierDu, REGLAGES_DEFAUT, zoneOf,
} from './calc';

describe('zones TP', () => {
  it('classe les distances', () => {
    expect(zoneOf(0)).toBe('1');
    expect(zoneOf(9.9)).toBe('1');
    expect(zoneOf(10)).toBe('2');
    expect(zoneOf(18.3)).toBe('2');
    expect(zoneOf(49.9)).toBe('5');
    expect(zoneOf(50)).toBe('GD');
    expect(zoneOf(null)).toBeNull();
  });
  it('calcule Lourdes → Tarbes à vol d\'oiseau', () => {
    const km = distanceKm([43.1075, -0.077], [43.2346, 0.0662]);
    expect(km).toBeGreaterThan(18);
    expect(km).toBeLessThan(19);
  });
  it('donne les montants du barème', () => {
    expect(montantsZone(REGLAGES_DEFAUT, '2')).toEqual({ trajet: 4.37, transport: 7.25 });
    expect(montantsZone(REGLAGES_DEFAUT, 'GD')).toEqual({ trajet: 0, transport: 0 });
  });
});

describe('heures et panier', () => {
  it('calcule les heures moins la pause', () => {
    expect(heuresTravaillees('07:30', '16:30', 1)).toBe(8);
    expect(heuresTravaillees('07:30', '12:00', 0)).toBe(4.5);
    expect(heuresTravaillees('16:00', '07:00', 0)).toBeNull();
  });
  it('panier si fin après 14 h', () => {
    expect(panierDu('13:30')).toBe(false);
    expect(panierDu('14:00')).toBe(false);
    expect(panierDu('14:15')).toBe(true);
  });
});

describe('coûts', () => {
  it('matériaux', () => {
    expect(cout({ id: 'a', chantier_id: 'c', type: 'mat', date: '2026-12-12', qte: 20, pu: 12.55 })).toBeCloseTo(251);
  });
  it('intérimaire : brut × coefficient + indemnités sans coefficient', () => {
    const c = cout({
      id: 'a', chantier_id: 'c', type: 'mo', date: '2026-12-12', statut: 'Intérimaire',
      heures: 8, taux: 12, coef: 2.05, panier: true, panierMt: 14.1, trajetMt: 4.37, transportMt: 7.25,
    });
    expect(c).toBeCloseTo(222.52, 2);
  });
  it('salarié : coefficient ignoré', () => {
    expect(cout({ id: 'a', chantier_id: 'c', type: 'mo', date: '2026-12-12', statut: 'Salarié', heures: 8, taux: 30, coef: 2 })).toBe(240);
  });
  it('location avec transport', () => {
    expect(cout({ id: 'a', chantier_id: 'c', type: 'loc', date: '2026-12-12', duree: 2, pu: 260, transport: 80 })).toBe(600);
  });
});

describe('catalogue', () => {
  it('sépare locations et matériaux', () => {
    expect(kindOfProduct('material', 'j')).toBe('loc');
    expect(kindOfProduct('material', 't')).toBe('mat');
    expect(kindOfProduct('supply', 'Forfait')).toBe('mat');
    expect(kindOfProduct('material', 'Forfait')).toBe('loc');
  });
});
