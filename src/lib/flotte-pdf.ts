// Récap flotte du mois en PDF (responsable) : par véhicule compteur, carburant, entretien, jours imputés, résultat ;
// puis échéances à venir, pannes en cours et carnet de bord du mois.
import { PDFDocument, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import { ENTREPRISE } from './entreprise';
import { LOGO_PNG_BASE64, LOGO_RATIO } from './logo';
import { BLANC, dateFr, ENCRE, euros, FOND, GRIS, ORANGE, texte, TRAIT } from './commande';
import type { Saisie } from './calc';
import { EVENEMENTS, alertes, compteurActuel, rentabilite, unite, type Evenement, type Vehicule } from './flotte';

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const libelleMoisFlotte = (m: string) => `${MOIS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const finMois = (m: string) => { const d = new Date(m + '-01T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0); return d.toISOString().slice(0, 10); };
const nb = (n: number, d = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: d });
export const nomFichierFlotte = (m: string) => `recap-flotte-${m}-rbtp65.pdf`;

export async function genererPdfFlotte(mois: string, vehicules: Vehicule[], journal: Evenement[], saisies: Saisie[], nomChantier: (id?: string | null) => string | undefined): Promise<Uint8Array> {
  const du = mois + '-01', au = finMois(mois);
  const doc = await PDFDocument.create();
  doc.setTitle(`Récap flotte ${libelleMoisFlotte(mois)}`); doc.setAuthor(ENTREPRISE.nom);
  const R = await doc.embedFont(StandardFonts.Helvetica), G = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await doc.embedPng(LOGO_PNG_BASE64);
  const W = 595.28, H = 841.89, M = 32, BAS = 56;
  const pages: PDFPage[] = [];
  let p = doc.addPage([W, H]); pages.push(p);
  const ecrire = (t: string, x: number, y: number, o: { taille?: number; police?: PDFFont; couleur?: typeof ENCRE; droite?: boolean } = {}) => {
    const taille = o.taille ?? 8.5, police = o.police ?? R, s = texte(t), w = police.widthOfTextAtSize(s, taille);
    p.drawText(s, { x: o.droite ? x - w : x, y, size: taille, font: police, color: o.couleur ?? ENCRE });
  };
  const nouvellePage = () => { p = doc.addPage([W, H]); pages.push(p); return H - 44; };
  const lw = 110, lh = lw / LOGO_RATIO;
  p.drawImage(logo, { x: M, y: H - 24 - lh, width: lw, height: lh });
  ecrire('RÉCAP FLOTTE', W - M, H - 44, { taille: 18, couleur: ORANGE, droite: true });
  ecrire(`${libelleMoisFlotte(mois).replace(/^./, c => c.toUpperCase())} – du ${dateFr(du)} au ${dateFr(au)}`, W - M, H - 62, { taille: 10, droite: true });
  let y = H - 24 - lh - 26;

  // Tableau par véhicule
  const cols: [string, number, boolean][] = [['Véhicule / engin', M + 6, false], ['Compteur', 236, true], ['Carburant', 296, true], ['Litres', 336, true], ['Entretien', 398, true], ['Jours imp.', 446, true], ['Imputé', 504, true], ['Résultat', W - M - 6, true]];
  const entete = (yy: number) => {
    p.drawRectangle({ x: M, y: yy - 6, width: W - 2 * M, height: 18, color: ORANGE });
    cols.forEach(([t, x, d]) => ecrire(t, x, yy, { police: G, couleur: BLANC, taille: 7.5, droite: d }));
    return yy - 20;
  };
  y = entete(y);
  const actifs = vehicules.filter(v => v.actif);
  const tot = { carburant: 0, litres: 0, entretien: 0, jours: 0, recettes: 0, resultat: 0 };
  actifs.forEach((v, i) => {
    if (y < BAS + 14) y = entete(nouvellePage());
    const r = rentabilite(v, journal, saisies, du, au);
    const litres = journal.filter(e => e.vehicule_id === v.id && e.type === 'plein' && e.date >= du && e.date <= au).reduce((t, e) => t + (Number(e.litres) || 0), 0);
    const c = compteurActuel(v, journal.filter(e => e.date <= au));
    if (i % 2 === 0) p.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: 14, color: FOND });
    const vals = [v.nom + (v.immat ? ` (${v.immat})` : ''), c != null ? `${nb(c)} ${unite(v)}` : '–', euros(r.carburant), nb(litres), euros(r.entretien), r.jours ? nb(r.jours, 1) : '–', euros(r.recettes), euros(r.resultat)];
    vals.forEach((t, k) => ecrire(k === 0 && t.length > 40 ? t.slice(0, 39) + '…' : t, cols[k][1], y, { droite: cols[k][2], couleur: k === 7 && r.resultat < 0 ? ORANGE : ENCRE }));
    y -= 14;
    tot.carburant += r.carburant; tot.litres += litres; tot.entretien += r.entretien; tot.jours += r.jours; tot.recettes += r.recettes; tot.resultat += r.resultat;
  });
  p.drawLine({ start: { x: M, y: y + 9 }, end: { x: W - M, y: y + 9 }, thickness: 0.7, color: ORANGE });
  ['TOTAL', '', euros(tot.carburant), nb(tot.litres), euros(tot.entretien), nb(tot.jours, 1), euros(tot.recettes), euros(tot.resultat)]
    .forEach((t, k) => ecrire(t, cols[k][1], y, { droite: cols[k][2], police: G }));
  y -= 16;
  ecrire('Résultat = montant imputé aux chantiers − (carburant + entretien + part du coût fixe annuel sur le mois).', M, y, { taille: 7.5, couleur: GRIS });
  y -= 22;

  // Échéances et pannes
  const titre = (t: string) => { if (y < BAS + 40) y = nouvellePage(); ecrire(t, M, y, { taille: 10, police: G, couleur: ORANGE }); y -= 15; };
  const puce = (t: string, couleur = ENCRE) => { if (y < BAS + 12) y = nouvellePage(); ecrire('• ' + t, M + 6, y, { couleur }); y -= 12; };
  titre('À SURVEILLER (échéances à moins de 30 jours ou dépassées, pannes en cours)');
  const al = alertes(actifs, journal, au);
  if (!al.length) puce('Rien à signaler.', GRIS);
  al.forEach(a => puce(`${a.vehicule.nom} – ${a.libelle} : ${a.detail}`, a.etat === 'depasse' ? ORANGE : ENCRE));
  y -= 8;

  // Carnet du mois
  titre('CARNET DE BORD DU MOIS');
  const ev = journal.filter(e => e.date >= du && e.date <= au).sort((a, b) => a.date.localeCompare(b.date));
  if (!ev.length) puce('Aucune entrée.', GRIS);
  for (const e of ev) {
    const v = vehicules.find(x => x.id === e.vehicule_id);
    const d = [EVENEMENTS[e.type], e.compteur != null && v ? `${nb(e.compteur)} ${unite(v)}` : '', e.litres ? `${nb(e.litres, 1)} L` : '', e.montant ? euros(e.montant) : '', nomChantier(e.chantier_id) ?? '', e.note ?? '', e.type === 'panne' ? (e.resolu ? '(réglée)' : '(en cours)') : '']
      .filter(Boolean).join(' · ');
    puce(`${dateFr(e.date).slice(0, 5)} – ${v?.nom ?? '?'} : ${d}`.slice(0, 140));
  }

  pages.forEach((pg, i) => {
    pg.drawLine({ start: { x: M, y: 40 }, end: { x: W - M, y: 40 }, thickness: 0.7, color: ORANGE });
    const t1 = texte(ENTREPRISE.pied[0]), t2 = texte(`Récap flotte ${libelleMoisFlotte(mois)} – page ${i + 1} / ${pages.length}`);
    pg.drawText(t1, { x: M, y: 28, size: 7, font: R, color: GRIS });
    pg.drawText(t2, { x: W - M - R.widthOfTextAtSize(t2, 7), y: 28, size: 7, font: R, color: GRIS });
  });
  void TRAIT;
  return doc.save();
}
