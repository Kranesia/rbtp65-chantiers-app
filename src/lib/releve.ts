// Relevé d'heures hebdomadaire des intérimaires, par agence (PDF à envoyer à l'agence pour la facturation et la paie).
import { PDFDocument, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import { ENTREPRISE } from './entreprise';
import { LOGO_PNG_BASE64, LOGO_RATIO } from './logo';
import { BLANC, couper, dateFr, ENCRE, FOND, GRIS, ORANGE, texte, TRAIT } from './commande';
import type { Chantier, Saisie } from './calc';
import { SIGNATAIRE_ENTREPRISE, SIGNATURE_ENTREPRISE_PNG } from './signature-entreprise';

export type SignatureReleve = { chemin: string; largeur: number; hauteur: number; signe_le: string; heures: number };
const normal = (v: string) => v.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
/** Clé d'une signature : une par intérimaire, par agence et par semaine. */
export const cleSignature = (debut: string, agence: string, nom: string) => `${debut}|${normal(agence)}|${normal(nom)}`;
const heureFr = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const nb = (n: number) => (Math.round(n * 100) / 100).toString().replace('.', ',');
const ajouter = (ymd: string, j: number) => { const d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + j); return d.toISOString().slice(0, 10); };
export const lundiDe = (ymd: string) => { const d = new Date(ymd + 'T12:00:00Z'); return ajouter(ymd, -((d.getUTCDay() + 6) % 7)); };
export const semaine = (ymd: string) => { const l = lundiDe(ymd); return { debut: l, fin: ajouter(l, 6) }; };
export const jourSemaine = (ymd: string) => JOURS[new Date(ymd + 'T12:00:00Z').getUTCDay()];
export const numeroSemaine = (ymd: string) => {
  const d = new Date(ymd + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
  const s1 = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((d.getTime() - s1.getTime()) / 86400000 - 3 + ((s1.getUTCDay() + 6) % 7)) / 7);
};

export type JourReleve = { date: string; chantier: string; debut?: string; fin?: string; pause: number; heures: number; panier: boolean; zone?: string | null; tache?: string };
export type Interimaire = { nom: string; coef?: number; taux?: number; jours: JourReleve[]; heures: number; paniers: number; zones: Record<string, number> };
export type ReleveAgence = { agence: string; debut: string; fin: string; interimaires: Interimaire[]; heures: number };

const cleAgence = (a?: string) => (a ?? '').trim().toLowerCase();

/** Regroupe les feuilles d'heures des intérimaires de la semaine, par agence puis par personne. */
export function relevesSemaine(saisies: Saisie[], chantiers: Chantier[], unJour: string): ReleveAgence[] {
  const { debut, fin } = semaine(unJour);
  const nomChantier = (id: string) => chantiers.find(c => c.id === id)?.nom ?? '—';
  const agences = new Map<string, ReleveAgence>();
  for (const s of saisies) {
    if (s.type !== 'mo' || s.statut !== 'Intérimaire' || s.supprime || s.date < debut || s.date > fin) continue;
    const k = cleAgence(s.agence) || 'sans agence';
    const a = agences.get(k) ?? { agence: (s.agence ?? '').trim() || 'Agence non indiquée', debut, fin, interimaires: [], heures: 0 };
    let p = a.interimaires.find(x => x.nom.toLowerCase() === (s.salarie ?? '').trim().toLowerCase());
    if (!p) { p = { nom: (s.salarie ?? '?').trim(), coef: s.coef, taux: s.taux, jours: [], heures: 0, paniers: 0, zones: {} }; a.interimaires.push(p); }
    const h = Number(s.heures) || 0;
    p.jours.push({ date: s.date, chantier: nomChantier(s.chantier_id), debut: s.debut, fin: s.fin, pause: Number(s.pause) || 0, heures: h, panier: Boolean(s.panier), zone: s.zone, tache: s.tache });
    p.heures += h; a.heures += h;
    if (s.panier) p.paniers++;
    if (s.zone) p.zones[s.zone] = (p.zones[s.zone] ?? 0) + 1;
    agences.set(k, a);
  }
  for (const a of agences.values()) {
    a.interimaires.sort((x, y) => x.nom.localeCompare(y.nom));
    for (const p of a.interimaires) p.jours.sort((x, y) => x.date.localeCompare(y.date) || (x.debut ?? '').localeCompare(y.debut ?? ''));
  }
  return [...agences.values()].sort((x, y) => x.agence.localeCompare(y.agence));
}

const zones = (z: Record<string, number>) => Object.entries(z).sort().map(([k, n]) => `${n} j zone ${k}`).join(', ');

export const nomFichierReleve = (r: ReleveAgence) =>
  `releve-heures-${r.agence.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-semaine-${numeroSemaine(r.debut)}-${r.debut.slice(0, 4)}.pdf`;

