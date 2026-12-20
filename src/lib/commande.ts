// Bons de commande fournisseurs : types, calculs et génération du PDF (mise en page inspirée de Costructor).
// Aucune dépendance React Native : testable avec vitest et utilisable sur téléphone comme sur le web.
import { PDFDocument, StandardFonts, rgb, degrees, type PDFFont, type PDFPage } from 'pdf-lib';
import { ENTREPRISE } from './entreprise';
import { LOGO_PNG_BASE64, LOGO_RATIO } from './logo';

export type Fournisseur = {
  id?: string; nom: string; email?: string | null; telephone?: string | null;
  rue?: string | null; complement?: string | null; cp?: string | null; ville?: string | null; siret?: string | null;
};
export type LigneCommande = { designation: string; ref?: string; qte: number; unite: string; pu: number; produit?: string; kind?: 'mat' | 'loc' };
export type StatutCommande = 'brouillon' | 'envoyée' | 'livrée' | 'annulée';
export type Commande = {
  id: string;
  numero: string;
  chantier_id: string | null;
  date: string; // AAAA-MM-JJ
  fournisseur: Fournisseur;
  livraison: { mode: 'chantier' | 'retrait' | 'autre'; adresse?: string; date?: string; contact?: string };
  lignes: LigneCommande[];
  notes?: string;
  statut: StatutCommande;
  auteur?: string;
  saisiesCreees?: boolean; // articles déjà ajoutés aux saisies à la livraison
  updated_at?: string;
  supprime?: boolean;
};

export const COULEUR_STATUT: Record<StatutCommande, string> = { brouillon: '#5f5a53', envoyée: '#b86400', livrée: '#2e7d32', annulée: '#c8371e' };

export const totalHT = (c: Pick<Commande, 'lignes'>) => c.lignes.reduce((s, l) => s + (Number(l.qte) || 0) * (Number(l.pu) || 0), 0);
export const arrondi = (n: number) => Math.round(n * 100) / 100;
export const totaux = (c: Pick<Commande, 'lignes'>, taux = ENTREPRISE.tauxTva) => {
  const ht = arrondi(totalHT(c));
  const tva = arrondi(ht * taux / 100);
  return { ht, tva, ttc: arrondi(ht + tva) };
};

// Numéro de bon : BCA + année + initiales de l'auteur + rang (ex. BCA2026-BR007). « A » comme « application »,
// pour ne pas se confondre avec les numéros Costructor (BCF…).
export function initiales(nom: string) {
  const parties = nom.split(/[\s.\-_@]+/).filter(Boolean);
  return (parties.length >= 2 ? parties[0][0] + parties[1][0] : (parties[0] ?? 'XX').slice(0, 2)).toUpperCase();
}
export function prochainNumero(existants: string[], auteur: string, annee: number) {
  const prefixe = `BCA${annee}-${initiales(auteur)}`;
  const rangs = existants.filter(n => n.startsWith(prefixe)).map(n => Number(n.slice(prefixe.length)) || 0);
  return `${prefixe}${String(Math.max(0, ...rangs) + 1).padStart(3, '0')}`;
}

export const euros = (n: number) => {
  const [e, d] = Math.abs(n).toFixed(2).split('.');
  return `${n < 0 ? '-' : ''}${e.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${d} €`;
};
const nombre = (n: number) => (Math.round(n * 1000) / 1000).toString().replace('.', ',');
export const dateFr = (ymd?: string) => (ymd && /^\d{4}-\d{2}-\d{2}/.test(ymd) ? `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}` : '');

// Les polices standard des PDF ne connaissent que le jeu WinAnsi : on remplace le reste.
const WINANSI = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
export function texte(s: unknown) {
  return String(s ?? '').replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/[\r\t]/g, ' ').split('').map(ch => {
    const c = ch.charCodeAt(0);
    return (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || WINANSI.has(ch) || ch === '\n' ? ch : c === 0x2212 ? '-' : '?';
  }).join('').trim();
}

