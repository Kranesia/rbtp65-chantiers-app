import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { csvPaie, genererPdfPaie, heuresSup, recapPaie } from './paie';
import { REGLAGES_DEFAUT, type Saisie } from './calc';

const reglages = { ...REGLAGES_DEFAUT, panier: 14.1, zones: { '1': { trajet: 2.2, transport: 3.63 }, '2': { trajet: 4.37, transport: 7.25 }, '3': { trajet: 5.72, transport: 10.86 } } };
const mo = (id: string, date: string, salarie: string, h: number, zone: string, extra: Partial<Saisie> = {}): Saisie => ({
  id, chantier_id: zone === '3' ? 'b' : 'a', type: 'mo', date, statut: 'Salarié', salarie, heures: h, panier: true, zone,
  panierMt: 14.1, trajetMt: reglages.zones[zone as '1'].trajet, transportMt: reglages.zones[zone as '1'].transport, ...extra,
});
const s: Saisie[] = [];
// Noah : semaine du 7 au 11 décembre, 9 h par jour (45 h) ; le 10, deux chantiers dans la même journée.
['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-11'].forEach((d, i) => s.push(mo(`n${i}`, d, 'Noah POUVREAU', 9, '2')));
s.push(mo('n5', '2026-12-10', 'Noah POUVREAU', 4, '2'), mo('n6', '2026-12-10', 'noah pouvreau', 5, '3'));
s.push(mo('n7', '2026-12-14', 'Noah POUVREAU', 7, '1', { panier: false }));
s.push(mo('o1', '2026-12-14', 'Olivier SERMOT', 8, '1'));
s.push(mo('x', '2026-11-30', 'Noah POUVREAU', 8, '2'), { ...mo('i', '2026-12-08', 'Jean Intérim', 8, '2'), statut: 'Intérimaire' });

describe('récap paie mensuel', () => {
  const r = recapPaie(s, id => (id === 'a' ? 'Lotissement Les Pins' : 'Citystade'), reglages, '2026-12');
  const noah = r.salaries.find(x => x.nom === 'Noah POUVREAU')!;
  it('heures supplémentaires par semaine', () => {
    expect(heuresSup(45)).toEqual({ hs25: 8, hs50: 2 });
    expect(noah.semaines.map(w => w.heures)).toEqual([45, 7]);
    expect(noah).toMatchObject({ heures: 52, jours: 6, hs25: 8, hs50: 2 });
  });
  it('un panier et une zone (la plus éloignée) par jour, hors intérimaires et hors mois', () => {
    expect(noah.paniers).toBe(5);
    expect(noah.zones).toEqual({ '2': { jours: 4, trajet: 4.37 * 4, transport: 7.25 * 4 }, '3': { jours: 1, trajet: 5.72, transport: 10.86 }, '1': { jours: 1, trajet: 2.2, transport: 3.63 } });
    expect(r.salaries.map(x => x.nom)).toEqual(['Noah POUVREAU', 'Olivier SERMOT']);
    expect(noah.indemnites).toBeCloseTo(5 * 14.1 + 4 * (4.37 + 7.25) + 5.72 + 10.86 + 2.2 + 3.63);
  });
  it('exporte CSV et PDF', async () => {
    const csv = csvPaie(r);
    expect(csv.split('\r\n')[0]).toContain('Heures sup. 25 %');
    expect(csv).toContain('Noah POUVREAU;6;52;8;2;5;70,5;');
    const pdf = await genererPdfPaie(r);
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe('%PDF-');
    if (process.env.PDF_DOSSIER) { writeFileSync(`${process.env.PDF_DOSSIER}/paie.pdf`, pdf); writeFileSync(`${process.env.PDF_DOSSIER}/paie.csv`, csv); }
  });
});
