// Synchronise le catalogue de l'application avec Costructor (fournitures « supply » et matériels « material »).
// Les pages de l'outil Costructor product_list sont lues depuis :
//   --auto        les résultats enregistrés par Claude Code (tool-results/*product_list*) des 12 dernières heures ;
//   <fichier>     un fichier JSON { items, data: [...] } ;
//   --lignes <f>  un fichier texte, une ligne par article : id | nom | référence | unité | prix d'achat | fournisseur | type
// Écrit dans Supabase via l'API de gestion (jeton fourni par le proxy de la session).
// Options : --essai (affiche les changements sans rien écrire).
import { readFileSync, readdirSync, statSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const PROJET = 'pfxaslhjaxwyyzvsurmi';
const PRESTATION = /^(pose|tranchée|décapage)\b/i;
const kind = (type, u) => (['j', 'SEM', 'mois', 'h'].includes(u) || (type === 'material' && u === 'Forfait') ? 'loc' : 'mat');
const texte = (v) => String(v ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

const args = process.argv.slice(2);
const essai = args.includes('--essai');

function sql(requete) {
  const f = join(tmpdir(), `sync-${process.pid}.json`);
  writeFileSync(f, JSON.stringify({ query: requete }));
  const out = execFileSync('curl', ['-s', '-m', '60', '-X', 'POST', `https://api.supabase.com/v1/projects/${PROJET}/database/query`,
    '-H', 'Content-Type: application/json', '--data-binary', `@${f}`], { encoding: 'utf8' });
  const r = JSON.parse(out);
  if (!Array.isArray(r)) throw new Error('Supabase : ' + out.slice(0, 300));
  return r;
}
const q = (v) => (v == null ? 'null' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

// 1. Lecture des pages Costructor
const fichiers = [];
const lignes = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--auto') {
    // Cherche les dossiers tool-results sous ~/.claude/projects (projet/session/tool-results).
    const parcourir = (d, n) => {
      if (n > 4 || !existsSync(d)) return;
      for (const f of readdirSync(d)) {
        const c = join(d, f);
        const st = statSync(c);
        if (st.isDirectory()) parcourir(c, n + 1);
        else if (/tool-results/.test(d) && Date.now() - st.mtimeMs < 12 * 3600e3) fichiers.push(c); // le contenu est vérifié plus bas
      }
    };
    parcourir(join(homedir(), '.claude', 'projects'), 0);
  } else if (args[i] === '--lignes') lignes.push(args[++i]);
  else if (!args[i].startsWith('--')) fichiers.push(args[i]);
}

const produits = new Map();
for (const f of fichiers) {
  let j;
  try { j = JSON.parse(readFileSync(f, 'utf8')); } catch { continue; }
  const page = j.payload ?? j;
  const data = Array.isArray(page) ? page : page.data;
  if (!Array.isArray(data)) continue;
  if (data.length && !String(data[0]?.id ?? '').startsWith('prod_')) continue; // autre résultat (contacts, etc.)
  if (typeof page.items === 'number' && page.items !== data.length) throw new Error(`Page incomplète dans ${f}`);
  for (const p of data) produits.set(p.id, {
    id: p.id, nom: texte(p.name), ref: texte(p.reference), unite: p.unit?.symbol ?? '', prix: Number(p.buyPrice) || 0,
    fournisseur: texte(p.supplier?.companyName), ptype: p.type,
  });
}
for (const f of lignes) {
  for (const l of readFileSync(f, 'utf8').split('\n')) {
    if (!l.trim()) continue;
    const [id, nom, ref, unite, prix, fournisseur, ptype] = l.split('|').map((x) => x.trim());
    if (!/^prod_/.test(id) || isNaN(Number(prix.replace(',', '.')))) throw new Error(`Ligne invalide : ${l}`);
    produits.set(id, { id, nom: texte(nom), ref, unite, prix: Number(prix.replace(',', '.')), fournisseur, ptype });
  }
}

const nouveau = [...produits.values()].filter((p) => ['supply', 'material'].includes(p.ptype) && p.nom && !PRESTATION.test(p.nom))
  .map((p) => ({ ...p, kind: kind(p.ptype, p.unite) }));
const parType = (t) => [...produits.values()].filter((p) => p.ptype === t).length;
console.log(`Lu dans Costructor : ${parType('supply')} fournitures, ${parType('material')} matériels → ${nouveau.length} articles retenus.`);
if (!parType('supply') || !parType('material')) throw new Error('Il manque les fournitures ou les matériels : synchronisation annulée.');

// 2. Comparaison avec la base
const actuel = new Map(sql('select id, nom, ref, unite, prix::float8 as prix, fournisseur, kind, supprime from public.catalogue').map((r) => [r.id, r]));
const actifs = [...actuel.values()].filter((r) => !r.supprime).length;
if (nouveau.length < actifs * 0.7) throw new Error(`Seulement ${nouveau.length} articles lus pour ${actifs} au catalogue : lecture probablement incomplète, rien n'est modifié.`);

const ajouts = [], modifs = [];
for (const p of nouveau) {
  const a = actuel.get(p.id);
  if (!a || a.supprime) { ajouts.push(p); continue; }
  const diff = ['nom', 'ref', 'unite', 'prix', 'fournisseur', 'kind'].filter((k) => String(a[k] ?? '') !== String(p[k] ?? ''));
  if (diff.length) modifs.push({ p, a, diff });
}
const ids = new Set(nouveau.map((p) => p.id));
const retraits = [...actuel.values()].filter((r) => !r.supprime && !ids.has(r.id));

console.log(`Nouveaux : ${ajouts.length} · modifiés : ${modifs.length} · retirés : ${retraits.length}`);
for (const p of ajouts) console.log(`  + ${p.nom} (${p.prix} €/${p.unite})`);
for (const { p, a, diff } of modifs) console.log(`  ~ ${p.nom} : ${diff.map((k) => `${k} ${a[k] ?? ''} → ${p[k] ?? ''}`).join(', ')}`);
for (const r of retraits) console.log(`  - ${r.nom}`);

// 3. Écriture
if (essai) { console.log('Mode essai : rien n\'a été écrit.'); process.exit(0); }
const aEcrire = [...ajouts, ...modifs.map((m) => m.p)];
if (aEcrire.length) {
  sql(`insert into public.catalogue (id, nom, ref, unite, prix, fournisseur, ptype, kind, supprime) values ${
    aEcrire.map((p) => `(${[p.id, p.nom, p.ref, p.unite, p.prix, p.fournisseur, p.ptype, p.kind].map(q).join(',')}, false)`).join(',')}
    on conflict (id) do update set nom = excluded.nom, ref = excluded.ref, unite = excluded.unite, prix = excluded.prix,
    fournisseur = excluded.fournisseur, ptype = excluded.ptype, kind = excluded.kind, supprime = false`);
}
if (retraits.length) sql(`update public.catalogue set supprime = true where id in (${retraits.map((r) => q(r.id)).join(',')})`);
console.log(aEcrire.length || retraits.length ? 'Catalogue mis à jour.' : 'Catalogue déjà à jour.');

// 4. Stock du dépôt : les articles reliés suivent le prix d'achat de Costructor (quantités, noms et seuils ne bougent pas).
const suivis = modifs.filter(({ p, diff }) => diff.includes('prix') && p.prix > 0).map(({ p }) => p.id);
if (suivis.length) {
  const r = sql(`update public.stock_articles s set data = jsonb_set(s.data, '{prixRef}', to_jsonb(c.prix::float8)) from public.catalogue c
    where c.id = s.data->>'produit' and c.id in (${suivis.map(q).join(',')}) and not s.supprime returning s.id`);
  if (r.length) console.log(`Stock : ${r.length} prix d'achat mis à jour.`);
}
const relies = new Set(sql("select data->>'produit' as p from public.stock_articles where not supprime").map((r) => r.p));
const retires = retraits.filter((r) => relies.has(r.id));
if (retires.length) console.log(`Stock : article(s) retiré(s) de Costructor, à vérifier : ${retires.map((r) => r.nom).join(', ')}`);
