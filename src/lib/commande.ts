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
  stockCree?: boolean; // livré au dépôt : articles entrés en stock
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
  const { charte, nouvellePage, enTete, section, enteteTableau, piedsDePage, NUIT, FOND: F2, TRAIT: T2, GRIS: G2, ORANGE: O2, BLANC: B2 } = await import('./pdf-charte');
  const ch = await charte(`Bon de commande ${c.numero}`);
  const { W, H, M, R, G, T, ecrire } = ch;
  let p = nouvellePage(ch);
  let y = enTete(ch, p, {
    titre: 'Bon de commande', reference: `N° ${c.numero}`, coordonnees: true, largeurLogo: 150,
    lignes: [`Date : ${dateFr(c.date)}`, ...(c.livraison.date ? [`Livraison souhaitée : ${dateFr(c.livraison.date)}`] : []), ...(c.auteur ? [`Émis par : ${c.auteur}`] : [])],
  });

  // Fournisseur et livraison : deux cartes côte à côte.
  const gap = 14, cw = (W - 2 * M - gap) / 2;
  const blocs: [string, string[], boolean][] = [
    ['Fournisseur', [c.fournisseur.nom || '—', c.fournisseur.rue, c.fournisseur.complement, [c.fournisseur.cp, c.fournisseur.ville].filter(Boolean).join(' '),
      c.fournisseur.email, c.fournisseur.telephone, c.fournisseur.siret ? `SIRET ${c.fournisseur.siret}` : ''].filter(Boolean) as string[], true],
    ['Livraison', [...adresseLivraison(c, chantier), ...(c.livraison.contact ? [`Contact : ${c.livraison.contact}`] : [])], false],
  ];
  const contenus = blocs.map(([, l]) => l.flatMap(x => couper(x, R, 9, cw - 24)));
  const hb = 30 + Math.max(...contenus.map(l => l.length)) * 11.5;
  blocs.forEach(([titre], k) => {
    const x = M + k * (cw + gap);
    p.drawRectangle({ x, y: y - hb, width: cw, height: hb, color: k === 0 ? B2 : F2, borderColor: T2, borderWidth: 0.7 });
    p.drawRectangle({ x, y: y - hb, width: 3, height: hb, color: O2 });
    ecrire(p, titre.toUpperCase(), x + 14, y - 16, { police: G, taille: 7, couleur: G2 });
    contenus[k].forEach((l, i) => ecrire(p, l, x + 14, y - 31 - i * 11.5, { police: i === 0 && blocs[k][2] ? G : R, taille: i === 0 && blocs[k][2] ? 10 : 9 }));
  });
  y -= hb + 22;

  // Lignes de la commande
  y = section(ch, p, y, 'Articles commandés', `${c.lignes.length} ligne${c.lignes.length > 1 ? 's' : ''}`);
  const cols = { n: M + 8, des: M + 30, qte: 380, unite: 412, pu: 488, total: W - M - 8 };
  const desW = cols.qte - 36 - cols.des;
  const entete = (pg: PDFPage, yy: number) => enteteTableau(ch, pg, yy, [
    { titre: 'N°', x: cols.n }, { titre: 'DÉSIGNATION', x: cols.des }, { titre: 'QTÉ', x: cols.qte, aligne: 'd' },
    { titre: 'UNITÉ', x: cols.unite, aligne: 'c' }, { titre: 'PRIX U. HT', x: cols.pu, aligne: 'd' }, { titre: 'TOTAL HT', x: cols.total, aligne: 'd' }]);
  y = entete(p, y);
  const BAS = 110;
  c.lignes.forEach((l, i) => {
    const des = couper(l.designation, R, 9.5, desW);
    const h = des.length * 12 + (l.ref ? 11 : 0) + 10;
    if (y - h < BAS) { p = nouvellePage(ch); y = entete(p, H - 50); }
    if (i % 2 === 1) p.drawRectangle({ x: M, y: y - h + 8, width: W - 2 * M, height: h, color: F2 });
    ecrire(p, String(i + 1), cols.n, y - 3, { couleur: G2 });
    des.forEach((s, k) => ecrire(p, s, cols.des, y - 3 - k * 12, { taille: 9.5 }));
    if (l.ref) ecrire(p, `Réf. ${l.ref}`, cols.des, y - 3 - des.length * 12, { taille: 7.8, couleur: G2 });
    ecrire(p, nombre(Number(l.qte) || 0), cols.qte, y - 3, { droite: true, taille: 9.5 });
    ecrire(p, l.unite || '', cols.unite, y - 3, { centre: true, couleur: G2 });
    ecrire(p, euros(Number(l.pu) || 0), cols.pu, y - 3, { droite: true, taille: 9.5 });
    ecrire(p, euros(arrondi((Number(l.qte) || 0) * (Number(l.pu) || 0))), cols.total, y - 3, { droite: true, taille: 9.5, police: G });
    p.drawLine({ start: { x: M, y: y - h + 8 }, end: { x: W - M, y: y - h + 8 }, thickness: 0.4, color: T2 });
    y -= h;
  });

  // Totaux, remarques, signature
  const t = totaux(c);
  if (y - 210 < BAS) { p = nouvellePage(ch); y = H - 50; }
  y -= 16;
  const xt = 340, wt = W - M - xt;
  ecrire(p, 'Total HT', xt + 10, y - 12, { couleur: G2 }); ecrire(p, euros(t.ht), W - M - 10, y - 12, { droite: true, taille: 10 });
  ecrire(p, `TVA ${ENTREPRISE.tauxTva} %`, xt + 10, y - 30, { couleur: G2 }); ecrire(p, euros(t.tva), W - M - 10, y - 30, { droite: true, taille: 10 });
  p.drawRectangle({ x: xt, y: y - 70, width: wt, height: 30, color: NUIT });
  ecrire(p, 'TOTAL TTC', xt + 10, y - 59, { police: T, couleur: B2, taille: 11 });
  ecrire(p, euros(t.ttc), W - M - 10, y - 60, { police: T, couleur: O2, taille: 15, droite: true });
  if (c.notes?.trim()) {
    const lignes = couper(c.notes, R, 9, xt - M - 34).slice(0, 9);
    const h = 30 + lignes.length * 11.5;
    p.drawRectangle({ x: M, y: y - h, width: xt - M - 18, height: h, color: F2 });
    p.drawRectangle({ x: M, y: y - h, width: 3, height: h, color: O2 });
    ecrire(p, 'REMARQUES', M + 14, y - 15, { police: G, taille: 7, couleur: G2 });
    lignes.forEach((s, k) => ecrire(p, s, M + 14, y - 30 - k * 11.5));
  }
  const ys = y - 90;
  p.drawRectangle({ x: xt, y: ys - 92, width: wt, height: 92, borderColor: T2, borderWidth: 0.8, color: B2 });
  ecrire(p, 'BON POUR ACCORD DU FOURNISSEUR', xt + 10, ys - 15, { police: G, taille: 7, couleur: G2 });
  ecrire(p, 'Date, cachet et signature', xt + 10, ys - 27, { taille: 8, couleur: G2 });

  piedsDePage(ch, `Bon de commande ${c.numero}`, true);
  if (c.statut === 'annulée') ch.pages.forEach(pg => pg.drawText('ANNULÉ', { x: 130, y: 300, size: 90, font: G, color: rgb(0.85, 0.3, 0.25), opacity: 0.18, rotate: degrees(35) }));
  void LOGO_PNG_BASE64; void LOGO_RATIO; void StandardFonts; void PDFDocument;
  return ch.doc.save();
}

export const nomFichier = (c: Commande) => `bon-de-commande-${c.numero.toLowerCase()}-rbtp65.pdf`;

export function messageEnvoi(c: Commande) {
  const t = totaux(c);
  return `Bonjour,\nVeuillez trouver ci-joint notre bon de commande n° ${c.numero} du ${dateFr(c.date)} (${euros(t.ht)} HT).` +
    `${c.livraison.date ? `\nLivraison souhaitée le ${dateFr(c.livraison.date)}.` : ''}\nMerci de nous confirmer la prise en compte.\n\n` +
    `${c.auteur ? c.auteur + '\n' : ''}${ENTREPRISE.nom} – ${ENTREPRISE.telephone} – ${ENTREPRISE.email}`;
}
