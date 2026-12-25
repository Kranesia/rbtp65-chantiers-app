// Planning de la semaine en PDF (A4 paysage, charte RBTP65) : à partager par WhatsApp ou à afficher au dépôt.
import { couper, dateFr } from './commande';
import { charte, enTete, enteteTableau, nouvellePage, piedsDePage, GRIS, ORANGE, FOND, TRAIT, ENCRE } from './pdf-charte';
import { JOURS_COURTS, type Affectation } from './planning';
import { numeroSemaine } from './releve';

export const nomFichierPlanning = (lundi: string) => `planning-semaine-${numeroSemaine(lundi)}-rbtp65.pdf`;

export async function genererPdfPlanning(affectations: Affectation[], jours: string[], nomChantier: (id: string) => string, nomVehicule: (id: string) => string): Promise<Uint8Array> {
  const ch = await charte(`Planning semaine ${numeroSemaine(jours[0])}`, 'paysage', 26);
  const { W, H, M, R, G, ecrire } = ch;
  let p = nouvellePage(ch);
  let y = enTete(ch, p, { titre: 'Planning de la semaine', reference: `Semaine ${numeroSemaine(jours[0])}`, lignes: [`Du ${dateFr(jours[0])} au ${dateFr(jours[jours.length - 1])}`], largeurLogo: 100 });
  const ids = [...new Set(affectations.map(a => a.chantier_id))].sort((a, b) => nomChantier(a).localeCompare(nomChantier(b)));
  const colCh = 150, lc = (W - 2 * M - colCh) / jours.length;
  const cols = [{ titre: 'CHANTIER', x: M + 8 }, ...jours.map((j, i) => ({ titre: `${JOURS_COURTS[i].toUpperCase()} ${j.slice(8, 10)}/${j.slice(5, 7)}`, x: M + colCh + i * lc + 6 }))];
  y = enteteTableau(ch, p, y, cols, 20);
  if (!ids.length) ecrire(p, 'Rien de planifié cette semaine.', M + 8, y - 6, { couleur: GRIS });
  ids.forEach((cid, k) => {
    type L = { t: string; gras?: boolean; couleur?: typeof ENCRE };
    const cellules = jours.map((j): L[] => {
      const a = affectations.find(x => x.date === j && x.chantier_id === cid);
      if (!a) return [];
      return [
        ...(a.debut ? [{ t: a.debut, gras: true, couleur: ORANGE }] : []),
        ...a.personnes.flatMap(x => couper(x.nom, R, 8, lc - 12).map((t): L => ({ t }))),
        ...a.vehicules.flatMap(v => couper(`> ${nomVehicule(v)}`, R, 7.5, lc - 12).map(t => ({ t, couleur: GRIS }))),
        ...(a.note ? couper(a.note, R, 7, lc - 12).slice(0, 2).map(t => ({ t, couleur: GRIS })) : []),
      ];
    });
    const nomL = couper(nomChantier(cid), G, 9, colCh - 14).slice(0, 3);
    const h = Math.max(30, 12 + Math.max(nomL.length, ...cellules.map(c => c.length)) * 10.5);
    if (y - h < 56) { p = nouvellePage(ch); y = enteteTableau(ch, p, H - 40, cols, 20); }
    if (k % 2 === 0) p.drawRectangle({ x: M, y: y - h + 12, width: W - 2 * M, height: h, color: FOND });
    nomL.forEach((l, i) => ecrire(p, l, M + 8, y - i * 11, { police: G, taille: 9 }));
    cellules.forEach((c, i) => {
      const x = M + colCh + i * lc;
      p.drawLine({ start: { x, y: y + 12 }, end: { x, y: y - h + 12 }, thickness: 0.4, color: TRAIT });
      c.forEach((l, n) => ecrire(p, l.t, x + 6, y - n * 10.5, { taille: l.gras ? 8.5 : 8, police: l.gras ? G : R, couleur: l.couleur ?? ENCRE }));
    });
    y -= h;
  });
  piedsDePage(ch, `Planning semaine ${numeroSemaine(jours[0])}`);
  return ch.doc.save();
}
