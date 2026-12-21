import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { cleSignature, genererPdfReleve, numeroSemaine, relevesSemaine, semaine } from './releve';
import type { Chantier, Saisie } from './calc';

const ch: Chantier[] = [{ id: 'a', nom: 'Lotissement Les Pins', statut: 'en cours' }, { id: 'b', nom: 'Citystade Boô-Silhen', statut: 'en cours' }];
const mo = (id: string, date: string, salarie: string, agence: string, chantier = 'a', h = 8, extra: Partial<Saisie> = {}): Saisie =>
  ({ id, chantier_id: chantier, type: 'mo', date, statut: 'Intérimaire', salarie, agence, coef: 2.02, taux: 13, debut: '07:30', fin: '16:30', pause: 1, heures: h, panier: true, zone: '2', ...extra });
const saisies: Saisie[] = [
  mo('1', '2026-12-21', 'Jean Martin', 'Crit interim'), mo('2', '2026-12-22', 'Jean Martin', 'Crit interim', 'b'),
  mo('3', '2026-12-23', 'Jean Martin', 'crit interim '), mo('4', '2026-12-24', 'Jean Martin', 'Crit interim', 'a', 10),
  mo('5', '2026-12-25', 'Jean Martin', 'Crit interim', 'a', 9, { panier: false, zone: '3' }),
  mo('6', '2026-12-22', 'Paul Durand', 'Adecco'), mo('7', '2026-12-28', 'Jean Martin', 'Crit interim'),
  { id: '8', chantier_id: 'a', type: 'mo', date: '2026-12-22', statut: 'Salarié', salarie: 'Noah', heures: 8 },
];

describe('relevé hebdomadaire intérim', () => {
  it('semaine du lundi au dimanche', () => {
    expect(semaine('2026-12-24')).toEqual({ debut: '2026-12-21', fin: '2026-12-27' });
    expect(numeroSemaine('2026-12-21')).toBe(52);
    expect(numeroSemaine('2027-01-04')).toBe(1);
  });
  const r = relevesSemaine(saisies, ch, '2026-12-23');
  it('regroupe par agence (même écrite différemment) et par intérimaire', () => {
    expect(r.map(a => a.agence)).toEqual(['Adecco', 'Crit interim']);
    const crit = r[1];
    expect(crit.interimaires).toHaveLength(1);
    expect(crit.interimaires[0]).toMatchObject({ nom: 'Jean Martin', heures: 43, paniers: 4, zones: { '2': 4, '3': 1 } });
    expect(crit.interimaires[0].jours.map(j => j.chantier)).toContain('Citystade Boô-Silhen');
  });
  it('génère le PDF', async () => {
    const sig = { chemin: 'M10 40 L30 10 L50 45 L70 12 L90 40 M20 30 L85 28', largeur: 100, hauteur: 50, signe_le: '2026-12-26T16:40:00Z', heures: 43 };
    const pdf = await genererPdfReleve(r[1], { [cleSignature(r[1].debut, 'CRIT INTERIM', 'Jean Martin')]: sig });
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe('%PDF-');
    if (process.env.PDF_DOSSIER) writeFileSync(`${process.env.PDF_DOSSIER}/releve.pdf`, pdf);
  });
});
