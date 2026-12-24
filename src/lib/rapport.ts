// Rapport de chantier journalier : type, résumé automatique de la journée, texte pour Costructor, PDF avec photos.
import { couper, dateFr } from './commande';
import { BLANC, bandeau, charte, ENCRE, enTete, enteteTableau, fondLigne, GRIS, nouvellePage, ORANGE, ORANGE_DOUX, piedsDePage, ROUGE, section, TRAIT } from './pdf-charte';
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
  const ch = await charte(`Rapport de chantier du ${dateFr(r.date)}`);
  const { W, H, M, R, G, T, ecrire } = ch;
  const BAS = 64;
  let p = nouvellePage(ch);
  let y = enTete(ch, p, { titre: 'Rapport de chantier', reference: `du ${dateFr(r.date)}`, lignes: r.auteur ? [`Rédigé par ${r.auteur}`] : [] });
  const page = () => { p = nouvellePage(ch); y = H - 44; };
  const place = (h: number) => { if (y - h < BAS) page(); };

  y = bandeau(ch, p, y, [
    ['Chantier', chantier?.nom ?? '—'],
    ['Client', chantier?.client || '—'],
    ['Adresse', [chantier?.adresse, chantier?.ville].filter(Boolean).join(', ') || '—'],
  ]);

  // Chiffres de la journée
  const eff = r.effectif ?? [];
  const heures = eff.reduce((t, e) => t + e.heures, 0);
  const chiffres: [string, string, boolean?][] = [
    ['Effectif', `${eff.length} pers.`], ['Heures', `${nb(heures)} h`],
    ['Météo', `${r.meteo.join(', ') || '—'}`], ['Intempéries', r.intemperie ? `Oui${r.heuresIntemperie ? ` · ${nb(r.heuresIntemperie)} h` : ''}` : 'Non', r.intemperie],
  ];
  const cw = (W - 2 * M - 3 * 10) / 4;
  chiffres.forEach(([lib, val, alerte], k) => {
    const x = M + k * (cw + 10);
    p.drawRectangle({ x, y: y - 48, width: cw, height: 48, borderColor: TRAIT, borderWidth: 0.7, color: alerte ? ORANGE_DOUX : BLANC });
    ecrire(p, lib.toUpperCase(), x + 10, y - 15, { police: G, taille: 7, couleur: GRIS });
    const v = couper(val, T, val.length > 14 ? 10 : 15, cw - 20);
    v.slice(0, 2).forEach((l, i) => ecrire(p, l, x + 10, y - 33 - i * 11, { police: T, taille: val.length > 14 ? 10 : 15, couleur: alerte ? ROUGE : ENCRE }));
  });
  if (r.temperature) { ecrire(p, `Température : ${r.temperature}`, W - M, y - 60, { taille: 8, couleur: GRIS, droite: true }); y -= 10; }
  y -= 66;

  const bloc = (titre: string, texteBloc: string) => {
    const contenu = couper(texteBloc, R, 10, W - 2 * M - 10);
    place(34 + Math.min(contenu.length, 4) * 13.5);
    y = section(ch, p, y, titre);
    for (const l of contenu) { place(14); ecrire(p, l, M + 2, y, { taille: 10 }); y -= 13.5; }
    y -= 12;
  };
  bloc('Travaux réalisés', r.travaux || '—');
  if (r.problemes) bloc('Problèmes et observations', r.problemes);
  if (r.securite) bloc('Sécurité', r.securite);
  if (r.visites) bloc('Visites sur le chantier', r.visites);

  // Effectif
  place(60 + eff.length * 16);
  y = section(ch, p, y, 'Effectif', eff.length ? `${eff.length} personne${eff.length > 1 ? 's' : ''} · ${nb(heures)} h` : undefined);
  if (!eff.length) { ecrire(p, "Aucune feuille d'heures saisie pour cette journée.", M + 2, y, { couleur: GRIS }); y -= 20; }
  else {
    y = enteteTableau(ch, p, y, [{ titre: 'NOM', x: M + 10 }, { titre: 'STATUT', x: 330 }, { titre: 'HEURES', x: W - M - 10, aligne: 'd' }], 18);
    eff.forEach((e, i) => {
      place(16);
      fondLigne(ch, p, y, 15, i + 1);
      ecrire(p, e.nom, M + 10, y); ecrire(p, e.interim ? 'Intérim' : 'Salarié', 330, y, { couleur: GRIS });
      ecrire(p, `${nb(e.heures)} h`, W - M - 10, y, { droite: true, police: G });
      y -= 15;
    });
    y -= 14;
  }

  // Engins et livraisons, côte à côte
  const eng = (r.engins ?? []).map(e => `${e.nom} – ${e.duree}`);
  const liv = (r.livraisons ?? []).map(e => `${e.nom} – ${e.quantite}${e.fournisseur ? ` (${e.fournisseur})` : ''}`);
  if (eng.length || liv.length) {
    const lw2 = (W - 2 * M - 16) / 2;
    const lignes = [eng, liv].map(l => l.flatMap(x => couper(`• ${x}`, R, 9.5, lw2 - 4)));
    place(40 + Math.max(lignes[0].length, lignes[1].length, 1) * 13);
    const y0 = y;
    [['Engins et locations', lignes[0]], ['Livraisons de matériaux', lignes[1]]].forEach(([titre, l], k) => {
      const x = M + k * (lw2 + 16);
      p.drawRectangle({ x, y: y0 - 2, width: 3.5, height: 12, color: ORANGE });
      ecrire(p, String(titre).toUpperCase(), x + 10, y0, { police: ch.TD, taille: 10.5 });
      p.drawLine({ start: { x, y: y0 - 7 }, end: { x: x + lw2, y: y0 - 7 }, thickness: 0.5, color: TRAIT });
      const ll = l as string[];
      if (!ll.length) ecrire(p, 'Aucune', x + 2, y0 - 22, { couleur: GRIS });
      ll.forEach((t, i) => ecrire(p, t, x + 2, y0 - 22 - i * 13, { taille: 9.5 }));
    });
    y = y0 - 22 - Math.max(lignes[0].length, lignes[1].length, 1) * 13 - 12;
  }

  // Photos : 2 par ligne
  if (photos.length) {
    place(30 + 250);
    y = section(ch, p, y, 'Photos', `${photos.length}`);
    const largeur = (W - 2 * M - 12) / 2;
    const images = [];
    for (const octets of photos) {
      try { images.push(await ch.doc.embedJpg(octets)); } catch { try { images.push(await ch.doc.embedPng(octets)); } catch { /* photo illisible */ } }
    }
    for (let i = 0; i < images.length; i += 2) {
      const rangee = images.slice(i, i + 2).map(img => {
        const h = Math.min(largeur * (img.height / img.width), 260);
        return { img, h, w: h * (img.width / img.height) };
      });
      const haut = Math.max(...rangee.map(x => x.h));
      place(haut + 12);
      rangee.forEach(({ img, h, w }, col) => {
        const x = M + col * (largeur + 12) + (largeur - w) / 2;
        p.drawImage(img, { x, y: y - h, width: w, height: h });
        p.drawRectangle({ x, y: y - h, width: w, height: h, borderColor: TRAIT, borderWidth: 0.6 });
      });
      y -= haut + 12;
    }
  }
  piedsDePage(ch, `Rapport du ${dateFr(r.date)}${chantier ? ` · ${chantier.nom}` : ''}`);
  return ch.doc.save();
}
