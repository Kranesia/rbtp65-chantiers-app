// Gestion de la flotte : fiches véhicules / engins, carnet de bord, échéances et alertes.
// Sert aussi au rappel de 16 h 30 côté serveur (Deno) : imports avec l'extension .ts explicite.
import { cout, type Saisie } from './calc.ts';
import { joursLocation } from './budget.ts';

const num = (v: unknown): number => {
  const x = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(x) ? x : 0;
};

export const CATEGORIES = ['Utilitaire', 'Camion', 'Engin', 'Remorque', 'Petit matériel'] as const;
export type Categorie = typeof CATEGORIES[number];

export type CleEcheance = 'ct' | 'assurance' | 'vgp' | 'tachy' | 'entretien';
export const ECHEANCES: { cle: CleEcheance; libelle: string; aide: string; pour: Categorie[] }[] = [
  { cle: 'ct', libelle: 'Contrôle technique', aide: 'Utilitaires et camions', pour: ['Utilitaire', 'Camion', 'Remorque'] },
  { cle: 'assurance', libelle: 'Assurance', aide: 'Fin de validité de la carte verte', pour: ['Utilitaire', 'Camion', 'Engin', 'Remorque'] },
  { cle: 'vgp', libelle: 'VGP', aide: 'Vérification générale périodique (engins de levage et de terrassement)', pour: ['Engin', 'Camion', 'Petit matériel'] },
  { cle: 'tachy', libelle: 'Chronotachygraphe', aide: 'Contrôle tous les 2 ans, camions de plus de 3,5 t', pour: ['Camion'] },
  { cle: 'entretien', libelle: 'Entretien / révision', aide: 'Prochaine révision prévue', pour: [...CATEGORIES] },
];

export type Vehicule = {
  id: string;
  nom: string;               // ex. « Pelle 8 t Kubota », « Master benne »
  categorie: Categorie;
  immat?: string;
  marque?: string;
  serie?: string;            // n° de série (engins)
  annee?: number;
  compteur: 'km' | 'h';      // kilomètres ou heures moteur
  compteurInitial?: number;  // relevé à la création de la fiche
  conducteur?: string;
  chantier_id?: string | null; // affectation actuelle
  coutJour?: number;         // coût interne imputé au chantier, € HT / jour (table à part, responsable)
  coutFixeAn?: number;       // assurance, crédit-bail ou amortissement, € HT / an (table à part, responsable)
  echeances: Partial<Record<CleEcheance, string>>; // dates AAAA-MM-JJ
  entretienCompteur?: number; // prochaine révision à X km / h
  actif: boolean;
  note?: string;
  updated_at?: string;
  supprime?: boolean;
};

export type TypeEvenement = 'plein' | 'releve' | 'entretien' | 'reparation' | 'panne' | 'controle';
export const EVENEMENTS: Record<TypeEvenement, string> = {
  plein: 'Plein de carburant',
  releve: 'Relevé de compteur',
  entretien: 'Entretien / révision',
  reparation: 'Réparation',
  panne: 'Panne / problème',
  controle: 'Contrôle réglementaire',
};

export type Evenement = {
  id: string;
  vehicule_id: string;
  date: string;
  type: TypeEvenement;
  compteur?: number;
  litres?: number;
  montant?: number;   // € HT
  chantier_id?: string | null;
  note?: string;
  photos?: string[];
  resolu?: boolean;   // pour les pannes
  auteur?: string;
  saisi_le?: string;  // heure d'enregistrement sur le téléphone (départage deux relevés du même jour)
  updated_at?: string;
  supprime?: boolean;
};

export const unite = (v: Pick<Vehicule, 'compteur'>) => (v.compteur === 'h' ? 'h' : 'km');

/**
 * Compteur actuel : le relevé le plus récent du carnet (par date, puis par heure d'enregistrement),
 * sinon celui de la fiche. Le plus récent et non le plus grand : une erreur de saisie trop haute
 * se corrige en saisissant le bon relevé.
 */