export function couper(t: string, police: PDFFont, taille: number, largeur: number): string[] {
  const lignes: string[] = [];
  for (const para of texte(t).split('\n')) {
    let cur = '';
    for (const mot of para.split(/\s+/).filter(Boolean)) {
      const essai = cur ? `${cur} ${mot}` : mot;
      if (police.widthOfTextAtSize(essai, taille) <= largeur) { cur = essai; continue; }
      if (cur) lignes.push(cur);
      cur = mot;
      while (police.widthOfTextAtSize(cur, taille) > largeur && cur.length > 1) {
        let i = cur.length - 1;
        while (i > 1 && police.widthOfTextAtSize(cur.slice(0, i), taille) > largeur) i--;
        lignes.push(cur.slice(0, i)); cur = cur.slice(i);
      }
    }
    lignes.push(cur);
  }
  return lignes.length ? lignes : [''];
}

export const ORANGE = rgb(0xf0 / 255, 0x87 / 255, 0);
export const ENCRE = rgb(0.2, 0.2, 0.2);
export const GRIS = rgb(0.42, 0.42, 0.42);
export const FOND = rgb(0.937, 0.945, 0.96);
export const TRAIT = rgb(0.85, 0.86, 0.88);
export const BLANC = rgb(1, 1, 1);

export function adresseLivraison(c: Commande, chantier?: { nom: string; adresse?: string; ville?: string } | null): string[] {
  if (c.livraison.mode === 'retrait') return ['Enlèvement sur place'];
  if (c.livraison.mode === 'autre') return (c.livraison.adresse ?? '').split('\n').filter(Boolean);
  return [chantier ? `Chantier ${chantier.nom}` : 'Chantier', chantier?.adresse, chantier?.ville].filter(Boolean) as string[];
}

