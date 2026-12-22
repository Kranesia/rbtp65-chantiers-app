// Fonction serveur « comptes » : gestion des accès par le responsable (rôle admin).
// Elle seule utilise la clé secrète, qui ne quitte jamais le serveur Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const rep = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const BLOQUE = '876000h'; // environ 100 ans

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const jeton = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: { user } } = await admin.auth.getUser(jeton);
    if (!user) return rep({ erreur: 'Session expirée : reconnectez-vous.' }, 401);
    const { data: moi } = await admin.from('profils').select('role, actif').eq('id', user.id).maybeSingle();
    if (moi?.role !== 'admin' || !moi.actif) return rep({ erreur: 'Réservé au responsable.' }, 403);

    const b = await req.json().catch(() => ({}));
    const email = String(b.email ?? '').trim().toLowerCase();
    const nom = String(b.nom ?? '').trim();
    const mdp = String(b.motDePasse ?? '');
    const ROLES = ['admin', 'chef', 'conducteur'];
    const role = ROLES.includes(b.role) ? b.role : 'chef';

    switch (b.action) {
      case 'liste': {
        const { data: u, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
        if (error) throw error;
        const { data: p } = await admin.from('profils').select('id, nom, role, actif');
        const parId = new Map((p ?? []).map((x) => [x.id, x]));
        const comptes = u.users.map((x) => ({
          id: x.id, email: x.email, nom: parId.get(x.id)?.nom ?? '', role: parId.get(x.id)?.role ?? 'chef',
          actif: parId.get(x.id)?.actif ?? false, derniereConnexion: x.last_sign_in_at ?? null, cree: x.created_at,
          moi: x.id === user.id,
        }));
        comptes.sort((a, c) => Number(c.actif) - Number(a.actif) || a.nom.localeCompare(c.nom, 'fr'));
        return rep({ comptes });
      }
      case 'creer': {
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return rep({ erreur: 'Adresse e-mail invalide.' }, 400);
        if (mdp.length < 8) return rep({ erreur: 'Mot de passe : 8 caractères minimum.' }, 400);
        const { data, error } = await admin.auth.admin.createUser({ email, password: mdp, email_confirm: true, user_metadata: { nom } });
        if (error) return rep({ erreur: /already|registered|exists/i.test(error.message) ? 'Un compte existe déjà avec cet e-mail.' : error.message }, 400);
        await admin.from('profils').upsert({ id: data.user.id, nom: nom || email.split('@')[0], email, role, actif: true });
        return rep({ ok: true, id: data.user.id });
      }
      case 'modifier': {
        const id = String(b.id ?? '');
        if (!id) return rep({ erreur: 'Compte manquant.' }, 400);
        const maj: Record<string, unknown> = {};
        if (typeof b.nom === 'string' && b.nom.trim()) maj.nom = b.nom.trim();
        if (ROLES.includes(b.role)) maj.role = b.role;
        if (typeof b.actif === 'boolean') maj.actif = b.actif;
        if (id === user.id && ((maj.role && maj.role !== 'admin') || maj.actif === false))
          return rep({ erreur: 'Vous ne pouvez pas retirer vos propres droits d\'administrateur.' }, 400);
        if (Object.keys(maj).length) {
          const { error } = await admin.from('profils').update(maj).eq('id', id);
          if (error) throw error;
        }
        if (typeof b.actif === 'boolean') {
          const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: b.actif ? 'none' : BLOQUE });
          if (error) throw error;
        }
        return rep({ ok: true });
      }
      case 'motdepasse': {
        if (mdp.length < 8) return rep({ erreur: 'Mot de passe : 8 caractères minimum.' }, 400);
        const { error } = await admin.auth.admin.updateUserById(String(b.id ?? ''), { password: mdp });
        if (error) throw error;
        return rep({ ok: true });
      }
      default:
        return rep({ erreur: 'Action inconnue.' }, 400);
    }
  } catch (e) {
    return rep({ erreur: e instanceof Error ? e.message : String(e) }, 500);
  }
});
