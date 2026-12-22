// Validation des heures par le responsable avant leur envoi dans Costructor.
import { num, type Saisie } from './calc';

type Qui = { nom: string; role?: string } | undefined;

const contenu = (s: Saisie) => {
  const { updated_at: _u, valide: _v, ...reste } = s;
  return JSON.stringify(Object.keys(reste).sort().map(k => [k, (reste as Record<string, unknown>)[k]]));
};

/**
 * Statut de validation à enregistrer avec une saisie d'heures :
 * - saisie ou modifiée par le responsable : validée d'office ;
 * - modifiée par un chef après validation : la validation tombe (à revalider) ;
 * - sinon on garde ce qui était.
 */
export function avecValidation(s: Saisie, ancien: Saisie | undefined, qui: Qui, maintenant = new Date().toISOString()): Saisie {
  if (s.type !== 'mo') return s;
  if (qui?.role === 'admin') return { ...s, valide: ancien?.valide && ancien && contenu(ancien) === contenu(s) ? ancien.valide : { par: qui.nom, le: maintenant } };
  if (ancien?.valide && contenu(ancien) === contenu(s)) return { ...s, valide: ancien.valide };
  const { valide: _v, ...sans } = s;
  return sans;
}

export const aValider = (saisies: Saisie[]) => saisies.filter(s => s.type === 'mo' && !s.supprime && !s.valide);

export type GroupePersonne = { nom: string; statut: string; saisies: Saisie[]; heures: number; aValider: number };

/** Saisies d'heures d'une période, regroupées par personne (les personnes avec des heures à valider d'abord). */
export function parPersonne(saisies: Saisie[], du: string, au: string): GroupePersonne[] {
  const g = new Map<string, GroupePersonne>();
  for (const s of saisies) {
    if (s.type !== 'mo' || s.supprime || s.date < du || s.date > au) continue;
    const cle = s.costructor_user || (s.salarie ?? '?').trim().toLowerCase();
    if (!g.has(cle)) g.set(cle, { nom: s.salarie ?? '?', statut: s.statut ?? 'Salarié', saisies: [], heures: 0, aValider: 0 });
    const x = g.get(cle)!;
    x.saisies.push(s); x.heures += num(s.heures); if (!s.valide) x.aValider++;
  }
  const res = [...g.values()];
  for (const x of res) x.saisies.sort((a, b) => a.date.localeCompare(b.date) || (a.debut ?? '').localeCompare(b.debut ?? ''));
  return res.sort((a, b) => Number(b.aValider > 0) - Number(a.aValider > 0) || a.nom.localeCompare(b.nom));
}
