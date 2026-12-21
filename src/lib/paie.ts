// Récap mensuel pour la paie des salariés : jours, heures, heures supplémentaires par semaine,
// paniers et indemnités de déplacement (barème TP Occitanie, montants figés à la saisie).
import { PDFDocument, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import { ENTREPRISE } from './entreprise';
import { LOGO_PNG_BASE64, LOGO_RATIO } from './logo';
import { BLANC, dateFr, ENCRE, euros, FOND, GRIS, ORANGE, texte, TRAIT } from './commande';
import { lundiDe, numeroSemaine } from './releve';
import type { Reglages, Saisie } from './calc';

export const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const libelleMois = (m: string) => `${MOIS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const ZONES = ['1', '2', '3', '4', '5', 'GD'];
const rangZone = (z?: string | null) => (z ? ZONES.indexOf(z) : -1);
const nb = (n: number) => (Math.round(n * 100) / 100).toString().replace('.', ',');

export type SemainePaie = { lundi: string; numero: number; heures: number; hs25: number; hs50: number };
export type SalariePaie = {
  nom: string; jours: number; heures: number; hs25: number; hs50: number; semaines: SemainePaie[];
  paniers: number; montantPaniers: number;
  zones: Record<string, { jours: number; trajet: number; transport: number }>;
  trajet: number; transport: number; indemnites: number; chantiers: string[];
};
export type RecapPaie = { mois: string; salaries: SalariePaie[]; totaux: { heures: number; hs25: number; hs50: number; paniers: number; montantPaniers: number; trajet: number; transport: number; indemnites: number } };

/** Heures supplémentaires d'une semaine (35 h) : 25 % de la 36e à la 43e heure, 50 % au-delà. */
export const heuresSup = (h: number) => ({ hs25: Math.max(0, Math.min(h, 43) - 35), hs50: Math.max(0, h - 43) });

export function recapPaie(saisies: Saisie[], nomChantier: (id: string) => string, reglages: Reglages, mois: string): RecapPaie {
  const parPersonne = new Map<string, Saisie[]>();
  for (const s of saisies) {
    if (s.type !== 'mo' || s.statut === 'Intérimaire' || s.supprime || !s.date.startsWith(mois)) continue;
    const nom = (s.salarie ?? '?').trim();
    const k = nom.toLowerCase();
    if (!parPersonne.has(k)) parPersonne.set(k, []);
    parPersonne.get(k)!.push({ ...s, salarie: nom });
  }
  const salaries: SalariePaie[] = [];
  for (const liste of parPersonne.values()) {
    const p: SalariePaie = { nom: liste[0].salarie!, jours: 0, heures: 0, hs25: 0, hs50: 0, semaines: [], paniers: 0, montantPaniers: 0, zones: {}, trajet: 0, transport: 0, indemnites: 0, chantiers: [] };
    // Une journée peut avoir plusieurs saisies (deux chantiers) : panier une seule fois, zone la plus éloignée.
    const parJour = new Map<string, Saisie[]>();
    for (const s of liste) { if (!parJour.has(s.date)) parJour.set(s.date, []); parJour.get(s.date)!.push(s); }
    const semaines = new Map<string, number>();
    for (const [date, j] of [...parJour.entries()].sort()) {
      const h = j.reduce((a, s) => a + (Number(s.heures) || 0), 0);
      p.jours++; p.heures += h;
      semaines.set(lundiDe(date), (semaines.get(lundiDe(date)) ?? 0) + h);
      const avecPanier = j.find(s => s.panier);
      if (avecPanier) { p.paniers++; p.montantPaniers += Number(avecPanier.panierMt ?? reglages.panier) || 0; }
      const loin = j.filter(s => s.zone).sort((a, b) => rangZone(b.zone) - rangZone(a.zone))[0];
      if (loin?.zone) {
        const z = (p.zones[loin.zone] ??= { jours: 0, trajet: 0, transport: 0 });
        const trajet = Number(loin.trajetMt ?? reglages.zones[loin.zone]?.trajet) || 0;
        const transport = Number(loin.transportMt ?? reglages.zones[loin.zone]?.transport) || 0;
        z.jours++; z.trajet += trajet; z.transport += transport;
        p.trajet += trajet; p.transport += transport;
      }
      for (const s of j) { const n = nomChantier(s.chantier_id); if (!p.chantiers.includes(n)) p.chantiers.push(n); }
    }
    p.semaines = [...semaines.entries()].sort().map(([lundi, h]) => ({ lundi, numero: numeroSemaine(lundi), heures: h, ...heuresSup(h) }));
    p.hs25 = p.semaines.reduce((a, s) => a + s.hs25, 0);
    p.hs50 = p.semaines.reduce((a, s) => a + s.hs50, 0);
    p.indemnites = p.montantPaniers + p.trajet + p.transport;
    salaries.push(p);
  }
  salaries.sort((a, b) => a.nom.localeCompare(b.nom));
  const somme = (k: keyof RecapPaie['totaux']) => salaries.reduce((a, s) => a + (s[k as keyof SalariePaie] as number), 0);
  return { mois, salaries, totaux: { heures: somme('heures'), hs25: somme('hs25'), hs50: somme('hs50'), paniers: somme('paniers'), montantPaniers: somme('montantPaniers'), trajet: somme('trajet'), transport: somme('transport'), indemnites: somme('indemnites') } };
}

const zonesUtilisees = (r: RecapPaie) => ZONES.filter(z => r.salaries.some(s => s.zones[z]));
const deb = (m: string) => `${m}-01`;
const fin = (m: string) => { const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)); return d.toISOString().slice(0, 10); };

/** Tableau pour Excel (séparateur ; et virgule décimale). */
export function csvPaie(r: RecapPaie): string {
  const zs = zonesUtilisees(r);
  const c = (v: unknown) => { const x = String(v ?? ''); return /[;"\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
  const d = (n: number) => (Math.round(n * 100) / 100).toString().replace('.', ',');
  const lignes = [
    ['Salarié', 'Jours travaillés', 'Heures', 'Heures sup. 25 %', 'Heures sup. 50 %', 'Paniers (nb)', 'Paniers (€)',
      ...zs.map(z => `Zone ${z} (jours)`), 'Indemnité trajet (€)', 'Indemnité transport (€)', 'Total indemnités (€)', 'Chantiers'].join(';'),
    ...r.salaries.map(s => [s.nom, s.jours, d(s.heures), d(s.hs25), d(s.hs50), s.paniers, d(s.montantPaniers),
      ...zs.map(z => s.zones[z]?.jours ?? 0), d(s.trajet), d(s.transport), d(s.indemnites), s.chantiers.join(', ')].map(c).join(';')),
    ['TOTAL', '', d(r.totaux.heures), d(r.totaux.hs25), d(r.totaux.hs50), r.totaux.paniers, d(r.totaux.montantPaniers),
      ...zs.map(z => r.salaries.reduce((a, s) => a + (s.zones[z]?.jours ?? 0), 0)), d(r.totaux.trajet), d(r.totaux.transport), d(r.totaux.indemnites), ''].map(c).join(';'),
  ];
  return '\ufeff' + lignes.join('\r\n');
}

export const nomFichierPaie = (r: RecapPaie, ext: 'pdf' | 'csv') => `recap-paie-rbtp65-${r.mois}.${ext}`;
export const messagePaie = (r: RecapPaie) =>
  `Bonjour,\nVeuillez trouver ci-joint le récapitulatif des heures, paniers et indemnités de déplacement de ${libelleMois(r.mois)} ` +
  `pour ${r.salaries.length} salarié${r.salaries.length > 1 ? 's' : ''} (${nb(r.totaux.heures)} h).\n\nCordialement,\n${ENTREPRISE.nom} – ${ENTREPRISE.telephone}`;

export async function genererPdfPaie(r: RecapPaie): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Récap paie ${libelleMois(r.mois)}`);
  doc.setAuthor(ENTREPRISE.nom);
  const R = await doc.embedFont(StandardFonts.Helvetica);
  const G = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await doc.embedPng(LOGO_PNG_BASE64);
  const W = 841.89, H = 595.28, M = 24, BAS = 56; // A4 paysage
  const pages: PDFPage[] = [];
  let p = doc.addPage([W, H]); pages.push(p);
  const ecrire = (t: string, x: number, y: number, o: { taille?: number; police?: PDFFont; couleur?: typeof ENCRE; droite?: boolean; centre?: boolean } = {}) => {
    const taille = o.taille ?? 8.5, police = o.police ?? R, s = texte(t), w = police.widthOfTextAtSize(s, taille);
    p.drawText(s, { x: o.droite ? x - w : o.centre ? x - w / 2 : x, y, size: taille, font: police, color: o.couleur ?? ENCRE });
  };
  const lw = 120, lh = lw / LOGO_RATIO;
  p.drawImage(logo, { x: M, y: H - 20 - lh, width: lw, height: lh });
  ecrire('RÉCAPITULATIF POUR LA PAIE', W - M, H - 40, { taille: 18, couleur: ORANGE, droite: true });
  ecrire(`${libelleMois(r.mois).replace(/^./, c => c.toUpperCase())} – du ${dateFr(deb(r.mois))} au ${dateFr(fin(r.mois))}`, W - M, H - 58, { taille: 10, droite: true });
  ecrire('Salariés RBTP65 (hors intérimaires) – heures saisies sur l\'application de suivi de chantier', W - M, H - 72, { taille: 8, couleur: GRIS, droite: true });
  let y = H - 20 - lh - 22;

  // Tableau de synthèse
  const zs = zonesUtilisees(r);
  const cols: { titre: string; x: number; aligne: 'g' | 'd' | 'c' }[] = [{ titre: 'Salarié', x: M + 6, aligne: 'g' }];
  const fixes = ['Jours', 'Heures', 'HS 25 %', 'HS 50 %', 'Paniers', 'Paniers €', ...zs.map(z => `Zone ${z}`), 'Trajet €', 'Transp. €', 'Total €'];
  const debutX = 220, larg = (W - M - 6 - debutX) / fixes.length;
  fixes.forEach((t, i) => cols.push({ titre: t, x: debutX + (i + 1) * larg, aligne: 'd' }));
  const entete = (yy: number) => {
    p.drawRectangle({ x: M, y: yy - 6, width: W - 2 * M, height: 18, color: ORANGE });
    cols.forEach(c => ecrire(c.titre, c.x, yy, { police: G, couleur: BLANC, taille: 7.5, droite: c.aligne === 'd' }));
    return yy - 20;
  };
  y = entete(y);
  const ligne = (vals: string[], gras = false, fond = false) => {
    if (y < BAS + 14) { p = doc.addPage([W, H]); pages.push(p); y = entete(H - 40); }
    if (fond) p.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: 14, color: FOND });
    vals.forEach((v, i) => ecrire(v, cols[i].x, y, { droite: cols[i].aligne === 'd', police: gras ? G : R }));
    y -= 14;
  };
  r.salaries.forEach((s, i) => ligne([s.nom, String(s.jours), nb(s.heures), s.hs25 ? nb(s.hs25) : '–', s.hs50 ? nb(s.hs50) : '–', String(s.paniers), euros(s.montantPaniers),
    ...zs.map(z => (s.zones[z]?.jours ? String(s.zones[z].jours) : '–')), euros(s.trajet), euros(s.transport), euros(s.indemnites)], false, i % 2 === 0));
  p.drawLine({ start: { x: M, y: y + 9 }, end: { x: W - M, y: y + 9 }, thickness: 0.7, color: ORANGE });
  const t = r.totaux;
  ligne(['TOTAL', '', nb(t.heures), nb(t.hs25), nb(t.hs50), String(t.paniers), euros(t.montantPaniers),
    ...zs.map(z => String(r.salaries.reduce((a, s) => a + (s.zones[z]?.jours ?? 0), 0))), euros(t.trajet), euros(t.transport), euros(t.indemnites)], true);
  y -= 6;
  if (zs.includes('GD')) { ecrire('Zone GD (grand déplacement) : indemnités à calculer selon la convention, montant non renseigné dans les réglages.', M, y, { taille: 7.5, couleur: ORANGE }); y -= 12; }

  // Détail par semaine
  y -= 8;
  if (y < BAS + 60) { p = doc.addPage([W, H]); pages.push(p); y = H - 40; }
  ecrire('DÉTAIL PAR SEMAINE (heures supplémentaires au-delà de 35 h : 25 % de la 36e à la 43e heure, 50 % au-delà)', M, y, { taille: 9, police: G, couleur: ORANGE });
  y -= 16;
  for (const s of r.salaries) {
    const lignes = s.semaines.map(w => `S${w.numero} (lundi ${dateFr(w.lundi).slice(0, 5)}) : ${nb(w.heures)} h${w.hs25 ? ` · HS 25 % ${nb(w.hs25)} h` : ''}${w.hs50 ? ` · HS 50 % ${nb(w.hs50)} h` : ''}`);
    const h = 14 + lignes.length * 11 + 14;
    if (y - h < BAS) { p = doc.addPage([W, H]); pages.push(p); y = H - 40; }
    ecrire(s.nom, M, y, { police: G, taille: 9.5 });
    ecrire(`Chantiers : ${s.chantiers.join(', ')}`, M + 170, y, { taille: 8, couleur: GRIS });
    y -= 13;
    lignes.forEach(l => { ecrire(l, M + 12, y); y -= 11; });
    p.drawLine({ start: { x: M, y: y + 4 }, end: { x: W - M, y: y + 4 }, thickness: 0.4, color: TRAIT });
    y -= 10;
  }
  ecrire('Les semaines à cheval sur deux mois ne comptent ici que les jours du mois : vérifier les heures supplémentaires de ces semaines.', M, Math.max(y, BAS + 4), { taille: 7.5, couleur: GRIS });

  pages.forEach((pg, i) => {
    pg.drawLine({ start: { x: M, y: 40 }, end: { x: W - M, y: 40 }, thickness: 0.7, color: ORANGE });
    const t1 = texte(ENTREPRISE.pied[0]), t2 = texte(`Récap paie ${libelleMois(r.mois)} – page ${i + 1} / ${pages.length}`);
    pg.drawText(t1, { x: M, y: 28, size: 7, font: R, color: GRIS });
    pg.drawText(t2, { x: W - M - R.widthOfTextAtSize(t2, 7), y: 28, size: 7, font: R, color: GRIS });
  });
  return doc.save();
}
