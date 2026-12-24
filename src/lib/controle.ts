// Contrôle des factures fournisseurs (Costructor) face à ce que l'application connaît :
// bons de commande et saisies (livraisons de matériaux, locations). Costructor ne donne que l'en-tête
// des factures (montant HT, fournisseur, date) : le rapprochement se fait par fournisseur et par mois.
import { cout, num, type Saisie } from './calc';
import { totalHT, type Commande } from './commande';
import { LOUEUR_PARC } from './flotte';
import type { MouvementStock } from './stock';

export type Facture = {
  id: string; fournisseur_id?: string | null; fournisseur: string; numero?: string | null; date: string;
  ht: number; ttc?: number | null; statut?: string | null; type?: string | null; doublon?: boolean | null; url?: string | null;
};
type FournisseurConnu = { id: string; nom: string };

const MOTS_VIDES = new Set(['sas', 'sarl', 'sa', 'eurl', 'sasu', 'ste', 'societe', 'des', 'les', 'de', 'du', 'la', 'le', 'et', 'groupe', 'ets', 'etablissements']);
export const mots = (nom: string) => nom.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
  .split(' ').filter(m => m.length > 2 && !MOTS_VIDES.has(m));

/** Clé commune d'un fournisseur : l'id Costructor si on le retrouve, sinon le premier mot significatif du nom. */
export function cleFournisseur(nom: string | undefined | null, id: string | undefined | null, connus: FournisseurConnu[]): string {
  if (id) return id;
  const m = mots(nom ?? '');
  if (!m.length) return 'nom:?';
  const trouve = connus.find(f => { const k = mots(f.nom); return k.length > 0 && (k[0] === m[0] || k.includes(m[0])); });
  return trouve ? trouve.id : 'nom:' + m[0];
}

export type LigneControle = {
  cle: string; fournisseur: string; mois: string;
  facture: number; attendu: number; ecart: number;
  factures: Facture[]; commandes: Commande[]; saisies: Saisie[]; entrees: MouvementStock[];
  etat: 'ok' | 'ecart' | 'sans_trace' | 'non_facture' | 'doublon';
  message: string;
};

const moisDe = (d: string) => d.slice(0, 7);
const eur = (v: number) => `${v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/**
 * Une ligne par fournisseur et par mois. Attendu = livraisons et locations saisies (prix de l'appli)
 * + bons de commande envoyés ou livrés dont les articles n'ont pas encore été repris en saisies.
 * Les fournisseurs jamais vus dans l'application (banque, abonnements…) sont ignorés.
 */
export function controleFactures(
  factures: Facture[], commandes: Commande[], saisies: Saisie[], connus: FournisseurConnu[], auj: string,
  seuil = { euros: 50, part: 0.05 }, delaiFacturation = 45, mouvements: MouvementStock[] = [],
): LigneControle[] {
  const g = new Map<string, LigneControle>();
  const ligne = (cle: string, fournisseur: string, mois: string) => {
    const k = `${cle}|${mois}`;
    if (!g.has(k)) g.set(k, { cle, fournisseur, mois, facture: 0, attendu: 0, ecart: 0, factures: [], commandes: [], saisies: [], entrees: [], etat: 'ok', message: '' });
    return g.get(k)!;
  };
  const vusDansAppli = new Set<string>();
  for (const s of saisies) {
    if (s.supprime || s.stock_mouvement || (s.type !== 'mat' && s.type !== 'loc')) continue; // sorties de stock : déjà comptées à l'entrée
    const nom = s.type === 'mat' ? s.fournisseur : s.loueur;
    if (!nom || nom === LOUEUR_PARC) continue;
    const cle = cleFournisseur(nom, null, connus);
    vusDansAppli.add(cle);
    const l = ligne(cle, connus.find(f => f.id === cle)?.nom ?? nom, moisDe(s.date));
    l.saisies.push(s); l.attendu += cout(s);
  }
  for (const c of commandes) {
    if (c.supprime || c.statut === 'brouillon' || c.statut === 'annulée') continue;
    const cle = cleFournisseur(c.fournisseur?.nom, c.fournisseur?.id, connus);
    vusDansAppli.add(cle);
    const l = ligne(cle, c.fournisseur?.nom || '?', moisDe(c.date));
    l.commandes.push(c);
    if (!c.saisiesCreees && !c.stockCree) l.attendu += totalHT(c);
  }
  // Entrées au dépôt (achats chiffrés) : attendues sur la facture du fournisseur.
  for (const m of mouvements) {
    if (m.supprime || m.type !== 'entree' || !m.fournisseur || m.pu == null) continue;
    const cle = cleFournisseur(m.fournisseur, null, connus);
    vusDansAppli.add(cle);
    const l = ligne(cle, connus.find(f => f.id === cle)?.nom ?? m.fournisseur, moisDe(m.date));
    l.entrees.push(m); l.attendu += num(m.qte) * num(m.pu);
  }
  for (const f of factures) {
    const cle = cleFournisseur(f.fournisseur, f.fournisseur_id, connus);
    // Un fournisseur connu par son id dans les factures peut l'être par son nom dans les saisies.
    const cleNom = cleFournisseur(f.fournisseur, null, connus);
    const k = vusDansAppli.has(cle) ? cle : vusDansAppli.has(cleNom) ? cleNom : null;
    if (!k) continue;
    const l = ligne(k, f.fournisseur, moisDe(f.date));
    l.factures.push(f);
    l.facture += (f.type === 'credit' ? -1 : 1) * num(f.ht);
  }
  const res = [...g.values()];
  for (const l of res) {
    l.facture = Math.round(l.facture * 100) / 100;
    l.attendu = Math.round(l.attendu * 100) / 100;
    l.ecart = Math.round((l.facture - l.attendu) * 100) / 100;
    const finMois = new Date(l.mois + '-01T12:00:00Z'); finMois.setUTCMonth(finMois.getUTCMonth() + 1);
    const joursDepuis = (Date.parse(auj + 'T12:00:00Z') - finMois.getTime()) / 86400000;
    if (l.factures.some(f => f.doublon)) { l.etat = 'doublon'; l.message = 'Costructor signale une facture en double possible.'; }
    else if (l.facture > 0 && l.attendu === 0) { l.etat = 'sans_trace'; l.message = `${eur(l.facture)} facturés sans commande ni livraison saisie ce mois-là.`; }
    else if (l.attendu > 0 && l.facture === 0) {
      if (joursDepuis > delaiFacturation - 30) { l.etat = 'non_facture'; l.message = `${eur(l.attendu)} livrés ou commandés, pas encore de facture.`; }
      else { l.etat = 'ok'; l.message = 'Facture pas encore attendue.'; }
    }
    else if (Math.abs(l.ecart) > Math.max(seuil.euros, l.attendu * seuil.part)) {
      l.etat = 'ecart';
      l.message = l.ecart > 0 ? `Facturé ${eur(l.ecart)} de plus que prévu.` : `Facturé ${eur(-l.ecart)} de moins que prévu (livraison manquante ou facture à venir ?).`;
    }
    else l.message = 'Conforme.';
  }
  const ordre = { doublon: 0, ecart: 1, sans_trace: 2, non_facture: 3, ok: 4 };
  return res.sort((a, b) => b.mois.localeCompare(a.mois) || ordre[a.etat] - ordre[b.etat] || a.fournisseur.localeCompare(b.fournisseur));
}
