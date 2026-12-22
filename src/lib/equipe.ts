// Saisie des heures de toute l'équipe en une fois : qui peut être pointé, et les saisies à créer.
import {
  heuresTravaillees, minutes, montantsZone, num, panierDu, zoneOf,
  type Chantier, type Reglages, type Saisie,
} from './calc';

export type Personne = {
  cle: string;              // usr_… pour un salarié Costructor, sinon « nom:<nom> »
  nom: string;
  statut: 'Salarié' | 'Intérimaire';
  costructor_user?: string;
  agence?: string;
  coef?: number;
  taux?: number;
};

type Membre = { id: string; prenom: string; nom: string };
const nomMembre = (m: Membre) => `${m.prenom} ${m.nom}`.trim();
const recente = (a: Saisie, b: Saisie) => (b.date + (b.updated_at ?? '')).localeCompare(a.date + (a.updated_at ?? ''));

/** Salariés Costructor, puis intérimaires et autres personnes pointées dans l'application depuis `depuis`. */
export function personnesConnues(equipe: Membre[], saisies: Saisie[], depuis: string): Personne[] {
  const mo = saisies.filter(s => s.type === 'mo' && !s.supprime).sort(recente);
  const res: Personne[] = equipe.map(m => {
    const der = mo.find(s => s.costructor_user === m.id) ?? mo.find(s => s.salarie === nomMembre(m));
    return { cle: m.id, nom: nomMembre(m), statut: 'Salarié', costructor_user: m.id, taux: der?.taux };
  });
  const vus = new Set(res.map(p => p.nom.toLowerCase()));
  for (const s of mo) {
    const nom = (s.salarie ?? '').trim();
    if (!nom || s.date < depuis || s.costructor_user || vus.has(nom.toLowerCase())) continue;
    vus.add(nom.toLowerCase());
    res.push({
      cle: 'nom:' + nom, nom, statut: s.statut === 'Intérimaire' ? 'Intérimaire' : 'Salarié',
      agence: s.agence, coef: s.coef, taux: s.taux,
    });
  }
  return res;
}

/** Personnes pointées sur ce chantier le dernier jour travaillé avant `date` (pour pré-cocher). */
export function equipeHabituelle(saisies: Saisie[], chantierId: string, date: string, personnes: Personne[]): string[] {
  const avant = saisies.filter(s => s.type === 'mo' && !s.supprime && s.chantier_id === chantierId && s.date < date);
  const jour = avant.reduce((m, s) => (s.date > m ? s.date : m), '');
  if (!jour) return [];
  const ce = avant.filter(s => s.date === jour);
  return personnes.filter(p => ce.some(s => (p.costructor_user && s.costructor_user === p.costructor_user) || s.salarie === p.nom)).map(p => p.cle);
}

export type Commun = { date: string; debut: string; fin: string; pause: number; tache?: string };
export type Choisi = { personne: Personne; fin?: string; heures?: number };

/** Une saisie « heures » par personne, avec zone, panier et indemnités comme une saisie à l'unité. */
export function saisiesEquipe(chantier: Chantier, reglages: Reglages, commun: Commun, choisis: Choisi[]): Omit<Saisie, 'id'>[] {
  const zone = chantier.km != null ? zoneOf(chantier.km) : null;
  const m = montantsZone(reglages, zone);
  return choisis.map(({ personne: p, fin, heures }) => {
    const f = fin && minutes(fin) != null ? fin : commun.fin;
    const h = heures != null && heures > 0 ? heures : heuresTravaillees(commun.debut, f, commun.pause) ?? 0;
    const s: Omit<Saisie, 'id'> = {
      chantier_id: chantier.id, type: 'mo', date: commun.date,
      statut: p.statut, salarie: p.nom,
      debut: commun.debut, fin: f, pause: commun.pause, heures: h,
      panier: panierDu(f, reglages.panierHeure),
      zone, km: chantier.km ?? null, panierMt: reglages.panier, trajetMt: m.trajet, transportMt: m.transport,
    };
    if (commun.tache) s.tache = commun.tache;
    if (p.taux != null && num(p.taux) > 0) s.taux = num(p.taux);
    if (p.statut === 'Intérimaire') { if (p.agence) s.agence = p.agence; if (p.coef) s.coef = num(p.coef); }
    else if (p.costructor_user) s.costructor_user = p.costructor_user;
    return s;
  });
}

/** Heures déjà saisies ce jour-là pour cette personne (tous chantiers), pour éviter les doublons. */
export function dejaSaisi(saisies: Saisie[], p: Personne, date: string): number {
  return saisies
    .filter(s => s.type === 'mo' && !s.supprime && s.date === date && ((p.costructor_user && s.costructor_user === p.costructor_user) || s.salarie === p.nom))
    .reduce((t, s) => t + num(s.heures), 0);
}