export function messageReleve(r: ReleveAgence) {
  return `Bonjour,\nVeuillez trouver ci-joint le relevé d'heures de vos intérimaires pour la semaine ${numeroSemaine(r.debut)} ` +
    `(du ${dateFr(r.debut)} au ${dateFr(r.fin)}) : ${r.interimaires.map(p => `${p.nom} ${nb(p.heures)} h`).join(', ')}.\n\n` +
    `Cordialement,\n${ENTREPRISE.nom} – ${ENTREPRISE.telephone} – ${ENTREPRISE.email}`;
}

export async function genererPdfReleve(r: ReleveAgence, signatures: Record<string, SignatureReleve | undefined> = {}, signatureEntreprise: string | null = SIGNATURE_ENTREPRISE_PNG): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Relevé d'heures ${r.agence} – semaine ${numeroSemaine(r.debut)}`);
  doc.setAuthor(ENTREPRISE.nom);
  const R = await doc.embedFont(StandardFonts.Helvetica);
  const G = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await doc.embedPng(LOGO_PNG_BASE64);
  const W = 595.28, H = 841.89, M = 26, BAS = 70;
  const pages: PDFPage[] = [];
  let p = doc.addPage([W, H]); pages.push(p);
  let y = 0;
  const ecrire = (t: string, x: number, yy: number, o: { taille?: number; police?: PDFFont; couleur?: typeof ENCRE; droite?: boolean; centre?: boolean } = {}) => {
    const taille = o.taille ?? 8.5, police = o.police ?? R, s = texte(t), w = police.widthOfTextAtSize(s, taille);
    p.drawText(s, { x: o.droite ? x - w : o.centre ? x - w / 2 : x, y: yy, size: taille, font: police, color: o.couleur ?? ENCRE });
  };

  // En-tête
  const lw = 130, lh = lw / LOGO_RATIO;
  p.drawImage(logo, { x: M, y: H - 24 - lh, width: lw, height: lh });
  ecrire('RELEVÉ D\'HEURES', W - M, H - 44, { taille: 18, couleur: ORANGE, droite: true });
  ecrire('INTÉRIMAIRES', W - M, H - 63, { taille: 18, couleur: ORANGE, droite: true });
  ecrire(`Semaine ${numeroSemaine(r.debut)} : du lundi ${dateFr(r.debut)} au dimanche ${dateFr(r.fin)}`, W - M, H - 79, { taille: 9.5, droite: true });
  y = H - 24 - lh - 16;
  ecrire('ENTREPRISE UTILISATRICE', M, y, { taille: 7.5, couleur: ORANGE });
  ecrire('AGENCE D\'INTÉRIM', 330, y, { taille: 7.5, couleur: ORANGE });
  p.drawLine({ start: { x: M, y: y - 4 }, end: { x: M + 250, y: y - 4 }, thickness: 0.7, color: ORANGE });
  p.drawLine({ start: { x: 330, y: y - 4 }, end: { x: W - M, y: y - 4 }, thickness: 0.7, color: ORANGE });
  ecrire(`${ENTREPRISE.nom} – ${ENTREPRISE.adresse.join(', ')}`, M, y - 17, { taille: 9, police: G });
  ecrire(`${ENTREPRISE.telephone} · ${ENTREPRISE.email}`, M, y - 29, { taille: 8.5 });
  ecrire(r.agence, 330, y - 17, { taille: 10, police: G });
  y -= 50;

  const cols = { jour: M + 6, chantier: M + 92, debut: 330, fin: 370, pause: 412, heures: 458, panier: 500, zone: W - M - 6 };
  const entete = (yy: number) => {
    p.drawRectangle({ x: M, y: yy - 6, width: W - 2 * M, height: 18, color: ORANGE });
    const o = { police: G, couleur: BLANC, taille: 8 } as const;
    ecrire('Jour', cols.jour, yy, o); ecrire('Chantier', cols.chantier, yy, o);
    ecrire('Début', cols.debut, yy, { ...o, centre: true }); ecrire('Fin', cols.fin, yy, { ...o, centre: true });
    ecrire('Pause', cols.pause, yy, { ...o, centre: true }); ecrire('Heures', cols.heures, yy, { ...o, droite: true });
    ecrire('Panier', cols.panier, yy, { ...o, centre: true }); ecrire('Zone', cols.zone, yy, { ...o, droite: true });
    return yy - 20;
  };

  for (const it of r.interimaires) {
    if (y - (110 + it.jours.length * 14) < BAS) { p = doc.addPage([W, H]); pages.push(p); y = H - 40; }
    ecrire(it.nom, M, y, { taille: 11, police: G });
    ecrire(`${nb(it.heures)} h`, W - M, y, { taille: 11, police: G, couleur: ORANGE, droite: true });
    y = entete(y - 18);
    it.jours.forEach((j, i) => {
      if (y < BAS + 14) { p = doc.addPage([W, H]); pages.push(p); y = entete(H - 40); }
      if (i % 2 === 0) p.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: 14, color: FOND });
      ecrire(`${jourSemaine(j.date).slice(0, 3)}. ${dateFr(j.date).slice(0, 5)}`, cols.jour, y);
      ecrire(couper(j.chantier, R, 8.5, cols.debut - cols.chantier - 24)[0], cols.chantier, y);
      ecrire(j.debut ?? '', cols.debut, y, { centre: true }); ecrire(j.fin ?? '', cols.fin, y, { centre: true });
      ecrire(j.pause ? `${nb(j.pause)} h` : '–', cols.pause, y, { centre: true });
      ecrire(nb(j.heures), cols.heures, y, { droite: true, police: G });
      ecrire(j.panier ? 'oui' : '–', cols.panier, y, { centre: true });
      ecrire(j.zone ?? '–', cols.zone, y, { droite: true });
      y -= 14;
    });
    p.drawLine({ start: { x: M, y: y + 9 }, end: { x: W - M, y: y + 9 }, thickness: 0.5, color: TRAIT });
    const sup = Math.max(0, it.heures - 35);
    const resume = [`Total ${nb(it.heures)} h`, sup ? `dont ${nb(sup)} h au-delà de 35 h` : '', `${it.paniers} panier${it.paniers > 1 ? 's' : ''}`, zones(it.zones)].filter(Boolean).join(' · ');
    ecrire(resume, W - M, y - 2, { droite: true, taille: 8.5, police: G });
    // Signature de l'intérimaire
    const sig = signatures[cleSignature(r.debut, r.agence, it.nom)];
    const bw = 170, bh = 52, bx = W - M - bw, by = y - 16 - bh;
    p.drawRectangle({ x: bx, y: by, width: bw, height: bh, borderColor: TRAIT, borderWidth: 0.8 });
    ecrire(`Signature de l'intérimaire (${it.nom})`, M, y - 26, { taille: 8, couleur: GRIS });
    ecrire('Je certifie l\'exactitude des heures ci-dessus.', M, y - 38, { taille: 8, couleur: GRIS });
    if (sig && Math.abs(sig.heures - it.heures) < 0.01) {
      const e = Math.min((bw - 10) / sig.largeur, (bh - 6) / sig.hauteur);
      p.drawSvgPath(sig.chemin, { x: bx + (bw - sig.largeur * e) / 2, y: by + bh - 3 - (bh - 6 - sig.hauteur * e) / 2, scale: e, borderColor: ENCRE, borderWidth: 1.6 / e });
      ecrire(`Signé le ${heureFr(sig.signe_le)}`, M, y - 50, { taille: 8, couleur: GRIS });
    } else {
      ecrire(sig ? 'Heures modifiées après signature : à faire signer de nouveau.' : 'Non signé dans l\'application.', M, y - 50, { taille: 8, couleur: sig ? ORANGE : GRIS });
    }
    y -= 26 + bh + 14;
  }

  // Total et visa
  if (y - 140 < BAS) { p = doc.addPage([W, H]); pages.push(p); y = H - 40; }
  p.drawRectangle({ x: M, y: y - 22, width: W - 2 * M, height: 24, color: ORANGE });
  ecrire(`Total agence : ${r.interimaires.length} intérimaire${r.interimaires.length > 1 ? 's' : ''}`, M + 8, y - 14, { taille: 10.5, police: G, couleur: BLANC });
  ecrire(`${nb(r.heures)} h`, W - M - 8, y - 14, { taille: 10.5, police: G, couleur: BLANC, droite: true });
  y -= 40;
  p.drawRectangle({ x: W - M - 230, y: y - 96, width: 230, height: 96, borderColor: TRAIT, borderWidth: 0.9 });
  ecrire('Visa de l\'entreprise utilisatrice (date, nom, signature)', W - M - 222, y - 13, { taille: 7.5, couleur: GRIS });
  if (signatureEntreprise) {
    try {
      const img = await doc.embedPng(signatureEntreprise);
      const e = Math.min(210 / img.width, 62 / img.height);
      p.drawImage(img, { x: W - M - 115 - (img.width * e) / 2, y: y - 92, width: img.width * e, height: img.height * e });
      ecrire(`${SIGNATAIRE_ENTREPRISE} – ${dateFr(new Date().toISOString().slice(0, 10))}`, W - M - 222, y - 24, { taille: 7.5 });
    } catch { /* image illisible : cadre laissé vide */ }
  }
  ecrire('Heures relevées sur l\'application de suivi de chantier RBTP65.', M, y - 13, { taille: 7.5, couleur: GRIS });

  pages.forEach((pg, i) => {
    pg.drawLine({ start: { x: M, y: 48 }, end: { x: W - M, y: 48 }, thickness: 0.7, color: ORANGE });
    const t1 = texte(ENTREPRISE.pied[0]), t2 = texte(`${r.agence} – semaine ${numeroSemaine(r.debut)} – page ${i + 1} / ${pages.length}`);
    pg.drawText(t1, { x: M, y: 36, size: 7, font: R, color: GRIS });
    pg.drawText(t2, { x: W - M - R.widthOfTextAtSize(t2, 7), y: 36, size: 7, font: R, color: GRIS });
  });
  return doc.save();
}
