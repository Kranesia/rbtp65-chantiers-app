// Fonction « rappel » : chaque jour de semaine à 16 h 30 (heure de Paris), notifie les personnes abonnées
// qui n'ont pas encore saisi les heures du jour ou le rapport de chantier.
// Le responsable reçoit en plus : les heures à valider, les dérapages de budget (une fois chacun)
// et les échéances de la flotte (mêmes calculs que l'application).
// Appelée par pg_cron (en-tête x-rappel = secret). { "apercu": true } calcule les messages sans rien envoyer. { "force": true } envoie hors horaire (essai) ; { "test": true } envoie un message d'essai.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { alertes, messageFlotte, type Evenement, type Vehicule } from '../../../src/lib/flotte.ts';
import { alertesBudget } from '../../../src/lib/budget.ts';
import type { Saisie } from '../../../src/lib/calc.ts';
import { aCommander, type ArticleStock, type BonStock, type MouvementStock } from '../../../src/lib/stock.ts';
import { affectationDe, messagePersonne, messageResponsable, prochainJourOuvre, type Affectation } from '../../../src/lib/planning.ts';

const rep = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } });

function maintenantParis() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false,
  }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { jour: `${p.year}-${p.month}-${p.day}`, heure: Number(p.hour), semaine: !['Sat', 'Sun'].includes(p.weekday), lundi: p.weekday === 'Mon' };
}

