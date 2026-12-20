// Rapport de chantier journalier : type, résumé automatique de la journée, texte pour Costructor, PDF avec photos.
import { PDFDocument, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import { ENTREPRISE } from './entreprise';
import { LOGO_PNG_BASE64, LOGO_RATIO } from './logo';
import { BLANC, couper, dateFr, ENCRE, FOND, GRIS, ORANGE, texte, TRAIT } from './commande';
import type { Saisie } from './calc';

export const METEOS = ['Ensoleillé', 'Nuageux', 'Pluie', 'Orage', 'Neige', 'Gel', 'Vent fort', 'Brouillard'] as const;

export type Rapport = {
  id: string;
  chantier_id: string;
  date: string;
  meteo: string[];
  temperature?: string;
  intemperie: boolean;
  heuresIntemperie?: number;
  travaux: string;
  problemes?: string;
  securite?: string;
  visites?: string;
  photos: string[];
  auteur?: string;
  // Résumé de la journée tiré des saisies (figé à l'enregistrement)
  effectif?: { nom: string; heures: number; interim: boolean }[];
  engins?: { nom: string; duree: string }[];
  livraisons?: { nom: string; quantite: string; fournisseur?: string }[];
  updated_at?: string;
  supprime?: boolean;
};

const nb = (n: number) => (Math.round(n * 100) / 100).toString().replace('.', ',');

/** Effectif, engins et livraisons de la journée, d'après les saisies du chantier. */
export function resumeJournee(saisies: Saisie[], chantierId: string, date: string) {
  const du = saisies.filter(s => s.chantier_id === chantierId && s.date === date && !s.supprime);
  const effectif = new Map<string, { nom: string; heures: number; interim: boolean }>();
  for (const s of du.filter(x => x.type === 'mo')) {
    const nom = s.salarie || '?';
    const e = effectif.get(nom) ?? { nom, heures: 0, interim: s.statut === 'Intérimaire' };
    e.heures += Number(s.heures) || 0;
    effectif.set(nom, e);
  }
  return {
    effectif: [...effectif.values()].sort((a, b) => a.nom.localeCompare(b.nom)),
    engins: du.filter(x => x.type === 'loc').map(s => ({ nom: s.materiel || '?', duree: `${nb(Number(s.duree) || 0)} ${s.lunite ?? ''}`.trim() })),
    livraisons: du.filter(x => x.type === 'mat').map(s => ({ nom: s.designation || '?', quantite: `${nb(Number(s.qte) || 0)} ${s.unite ?? ''}`.trim(), fournisseur: s.fournisseur })),
  };
}

/** Texte publié sur le fil du chantier Costructor. */
export function texteRapport(r: Rapport, chantierNom?: string) {
  const l: string[] = [`📋 Rapport de chantier du ${dateFr(r.date)}${chantierNom ? ` – ${chantierNom}` : ''}${r.auteur ? ` (${r.auteur})` : ''}`];
  l.push(`Météo : ${r.meteo.join(', ') || '—'}${r.temperature ? `, ${r.temperature}` : ''}${r.intemperie ? ` – INTEMPÉRIES${r.heuresIntemperie ? ` (${nb(r.heuresIntemperie)} h d'arrêt)` : ''}` : ''}`);
  if (r.effectif?.length) l.push(`Effectif : ${r.effectif.map(e => `${e.nom} ${nb(e.heures)} h${e.interim ? ' (intérim)' : ''}`).join(', ')}`);
  if (r.engins?.length) l.push(`Engins : ${r.engins.map(e => `${e.nom} ${e.duree}`).join(', ')}`);
  if (r.livraisons?.length) l.push(`Livraisons : ${r.livraisons.map(e => `${e.nom} ${e.quantite}`).join(', ')}`);
  l.push(`Travaux réalisés : ${r.travaux || '—'}`);
  if (r.problemes) l.push(`Problèmes / observations : ${r.problemes}`);
  if (r.securite) l.push(`Sécurité : ${r.securite}`);
  if (r.visites) l.push(`Visites : ${r.visites}`);
  if (r.photos.length) l.push(`${r.photos.length} photo${r.photos.length > 1 ? 's' : ''} dans l'application Chantiers.`);
  return l.join('\n');
}

export const nomFichierRapport = (r: Rapport, chantierNom?: string) =>
  `rapport-chantier-${(chantierNom ?? 'chantier').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${r.date}.pdf`;

/** PDF du rapport, mise en page RBTP65 (logo, en-tête orange), photos en fin de document. */
export async function genererPdfRapport(r: Rapport, chantier: { nom: string; client?: string; adresse?: string; ville?: string } | undefined,
  photos: Uint8Array[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Rapport de chantier du ${dateFr(r.date)}`);
  doc.setAuthor(ENTREPRISE.nom);
  const R = await doc.embedFont(StandardFonts.Helvetica);
  const G = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await doc.embedPng(LOGO_PNG_BASE64);
  const W = 595.28, H = 841.89, M = 28, BAS = 70;
  const pages: PDFPage[] = [];
  let p = doc.addPage([W, H]); pages.push(p);
  let y = 0;

  const ecrire = (t: string, x: number, yy: number, o: { taille?: number; police?: PDFFont; couleur?: typeof ENCRE; droite?: boolean } = {}) => {
    const taille = o.taille ?? 9.5, police = o.police ?? R, s = texte(t);
    p.drawText(s, { x: o.droite ? x - police.widthOfTextAtSize(s, taille) : x, y: yy, size: taille, font: police, color: o.couleur ?? ENCRE });
  };
  const page = () => { p = doc.addPage([W, H]); pages.push(p); y = H - 40; };
  const place = (h: number) => { if (y - h < BAS) page(); };

  // En-tête
  const lw = 140, lh = lw / LOGO_RATIO;
  p.drawImage(logo, { x: M, y: H - 26 - lh, width: lw, height: lh });
  ecrire('RAPPORT DE CHANTIER', W - M, H - 48, { taille: 20, couleur: ORANGE, droite: true });
  ecrire(`du ${dateFr(r.date)}`, W - M, H - 66, { taille: 12, couleur: ORANGE, droite: true });
  if (r.auteur) ecrire(`Rédigé par ${r.auteur}`, W - M, H - 80, { taille: 9, couleur: GRIS, droite: true });
  y = H - 26 - lh - 18;

  const bloc = (titre: string, lignes: string[]) => {
    const contenu = lignes.flatMap(l => couper(l, R, 9.5, W - 2 * M - 16));
    place(30 + contenu.length * 12.5);
    p.drawRectangle({ x: M, y: y - 15, width: W - 2 * M, height: 19, color: ORANGE });
    ecrire(titre.toUpperCase(), M + 8, y - 9, { taille: 9, police: G, couleur: BLANC });
    y -= 30;
    for (const l of contenu) { place(13); ecrire(l, M + 8, y); y -= 12.5; }
    y -= 8;
  };

  bloc('Chantier', [chantier?.nom ?? '—', [chantier?.client && `Client : ${chantier.client}`, chantier?.adresse, chantier?.ville].filter(Boolean).join(' · ')].filter(Boolean) as string[]);
  bloc('Météo', [`${r.meteo.join(', ') || '—'}${r.temperature ? ` · ${r.temperature}` : ''}`,
    r.intemperie ? `Intempéries : oui${r.heuresIntemperie ? ` – ${nb(r.heuresIntemperie)} h d'arrêt` : ''}` : 'Intempéries : non']);

  // Effectif sous forme de tableau
  const eff = r.effectif ?? [];
  place(40 + eff.length * 16);
  p.drawRectangle({ x: M, y: y - 15, width: W - 2 * M, height: 19, color: ORANGE });
  ecrire('EFFECTIF', M + 8, y - 9, { taille: 9, police: G, couleur: BLANC });
  ecrire('Heures', W - M - 8, y - 9, { taille: 9, police: G, couleur: BLANC, droite: true });
  y -= 30;
  if (!eff.length) { ecrire('Aucune feuille d\'heures saisie pour cette journée.', M + 8, y, { couleur: GRIS }); y -= 14; }
  eff.forEach((e, i) => {
    place(16);
    if (i % 2 === 0) p.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: 15, color: FOND });
    ecrire(`${e.nom}${e.interim ? ' (intérim)' : ''}`, M + 8, y);
    ecrire(`${nb(e.heures)} h`, W - M - 8, y, { droite: true });
    y -= 15;
  });
  if (eff.length) { ecrire(`Total : ${eff.length} personne${eff.length > 1 ? 's' : ''}, ${nb(eff.reduce((s, e) => s + e.heures, 0))} h`, W - M - 8, y - 2, { droite: true, police: G }); y -= 18; }
  y -= 6;

  if (r.engins?.length) bloc('Engins et locations', r.engins.map(e => `• ${e.nom} – ${e.duree}`));
  if (r.livraisons?.length) bloc('Livraisons de matériaux', r.livraisons.map(e => `• ${e.nom} – ${e.quantite}${e.fournisseur ? ` (${e.fournisseur})` : ''}`));
  bloc('Travaux réalisés', [r.travaux || '—']);
  if (r.problemes) bloc('Problèmes / observations', [r.problemes]);
  if (r.securite) bloc('Sécurité', [r.securite]);
  if (r.visites) bloc('Visites sur le chantier', [r.visites]);

  // Photos : 2 par ligne
  if (photos.length) {
    place(28 + 292); // le titre reste avec la première rangée de photos
    p.drawRectangle({ x: M, y: y - 15, width: W - 2 * M, height: 19, color: ORANGE });
    ecrire(`PHOTOS (${photos.length})`, M + 8, y - 9, { taille: 9, police: G, couleur: BLANC });
    y -= 28;
    const largeur = (W - 2 * M - 12) / 2;
    const images = [];
    for (const octets of photos) {
      try { images.push(await doc.embedJpg(octets)); } catch { try { images.push(await doc.embedPng(octets)); } catch { /* photo illisible */ } }
    }
    for (let i = 0; i < images.length; i += 2) {
      const rangee = images.slice(i, i + 2).map(img => {
        const h = Math.min(largeur * (img.height / img.width), 280);
        return { img, h, w: h * (img.width / img.height) };
      });
      const haut = Math.max(...rangee.map(x => x.h));
      place(haut + 12);
      rangee.forEach(({ img, h, w }, col) => {
        const x = M + col * (largeur + 12) + (largeur - w) / 2;
        p.drawImage(img, { x, y: y - h, width: w, height: h });
        p.drawRectangle({ x, y: y - h, width: w, height: h, borderColor: TRAIT, borderWidth: 0.5 });
      });
      y -= haut + 12;
    }
  }

  pages.forEach((pg, i) => {
    pg.drawLine({ start: { x: M, y: 48 }, end: { x: W - M, y: 48 }, thickness: 0.7, color: ORANGE });
    const t1 = texte(ENTREPRISE.pied[0]);
    pg.drawText(t1, { x: M, y: 36, size: 7, font: R, color: GRIS });
    const t2 = texte(`Rapport du ${dateFr(r.date)} – page ${i + 1} / ${pages.length}`);
    pg.drawText(t2, { x: W - M - R.widthOfTextAtSize(t2, 7), y: 36, size: 7, font: R, color: GRIS });
  });
  return doc.save();
}
