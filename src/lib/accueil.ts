// Chiffres de l'écran d'accueil : heures par semaine, journée d'un chantier, chantiers en cours.
import { cout, num, type Chantier, type Saisie } from './calc';
import { comparer } from './budget';
import type { Devis } from './store';

const ajouter = (ymd: string, j: number) => { const d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + j); return d.toISOString().slice(0, 10); };
export const lundi = (ymd: string) => { const d = new Date(ymd + 'T12:00:00Z'); return ajouter(ymd, -((d.getUTCDay() + 6) % 7)); };

/** Heures saisies par semaine sur les `n` dernières semaines (la plus ancienne d'abord). */
export function heuresParSemaine(saisies: Saisie[], auj: string, n = 8): { lundi: string; heures: number }[] {
  const l0 = lundi(auj);
  const res = Array.from({ length: n }, (_, i) => ({ lundi: ajouter(l0, -7 * (n - 1 - i)), heures: 0 }));
  const debut = res[0].lundi;
  for (const s of saisies) {
    if (s.type !== 'mo' || s.supprime || s.date < debut || s.date > ajouter(l0, 6)) continue;
    const k = res.find(x => x.lundi === lundi(s.date));
    if (k) k.heures += num(s.heures);
  }
  return res.map(x => ({ ...x, heures: Math.round(x.heures * 10) / 10 }));
}

export type Journee = { personnes: { nom: string; heures: number; interim: boolean }[]; heures: number; livraisons: number; locations: number; cout: number };

/** Ce qui a été saisi sur un chantier un jour donné. */
export function journee(saisies: Saisie[], chantierId: string, date: string): Journee {
  const j: Journee = { personnes: [], heures: 0, livraisons: 0, locations: 0, cout: 0 };
  for (const s of saisies) {
    if (s.supprime || s.chantier_id !== chantierId || s.date !== date) continue;
    j.cout += cout(s);
    if (s.type === 'mo') {
      const h = num(s.heures);
      j.heures += h;
      const p = j.personnes.find(x => x.nom === s.salarie);
      if (p) p.heures += h; else j.personnes.push({ nom: s.salarie ?? '?', heures: h, interim: s.statut === 'Intérimaire' });
    } else if (s.type === 'mat') j.livraisons++;
    else j.locations++;
  }
  j.personnes.sort((a, b) => a.nom.localeCompare(b.nom));
  return j;
}

export type ResumeChantier = { chantier: Chantier; heuresSemaine: number; coutTotal: number; consomme: number | null; margeProjetee: number | null };

/** Chantiers en cours : heures de la semaine, coût total, part du budget consommée (si devis relié). */
export function chantiersEnCours(chantiers: Chantier[], saisies: Saisie[], devis: Devis[], auj: string): ResumeChantier[] {
  const l0 = lundi(auj);
  return chantiers.filter(c => c.statut !== 'terminé' && !c.supprime).map(c => {
    const ss = saisies.filter(s => s.chantier_id === c.id && !s.supprime);
    const d = c.devis_id ? devis.find(x => x.id === c.devis_id) : undefined;
    const cmp = d?.budget?.length ? comparer(d.budget, ss, num(d.montant_ht)) : null;
    return {
      chantier: c,
      heuresSemaine: ss.filter(s => s.type === 'mo' && s.date >= l0).reduce((t, s) => t + num(s.heures), 0),
      coutTotal: ss.reduce((t, s) => t + cout(s), 0),
      consomme: cmp?.consomme ?? null,
      margeProjetee: cmp ? cmp.margeProjetee : null,
    };
  }).sort((a, b) => (b.consomme ?? -1) - (a.consomme ?? -1) || b.heuresSemaine - a.heuresSemaine);
}

/** « Bonjour » ou « Bonsoir » selon l'heure. */
export const salutation = (h = new Date().getHours()) => (h >= 18 ? 'Bonsoir' : 'Bonjour');
