// Charte commune des PDF RBTP65 : en-tête (liseré orange, logo, titre en Archivo), bandeau d'informations,
// titres de section, en-têtes de tableau anthracite, pied de page avec mentions et pagination.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { ENTREPRISE } from './entreprise';
import { LOGO_PNG_BASE64, LOGO_RATIO } from './logo';
import { ARCHIVO_DEMI, ARCHIVO_GRAS } from './police-pdf';
import { texte } from './commande';

export const NUIT = rgb(0.17, 0.17, 0.17);
export const ENCRE = rgb(0.14, 0.15, 0.17);
export const GRIS = rgb(0.42, 0.40, 0.38);
export const GRIS_CLAIR = rgb(0.62, 0.60, 0.57);
export const FOND = rgb(0.965, 0.957, 0.945);
export const TRAIT = rgb(0.88, 0.86, 0.83);
export const ORANGE = rgb(0xf0 / 255, 0x87 / 255, 0);
export const ORANGE_DOUX = rgb(1, 0.957, 0.902);
export const BLANC = rgb(1, 1, 1);
export const ROUGE = rgb(0.78, 0.22, 0.12);
export const VERT = rgb(0.18, 0.49, 0.2);
type Couleur = ReturnType<typeof rgb>;

const b64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export type Charte = {
  doc: PDFDocument; R: PDFFont; G: PDFFont; T: PDFFont; TD: PDFFont; logo: PDFImage;
  W: number; H: number; M: number; pages: PDFPage[];
  ecrire: (p: PDFPage, t: string, x: number, y: number, o?: { taille?: number; police?: PDFFont; couleur?: Couleur; droite?: boolean; centre?: boolean }) => void;
};

/** Crée le document et charge polices et logo. Archivo pour les titres ; Helvetica pour le texte. */
export async function charte(titre: string, format: 'portrait' | 'paysage' = 'portrait', marge = 32): Promise<Charte> {
  const doc = await PDFDocument.create();
  doc.setTitle(titre); doc.setAuthor(ENTREPRISE.nom); doc.setCreator('Application Chantiers RBTP65');
  doc.registerFontkit(fontkit);
  const R = await doc.embedFont(StandardFonts.Helvetica);
  const G = await doc.embedFont(StandardFonts.HelveticaBold);
  let T = G, TD = G;
  try { T = await doc.embedFont(b64(ARCHIVO_GRAS), { subset: true }); TD = await doc.embedFont(b64(ARCHIVO_DEMI), { subset: true }); } catch { /* Helvetica gras à défaut */ }
  const logo = await doc.embedPng(LOGO_PNG_BASE64);
  const [W, H] = format === 'portrait' ? [595.28, 841.89] : [841.89, 595.28];
  const ecrire: Charte['ecrire'] = (p, t, x, y, o = {}) => {
    const taille = o.taille ?? 9, police = o.police ?? R, s = texte(t), w = police.widthOfTextAtSize(s, taille);
    p.drawText(s, { x: o.droite ? x - w : o.centre ? x - w / 2 : x, y, size: taille, font: police, color: o.couleur ?? ENCRE });
  };
  return { doc, R, G, T, TD, logo, W, H, M: marge, pages: [], ecrire };
}

export function nouvellePage(c: Charte): PDFPage {
  const p = c.doc.addPage([c.W, c.H]);
  c.pages.push(p);
  p.drawRectangle({ x: 0, y: c.H - 5, width: c.W, height: 5, color: ORANGE });
  return p;
}

/**
 * En-tête de première page : logo à gauche (avec coordonnées de l'entreprise si demandé),
 * titre du document à droite en Archivo, puis référence et lignes de détail. Renvoie le y disponible dessous.
 */
export function enTete(c: Charte, p: PDFPage, o: { titre: string; reference?: string; lignes?: string[]; coordonnees?: boolean; largeurLogo?: number }): number {
  const { M, W, H, T, R, G, ecrire } = c;
  const lw = o.largeurLogo ?? 128, lh = lw / LOGO_RATIO;
  p.drawImage(c.logo, { x: M, y: H - 22 - lh, width: lw, height: lh });
  let yg = H - 22 - lh - 12;
  if (o.coordonnees) {
    ecrire(p, ENTREPRISE.nom, M, yg, { police: G, taille: 9.5 }); yg -= 11.5;
    ecrire(p, ENTREPRISE.activite, M, yg, { taille: 8.5, couleur: GRIS }); yg -= 11;
    for (const l of [...ENTREPRISE.adresse, `${ENTREPRISE.telephone} · ${ENTREPRISE.email}`]) { ecrire(p, l, M, yg, { taille: 8.5, couleur: GRIS }); yg -= 11; }
  }
  const xd = W - M;
  let yd = H - 44;
  const taille = o.titre.length > 22 ? 20 : 24;
  ecrire(p, o.titre.toUpperCase(), xd, yd, { police: T, taille, droite: true }); yd -= 18;
  if (o.reference) { ecrire(p, o.reference, xd, yd, { police: c.TD, taille: 11, couleur: ORANGE, droite: true }); yd -= 15; }
  for (const l of o.lignes ?? []) { ecrire(p, l, xd, yd, { taille: 9, couleur: GRIS, droite: true }); yd -= 12; }
  void R;
  return Math.min(yg, yd) - 14;
}

