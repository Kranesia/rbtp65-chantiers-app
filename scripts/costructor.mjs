// Liaison application Chantiers → Costructor (chantiers, feuilles d'heures, intérim).
// Ce script ne parle pas à Costructor : il prépare les appels à faire avec les outils Costructor
// (une session Claude les exécute), puis enregistre les identifiants obtenus dans Supabase.
//
//   node scripts/costructor.mjs equipe <fichier>          équipe Costructor : une ligne « usr_id | prénom | nom | email | rôle »
//   node scripts/costructor.mjs plan                       liste des appels à faire (JSON), dans l'ordre
//   node scripts/costructor.mjs lier <chantier_id> <pj_id> chantier de l'application relié au chantier Costructor
//   node scripts/costructor.mjs pointes <saisie_id> '<{"travail1":"tse_…",…}>'   pointages créés ou mis à jour
//   node scripts/costructor.mjs signale <saisie_id>        anciens pointages marqués « à supprimer » dans Costructor
//   node scripts/costructor.mjs interim <chantier_id>      heures d'intérim envoyées sur le chantier
//   node scripts/costructor.mjs poste <rapport_id> <pp_id>  rapport publié sur le fil du chantier Costructor
//   node scripts/costructor.mjs devis --auto              devis acceptés lus dans les résultats quote_list enregistrés
//   node scripts/costructor.mjs budget <devis_id> [--auto | fichier]   budget calculé depuis le résultat quote_get
//   node scripts/costructor.mjs bilan                      résumé de l'état des envois
//   node scripts/costructor.mjs fournisseurs --auto        fournisseurs lus dans les résultats contact_list enregistrés (12 dernières heures)
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { sql, q } from './_supabase-admin.mjs';
import { budgetDevis, texte as texteHtml } from './budget-devis.mjs';

// Seules les saisies créées à partir de cette date sont envoyées (les essais d'avant restent dans l'application).
export const DEBUT = process.env.COSTRUCTOR_DEBUT || '2026-12-21T00:00:00+01:00';
export const PREFIXE_INTERIM = '[App] ';
const NOTE_A_SUPPRIMER = '⚠ À SUPPRIMER : saisie modifiée ou supprimée dans l\'application Chantiers';