export function compteurActuel(v: Vehicule, journal: Evenement[]): number | null {
  const releves = journal
    .filter(e => e.vehicule_id === v.id && !e.supprime && e.compteur != null && String(e.compteur) !== '')
    .sort((a, b) => b.date.localeCompare(a.date) || (b.saisi_le ?? b.updated_at ?? '').localeCompare(a.saisi_le ?? a.updated_at ?? ''));
  if (releves.length) return num(releves[0].compteur);
  return v.compteurInitial != null ? num(v.compteurInitial) : null;
}

const JOUR = 86400000;
const jours = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / JOUR);
export const SEUIL_JOURS = 30;
export const seuilCompteur = (v: Pick<Vehicule, 'compteur'>) => (v.compteur === 'h' ? 50 : 1000);

export type Alerte = {
  vehicule: Vehicule;
  cle: CleEcheance | 'panne';
  libelle: string;
  etat: 'depasse' | 'bientot';
  detail: string;
  tri: number; // plus petit = plus urgent
  jours?: number; // jours restants avant une échéance datée (négatif = dépassée)
  date?: string;  // date de la panne signalée
};

/** Échéances dépassées ou à moins de 30 jours (ou 1 000 km / 50 h), et pannes non résolues. */
export function alertes(vehicules: Vehicule[], journal: Evenement[], auj: string): Alerte[] {
  const res: Alerte[] = [];
  for (const v of vehicules) {
    if (!v.actif) continue;
    for (const ech of ECHEANCES) {
      const d = v.echeances?.[ech.cle];
      if (!d) continue;
      const n = jours(auj, d);
      if (n < 0) res.push({ vehicule: v, cle: ech.cle, libelle: ech.libelle, etat: 'depasse', detail: `dépassé depuis ${-n} jour${n < -1 ? 's' : ''}`, tri: n, jours: n });
      else if (n <= SEUIL_JOURS) res.push({ vehicule: v, cle: ech.cle, libelle: ech.libelle, etat: 'bientot', detail: n === 0 ? "aujourd'hui" : `dans ${n} jour${n > 1 ? 's' : ''}`, tri: n, jours: n });
    }
    if (v.entretienCompteur) {
      const c = compteurActuel(v, journal);
      if (c != null) {
        const reste = num(v.entretienCompteur) - c, u = unite(v);
        const f = (x: number) => x.toLocaleString('fr-FR');
        if (reste <= 0) res.push({ vehicule: v, cle: 'entretien', libelle: 'Révision', etat: 'depasse', detail: `prévue à ${f(num(v.entretienCompteur))} ${u}, compteur ${f(c)} ${u}`, tri: -1 });
        else if (reste <= seuilCompteur(v)) res.push({ vehicule: v, cle: 'entretien', libelle: 'Révision', etat: 'bientot', detail: `dans ${f(reste)} ${u}`, tri: 10 });
      }
    }
    for (const e of journal) {
      if (e.vehicule_id === v.id && e.type === 'panne' && !e.resolu) {
        res.push({ vehicule: v, cle: 'panne', libelle: 'Panne signalée', etat: 'depasse', detail: e.note?.trim() || `le ${e.date.split('-').reverse().join('/')}`, tri: -1000, date: e.date });
      }
    }
  }
  return res.sort((a, b) => a.tri - b.tri || a.vehicule.nom.localeCompare(b.vehicule.nom));
}

/** Consommation moyenne entre le premier et le dernier plein ayant un compteur : L/100 km ou L/h. */
export function consommation(v: Vehicule, journal: Evenement[]): number | null {
  const pleins = journal
    .filter(e => e.vehicule_id === v.id && e.type === 'plein' && e.compteur != null && num(e.litres) > 0)
    .sort((a, b) => num(a.compteur) - num(b.compteur));
  if (pleins.length < 2) return null;
  const dist = num(pleins[pleins.length - 1].compteur) - num(pleins[0].compteur);
  if (dist <= 0) return null;
  const litres = pleins.slice(1).reduce((t, e) => t + num(e.litres), 0);
  return v.compteur === 'h' ? litres / dist : (litres / dist) * 100;
}

export type Couts = { carburant: number; litres: number; entretien: number; total: number };

