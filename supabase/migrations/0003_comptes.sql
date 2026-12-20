-- Gestion des comptes depuis l'application (fonction serveur « comptes »).
-- L'e-mail est recopié dans profils pour l'affichage ; la création et le blocage passent par la fonction.
alter table public.profils add column if not exists email text;
update public.profils p set email = u.email from auth.users u where u.id = p.id and p.email is distinct from u.email;

create or replace function public.nouveau_compte() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profils (id, nom, email)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'nom', ''), split_part(new.email, '@', 1)), new.email)
  on conflict (id) do nothing;
  return new;
end $$;

-- Ménage des droits : rien d'autre que lecture et écriture via l'API (règles RLS).
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
