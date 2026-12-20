// Fonction « rappel » : chaque jour de semaine à 16 h 30 (heure de Paris), notifie les personnes abonnées
// qui n'ont pas encore saisi les heures du jour ou le rapport de chantier.
// Appelée par pg_cron (en-tête x-rappel = secret). { "force": true } envoie hors horaire (essai) ; { "test": true } envoie un message d'essai.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const rep = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } });

function maintenantParis() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false,
  }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { jour: `${p.year}-${p.month}-${p.day}`, heure: Number(p.hour), semaine: !['Sat', 'Sun'].includes(p.weekday) };
}

Deno.serve(async (req) => {
  if (req.headers.get('x-rappel') !== Deno.env.get('RAPPEL_SECRET')) return rep({ erreur: 'non autorisé' }, 401);
  const b = await req.json().catch(() => ({}));
  const t = maintenantParis();
  if (!b.force && !b.test && (!t.semaine || t.heure !== 16)) return rep({ envoye: 0, raison: `hors horaire (${t.heure} h à Paris)` });

  webpush.setVapidDetails(Deno.env.get('VAPID_CONTACT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: abonnements } = await db.from('push_abonnements').select('endpoint, user_id, abonnement');
  const { data: profils } = await db.from('profils').select('id, actif');
  const actifs = new Set((profils ?? []).filter((p) => p.actif).map((p) => p.id));
  const { data: heures } = await db.from('saisies').select('created_by').eq('type', 'mo').eq('date', t.jour).eq('supprime', false);
  const { data: rapports } = await db.from('rapports').select('created_by').eq('date', t.jour).eq('supprime', false);
  const aHeures = new Set((heures ?? []).map((x) => x.created_by));
  const aRapport = new Set((rapports ?? []).map((x) => x.created_by));

  let envoye = 0, retire = 0, ignore = 0;
  for (const a of abonnements ?? []) {
    if (!actifs.has(a.user_id)) { ignore++; continue; }
    let message: string | null;
    if (b.test) message = 'Essai : les rappels de 16 h 30 sont bien activés sur ce téléphone.';
    else if (!aHeures.has(a.user_id) && !aRapport.has(a.user_id)) message = 'Pense à saisir les heures du jour et le rapport de chantier.';
    else if (!aHeures.has(a.user_id)) message = 'Pense à saisir les heures du jour.';
    else if (!aRapport.has(a.user_id)) message = 'Heures saisies, merci ! Pense au rapport de chantier du jour.';
    else message = null;
    if (!message) { ignore++; continue; }
    try {
      await webpush.sendNotification(a.abonnement, JSON.stringify({ title: 'Chantiers RBTP65', body: message, url: './' }), { TTL: 4 * 3600, urgency: 'normal' });
      envoye++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) { await db.from('push_abonnements').delete().eq('endpoint', a.endpoint); retire++; }
      else console.error('envoi', code, (e as Error).message);
    }
  }
  return rep({ jour: t.jour, envoye, retire, ignore });
});