const empreinte = (v) => createHash('sha1').update(JSON.stringify(v)).digest('hex').slice(0, 16);
const minutes = (h) => { const [a, b] = String(h ?? '').split(':').map(Number); return isNaN(a) ? NaN : a * 60 + (b || 0); };
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const num = (v) => { const n = Number(String(v ?? '').replace(',', '.')); return isNaN(n) ? 0 : n; };
const lundi = (ymd) => { const d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const jjmm = (ymd) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;

// Zone Costructor d'après la distance chantier (km à vol d'oiseau depuis le dépôt).
export function zoneCostructor(km) {
  if (km == null || isNaN(km) || km < 0) return null;
  if (km <= 5) return 'z1a';
  if (km <= 10) return 'z1b';
  const z = Math.ceil(km / 10);
  return z <= 10 ? `z${z}` : null;
}

// Pointages Costructor voulus pour une feuille d'heures de salarié. La pause est placée à 12 h.
export function pointagesVoulus(s, chantier) {
  const debut = minutes(s.debut), fin = minutes(s.fin);
  if (isNaN(debut) || isNaN(fin) || fin <= debut) return null;
  const pause = Math.round(num(s.pause) * 60);
  const midi = 12 * 60;
  const commun = { day: s.date, type: 'work', projectId: chantier.costructor_id, notes: `App Chantiers${s.tache ? ' – ' + s.tache : ''}` };
  const res = {};
  if (pause > 0 && debut < midi && fin > midi + pause) {
    res.travail1 = { ...commun, startTime: hhmm(debut), endTime: hhmm(midi), packedLunch: Boolean(s.panier) };
    res.travail2 = { ...commun, startTime: hhmm(midi + pause), endTime: hhmm(fin), packedLunch: false };
  } else {
    res.travail1 = { ...commun, startTime: hhmm(debut), endTime: hhmm(Math.max(debut + 1, fin - pause)), packedLunch: Boolean(s.panier) };
  }
  const zone = zoneCostructor(s.km ?? chantier.km);
  if (zone) res.deplacement = { day: s.date, type: 'travel', zone, projectId: chantier.costructor_id, notes: 'App Chantiers – déplacement' };
  return res;
}

// Coût complet d'un intérimaire (comme l'application) : heures × brut × coef + panier + trajet + transport.
export function coutInterim(s) {
  const h = num(s.heures);
  return h * num(s.taux) * (num(s.coef) || 1) + (s.panier ? num(s.panierMt) : 0) + num(s.trajetMt) + num(s.transportMt);
}

function charger() {
  const chantiers = sql(`select id, nom, client, ville, km::float8 as km, statut, supprime, costructor_id,
    created_at::date::text as cree, created_at >= ${q(DEBUT)} as recent from public.chantiers`);
  const saisies = sql(`select id, chantier_id, date::text as date, data, supprime, created_at from public.saisies
    where type = 'mo' and created_at >= ${q(DEBUT)}`).map((r) => ({ ...r.data, id: r.id, chantier_id: r.chantier_id, date: r.date, supprime: r.supprime }));
  const envois = new Map(sql(`select * from public.costructor_envois`).map((r) => [r.saisie_id, r]));
  // Validation des heures (réglage du responsable, active par défaut) : seules les heures validées partent.
  const reg = sql(`select data from public.reglages where id = 1`)[0]?.data ?? {};
  const validation = reg.validationHeures !== false;
  return { chantiers: new Map(chantiers.map((c) => [c.id, c])), chantiersListe: chantiers, saisies, envois, validation };
}

const nb2 = (n) => (Math.round((Number(n) || 0) * 100) / 100).toString().replace('.', ',');
const dateFr = (ymd) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`;
// Même texte que l'application (src/lib/rapport.ts, texteRapport).
export function texteRapport(r, chantierNom) {
  const l = [`📋 Rapport de chantier du ${dateFr(r.date)}${chantierNom ? ` – ${chantierNom}` : ''}${r.auteur ? ` (${r.auteur})` : ''}`];
  l.push(`Météo : ${(r.meteo ?? []).join(', ') || '—'}${r.temperature ? `, ${r.temperature}` : ''}${r.intemperie ? ` – INTEMPÉRIES${r.heuresIntemperie ? ` (${nb2(r.heuresIntemperie)} h d'arrêt)` : ''}` : ''}`);
  if (r.effectif?.length) l.push(`Effectif : ${r.effectif.map((e) => `${e.nom} ${nb2(e.heures)} h${e.interim ? ' (intérim)' : ''}`).join(', ')}`);
  if (r.engins?.length) l.push(`Engins : ${r.engins.map((e) => `${e.nom} ${e.duree}`).join(', ')}`);
  if (r.livraisons?.length) l.push(`Livraisons : ${r.livraisons.map((e) => `${e.nom} ${e.quantite}`).join(', ')}`);
  l.push(`Travaux réalisés : ${r.travaux || '—'}`);
  if (r.problemes) l.push(`Problèmes / observations : ${r.problemes}`);
  if (r.securite) l.push(`Sécurité : ${r.securite}`);
  if (r.visites) l.push(`Visites : ${r.visites}`);
  if (r.photos?.length) l.push(`${r.photos.length} photo${r.photos.length > 1 ? 's' : ''} dans l'application Chantiers.`);
  return l.join('\n');
}

/** Prénom lisible : dans Costructor, un prénom saisi par erreur avec l'e-mail (« jeandupont@exemple.fr ») devient « Jean ». */
export function prenomPropre(prenom, nom) {
  const p = String(prenom ?? '').trim();
  if (!p.includes('@')) return p;
  let local = p.split('@')[0].toLowerCase().replace(/[^a-zà-ÿ]+/g, ' ').trim();
  const n = String(nom ?? '').toLowerCase().replace(/[^a-zà-ÿ]/g, '');
  if (n && local.replace(/ /g, '').endsWith(n)) local = local.replace(/ /g, '').slice(0, -n.length);
  else local = local.split(' ')[0];
  return local ? local[0].toUpperCase() + local.slice(1) : p;
}

function lignesInterim({ chantiers, saisies, envois, validation = false }) {
  const parChantier = new Map();
  for (const s of saisies) {
    if (s.statut !== 'Intérimaire' || s.supprime || (validation && !s.valide)) continue;
    const c = chantiers.get(s.chantier_id);
    if (!c || c.supprime) continue;
    if (!parChantier.has(c.id)) parChantier.set(c.id, []);
    const h = num(s.heures);
    if (h > 0) parChantier.get(c.id).push({
      name: `${PREFIXE_INTERIM}Intérim${s.agence ? ' ' + s.agence : ''} – ${s.salarie ?? ''} – ${jjmm(s.date)}`,
      hours: Math.round(h * 100) / 100, buyPrice: Math.round((coutInterim(s) / h) * 100) / 100,
    });
  }
  // Chantiers qui avaient des lignes d'intérim mais n'en ont plus : les vider.
  for (const e of envois.values()) if (e.genre === 'interim' && !parChantier.has(e.chantier_id)) parChantier.set(e.chantier_id, []);
  for (const l of parChantier.values()) l.sort((a, b) => a.name.localeCompare(b.name));
  return parChantier;
}

function plan() {
  const { chantiers, chantiersListe, saisies, envois, validation } = charger();
  const appels = [];
  const avertissements = [];

  // 1. Chantiers à créer (ou à relier) dans Costructor.
  for (const c of chantiersListe) {
    if (c.supprime || c.costructor_id || c.statut !== 'en cours') continue;
    appels.push({
      etape: 'chantier', chantier_id: c.id,
      consigne: `Chercher un chantier Costructor actif nommé exactement « ${c.nom} » (project_list, search). S'il existe, le relier ; sinon le créer avec project_create. Puis : node scripts/costructor.mjs lier ${c.id} <pj_…>`,
      project_create: { name: c.nom, startAt: c.cree, notes: `Créé depuis l'application Chantiers RBTP65${c.client ? ' – client : ' + c.client : ''}${c.ville ? ' – ' + c.ville : ''}` },
    });
  }
  if (appels.length) return { appels, avertissements, suite: 'Après avoir relié les chantiers, relancer : node scripts/costructor.mjs plan' };

  // 2. Pointages des salariés.
  let enAttente = 0;
  for (const s of saisies) {
    if (s.statut === 'Intérimaire') continue;
    const e = envois.get(s.id);
    const c = chantiers.get(s.chantier_id);
    if (s.supprime || !c || c.supprime) {
      const ids = Object.values(e?.pointages ?? {});
      if (ids.length) appels.push({
        etape: 'signaler', saisie_id: s.id,
        consigne: `Saisie supprimée dans l'application : pour chaque pointage, timesheet_entry_update { id, notes: "${NOTE_A_SUPPRIMER}" } (ne pas supprimer). Puis : node scripts/costructor.mjs signale ${s.id}`,
        pointages: ids,
      });
      continue;
    }
    if (validation && !s.valide) { enAttente++; continue; }
    if (!s.costructor_user) { if (!e) avertissements.push(`${s.salarie ?? '?'} le ${jjmm(s.date)} : salarié absent de Costructor, heures non envoyées.`); continue; }
    if (!c.costructor_id) { avertissements.push(`${c.nom} : chantier pas encore relié à Costructor.`); continue; }
    const voulus = pointagesVoulus(s, c);
    if (!voulus) { avertissements.push(`${s.salarie} le ${jjmm(s.date)} : horaires invalides, non envoyés.`); continue; }
    const emp = empreinte({ voulus, u: s.costructor_user });
    if (e?.empreinte === emp) continue;
    const memeSemaine = e && e.semaine && String(e.semaine).slice(0, 10) === lundi(s.date);
    const existants = memeSemaine ? e.pointages ?? {} : {};
    const operations = [];
    for (const [cle, v] of Object.entries(voulus)) {
      if (existants[cle]) operations.push({ cle, outil: 'timesheet_entry_update', arguments: { id: existants[cle], ...v } });
      else operations.push({ cle, outil: 'timesheet_entry_create', arguments: { userId: s.costructor_user, ...v } });
    }
    const anciens = Object.entries(e?.pointages ?? {}).filter(([cle, id]) => !(memeSemaine && voulus[cle] && existants[cle] === id)).map(([, id]) => id);
    for (const id of anciens) operations.push({ cle: null, outil: 'timesheet_entry_update', arguments: { id, notes: NOTE_A_SUPPRIMER } });
    appels.push({
      etape: 'pointage', saisie_id: s.id, salarie: s.salarie, date: s.date,
      consigne: `Faire ces appels dans l'ordre (contractVersion 2). Puis : node scripts/costructor.mjs pointes ${s.id} '{"<cle>":"<id tse_ obtenu>",…}' avec chaque cle non nulle.`,
      operations,
    });
  }

  // 3. Intérimaires : heures manuelles du chantier (workingTime), une ligne par saisie.
  enAttente += saisies.filter((s) => s.statut === 'Intérimaire' && !s.supprime && validation && !s.valide).length;
  if (enAttente) avertissements.push(`${enAttente} saisie${enAttente > 1 ? 's' : ''} d'heures en attente de validation par le responsable (non envoyée${enAttente > 1 ? 's' : ''}).`);
  for (const [cid, lignes] of lignesInterim({ chantiers, saisies, envois, validation })) {
    const c = chantiers.get(cid);
    if (!c?.costructor_id) { if (lignes.length) avertissements.push(`${c?.nom ?? cid} : chantier pas encore relié, intérim non envoyé.`); continue; }
    if (envois.get('interim:' + cid)?.empreinte === empreinte(lignes)) continue;
    appels.push({
      etape: 'interim', chantier_id: cid, projectId: c.costructor_id,
      consigne: `project_get ${c.costructor_id} ; garder les lignes workingTime dont le nom ne commence PAS par "${PREFIXE_INTERIM}" ; project_update { id, workingTime: [lignes gardées…, puis les lignes ci-dessous] }. Puis : node scripts/costructor.mjs interim ${cid}`,
      lignes,
    });
  }
  // 4. Budgets : devis choisis sur un chantier dont le budget n'a pas encore été calculé.
  const aCalculer = sql(`select distinct d.id, d.numero from public.chantiers c join public.costructor_devis d on d.id = c.devis_id
    where not c.supprime and d.budget is null`);
  for (const d of aCalculer) appels.push({
    etape: 'budget', devis_id: d.id,
    consigne: `quote_get { contractVersion: 2, id: "${d.id}" } (devis ${d.numero}). Puis : node scripts/costructor.mjs budget ${d.id} --auto  (si la réponse est revenue dans la conversation, l'enregistrer telle quelle dans un fichier JSON et passer son chemin à la place de --auto).`,
  });

  // 5. Rapports de chantier pas encore publiés sur le fil du chantier : ceux des jours passés,
  // et ceux du jour seulement à partir de 17 h (heure de Paris), une fois la journée terminée,
  // pour qu'un rapport commencé le matin ne parte pas à moitié rempli avec la synchro de midi.
  const rapports = sql(`select r.id, r.chantier_id, r.date::text as date, r.data, c.nom, c.costructor_id from public.rapports r
    join public.chantiers c on c.id = r.chantier_id
    where not r.supprime and r.costructor_post is null and r.created_at >= ${q(DEBUT)}
      and (r.date < (now() at time zone 'Europe/Paris')::date
        or (r.date = (now() at time zone 'Europe/Paris')::date and extract(hour from now() at time zone 'Europe/Paris') >= 17))
    order by r.date`);
  for (const r of rapports) {
    if (!r.costructor_id) { avertissements.push(`Rapport du ${jjmm(r.date)} (${r.nom}) : chantier pas encore relié à Costructor.`); continue; }
    appels.push({
      etape: 'rapport', rapport_id: r.id,
      consigne: `project_post_create { contractVersion: 2, projectId, message, visibility: "private" } avec exactement ces valeurs. Puis : node scripts/costructor.mjs poste ${r.id} <pp_… obtenu>`,
      projectId: r.costructor_id, message: texteRapport({ ...r.data, date: r.date }, r.nom),
    });
  }
  return { appels, avertissements };
}

const direct = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
const [cmd, ...args] = direct ? process.argv.slice(2) : ['__module'];
if (cmd === '__module') {
  // importé (tests) : rien à exécuter
} else if (cmd === 'plan') {
  console.log(JSON.stringify(plan(), null, 2));
} else if (cmd === 'equipe') {
  const lignes = readFileSync(args[0], 'utf8').split('\n').filter((l) => l.trim());
  const membres = lignes.map((l) => { const [id, prenom, nom, email, role] = l.split('|').map((x) => x.trim()); return { id, prenom: prenomPropre(prenom, nom), nom, email, role }; })
    .filter((m) => /^usr_/.test(m.id));
  if (!membres.length) throw new Error('Aucun salarié lu.');
  sql(`insert into public.costructor_equipe (id, prenom, nom, email, role, supprime) values ${membres.map((m) =>
    `(${[m.id, m.prenom, m.nom, m.email || null, m.role].map(q).join(',')}, false)`).join(',')}
    on conflict (id) do update set prenom = excluded.prenom, nom = excluded.nom, email = excluded.email, role = excluded.role, supprime = false`);
  sql(`update public.costructor_equipe set supprime = true where supprime = false and id not in (${membres.map((m) => q(m.id)).join(',')})`);
  console.log(`Équipe Costructor : ${membres.length} personnes.`);
} else if (cmd === 'lier') {
  const [cid, pj] = args;
  if (!/^pj_/.test(pj ?? '')) throw new Error('Identifiant de chantier Costructor attendu (pj_…).');
  sql(`update public.chantiers set costructor_id = ${q(pj)} where id = ${q(cid)}`);
  console.log(`Chantier ${cid} relié à ${pj}.`);
} else if (cmd === 'pointes') {
  const [sid, json] = args;
  const ids = JSON.parse(json);
  if (!Object.values(ids).every((v) => /^tse_/.test(v))) throw new Error('Identifiants tse_… attendus.');
  const { saisies, chantiers, envois } = charger();
  const s = saisies.find((x) => x.id === sid);
  if (!s) throw new Error('Saisie introuvable.');
  const voulus = pointagesVoulus(s, chantiers.get(s.chantier_id));
  const avant = envois.get(sid);
  const anciens = Object.values(avant?.pointages ?? {}).filter((id) => !Object.values(ids).includes(id));
  const aSupprimer = [...new Set([...(avant?.a_supprimer ?? []), ...anciens])];
  sql(`insert into public.costructor_envois (saisie_id, chantier_id, genre, empreinte, semaine, pointages, a_supprimer, message)
    values (${q(sid)}, ${q(s.chantier_id)}, 'pointage', ${q(empreinte({ voulus, u: s.costructor_user }))}, ${q(lundi(s.date))},
    ${q(JSON.stringify(ids))}::jsonb, ${q(JSON.stringify(aSupprimer))}::jsonb, null)
    on conflict (saisie_id) do update set chantier_id = excluded.chantier_id, empreinte = excluded.empreinte, semaine = excluded.semaine,
    pointages = excluded.pointages, a_supprimer = excluded.a_supprimer, message = null`);
  console.log(`Pointages enregistrés pour ${s.salarie} le ${jjmm(s.date)}.`);
} else if (cmd === 'signale') {
  const [sid] = args;
  sql(`update public.costructor_envois set a_supprimer = a_supprimer || pointages, pointages = '{}'::jsonb, empreinte = 'supprimee' where saisie_id = ${q(sid)}`);
  console.log('Pointages signalés à supprimer.');
} else if (cmd === 'interim') {
  const [cid] = args;
  const lignes = lignesInterim(charger()).get(cid);
  if (!lignes) { console.log('Aucune ligne d\'intérim pour ce chantier.'); process.exit(0); }
  sql(`insert into public.costructor_envois (saisie_id, chantier_id, genre, empreinte, pointages)
    values (${q('interim:' + cid)}, ${q(cid)}, 'interim', ${q(empreinte(lignes))}, ${q(JSON.stringify({ lignes: lignes.length }))}::jsonb)
    on conflict (saisie_id) do update set empreinte = excluded.empreinte, pointages = excluded.pointages`);
  console.log(`Intérim enregistré : ${lignes.length} ligne(s).`);
} else if (cmd === 'devis' || cmd === 'budget') {
  const fichiers = args.filter((a) => !a.startsWith('--') && !/^quote_/.test(a));
  if (args.includes('--auto')) {
    const parcourir = (d, n) => {
      if (n > 4 || !existsSync(d)) return;
      for (const f of readdirSync(d)) {
        const c = join(d, f); const st = statSync(c);
        if (st.isDirectory()) parcourir(c, n + 1);
        else if (/tool-results/.test(d) && Date.now() - st.mtimeMs < 12 * 3600e3) fichiers.push(c);
      }
    };
    parcourir(join(homedir(), '.claude', 'projects'), 0);
  }
  const lire = (f) => { try { const j = JSON.parse(readFileSync(f, 'utf8')); return j.payload ?? j; } catch { return null; } };
  if (cmd === 'devis') {
    const vus = new Map();
    for (const f of fichiers) {
      const j = lire(f);
      if (!Array.isArray(j?.data) || !String(j.data[0]?.id ?? '').startsWith('quote_')) continue;
      for (const d of j.data) if (d.type === 'quote' && !d.model) vus.set(d.id, d);
    }
    const liste = [...vus.values()];
    if (!liste.length) { console.log('Aucun devis lu.'); process.exit(0); }
    const objet = (d) => { const m = String(d.description ?? '').match(/<strong>(.*?)<\/strong>/); return texteHtml(m ? m[1] : d.description).slice(0, 140) || null; };
    sql(`insert into public.costructor_devis (id, numero, client, objet, montant_ht, statut, emis_le, supprime) values ${liste.map((d) =>
      `(${[d.id, d.number, d.customer?.fullName || d.customer?.companyName || null, objet(d), Number(d.subtotal) || 0, d.statusLabel, d.issuedAt].map(q).join(',')}, false)`).join(',')}
      on conflict (id) do update set numero = excluded.numero, client = excluded.client, objet = excluded.objet, montant_ht = excluded.montant_ht,
      statut = excluded.statut, emis_le = excluded.emis_le, supprime = false`);
    console.log(`Devis Costructor : ${liste.length} enregistrés.`);
  } else {
    const id = args.find((a) => /^quote_/.test(a));
    if (!id) throw new Error('Identifiant de devis attendu (quote_…).');
    const devis = fichiers.map(lire).find((j) => j?.id === id && Array.isArray(j.lines));
    if (!devis) throw new Error(`Détail du devis ${id} introuvable : relancer quote_get.`);
    const unites = Object.fromEntries(sql(`select id, unite from public.catalogue`).map((r) => [r.id, r.unite]));
    const postes = budgetDevis(devis, unites);
    sql(`update public.costructor_devis set budget = ${q(JSON.stringify(postes))}::jsonb, budget_maj = now(), montant_ht = ${Number(devis.subtotal) || 0} where id = ${q(id)}`);
    console.log(`Budget du devis ${devis.number} : ${postes.length} postes, ${Math.round(postes.reduce((s, p) => s + p.qte * p.prix, 0))} € HT d'achats prévus.`);
  }
} else if (cmd === 'poste') {
  const [rid, pp] = args;
  if (!/^pp_/.test(pp ?? '')) throw new Error('Identifiant de publication attendu (pp_…).');
  sql(`update public.rapports set costructor_post = ${q(pp)} where id = ${q(rid)}`);
  console.log(`Rapport ${rid} publié (${pp}).`);
} else if (cmd === 'fournisseurs') {
  const fichiers = args.filter((a) => !a.startsWith('--'));
  if (args.includes('--auto')) {
    const parcourir = (d, n) => {
      if (n > 4 || !existsSync(d)) return;
      for (const f of readdirSync(d)) {
        const c = join(d, f); const st = statSync(c);
        if (st.isDirectory()) parcourir(c, n + 1);
        else if (/tool-results/.test(d) && Date.now() - st.mtimeMs < 12 * 3600e3) fichiers.push(c);
      }
    };
    parcourir(join(homedir(), '.claude', 'projects'), 0);
  }
  const vus = new Map();
  for (const f of fichiers) {
    let j; try { j = JSON.parse(readFileSync(f, 'utf8')); } catch { continue; }
    const data = (j.payload ?? j).data;
    if (!Array.isArray(data) || !String(data[0]?.id ?? '').startsWith('cnt_')) continue;
    for (const c of data) {
      if (c.type !== 'supplier') continue;
      const a = c.address ?? c.addresses?.[0]?.address ?? {};
      vus.set(c.id, {
        id: c.id, nom: (c.companyName || c.fullName || '').trim(),
        email: [c.email, c.primaryPerson?.email, c.emails?.[0]?.email].find((e) => typeof e === 'string' && e.includes('@')) ?? null,
        telephone: c.phone || c.primaryPerson?.phone || c.phones?.[0]?.phone || null,
        rue: a.street || null, complement: a.complement || null, cp: a.postal_code || null, ville: a.city || null, siret: c.taxId || null,
      });
    }
  }
  const liste = [...vus.values()].filter((f) => f.nom);
  if (!liste.length) { console.log('Aucun fournisseur lu.'); process.exit(0); }
  sql(`insert into public.costructor_fournisseurs (id, nom, email, telephone, rue, complement, cp, ville, siret, supprime) values ${
    liste.map((f) => `(${[f.id, f.nom, f.email, f.telephone, f.rue, f.complement, f.cp, f.ville, f.siret].map(q).join(',')}, false)`).join(',')}
    on conflict (id) do update set nom = excluded.nom, email = excluded.email, telephone = excluded.telephone, rue = excluded.rue,
    complement = excluded.complement, cp = excluded.cp, ville = excluded.ville, siret = excluded.siret, supprime = false`);
  console.log(`Fournisseurs Costructor : ${liste.length} enregistrés.`);
} else if (cmd === 'factures') {
  // Factures fournisseurs Costructor (supplier_invoice_list) : en-têtes des 6 derniers mois.
  const fichiers = args.filter((a) => !a.startsWith('--'));
  if (args.includes('--auto')) {
    const parcourir = (d, n) => {
      if (n > 4 || !existsSync(d)) return;
      for (const f of readdirSync(d)) {
        const c = join(d, f); const st = statSync(c);
        if (st.isDirectory()) parcourir(c, n + 1);
        else if (/tool-results/.test(d) && Date.now() - st.mtimeMs < 12 * 3600e3) fichiers.push(c);
      }
    };
    parcourir(join(homedir(), '.claude', 'projects'), 0);
  }
  const limite = new Date(Date.now() - 183 * 86400e3).toISOString().slice(0, 10);
  const vues = new Map();
  for (const f of fichiers) {
    let j; try { j = JSON.parse(readFileSync(f, 'utf8')); } catch { continue; }
    const data = (j.payload ?? j).data;
    if (!Array.isArray(data) || !String(data[0]?.id ?? '').startsWith('sinv_')) continue;
    for (const x of data) {
      if (!x.issuedAt || x.issuedAt < limite) continue;
      vues.set(x.id, {
        id: x.id, fournisseur_id: x.supplier?.id ?? null,
        fournisseur: (x.supplier?.companyName || x.supplier?.fullName || x.predictedSupplier?.companyName || '').trim(),
        numero: x.number ?? null, date: x.issuedAt, echeance: x.expireAt ?? null,
        ht: Number(x.subtotal) || 0, ttc: x.total == null ? null : Number(x.total), statut: x.status ?? null, type: x.type ?? null,
        projets: JSON.stringify((x.projects ?? []).map((p) => ({ id: p.project?.id ?? p.projectId ?? p.id ?? null, poids: p.weight ?? null }))),
        doublon: Boolean(x.duplicates), url: x._url ?? null,
      });
    }
  }
  const liste = [...vues.values()];
  if (!liste.length) { console.log('Aucune facture fournisseur lue.'); process.exit(0); }
  sql(`insert into public.costructor_factures (id, fournisseur_id, fournisseur, numero, date, echeance, ht, ttc, statut, type, projets, doublon, url, supprime) values ${
    liste.map((f) => `(${[f.id, f.fournisseur_id, f.fournisseur, f.numero, f.date, f.echeance, f.ht, f.ttc, f.statut, f.type].map(q).join(',')}, ${q(f.projets)}::jsonb, ${f.doublon}, ${q(f.url)}, false)`).join(',')}
    on conflict (id) do update set fournisseur_id = excluded.fournisseur_id, fournisseur = excluded.fournisseur, numero = excluded.numero, date = excluded.date,
    echeance = excluded.echeance, ht = excluded.ht, ttc = excluded.ttc, statut = excluded.statut, type = excluded.type, projets = excluded.projets,
    doublon = excluded.doublon, url = excluded.url, supprime = false`);
  console.log(`Factures fournisseurs : ${liste.length} enregistrées (depuis le ${limite}).`);
} else if (cmd === 'bilan') {
  const r = sql(`select count(*) filter (where genre = 'pointage' and empreinte <> 'supprimee') as pointes,
    coalesce(sum(jsonb_array_length(a_supprimer)), 0) as a_supprimer from public.costructor_envois`)[0];
  const liste = sql(`select e.a_supprimer, s.data->>'salarie' as salarie, s.date::text as date from public.costructor_envois e
    left join public.saisies s on s.id = e.saisie_id where jsonb_array_length(e.a_supprimer) > 0`);
  console.log(`Feuilles d'heures envoyées : ${r.pointes}. Pointages à supprimer à la main dans Costructor : ${r.a_supprimer}.`);
  for (const l of liste) console.log(`  - ${l.salarie ?? '?'} le ${l.date ? jjmm(l.date) : '?'} : ${l.a_supprimer.join(', ')}`);
} else {
  console.log('Commandes : equipe, plan, lier, pointes, signale, interim, bilan');
}