export async function genererPdf(c: Commande, chantier?: { nom: string; adresse?: string; ville?: string } | null): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Bon de commande ${c.numero}`);
  doc.setAuthor(ENTREPRISE.nom);
  doc.setCreator('Application Chantiers RBTP65');
  const R = await doc.embedFont(StandardFonts.Helvetica);
  const G = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await doc.embedPng(LOGO_PNG_BASE64);
  const W = 595.28, H = 841.89, M = 22;
  const pages: PDFPage[] = [];

  const ecrire = (p: PDFPage, t: string, x: number, y: number, o: { taille?: number; police?: PDFFont; couleur?: ReturnType<typeof rgb>; droite?: boolean; centre?: boolean } = {}) => {
    const taille = o.taille ?? 9, police = o.police ?? R, s = texte(t);
    const w = police.widthOfTextAtSize(s, taille);
    p.drawText(s, { x: o.droite ? x - w : o.centre ? x - w / 2 : x, y, size: taille, font: police, color: o.couleur ?? ENCRE });
  };

  const nouvellePage = () => {
    const p = doc.addPage([W, H]);
    pages.push(p);
    return p;
  };

  // ---------- En-tête (première page) ----------
  let p = nouvellePage();
  const lw = 168, lh = lw / LOGO_RATIO;
  p.drawImage(logo, { x: M + 4, y: H - 24 - lh, width: lw, height: lh });
  let y = H - 34;
  const xe = 205;
  ecrire(p, ENTREPRISE.nom, xe, y, { taille: 13, police: G, couleur: ORANGE }); y -= 15;
  ecrire(p, ENTREPRISE.activite, xe, y, { taille: 9.5, police: G }); y -= 12;
  for (const l of ENTREPRISE.adresse) { ecrire(p, l, xe, y); y -= 11; }
  for (const l of [`Tél. ${ENTREPRISE.telephone}`, ENTREPRISE.email, ENTREPRISE.web, ENTREPRISE.rcs, ENTREPRISE.tva]) { ecrire(p, l, xe, y); y -= 11; }

  const xd = W - M - 4;
  ecrire(p, 'BON DE', xd, H - 46, { taille: 24, couleur: ORANGE, droite: true });
  ecrire(p, 'COMMANDE', xd, H - 72, { taille: 24, couleur: ORANGE, droite: true });
  ecrire(p, `n° ${c.numero}`, xd, H - 89, { taille: 10.5, couleur: ORANGE, droite: true });
  ecrire(p, `En date du :   ${dateFr(c.date)}`, xd, H - 104, { taille: 9, droite: true });
  if (c.livraison.date) ecrire(p, `Livraison souhaitée :   ${dateFr(c.livraison.date)}`, xd, H - 117, { taille: 9, droite: true });

  // ---------- Adresse de livraison / Fournisseur ----------
  y = Math.min(y, H - 130) - 14;
  const xf = 400, colW = 175;
  ecrire(p, 'ADRESSE DE LIVRAISON', xe, y, { taille: 8, couleur: ORANGE });
  ecrire(p, 'FOURNISSEUR', xf, y, { taille: 8, couleur: ORANGE });
  p.drawLine({ start: { x: xe, y: y - 5 }, end: { x: xe + colW, y: y - 5 }, thickness: 0.7, color: ORANGE });
  p.drawLine({ start: { x: xf, y: y - 5 }, end: { x: xf + colW, y: y - 5 }, thickness: 0.7, color: ORANGE });
  let yl = y - 19, yf = y - 19;
  const liv = adresseLivraison(c, chantier);
  for (const l of liv) for (const s of couper(l, R, 9, colW)) { ecrire(p, s, xe, yl); yl -= 11; }
  if (c.livraison.contact) for (const s of couper(`Contact : ${c.livraison.contact}`, R, 9, colW)) { ecrire(p, s, xe, yl); yl -= 11; }
  const f = c.fournisseur;
  for (const s of couper(f.nom || '—', G, 9, colW)) { ecrire(p, s, xf, yf, { police: G }); yf -= 11; }
  for (const l of [f.rue, f.complement, [f.cp, f.ville].filter(Boolean).join(' '), f.siret ? `SIRET : ${f.siret}` : '']) {
    if (!l) continue;
    for (const s of couper(l, R, 9, colW)) { ecrire(p, s, xf, yf); yf -= 11; }
  }
  y = Math.min(yl, yf) - 22;

  // ---------- Tableau des lignes ----------
  const cols = { n: M + 6, des: M + 36, qte: 395, unite: 425, pu: 500, total: W - M - 6 };
  const desW = cols.qte - 30 - cols.des;
  const entete = (pg: PDFPage, yy: number) => {
    pg.drawRectangle({ x: M, y: yy - 7, width: W - 2 * M, height: 21, color: ORANGE });
    ecrire(pg, 'N°', cols.n, yy, { police: G, couleur: BLANC, taille: 8.5 });
    ecrire(pg, 'Désignation', cols.des, yy, { police: G, couleur: BLANC, taille: 8.5 });
    ecrire(pg, 'Qté.', cols.qte, yy, { police: G, couleur: BLANC, taille: 8.5, droite: true });
    ecrire(pg, 'Unité', cols.unite, yy, { police: G, couleur: BLANC, taille: 8.5, centre: true });
    ecrire(pg, 'Prix U. HT', cols.pu, yy, { police: G, couleur: BLANC, taille: 8.5, droite: true });
    ecrire(pg, 'Total HT', cols.total, yy, { police: G, couleur: BLANC, taille: 8.5, droite: true });
    return yy - 22;
  };
  y = entete(p, y);
  const BAS = 120; // place réservée au pied de page
  c.lignes.forEach((l, i) => {
    const des = couper(l.designation + (l.ref ? `\nRéf. ${l.ref}` : ''), R, 9, desW);
    const h = des.length * 11 + 8;
    if (y - h < BAS) { p = nouvellePage(); y = entete(p, H - 50); }
    p.drawRectangle({ x: M, y: y - h + 9, width: W - 2 * M, height: h, color: FOND });
    p.drawLine({ start: { x: M, y: y - h + 9 }, end: { x: W - M, y: y - h + 9 }, thickness: 0.5, color: TRAIT });
    ecrire(p, String(i + 1), cols.n, y - 2);
    des.forEach((s, k) => ecrire(p, s, cols.des, y - 2 - k * 11, { couleur: k > 0 && s.startsWith('Réf.') ? GRIS : ENCRE }));
    ecrire(p, nombre(Number(l.qte) || 0), cols.qte, y - 2, { droite: true });
    ecrire(p, l.unite || '', cols.unite, y - 2, { centre: true });
    ecrire(p, euros(Number(l.pu) || 0), cols.pu, y - 2, { droite: true });
    ecrire(p, euros(arrondi((Number(l.qte) || 0) * (Number(l.pu) || 0))), cols.total, y - 2, { droite: true });
    y -= h;
  });

  // ---------- Totaux, remarques, signature ----------
  const t = totaux(c);
  const hBloc = 92 + 110;
  if (y - hBloc < BAS) { p = nouvellePage(); y = H - 50; }
  y -= 14;
  const xt = 345, wt = W - M - xt;
  p.drawRectangle({ x: xt, y: y - 52, width: wt, height: 52, borderColor: TRAIT, borderWidth: 0.7, color: BLANC });
  ecrire(p, 'Total HT', xt + 8, y - 16); ecrire(p, euros(t.ht), W - M - 8, y - 16, { droite: true });
  p.drawLine({ start: { x: xt, y: y - 26 }, end: { x: W - M, y: y - 26 }, thickness: 0.5, color: TRAIT });
  ecrire(p, `TVA ${ENTREPRISE.tauxTva} %`, xt + 8, y - 42); ecrire(p, euros(t.tva), W - M - 8, y - 42, { droite: true });
  p.drawRectangle({ x: xt, y: y - 78, width: wt, height: 26, color: ORANGE });
  ecrire(p, 'Total TTC', xt + 8, y - 69, { police: G, couleur: BLANC, taille: 12 });
  ecrire(p, euros(t.ttc), W - M - 8, y - 69, { police: G, couleur: BLANC, taille: 12, droite: true });

  if (c.notes?.trim()) {
    ecrire(p, 'Remarques', M, y - 16, { police: G, taille: 9, couleur: ORANGE });
    couper(c.notes, R, 9, xt - M - 20).slice(0, 8).forEach((s, k) => ecrire(p, s, M, y - 30 - k * 11));
  }
  const ys = y - 92;
  p.drawRectangle({ x: xt, y: ys - 100, width: wt, height: 100, borderColor: TRAIT, borderWidth: 0.9, color: BLANC });
  ecrire(p, 'Mention « Bon pour accord », date et signature', xt + 8, ys - 16, { taille: 8.5 });

  // ---------- Pied de page et filigrane ----------
  pages.forEach((pg, i) => {
    pg.drawLine({ start: { x: M, y: 58 }, end: { x: W - M, y: 58 }, thickness: 0.7, color: ORANGE });
    ENTREPRISE.pied.forEach((l, k) => ecrire(pg, l, M, 44 - k * 10, { taille: 7, couleur: GRIS }));
    ecrire(pg, `Page ${i + 1} / ${pages.length}`, W - M, 44, { taille: 7, couleur: GRIS, droite: true });
    ecrire(pg, `Bon de commande n°${c.numero}`, W - M, 34, { taille: 7, couleur: GRIS, droite: true });
    if (c.statut === 'annulée') {
      pg.drawText('Annulé', { x: 140, y: 300, size: 90, font: G, color: rgb(1, 0.6, 0.6), opacity: 0.35, rotate: degrees(35) });
    }
  });

  return doc.save();
}

export const nomFichier = (c: Commande) => `bon-de-commande-${c.numero.toLowerCase()}-rbtp65.pdf`;

export function messageEnvoi(c: Commande) {
  const t = totaux(c);
  return `Bonjour,\nVeuillez trouver ci-joint notre bon de commande n° ${c.numero} du ${dateFr(c.date)} (${euros(t.ht)} HT).` +
    `${c.livraison.date ? `\nLivraison souhaitée le ${dateFr(c.livraison.date)}.` : ''}\nMerci de nous confirmer la prise en compte.\n\n` +
    `${c.auteur ? c.auteur + '\n' : ''}${ENTREPRISE.nom} – ${ENTREPRISE.telephone} – ${ENTREPRISE.email}`;
}
