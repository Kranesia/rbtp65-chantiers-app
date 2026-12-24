// État du stock en PDF (charte RBTP65) : par catégorie, quantité, seuil, prix moyen, valeur ; feuille de comptage possible.
import { couper, dateFr, euros } from './commande';
import { charte, enTete, bandeau, enteteTableau, fondLigne, nouvellePage, piedsDePage, section, GRIS, ORANGE, ROUGE, NUIT, BLANC, ENCRE } from './pdf-charte';
import { CATEGORIES_STOCK, etatArticle, type ArticleStock, type MouvementStock } from './stock';

const nb = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 3 });
export const nomFichierStock = (date: string, comptage: boolean) => `${comptage ? 'feuille-inventaire' : 'etat-du-stock'}-${date}-rbtp65.pdf`;

/** État du stock valorisé, ou feuille de comptage vierge (comptage = true) pour l'inventaire au dépôt. */
export async function genererPdfStock(articles: ArticleStock[], mouvements: MouvementStock[], date: string, comptage = false): Promise<Uint8Array> {
  const ch = await charte(comptage ? `Feuille d'inventaire du ${dateFr(date)}` : `État du stock au ${dateFr(date)}`);
  const { W, H, M, R, G, T, ecrire } = ch;
  const BAS = 60;
  let p = nouvellePage(ch);
  let y = enTete(ch, p, { titre: comptage ? "Feuille d'inventaire" : 'État du stock', reference: `au ${dateFr(date)}`, lignes: ['Dépôt RBTP65'] });
  const actifs = articles.filter(a => a.actif && !a.supprime);
  const etats = new Map(actifs.map(a => [a.id, etatArticle(a, mouvements, date)]));
  const valeur = [...etats.values()].reduce((t, e) => t + e.valeur, 0);
  const bas = actifs.filter(a => a.seuil && (etats.get(a.id)!.qte <= Number(a.seuil))).length;
  if (!comptage) y = bandeau(ch, p, y, [['Articles suivis', String(actifs.length)], ['Sous le seuil', String(bas)], ['Valeur totale (PMP)', euros(valeur)]]);

  const cols = comptage
    ? [{ titre: 'ARTICLE', x: M + 8 }, { titre: 'RÉF.', x: 280 }, { titre: 'EMPLACEMENT', x: 350 }, { titre: 'THÉORIQUE', x: 470, aligne: 'd' as const }, { titre: 'COMPTÉ', x: W - M - 8, aligne: 'd' as const }]
    : [{ titre: 'ARTICLE', x: M + 8 }, { titre: 'EMPLACEMENT', x: 270 }, { titre: 'QUANTITÉ', x: 395, aligne: 'd' as const }, { titre: 'SEUIL', x: 440, aligne: 'd' as const }, { titre: 'PRIX MOYEN', x: 500, aligne: 'd' as const }, { titre: 'VALEUR', x: W - M - 8, aligne: 'd' as const }];
  const groupes = [...CATEGORIES_STOCK, '—'].map(c => [c, actifs.filter(a => (a.categorie && CATEGORIES_STOCK.includes(a.categorie as never) ? a.categorie : '—') === c)] as const).filter(([, l]) => l.length);
  for (const [cat, liste] of groupes) {
    if (y < BAS + 70) { p = nouvellePage(ch); y = H - 44; }
    const vCat = liste.reduce((t, a) => t + etats.get(a.id)!.valeur, 0);
    y = section(ch, p, y, cat === '—' ? 'Sans catégorie' : cat, comptage ? `${liste.length} article(s)` : euros(vCat));
    y = enteteTableau(ch, p, y, cols, 18);
    liste.forEach((a, i) => {
      const h = comptage ? 22 : 15;
      if (y - h < BAS) { p = nouvellePage(ch); y = enteteTableau(ch, p, H - 44, cols, 18); }
      const e = etats.get(a.id)!;
      const sous = !!a.seuil && e.qte <= Number(a.seuil);
      fondLigne(ch, p, comptage ? y - 4 : y, h, i + 1);
      const nom = couper(a.nom, R, 9, comptage ? 230 : 220)[0];
      if (comptage) {
        ecrire(p, nom, M + 8, y - 4); ecrire(p, a.ref ?? '', 280, y - 4, { couleur: GRIS }); ecrire(p, a.emplacement ?? '', 350, y - 4, { couleur: GRIS });
        ecrire(p, `${nb(e.qte)} ${a.unite}`, 470, y - 4, { droite: true });
        p.drawRectangle({ x: W - M - 78, y: y - 10, width: 70, height: 17, borderColor: GRIS, borderWidth: 0.6, color: BLANC });
      } else {
        ecrire(p, nom, M + 8, y); ecrire(p, a.emplacement ?? '', 270, y, { couleur: GRIS });
        ecrire(p, `${nb(e.qte)} ${a.unite}`, 395, y, { droite: true, police: G, couleur: sous ? ROUGE : ENCRE });
        ecrire(p, a.seuil ? nb(Number(a.seuil)) : '–', 440, y, { droite: true, couleur: GRIS });
        ecrire(p, e.pmp ? euros(e.pmp) : '–', 500, y, { droite: true });
        ecrire(p, euros(e.valeur), W - M - 8, y, { droite: true, police: G });
      }
      y -= h;
    });
    y -= 14;
  }
  if (!comptage && actifs.length) {
    if (y < BAS + 40) { p = nouvellePage(ch); y = H - 44; }
    p.drawRectangle({ x: M, y: y - 24, width: W - 2 * M, height: 28, color: NUIT });
    ecrire(p, 'VALEUR TOTALE DU STOCK', M + 10, y - 14, { police: T, taille: 10.5, couleur: BLANC });
    ecrire(p, euros(valeur), W - M - 10, y - 15, { police: T, taille: 14, couleur: ORANGE, droite: true });
    y -= 40;
    ecrire(p, 'Valeur au prix moyen pondéré des entrées (ou au prix de référence de l\'article). Quantités en rouge : à ou sous le seuil d\'alerte.', M, y, { taille: 7.5, couleur: GRIS });
  }
  if (comptage) {
    if (y < BAS + 60) { p = nouvellePage(ch); y = H - 44; }
    ecrire(p, 'Compté par : ............................................     Date : ....................     Signature :', M, y - 10, { taille: 9 });
  }
  piedsDePage(ch, comptage ? `Feuille d'inventaire du ${dateFr(date)}` : `État du stock au ${dateFr(date)}`);
  return ch.doc.save();
}
