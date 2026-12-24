// Règles métier partagées : zones, coûts, heures, paniers.
// Aucune dépendance React Native ici, pour pouvoir les tester simplement.

export type TypeSaisie = 'mat' | 'mo' | 'loc';

/** Poste du budget d'un devis Costructor (prix d'achat). */
export type PosteBudget = { cle: string; nom: string; type: 'supply' | 'material' | 'workforce' | 'subcontract' | 'autre'; unite: string; qte: number; prix: number };

export type Chantier = {
  id: string;
  nom: string;
  client?: string;
  ville?: string;
  adresse?: string;
  km?: number | null;
  km_force?: boolean;
  lat?: number | null;
  lon?: number | null;
  statut: 'en cours' | 'terminé';
  costructor_id?: string | null; // chantier Costructor relié (posé par la synchro de nuit)
  devis_id?: string | null; // devis Costructor servant de budget
  updated_at?: string;
  supprime?: boolean;
};

export type Saisie = {
  id: string;
  chantier_id: string;
  type: TypeSaisie;
  date: string; // AAAA-MM-JJ
  // matériaux
  designation?: string; qte?: number; unite?: string; pu?: number; fournisseur?: string; bon?: string; produit?: string | null;
  // heures
  statut?: 'Salarié' | 'Intérimaire'; salarie?: string; agence?: string; coef?: number;
  debut?: string; fin?: string; pause?: number; heures?: number; tache?: string; taux?: number;
  costructor_user?: string; // salarié Costructor (usr_…) pour l'envoi des pointages
  panier?: boolean; zone?: string | null; km?: number | null; panierMt?: number; trajetMt?: number; transportMt?: number;
  // location
  materiel?: string; vehicule?: string; loueur?: string; duree?: number; lunite?: string; transport?: number; chauffeur?: boolean;
  note?: string;
  photos?: string[]; // chemins dans le stockage (ex. photo du bon de livraison)
  valide?: { par: string; le: string }; // heures validées par le responsable (avant envoi à Costructor)
  stock_mouvement?: string; // saisie créée par une sortie ou un retour de stock
  updated_at?: string;
  supprime?: boolean;
};

export type Article = {
  id: string; nom: string; ref?: string; unite?: string; prix?: number;
  fournisseur?: string; ptype?: string; kind: 'mat' | 'loc';
};

export type ZoneMontants = { trajet: number; transport: number };
export type Reglages = {
  depart: { nom: string; dep: string; lat: number; lon: number };
  panier: number;
  panierHeure: string;
  zones: Record<string, ZoneMontants>;
  agences: { nom: string; coef: number; email?: string }[];
  emailComptable?: string;
  validationHeures?: boolean; // si vrai, seules les heures validées partent dans Costructor
};

// Zones des travaux publics, cercles concentriques à vol d'oiseau depuis le siège / dépôt.
export const ZONES: [string, number, number][] = [
  ['1', 0, 10], ['2', 10, 20], ['3', 20, 30], ['4', 30, 40], ['5', 40, 50],
];

// Barème Occitanie 2026, ouvriers des travaux publics (IDCC 1702), accord régional du 8 décembre 2025.
// À vérifier chaque année avec la FRTP Occitanie.
export const BAREME_TP_OCCITANIE_2026: Pick<Reglages, 'panier' | 'zones'> = {
  panier: 14.1,
  zones: {
    '1': { trajet: 2.2, transport: 3.63 },
    '2': { trajet: 4.37, transport: 7.25 },
    '3': { trajet: 5.72, transport: 10.86 },
    '4': { trajet: 7.49, transport: 14.49 },
    '5': { trajet: 9.45, transport: 18.09 },
  },
};

export const REGLAGES_DEFAUT: Reglages = {
  depart: { nom: 'Lourdes', dep: '65', lat: 43.1075, lon: -0.077 },
  panierHeure: '14:00',
  agences: [],
  ...BAREME_TP_OCCITANIE_2026,
};

export const num = (v: unknown): number => {
  const x = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(x) ? x : 0;
};

export function zoneOf(km: number | null | undefined): string | null {
  if (km == null || Number.isNaN(km)) return null;
  for (const [z, , b] of ZONES) if (km < b) return z;
  return 'GD';
}

export const zoneLabel = (z: string | null | undefined) =>
  z === 'GD' ? 'Grand déplacement (+50 km)' : z ? `Zone ${z}` : '—';

/** Distance à vol d'oiseau en km (formule de haversine). */
export function distanceKm(a: [number, number], b: [number, number]): number {
  const r = Math.PI / 180;
  const dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}

/** "07:30" -> 450 minutes ; null si invalide. */
export function minutes(hhmm?: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm ?? '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export function heuresTravaillees(debut?: string, fin?: string, pause = 0): number | null {
  const a = minutes(debut), b = minutes(fin);
  if (a == null || b == null || b <= a) return null;
  return Math.round(Math.max(0, (b - a) / 60 - pause) * 100) / 100;
}

/** Panier dû si la journée se termine après l'heure limite (14 h par défaut). */
export function panierDu(fin?: string, limite = '14:00'): boolean {
  const b = minutes(fin), l = minutes(limite) ?? 840;
  return b != null && b > l;
}

export function montantsZone(reglages: Reglages, zone: string | null): ZoneMontants {
  const z = zone ? reglages.zones[zone] : undefined;
  return { trajet: num(z?.trajet), transport: num(z?.transport) };
}

export const coefficient = (s: Saisie) =>
  s.statut === 'Intérimaire' && num(s.coef) > 0 ? num(s.coef) : 1;

/** Coût HT d'une saisie. Intérimaire : brut × coefficient agence × heures ; indemnités sans coefficient. */
export function cout(s: Saisie): number {
  switch (s.type) {
    case 'mat': return num(s.qte) * num(s.pu);
    case 'mo':
      return num(s.heures) * num(s.taux) * coefficient(s)
        + (s.panier ? num(s.panierMt) : 0) + num(s.trajetMt) + num(s.transportMt);
    case 'loc': return num(s.duree) * num(s.pu) + num(s.transport);
    default: return 0;
  }
}

/** Classe un produit Costructor : location (unité jour/semaine/mois) ou matériau. */
export function kindOfProduct(type: string, unitSymbol: string): 'mat' | 'loc' {
  if (['j', 'SEM', 'mois', 'h'].includes(unitSymbol)) return 'loc';
  if (type === 'material' && unitSymbol === 'Forfait') return 'loc';
  return 'mat';
}

export const PRESTATION = /^(pose|tranchée|décapage)\b/i;

export const fmtEuro = (v: number) =>
  v.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
export const fmtNum = (v: number, d = 2) =>
  v.toLocaleString('fr-FR', { maximumFractionDigits: d });

export const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => ymd(new Date());
export const fmtDate = (s?: string) => {
  if (!s) return '';
  const [y, m, d] = s.split('-');
  return `${d}/${m}/${y}`;
};
