-- Liaison avec Costructor : chantiers reliés, équipe Costructor, suivi des envois de feuilles d'heures.

alter table public.chantiers add column if not exists costructor_id text;

-- Un téléphone qui renvoie une ancienne version du chantier ne doit pas effacer la liaison posée la nuit.
create or replace function public.garder_liaison_costructor() returns trigger language plpgsql as $$
begin
  if new.costructor_id is null and old.costructor_id is not null then new.costructor_id := old.costructor_id; end if;
  return new;
end $$;
drop trigger if exists t_chantiers_costructor on public.chantiers;
create trigger t_chantiers_costructor before update on public.chantiers for each row execute function public.garder_liaison_costructor();

-- Salariés présents dans Costructor (mis à jour chaque nuit), proposés dans la feuille d'heures.
create table if not exists public.costructor_equipe (
  id text primary key,
  prenom text not null default '',
  nom text not null default '',
  email text,
  role text,
  supprime boolean not null default false,
  updated_at timestamptz not null default now()
);
drop trigger if exists t_costructor_equipe on public.costructor_equipe;
create trigger t_costructor_equipe before insert or update on public.costructor_equipe for each row execute function public.touch_updated_at();
alter table public.costructor_equipe enable row level security;
drop policy if exists equipe_lecture on public.costructor_equipe;
create policy equipe_lecture on public.costructor_equipe for select using (public.est_membre());
grant select on public.costructor_equipe to authenticated;

-- Ce qui a été envoyé dans Costructor pour chaque saisie d'heures (identifiants des pointages, empreinte).
create table if not exists public.costructor_envois (
  saisie_id text primary key,
  chantier_id text,
  genre text not null check (genre in ('pointage', 'interim')),
  empreinte text,
  semaine date,
  pointages jsonb not null default '{}'::jsonb,
  a_supprimer jsonb not null default '[]'::jsonb,
  message text,
  updated_at timestamptz not null default now()
);
drop trigger if exists t_costructor_envois on public.costructor_envois;
create trigger t_costructor_envois before insert or update on public.costructor_envois for each row execute function public.touch_updated_at();
alter table public.costructor_envois enable row level security;
drop policy if exists envois_admin on public.costructor_envois;
create policy envois_admin on public.costructor_envois for select using (public.est_admin());
grant select on public.costructor_envois to authenticated;

grant select, insert, update, delete on public.costructor_equipe, public.costructor_envois to service_role;
