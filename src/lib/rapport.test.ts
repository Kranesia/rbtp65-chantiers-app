import { describe, expect, it } from 'vitest';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { genererPdfRapport, resumeJournee, texteRapport, type Rapport } from './rapport';
import type { Saisie } from './calc';

const saisies: Saisie[] = [
  { id: '1', chantier_id: 'c', type: 'mo', date: '2026-12-22', salarie: 'Noah POUVREAU', statut: 'Salarié', heures: 8 },
  { id: '2', chantier_id: 'c', type: 'mo', date: '2026-12-22', salarie: 'Jean Intérim', statut: 'Intérimaire', heures: 7.5 },
  { id: '3', chantier_id: 'c', type: 'loc', date: '2026-12-22', materiel: 'Mini-pelle 5T', duree: 1, lunite: 'jour' },
  { id: '4', chantier_id: 'c', type: 'mat', date: '2026-12-22', designation: 'Grave 0/31,5', qte: 20, unite: 't', fournisseur: 'SOCARL' },
  { id: '5', chantier_id: 'autre', type: 'mo', date: '2026-12-22', salarie: 'X', heures: 8 },
];

describe('rapport journalier', () => {
  const r: Rapport = {
    id: 'r', chantier_id: 'c', date: '2026-12-22', meteo: ['Pluie', 'Vent fort'], temperature: '6 °C', intemperie: true, heuresIntemperie: 2,
    travaux: 'Décapage 40 m², pose géotextile, GNT 0/31,5 sur 20 cm.\nTranchée réseaux secs 9 ml.', problemes: 'Réseau EP non repéré à 0,60 m.',
    photos: [], auteur: 'Bastien REDONDO', ...resumeJournee(saisies, 'c', '2026-12-22'),
  };
  it('reprend la journée du chantier', () => {
    expect(r.effectif).toEqual([{ nom: 'Jean Intérim', heures: 7.5, interim: true }, { nom: 'Noah POUVREAU', heures: 8, interim: false }]);
    expect(r.engins).toEqual([{ nom: 'Mini-pelle 5T', duree: '1 jour' }]);
    expect(texteRapport(r, 'Pierrefitte')).toContain('INTEMPÉRIES (2 h d\'arrêt)');
  });
  it('génère le PDF avec photos', async () => {
    const dossier = process.env.PDF_DOSSIER;
    const photos = dossier ? [0, 1, 2].map(i => `${dossier}/photo${i}.jpg`).filter(existsSync).map(f => new Uint8Array(readFileSync(f))) : [];
    const pdf = await genererPdfRapport({ ...r, photos: photos.map((_, i) => `p${i}`) }, { nom: 'Empierrement Pierrefitte', client: 'SAUTHIER', ville: 'Pierrefitte-Nestalas (65)' }, photos);
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe('%PDF-');
    if (dossier) writeFileSync(`${dossier}/rapport.pdf`, pdf);
  });
});
