// Reprise des données de la version web (artifact Claude) vers Supabase.
// Usage : npm run import:artifact -- <dossier>
// Le dossier contient : chantiers.json, saisies.json (tableaux de { id, ...champs }),
// éventuellement reglages.json et un sous-dossier catalogue/ (un fichier <id>.json par article).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import { clientAdmin, envoyer } from './_commun.mjs';

const dossier = process.argv[2] ?? 'data';
const lire = (f) => JSON.parse(readFileSync(join(dossier, f), 'utf8'));
const sb = clientAdmin();
const nombre = (v) => (v === '' || v == null || isNaN(Number(v)) ? null : Number(v));

if (existsSync(join(dossier, 'reglages.json'))) {
  const r = lire('reglages.json');
  delete r.id; delete r.version; delete r.maj;
  await envoyer(sb, 'reglages', [{ id: 1, data: r }]);
}

if (existsSync(join(dossier, 'catalogue'))) {
  const lignes = readdirSync(join(dossier, 'catalogue')).filter((f) => f.endsWith('.json')).map((f) => {
    const a = JSON.parse(readFileSync(join(dossier, 'catalogue', f), 'utf8'));
    return { id: a.id ?? basename(f, '.json'), nom: a.nom, ref: a.ref ?? '', unite: a.unite ?? '', prix: Number(a.prix) || 0,
      fournisseur: a.fournisseur ?? '', ptype: a.ptype ?? null, kind: a.kind === 'loc' ? 'loc' : 'mat', supprime: false };
  });
  await envoyer(sb, 'catalogue', lignes);
}

const chantiers = existsSync(join(dossier, 'chantiers.json')) ? lire('chantiers.json') : [];
await envoyer(sb, 'chantiers', chantiers.map((c) => ({
  id: c.id, nom: c.nom || 'Sans nom', client: c.client ?? null, ville: c.ville ?? null, adresse: c.adresse ?? null,
  km: nombre(c.km), km_force: Boolean(c.km_force ?? c.kmForce), lat: nombre(c.lat), lon: nombre(c.lon),
  statut: c.statut === 'terminé' ? 'terminé' : 'en cours', supprime: false,
})));

const ids = new Set(chantiers.map((c) => c.id));
const saisies = existsSync(join(dossier, 'saisies.json')) ? lire('saisies.json') : [];
const orphelines = saisies.filter((s) => !ids.has(s.chantier_id ?? s.chantier));
if (orphelines.length) console.warn(`${orphelines.length} saisie(s) ignorée(s) : chantier introuvable`);
await envoyer(sb, 'saisies', saisies.filter((s) => ids.has(s.chantier_id ?? s.chantier)).map((s) => {
  const { id, chantier_id, chantier, type, date, ts, modif, sync, updated_at, ...data } = s;
  return { id, chantier_id: chantier_id ?? chantier, type, date, data, supprime: false };
}));