Deno.serve(async (req) => {
  if (req.headers.get('x-rappel') !== Deno.env.get('RAPPEL_SECRET')) return rep({ erreur: 'non autorisé' }, 401);
  const b = await req.json().catch(() => ({}));
  const t = maintenantParis();
  if (!b.force && !b.test && !b.apercu && (!t.semaine || t.heure !== 16)) return rep({ envoye: 0, raison: `hors horaire (${t.heure} h à Paris)` });

  webpush.setVapidDetails(Deno.env.get('VAPID_CONTACT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: abonnements } = await db.from('push_abonnements').select('endpoint, user_id, abonnement');
  const { data: profils } = await db.from('profils').select('id, actif, role, nom, email');
  const actifs = new Set((profils ?? []).filter((p) => p.actif).map((p) => p.id));
  const role = new Map((profils ?? []).map((p) => [p.id, p.role]));

  // Échéances de la flotte, pour le responsable : { lundi: true } force le récapitulatif du lundi (essai).
  let flotte: string | null = null;
  if ((abonnements ?? []).some((a) => role.get(a.user_id) === 'admin')) {
    const { data: fv } = await db.from('flotte').select('id, data').eq('supprime', false);
    const { data: fj } = await db.from('flotte_journal').select('id, vehicule_id, date, data').eq('supprime', false);
    const vehicules = (fv ?? []).map((r) => ({ echeances: {}, actif: true, ...r.data, id: r.id }) as Vehicule);
    const journal = (fj ?? []).map((r) => ({ ...r.data, id: r.id, vehicule_id: r.vehicule_id, date: r.date }) as Evenement);
    flotte = messageFlotte(alertes(vehicules, journal, t.jour), t.jour, t.lundi || Boolean(b.lundi));
  }

  // Pour le responsable : heures à valider et dérapages de budget.
  const lignesAdmin: string[] = [];
  const nouvellesAlertes: { cle: string; message: string }[] = [];
  if ((abonnements ?? []).some((a) => role.get(a.user_id) === 'admin')) {
    const { data: reg } = await db.from('reglages').select('data').eq('id', 1).maybeSingle();
    const { data: lignes } = await db.from('saisies').select('id, chantier_id, type, date, data').eq('supprime', false);
    const saisies = (lignes ?? []).map((r) => ({ ...r.data, id: r.id, chantier_id: r.chantier_id, type: r.type, date: r.date }) as Saisie);
    if (reg?.data?.validationHeures !== false) {
      const n = saisies.filter((s) => s.type === 'mo' && !s.valide && s.date < t.jour).length;
      if (n) lignesAdmin.push(`${n} saisie${n > 1 ? 's' : ''} d'heures à valider (Récap → Heures à valider).`);
    }
    const { data: ch } = await db.from('chantiers').select('id, nom, statut, devis_id, supprime').eq('supprime', false);
    const ids = [...new Set((ch ?? []).map((c) => c.devis_id).filter(Boolean))];
    const { data: dv } = ids.length ? await db.from('costructor_devis').select('id, montant_ht, budget').in('id', ids) : { data: [] };
    const toutes = alertesBudget(ch ?? [], dv ?? [], saisies);
    const { data: deja } = toutes.length ? await db.from('alertes_envoyees').select('cle').in('cle', toutes.map((a) => `${a.chantierId}:${a.cle}`)) : { data: [] };
    const envoyees = new Set((deja ?? []).map((x) => x.cle));
    for (const a of toutes) if (!envoyees.has(`${a.chantierId}:${a.cle}`)) nouvellesAlertes.push({ cle: `${a.chantierId}:${a.cle}`, message: a.message });
    // Le lundi : articles du dépôt à (ou sous) leur seuil d'alerte et pas encore commandés.
    if (t.lundi || b.lundi) {
      const { data: sa } = await db.from('stock_articles').select('id, data').eq('supprime', false);
      const { data: sm } = await db.from('stock_mouvements').select('id, article_id, date, data, updated_at').eq('supprime', false);
      const articles = (sa ?? []).map((r) => ({ actif: true, unite: 'u', ...r.data, id: r.id }) as ArticleStock);
      const mouvements = (sm ?? []).map((r) => ({ ...r.data, id: r.id, article_id: r.article_id, date: r.date, updated_at: r.updated_at }) as MouvementStock);
      const { data: bc } = await db.from('commandes').select('*').eq('supprime', false);
      const bons = (bc ?? []).map((r) => ({ lignes: [], ...r.data, numero: r.numero, chantier_id: r.chantier_id }) as BonStock);
      const bas = aCommander(articles, mouvements, bons);
      if (bas.length) lignesAdmin.push(`À commander : ${bas.slice(0, 3).map((x) => `${x.article.nom} (${x.etat.qte} ${x.article.unite})`).join(', ')}${bas.length > 3 ? ` et ${bas.length - 3} autre(s)` : ''}.`);
    }
    if (nouvellesAlertes.length) lignesAdmin.push(`Budget : ${nouvellesAlertes.slice(0, 3).map((a) => a.message).join(' ; ')}${nouvellesAlertes.length > 3 ? ` et ${nouvellesAlertes.length - 3} autre(s)` : ''}.`);
  }
  const { data: heures } = await db.from('saisies').select('created_by').eq('type', 'mo').eq('date', t.jour).eq('supprime', false);
  const { data: rapports } = await db.from('rapports').select('created_by').eq('date', t.jour).eq('supprime', false);
  const aHeures = new Set((heures ?? []).map((x) => x.created_by));
  const aRapport = new Set((rapports ?? []).map((x) => x.created_by));

  // Planning du lendemain (prochain jour ouvré) : chacun reçoit son chantier, le responsable un résumé.
  const demain = prochainJourOuvre(t.jour);
  const { data: pl } = await db.from('planning').select('id, date, chantier_id, data').eq('supprime', false).eq('date', demain);
  const affectations = (pl ?? []).map((r) => ({ personnes: [], vehicules: [], ...r.data, id: r.id, date: r.date, chantier_id: r.chantier_id }) as Affectation);
  const { data: eqp } = await db.from('costructor_equipe').select('id, prenom, nom, email, role').eq('supprime', false);
  const { data: chs } = await db.from('chantiers').select('id, nom');
  const { data: vhs } = await db.from('flotte').select('id, data');
  const nomCh = (id: string) => (chs ?? []).find((c) => c.id === id)?.nom ?? 'chantier';
  const nomVeh = (id: string) => (vhs ?? []).find((v) => v.id === id)?.data?.nom ?? 'engin';
  const profilDe = new Map((profils ?? []).map((p) => [p.id, p]));
  const planningDe = (userId: string) => {
    const pr = profilDe.get(userId);
    const email = String(pr?.email ?? '').toLowerCase();
    const cles = (eqp ?? []).filter((e) => email && String(e.email ?? '').toLowerCase() === email).map((e) => e.id);
    return messagePersonne(affectationDe(affectations, demain, cles, pr?.nom), demain, nomCh, nomVeh);
  };
  const salariesEquipe = (eqp ?? []).filter((e) => !['accountant', 'owner'].includes(e.role)).map((e) => ({ cle: e.id, nom: `${e.prenom} ${e.nom}`.trim() }));
  const ligneResponsable = messageResponsable(affectations, demain, salariesEquipe, nomVeh);

  let envoye = 0, retire = 0, ignore = 0;
  const apercu: { role: string; message: string }[] = [];
  for (const a of abonnements ?? []) {
    if (!actifs.has(a.user_id)) { ignore++; continue; }
    let message: string | null;
    if (b.test) message = 'Essai : les rappels de 16 h 30 sont bien activés sur ce téléphone.';
    else if (!aHeures.has(a.user_id) && !aRapport.has(a.user_id)) message = 'Pense à saisir les heures du jour et le rapport de chantier.';
    else if (!aHeures.has(a.user_id)) message = 'Pense à saisir les heures du jour.';
    else if (!aRapport.has(a.user_id)) message = 'Heures saisies, merci ! Pense au rapport de chantier du jour.';
    else message = null;
    // Le responsable reçoit les échéances de la flotte avec (ou sans) le rappel des saisies.
    const admin = role.get(a.user_id) === 'admin';
    if (!b.test && admin) {
      const extra = [...lignesAdmin, ...(flotte ? [flotte] : [])].join('\n');
      if (extra) message = message ? `${message}\n${extra}` : extra;
    }
    // Un conducteur n'est concerné ni par les heures ni par les rapports : seulement par son planning.
    if (role.get(a.user_id) === 'conducteur' && !b.test) message = null;
    if (!b.test) {
      const ligne = admin ? ligneResponsable : planningDe(a.user_id);
      const perso = admin ? planningDe(a.user_id) : null;
      const extra = [perso, ligne].filter(Boolean).join('\n');
      if (extra) message = message ? `${message}\n${extra}` : extra;
    }
    if (!message) { ignore++; continue; }
    if (b.apercu) { apercu.push({ role: String(role.get(a.user_id)), message }); continue; }
    try {
      await webpush.sendNotification(a.abonnement, JSON.stringify({ title: 'Chantiers RBTP65', body: message, url: !admin || b.test ? './' : lignesAdmin.some((l) => l.includes('valider')) ? './validation' : lignesAdmin.length ? './recap' : flotte ? './flotte' : './' }), { TTL: 4 * 3600, urgency: 'normal' });
      envoye++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) { await db.from('push_abonnements').delete().eq('endpoint', a.endpoint); retire++; }
      else console.error('envoi', code, (e as Error).message);
    }
  }
  // Alertes de budget marquées comme envoyées seulement si au moins un responsable a bien reçu la notification.
  if (!b.apercu && !b.test && nouvellesAlertes.length && envoye > 0)
    await db.from('alertes_envoyees').upsert(nouvellesAlertes.map((a) => ({ cle: a.cle, message: a.message })));
  return rep({ jour: t.jour, envoye, retire, ignore, flotte, admin: lignesAdmin, planning: ligneResponsable, ...(b.apercu ? { apercu } : {}) });
});