/** Bandeau gris clair avec des colonnes « libellé / valeur » (chantier, date, agence…). Renvoie le y dessous. */
export function bandeau(c: Charte, p: PDFPage, y: number, items: [string, string][]): number {
  const { M, W, G, R, ecrire } = c;
  const w = (W - 2 * M) / items.length;
  const lignes = items.map(([, v]) => couperSimple(v, G, 9.5, w - 20).slice(0, 3));
  const h = 30 + Math.max(...lignes.map(l => l.length)) * 11.5;
  p.drawRectangle({ x: M, y: y - h, width: W - 2 * M, height: h, color: FOND });
  p.drawRectangle({ x: M, y: y - h, width: 3, height: h, color: ORANGE });
  items.forEach(([lib], i) => {
    const x = M + 14 + i * w;
    ecrire(p, lib.toUpperCase(), x, y - 15, { taille: 7, couleur: GRIS, police: G });
    lignes[i].forEach((l, k) => ecrire(p, l, x, y - 29 - k * 11.5, { taille: 9.5, police: k === 0 ? G : R }));
  });
  return y - h - 18;
}

/** Titre de section : petit trait orange + texte en Archivo. Renvoie le y dessous. */
export function section(c: Charte, p: PDFPage, y: number, titre: string, droite?: string): number {
  const { M, W, ecrire } = c;
  p.drawRectangle({ x: M, y: y - 2, width: 3.5, height: 12, color: ORANGE });
  ecrire(p, titre.toUpperCase(), M + 10, y, { police: c.TD, taille: 10.5 });
  if (droite) ecrire(p, droite, W - M, y, droite.length > 28 ? { taille: 8, couleur: GRIS, droite: true } : { police: c.G, taille: 9.5, droite: true });
  p.drawLine({ start: { x: M, y: y - 7 }, end: { x: W - M, y: y - 7 }, thickness: 0.5, color: TRAIT });
  return y - 22;
}

export type Colonne = { titre: string; x: number; aligne?: 'g' | 'd' | 'c' };
/** En-tête de tableau anthracite, texte blanc. Renvoie le y de la première ligne. */
export function enteteTableau(c: Charte, p: PDFPage, y: number, cols: Colonne[], hauteur = 20): number {
  const { M, W, G, ecrire } = c;
  p.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: hauteur, color: NUIT });
  for (const col of cols) ecrire(p, col.titre, col.x, y, { police: G, couleur: BLANC, taille: 7.8, droite: col.aligne === 'd', centre: col.aligne === 'c' });
  return y - hauteur - 2;
}
/** Fond de ligne alterné (lignes paires). */
export function fondLigne(c: Charte, p: PDFPage, y: number, h: number, i: number) {
  if (i % 2 === 0) p.drawRectangle({ x: c.M, y: y - 4, width: c.W - 2 * c.M, height: h, color: FOND });
}

/** Pied de page sur toutes les pages : mentions légales, libellé du document, pagination. */
export function piedsDePage(c: Charte, libelle: string, mentionsCompletes = false) {
  const { M, W, ecrire } = c;
  c.pages.forEach((pg, i) => {
    pg.drawLine({ start: { x: M, y: 46 }, end: { x: W - M, y: 46 }, thickness: 0.6, color: TRAIT });
    const lignes = mentionsCompletes ? ENTREPRISE.pied : [ENTREPRISE.pied[0]];
    lignes.forEach((l, k) => ecrire(pg, l, M, 34 - k * 9, { taille: 6.8, couleur: GRIS_CLAIR }));
    ecrire(pg, `${libelle} · page ${i + 1} / ${c.pages.length}`, W - M, 34, { taille: 6.8, couleur: GRIS, droite: true });
  });
}

/** Coupe un texte sur plusieurs lignes à la largeur donnée. */
export function couperSimple(t: string, police: PDFFont, taille: number, largeur: number): string[] {
  const res: string[] = [];
  for (const para of texte(t).split('\n')) {
    let cur = '';
    for (const mot of para.split(/\s+/).filter(Boolean)) {
      const essai = cur ? `${cur} ${mot}` : mot;
      if (police.widthOfTextAtSize(essai, taille) <= largeur || !cur) cur = essai; else { res.push(cur); cur = mot; }
    }
    res.push(cur);
  }
  return res.length ? res : [''];
}
