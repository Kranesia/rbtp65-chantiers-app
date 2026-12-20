import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { genererPdf, initiales, prochainNumero, texte, totaux, euros, type Commande } from './commande';

const exemple: Commande = {
  id: 'c1', numero: 'BCA2026-BR001', chantier_id: 'ch1', date: '2026-12-21', statut: 'envoyée', auteur: 'Bastien REDONDO',
  fournisseur: { nom: 'SOCARL SOCIETE DES CARRIERES LOURDAISES', rue: '3 rue Jean-Luc Lagardère', complement: "Zone d'activités Bastillac-Sud", cp: '65000', ville: 'Tarbes', siret: '71278023800093' },
  livraison: { mode: 'chantier', date: '2026-12-23', contact: 'Bastien – 06 95 99 71 87' },
  lignes: [
    { designation: 'Grave 0/31,5', ref: 'SOCARL PIBESTE', qte: 20, unite: 't', pu: 11.55 },
    { designation: 'Bordure granit T2 – livraison sur palette, déchargement au camion-grue', qte: 35.5, unite: 'ml', pu: 45 },
    { designation: 'Tube PEHD PN16 Ø110', qte: 12, unite: 'ml', pu: 12 },
  ],
  notes: 'Livraison le matin avant 10 h.\nAppeler 30 min avant.',
};

describe('bons de commande', () => {
  it('totaux et TVA', () => {
    expect(totaux(exemple)).toEqual({ ht: 1972.5, tva: 394.5, ttc: 2367 });
    expect(euros(1972.5)).toBe('1 972,50 €');
  });
  it('numérotation par auteur et par année', () => {
    expect(initiales('Bastien REDONDO')).toBe('BR');
    expect(initiales('bastien.redondo')).toBe('BR');
    expect(prochainNumero(['BCA2026-BR001', 'BCA2026-BR007', 'BCA2026-NP002', 'BCA2025-BR010'], 'Bastien Redondo', 2026)).toBe('BCA2026-BR008');
    expect(prochainNumero([], 'Noah', 2027)).toBe('BCA2027-NO001');
  });
  it('texte compatible avec les polices PDF', () => {
    expect(texte('Ø110 – 1\u202f972 € ≥ m³')).toBe('Ø110 – 1 972 € ? m³');
  });
  it('génère un PDF', async () => {
    const pdf = await genererPdf(exemple, { nom: 'Lotissement Les Pins', adresse: '12 chemin des Pins', ville: 'Tarbes (65)' });
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe('%PDF-');
    if (process.env.PDF_SORTIE) writeFileSync(process.env.PDF_SORTIE, pdf);
    const long = await genererPdf({ ...exemple, lignes: Array.from({ length: 40 }, (_, i) => ({ designation: `Article ${i + 1}`, qte: 1, unite: 'u', pu: 10 })) }, null);
    if (process.env.PDF_SORTIE) writeFileSync(process.env.PDF_SORTIE.replace('.pdf', '-long.pdf'), long);
  });
});
