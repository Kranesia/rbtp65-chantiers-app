// Étiquettes QR des articles du stock (planche A4 de 3 × 7 étiquettes de 70 × 42 mm environ) : le QR code ouvre
// la fiche de l'article sur le téléphone ; nom, référence, unité et emplacement en clair.
import qrcode from 'qrcode-generator';
import { charte, BLANC, ENCRE, GRIS, ORANGE, TRAIT } from './pdf-charte';
import { couper } from './commande';
import { contenuQR, type ArticleStock } from './stock';

export const nomFichierEtiquettes = (n: number) => `etiquettes-stock-${n}-rbtp65.pdf`;

/** Matrice du QR code (true = module noir). */
export function matriceQR(texteQR: string): boolean[][] {
  const q = qrcode(0, 'M');
  q.addData(texteQR);
  q.make();
  const n = q.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => q.isDark(r, c)));
}

export async function genererEtiquettes(articles: ArticleStock[], libelleEmplacement: (a: ArticleStock) => string): Promise<Uint8Array> {
  const ch = await charte(`Étiquettes stock (${articles.length})`);
  const { doc, W, H, R, G, T, ecrire } = ch;
  const cols = 3, rangs = 7, mx = 14, my = 22;
  const lw = (W - 2 * mx) / cols, lh = (H - 2 * my) / rangs;
  let p = doc.addPage([W, H]);
  articles.forEach((a, i) => {
    const k = i % (cols * rangs);
    if (i > 0 && k === 0) p = doc.addPage([W, H]);
    const x = mx + (k % cols) * lw, y = H - my - (Math.floor(k / cols) + 1) * lh;
    p.drawRectangle({ x: x + 3, y: y + 3, width: lw - 6, height: lh - 6, borderColor: TRAIT, borderWidth: 0.5, color: BLANC });
    p.drawRectangle({ x: x + 3, y: y + lh - 7, width: lw - 6, height: 4, color: ORANGE });
    // QR code
    const m = matriceQR(contenuQR(a.id));
    const taille = lh - 22, cell = taille / m.length, qx = x + 9, qy = y + 9;
    m.forEach((ligne, r) => ligne.forEach((noir, c) => { if (noir) p.drawRectangle({ x: qx + c * cell, y: qy + taille - (r + 1) * cell, width: cell + 0.05, height: cell + 0.05, color: ENCRE }); }));
    // Texte
    const tx = qx + taille + 8, tw = x + lw - 9 - tx;
    const lignes = couper(a.nom, T, 10, tw).slice(0, 3);
    lignes.forEach((l, j) => ecrire(p, l, tx, y + lh - 22 - j * 11.5, { police: T, taille: 10 }));
    let yy = y + lh - 24 - lignes.length * 11.5;
    if (a.ref) { ecrire(p, `Réf. ${a.ref}`, tx, yy, { taille: 7.5, couleur: GRIS }); yy -= 10; }
    ecrire(p, `Unité : ${a.unite}`, tx, yy, { taille: 7.5, couleur: GRIS });
    ecrire(p, libelleEmplacement(a), tx, y + 18, { police: G, taille: 7.5 });
    ecrire(p, 'RBTP65 · stock', tx, y + 9, { taille: 6.5, couleur: GRIS });
    void R;
  });
  return doc.save();
}
