// Met à jour le catalogue de prix à partir d'exports Costructor (réponses de l'outil product_list).
// Usage : npm run import:catalogue -- export1.json [export2.json ...]
// Chaque fichier contient soit { payload: { data: [...] } }, soit { data: [...] }, soit directement [...].
// Les articles absents des fichiers sont marqués supprimés (option --garder pour ne rien retirer).
import { readFileSync } from 'node:fs';
import { clientAdmin, envoyer, kindOfProduct, PRESTATION, texte } from './_commun.mjs';

const args = process.argv.slice(2);
const garder = args.includes('--garder');
const fichiers = args.filter((a) => !a.startsWith('--'));
if (!fichiers.length) { console.error('Indiquez au moins un fichier JSON exporté de Costructor.'); process.exit(1); }

const produits = new Map();
for (const f of fichiers) {
  const j = JSON.parse(readFileSync(f, 'utf8'));
  const liste = Array.isArray(j) ? j : j.payload?.data ?? j.data ?? [];
  for (const p of liste) produits.set(p.id, p);
}

const lignes = [];
for (const p of produits.values()) {
  const nom = texte(p.name);
  if (!p.id || !nom || PRESTATION.test(nom)) continue;
  const unite = p.unit?.symbol ?? '';
  lignes.push({
    id: p.id, nom, ref: p.reference ?? '', unite,
    prix: Number(p.buyPrice) || 0,
    fournisseur: p.supplier?.companyName ?? '',
    ptype: p.type, kind: kindOfProduct(p.type, unite), supprime: false,
  });
}

const sb = clientAdmin();
await envoyer(sb, 'catalogue', lignes);
if (!garder) {
  const { data, error } = await sb.from('catalogue').select('id').eq('supprime', false);
  if (error) throw error;
  const ids = new Set(lignes.map((l) => l.id));
  const retires = data.filter((r) => !ids.has(r.id)).map((r) => r.id);
  if (retires.length) {
    const { error: e } = await sb.from('catalogue').update({ supprime: true }).in('id', retires);
    if (e) throw e;
  }
  console.log(`${retires.length} article(s) retiré(s)`);
}
