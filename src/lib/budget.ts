// Budget prévu (devis Costructor) face au réel (saisies de l'application), pour un chantier.
// Importé aussi par le rappel de 16 h 30 côté serveur (Deno) : d'où l'extension .ts explicite.
import { cout, type PosteBudget, type Saisie } from './calc.ts';

export type LigneBudget = {
  cle: string; nom: string; type: PosteBudget['type']; unite: string;
  qtePrevue: number; coutPrevu: number; qteReelle: number; coutReel: number; avancement: number | null;
};
export type Comparaison = {
  venteHT: number; coutPrevu: number; coutReel: number; margePrevue: number; margeActuelle: number;
  margeProjetee: number; // vente − (pour chaque poste : le plus grand du prévu et du réel) − hors devis
  consomme: number | null; // part du coût prévu déjà dépensée
  heuresPrevues: number; heuresReelles: number;
  lignes: LigneBudget[]; horsDevis: { nom: string; type: Saisie['type']; coutReel: number; quantite: string }[];
};

export const norm = (v: unknown) => String(v ?? '').replace(/<[^>]*>/g, ' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// Durée d'une location ramenée en jours (le devis compte les engins à la journée).
export function joursLocation(s: Saisie) {
  const d = Number(s.duree) || 0;
  switch (s.lunite) {
    case '½ journée': return d / 2;
    case 'heure': return d / 8;
    case 'semaine': return d * 5;
    case 'mois': return d * 21;
    default: return d;
  }
}

export function comparer(postes: PosteBudget[], saisies: Saisie[], venteHT: number): Comparaison {
  const lignes: LigneBudget[] = postes.map(p => ({
    cle: p.cle, nom: p.nom, type: p.type, unite: p.unite, qtePrevue: p.qte, coutPrevu: p.qte * p.prix, qteReelle: 0, coutReel: 0, avancement: null,
  }));
  const parCle = new Map(lignes.map(l => [l.cle, l]));
  const parNom = new Map(lignes.filter(l => l.type !== 'workforce').map(l => [norm(l.nom), l]));
  const mo = lignes.filter(l => l.type === 'workforce');
  const horsDevis: Comparaison['horsDevis'] = [];
  let heuresReelles = 0;

  for (const s of saisies) {
    const c = cout(s);
    if (s.type === 'mo') {
      const h = Number(s.heures) || 0;
      heuresReelles += h;
      if (mo.length) { const l = mo[0]; l.qteReelle += h; l.coutReel += c; }
      else horsDevis.push({ nom: `Main-d'œuvre – ${s.salarie ?? ''}`, type: 'mo', coutReel: c, quantite: `${h} h` });
      continue;
    }
    const nom = s.type === 'mat' ? s.designation : s.materiel;
    const l = (s.produit && parCle.get(s.produit)) || parNom.get(norm(nom));
    const qte = s.type === 'loc' ? joursLocation(s) : Number(s.qte) || 0;
    if (l) { l.qteReelle += qte; l.coutReel += c; }
    else horsDevis.push({ nom: nom ?? '?', type: s.type, coutReel: c, quantite: s.type === 'loc' ? `${qte} j` : `${qte} ${s.unite ?? ''}` });
  }
  // Plusieurs lignes de main-d'œuvre dans le devis : on les regroupe en une seule.
  if (mo.length > 1) {
    const total = { ...mo[0], nom: 'Main-d\'œuvre', qtePrevue: mo.reduce((a, l) => a + l.qtePrevue, 0), coutPrevu: mo.reduce((a, l) => a + l.coutPrevu, 0) };
    lignes.splice(0, lignes.length, total, ...lignes.filter(l => l.type !== 'workforce'));
  }
  for (const l of lignes) l.avancement = l.qtePrevue > 0 ? l.qteReelle / l.qtePrevue : null;
  const ordre: Record<string, number> = { workforce: 0, material: 1, supply: 2, subcontract: 3, autre: 4 };
  lignes.sort((a, b) => ordre[a.type] - ordre[b.type] || b.coutPrevu - a.coutPrevu);

  const coutPrevu = lignes.reduce((a, l) => a + l.coutPrevu, 0);
  const coutReel = lignes.reduce((a, l) => a + l.coutReel, 0) + horsDevis.reduce((a, h) => a + h.coutReel, 0);
  return {
    venteHT, coutPrevu, coutReel,
    margePrevue: venteHT - coutPrevu, margeActuelle: venteHT - coutReel,
    margeProjetee: venteHT - lignes.reduce((a, l) => a + Math.max(l.coutPrevu, l.coutReel), 0) - horsDevis.reduce((a, h) => a + h.coutReel, 0),
    consomme: coutPrevu > 0 ? coutReel / coutPrevu : null,
    heuresPrevues: lignes.filter(l => l.type === 'workforce').reduce((a, l) => a + l.qtePrevue, 0),
    heuresReelles,
    lignes, horsDevis,
  };
}

export type AlerteBudget = { chantierId: string; chantier: string; cle: string; message: string };

/**
 * Dérapages à signaler au responsable, chantier par chantier (chantiers en cours avec un devis relié) :
 * 80 % puis 100 % du coût prévu dépensé, heures prévues dépassées, marge projetée sous la moitié de la marge prévue,
 * puis marge projetée négative. Chaque « cle » n'est signalée qu'une fois (le rappel garde la trace des envois).
 */
export function alertesBudget(
  chantiers: { id: string; nom: string; statut?: string; devis_id?: string | null; supprime?: boolean }[],
  devis: { id: string; montant_ht?: number | string | null; budget?: PosteBudget[] | null }[],
  saisies: Saisie[],
): AlerteBudget[] {
  const res: AlerteBudget[] = [];
  const eur = (v: number) => `${Math.round(v).toLocaleString('fr-FR')} €`;
  for (const c of chantiers) {
    if (c.supprime || c.statut === 'terminé' || !c.devis_id) continue;
    const d = devis.find(x => x.id === c.devis_id);
    if (!d?.budget?.length) continue;
    const cmp = comparer(d.budget, saisies.filter(s => s.chantier_id === c.id && !s.supprime), Number(d.montant_ht) || 0);
    const pousser = (cle: string, message: string) => res.push({ chantierId: c.id, chantier: c.nom, cle, message: `${c.nom} : ${message}` });
    const pct = cmp.consomme != null ? Math.round(cmp.consomme * 100) : null;
    if (pct != null && pct >= 100) pousser('conso100', `budget dépassé (${pct} % du coût prévu, ${eur(cmp.coutReel)} sur ${eur(cmp.coutPrevu)})`);
    else if (pct != null && pct >= 80) pousser('conso80', `${pct} % du budget déjà dépensé`);
    if (cmp.heuresPrevues > 0 && cmp.heuresReelles > cmp.heuresPrevues)
      pousser('heures', `${Math.round(cmp.heuresReelles)} h passées pour ${Math.round(cmp.heuresPrevues)} h prévues`);
    if (cmp.venteHT > 0 && cmp.margeProjetee < 0) pousser('marge0', `marge projetée négative (${eur(cmp.margeProjetee)})`);
    else if (cmp.venteHT > 0 && cmp.margePrevue > 0 && cmp.margeProjetee < cmp.margePrevue / 2)
      pousser('marge50', `marge projetée ${eur(cmp.margeProjetee)} au lieu de ${eur(cmp.margePrevue)} prévus`);
  }
  return res;
}
