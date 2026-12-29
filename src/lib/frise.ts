// Frise de la journée sur l'accueil : qui est sur le chantier, de quelle heure à quelle heure.
import { num, type Saisie } from './calc.ts';

export type LigneFrise = { nom: string; heures: number; interim: boolean; prevu: boolean; plages: { debut: number; fin: number }[] };
export type Frise = { de: number; a: number; lignes: LigneFrise[] };

/** « 07:30 » → 7.5 ; null si l'heure est absente ou incorrecte. */
export function heureDecimale(t?: string): number | null {
  const m = /^(\d{1,2})[:h](\d{2})$/.exec((t ?? '').trim());
  if (!m) return null;
  const h = Number(m[1]) + Number(m[2]) / 60;
  return h <= 24 ? h : null;
}

/** Personnes pointées, puis personnes prévues au planning et pas encore pointées. La règle va de 7 h à 18 h, élargie si besoin. */
export function friseDuJour(saisies: Saisie[], chantierId: string, date: string, prevus: string[] = []): Frise {
  const lignes: LigneFrise[] = [];
  for (const s of saisies) {
    if (s.supprime || s.type !== 'mo' || s.chantier_id !== chantierId || s.date !== date) continue;
    const nom = s.salarie ?? '?';
    let l = lignes.find(x => x.nom === nom);
    if (!l) { l = { nom, heures: 0, interim: s.statut === 'Intérimaire', prevu: false, plages: [] }; lignes.push(l); }
    l.heures += num(s.heures);
    const debut = heureDecimale(s.debut), fin = heureDecimale(s.fin);
    if (debut != null && fin != null && fin > debut) l.plages.push({ debut, fin });
  }
  lignes.sort((a, b) => a.nom.localeCompare(b.nom));
  for (const nom of prevus) if (!lignes.some(l => l.nom === nom)) lignes.push({ nom, heures: 0, interim: false, prevu: true, plages: [] });
  const bornes = lignes.flatMap(l => l.plages);
  return { de: Math.floor(Math.min(7, ...bornes.map(p => p.debut))), a: Math.ceil(Math.max(18, ...bornes.map(p => p.fin))), lignes };
}