/** Dépenses du carnet sur une période (dates incluses, AAAA-MM-JJ). */
export function couts(journal: Evenement[], vehiculeId: string | null, du: string, au: string): Couts {
  const r: Couts = { carburant: 0, litres: 0, entretien: 0, total: 0 };
  for (const e of journal) {
    if ((vehiculeId && e.vehicule_id !== vehiculeId) || e.date < du || e.date > au) continue;
    if (e.type === 'plein') { r.carburant += num(e.montant); r.litres += num(e.litres); }
    else r.entretien += num(e.montant);
  }
  r.total = r.carburant + r.entretien;
  return r;
}

/** Prochaine échéance datée d'un véhicule (pour l'afficher dans la liste). */
export function prochaineEcheance(v: Vehicule): { libelle: string; date: string } | null {
  let best: { libelle: string; date: string } | null = null;
  for (const ech of ECHEANCES) {
    const d = v.echeances?.[ech.cle];
    if (d && (!best || d < best.date)) best = { libelle: ech.libelle, date: d };
  }
  return best;
}

export const LOUEUR_PARC = 'RBTP65 (parc)';

/** Jours où une échéance à venir est rappelée : 30, 15, 7, 3 et 1 jour(s) avant, puis le jour même. */
export const PALIERS = [30, 15, 7, 3, 1, 0];

/**
 * Ligne « flotte » du rappel de 16 h 30, ou null s'il n'y a rien de neuf.
 * Pour ne pas répéter la même chose tous les jours :
 * - une échéance à venir est rappelée seulement aux paliers (30, 15, 7, 3, 1 jour(s) avant, et le jour même) ;
 * - une panne est signalée le jour où elle est notée ;
 * - le lundi, récapitulatif de tout ce qui est dépassé, des pannes en cours et des révisions proches.
 */
export function messageFlotte(liste: Alerte[], auj: string, lundi: boolean): string | null {
  const retenues = liste.filter(a => {
    if (a.cle === 'panne') return lundi || a.date === auj;
    if (a.jours == null) return lundi; // révision au compteur
    if (a.jours < 0) return lundi;
    return PALIERS.includes(a.jours);
  });
  if (!retenues.length) return null;
  const court = (a: Alerte) => a.cle === 'panne'
    ? `${a.vehicule.nom} en panne${a.date === auj ? ' (signalée aujourd\'hui)' : ''}`
    : `${a.vehicule.nom} : ${a.libelle} ${a.detail}`;
  const max = 3;
  const lignes = retenues.slice(0, max).map(court);
  if (retenues.length > max) lignes.push(`et ${retenues.length - max} autre${retenues.length - max > 1 ? 's' : ''}`);
  return `Flotte : ${lignes.join(' ; ')}.`;
}

export type Rentabilite = {
  jours: number;          // jours imputés aux chantiers (saisies « Location » de cet engin)
  recettes: number;       // montant imputé aux chantiers
  carburant: number; entretien: number; fixe: number; depenses: number;
  resultat: number;       // recettes − dépenses
  coutReelJour: number | null; // dépenses / jours imputés
  utilisation: number | null;  // jours imputés / jours ouvrés de la période (≈ 5 jours sur 7)
};

/** Ce que l'engin a « facturé » aux chantiers face à ce qu'il a coûté, sur une période (dates incluses). */
export function rentabilite(v: Vehicule, journal: Evenement[], saisies: Saisie[], du: string, au: string): Rentabilite {
  let jours = 0, recettes = 0;
  for (const s of saisies) {
    if (s.supprime || s.type !== 'loc' || s.vehicule !== v.id || s.date < du || s.date > au) continue;
    jours += joursLocation(s); recettes += cout(s);
  }
  const c = couts(journal, v.id, du, au);
  const nbJours = Math.max(0, (Date.parse(au + 'T12:00:00Z') - Date.parse(du + 'T12:00:00Z')) / 86400000 + 1);
  const fixe = num(v.coutFixeAn) * nbJours / 365;
  const depenses = c.carburant + c.entretien + fixe;
  const r2 = (x: number) => Math.round(x * 100) / 100;
  return {
    jours: r2(jours), recettes: r2(recettes), carburant: r2(c.carburant), entretien: r2(c.entretien), fixe: r2(fixe), depenses: r2(depenses),
    resultat: r2(recettes - depenses), coutReelJour: jours > 0 ? r2(depenses / jours) : null,
    utilisation: nbJours >= 7 ? Math.round((jours / (nbJours * 5 / 7)) * 100) / 100 : null,
  };
}
