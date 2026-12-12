// Communes des Hautes-Pyrénées et départements voisins (64, 32, 31) : [nom, département, latitude, longitude].
import data from '../data/communes.json';

export type Commune = [string, string, number, number];
export const COMMUNES = data as Commune[];
export const libelle = (c: Commune) => `${c[0]} (${c[1]})`;

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export function trouverCommune(saisie: string): Commune | null {
  const n = norm(saisie);
  if (!n) return null;
  return COMMUNES.find(c => norm(libelle(c)) === n) ?? COMMUNES.find(c => norm(c[0]) === n) ?? null;
}

export function chercherCommunes(saisie: string, max = 8): Commune[] {
  const n = norm(saisie);
  if (n.length < 2) return [];
  const debut = COMMUNES.filter(c => norm(c[0]).startsWith(n));
  const dedans = COMMUNES.filter(c => !norm(c[0]).startsWith(n) && norm(c[0]).includes(n));
  return [...debut, ...dedans].slice(0, max);
}
