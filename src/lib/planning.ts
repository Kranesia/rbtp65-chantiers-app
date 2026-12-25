// Planning des équipes et des engins : une affectation = un chantier, un jour, une heure de rendez-vous,
// des personnes (salariés Costructor, intérimaires…) et des véhicules / engins de la flotte.
// Sert aussi au rappel de 16 h 30 côté serveur (Deno) : imports avec l'extension .ts explicite.

export type PersonnePlanning = { cle: string; nom: string; statut?: 'Salarié' | 'Intérimaire'; agence?: string; coef?: number; taux?: number };

export type Affectation = {
  id: string;
  date: string;               // AAAA-MM-JJ
  chantier_id: string;
  debut?: string;             // heure de rendez-vous, ex. 07:30
  personnes: PersonnePlanning[];
  vehicules: string[];        // id des véhicules / engins de la flotte
  note?: string;
  auteur?: string;
  updated_at?: string;
  supprime?: boolean;
};

const ajouter = (ymd: string, j: number) => { const d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + j); return d.toISOString().slice(0, 10); };
export const lundiDe = (ymd: string) => { const d = new Date(ymd + 'T12:00:00Z'); return ajouter(ymd, -((d.getUTCDay() + 6) % 7)); };
export const jourSemaineIndex = (ymd: string) => (new Date(ymd + 'T12:00:00Z').getUTCDay() + 6) % 7; // lundi = 0
export const JOURS_COURTS = ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.'];
export const JOURS_LONGS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
export { ajouter as decalerJour };

/** Jours ouvrés de la semaine (lundi → vendredi, ou samedi inclus). */
export const joursSemaine = (lundi: string, samedi = false) => Array.from({ length: samedi ? 6 : 5 }, (_, i) => ajouter(lundi, i));

/** Prochain jour travaillé après `ymd` (le vendredi → lundi). */
export function prochainJourOuvre(ymd: string): string {
  let d = ajouter(ymd, 1);
  while (jourSemaineIndex(d) >= 5) d = ajouter(d, 1);
  return d;
}

export const actives = (l: Affectation[]) => l.filter(a => !a.supprime);
export const duJour = (l: Affectation[], date: string) => actives(l).filter(a => a.date === date);

export type Conflit = { date: string; type: 'personne' | 'vehicule'; cle: string; nom: string; chantiers: string[] };

/** Une même personne ou un même véhicule affecté à plusieurs chantiers le même jour. */
export function conflits(l: Affectation[], nomVehicule: (id: string) => string = id => id): Conflit[] {
  const parJour = new Map<string, Affectation[]>();
  for (const a of actives(l)) { if (!parJour.has(a.date)) parJour.set(a.date, []); parJour.get(a.date)!.push(a); }
  const res: Conflit[] = [];
  for (const [date, as] of parJour) {
    const p = new Map<string, { nom: string; ch: Set<string> }>(), v = new Map<string, Set<string>>();
    for (const a of as) {
      for (const x of a.personnes) { if (!p.has(x.cle)) p.set(x.cle, { nom: x.nom, ch: new Set() }); p.get(x.cle)!.ch.add(a.chantier_id); }
      for (const id of a.vehicules) { if (!v.has(id)) v.set(id, new Set()); v.get(id)!.add(a.chantier_id); }
    }
    for (const [cle, x] of p) if (x.ch.size > 1) res.push({ date, type: 'personne', cle, nom: x.nom, chantiers: [...x.ch] });
    for (const [id, ch] of v) if (ch.size > 1) res.push({ date, type: 'vehicule', cle: id, nom: nomVehicule(id), chantiers: [...ch] });
  }
  return res.sort((a, b) => a.date.localeCompare(b.date) || a.nom.localeCompare(b.nom));
}

/** Personnes connues sans affectation ce jour-là. */
export function nonPlanifies<P extends { cle: string }>(personnes: P[], l: Affectation[], date: string): P[] {
  const pris = new Set(duJour(l, date).flatMap(a => a.personnes.map(p => p.cle)));
  return personnes.filter(p => !pris.has(p.cle));
}

/** Copie des affectations d'un jour (ou d'une semaine) vers d'autres dates, sans écraser ce qui existe déjà pour le même chantier. */
export function copier(l: Affectation[], depuis: string[], vers: (date: string) => string, nouvelId: () => string): Affectation[] {
  const existants = new Set(actives(l).map(a => `${a.date}|${a.chantier_id}`));
  const res: Affectation[] = [];
  for (const a of actives(l).filter(x => depuis.includes(x.date))) {
    const d = vers(a.date);
    if (existants.has(`${d}|${a.chantier_id}`)) continue;
    existants.add(`${d}|${a.chantier_id}`);
    const { updated_at: _u, ...reste } = a;
    res.push({ ...reste, id: nouvelId(), date: d });
  }
  return res;
}

/** Affectation d'une personne ce jour-là (par clé usr_… ou par nom). */
export function affectationDe(l: Affectation[], date: string, cles: string[], nom?: string): Affectation | undefined {
  const n = (nom ?? '').trim().toLowerCase();
  return duJour(l, date).find(a => a.personnes.some(p => cles.includes(p.cle) || (!!n && p.nom.trim().toLowerCase() === n)));
}

const dateCourte = (ymd: string) => `${JOURS_LONGS[jourSemaineIndex(ymd)]} ${Number(ymd.slice(8, 10))}/${ymd.slice(5, 7)}`;

/** Ligne du rappel de la veille pour une personne : « Demain (mardi 15/12) : Les Pins à 7 h 30, avec le Camion 6x4. » */
export function messagePersonne(a: Affectation | undefined, date: string, nomChantier: (id: string) => string, nomVehicule: (id: string) => string): string | null {
  if (!a) return null;
  const v = a.vehicules.map(nomVehicule).filter(Boolean);
  return `Planning ${dateCourte(date)} : ${nomChantier(a.chantier_id)}${a.debut ? ` à ${a.debut.replace(':', ' h ')}` : ''}${v.length ? `, avec ${v.join(', ')}` : ''}${a.note ? ` (${a.note})` : ''}.`;
}

/** Ligne du rappel pour le responsable : chantiers planifiés, conflits, salariés sans affectation. */
export function messageResponsable(l: Affectation[], date: string, salaries: { cle: string; nom: string }[], nomVehicule: (id: string) => string): string | null {
  const jour = duJour(l, date);
  if (!jour.length) return `Planning ${dateCourte(date)} : rien n'est planifié.`;
  const c = conflits(jour, nomVehicule);
  const libres = nonPlanifies(salaries, jour, date);
  const morceaux = [`${jour.length} chantier${jour.length > 1 ? 's' : ''}, ${new Set(jour.flatMap(a => a.personnes.map(p => p.cle))).size} personne(s)`];
  if (c.length) morceaux.push(`${c.length} conflit${c.length > 1 ? 's' : ''} (${c.slice(0, 2).map(x => x.nom).join(', ')})`);
  if (libres.length) morceaux.push(`sans affectation : ${libres.slice(0, 3).map(x => x.nom).join(', ')}${libres.length > 3 ? '…' : ''}`);
  return `Planning ${dateCourte(date)} : ${morceaux.join(' · ')}.`;
}
