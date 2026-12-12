-- Suivi de chantiers RBTP65 : schéma initial.
-- Rôles : 'admin' (patron : tout) et 'chef' (chef de chantier : chantiers et saisies).
-- Les identifiants sont des textes générés par l'application, pour pouvoir créer hors ligne.

create table public.profils (
  id uuid primary key references auth.users on delete cascade,
  nom text not null default '',
  role text not null default 'chef' check (role in ('admin', 'chef')),
  actif boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.chantiers (
  id text primary key,
  nom text not null,
  client text,
  ville text,
  adresse text,
  km numeric,
  km_force boolean not null default false,
  lat double precision,
  lon double precision,
  statut text not null default 'en cours' check (statut in ('en cours', 'terminé')),
  supprime boolean not null default false,
  created_by uuid default auth.uid() references auth.users,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Une saisie = une ligne : matériaux, heures ou location. Les champs propres au type sont dans "data".
create table public.saisies (
  id text primary key,
  chantier_id text not null references public.chantiers on delete cascade,
  type text not null check (type in ('mat', 'mo', 'loc')),
  date date not null,
  data jsonb not null default '{}'::jsonb,
  supprime boolean not null default false,
  created_by uuid default auth.uid() references auth.users,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index saisies_chantier_idx on public.saisies (chantier_id, date);
create index saisies_maj_idx on public.saisies (updated_at);
create index chantiers_maj_idx on public.chantiers (updated_at);

-- Catalogue de prix d'achat HT, importé depuis Costructor.
create table public.catalogue (
  id text primary key,
  nom text not null,
  ref text,
  unite text,
  prix numeric not null default 0,
  fournisseur text,
  ptype text,
  kind text not null check (kind in ('mat', 'loc')),
  supprime boolean not null default false,
  updated_at timestamptz not null default now()
);
create index catalogue_maj_idx on public.catalogue (updated_at);

-- Réglages de l'entreprise (une seule ligne) : point de départ, panier, zones, agences d'intérim.
create table public.reglages (
  id int primary key default 1 check (id = 1),
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- updated_at mis à jour par le serveur : sert de curseur à la synchronisation.
create function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger t_chantiers before insert or update on public.chantiers for each row execute function public.touch_updated_at();
create trigger t_saisies before insert or update on public.saisies for each row execute function public.touch_updated_at();
create trigger t_catalogue before insert or update on public.catalogue for each row execute function public.touch_updated_at();
create trigger t_reglages before insert or update on public.reglages for each row execute function public.touch_updated_at();

create function public.est_membre() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profils where id = auth.uid() and actif)
$$;
create function public.est_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profils where id = auth.uid() and actif and role = 'admin')
$$;

alter table public.profils enable row level security;
alter table public.chantiers enable row level security;
alter table public.saisies enable row level security;
alter table public.catalogue enable row level security;
alter table public.reglages enable row level security;

-- Profils : chacun lit le sien, l'admin gère tout.
create policy profils_lecture on public.profils for select using (id = auth.uid() or public.est_admin());
create policy profils_admin on public.profils for all using (public.est_admin()) with check (public.est_admin());

-- Chantiers et saisies : tous les membres actifs lisent et écrivent (suppression = supprime = true).
create policy chantiers_lecture on public.chantiers for select using (public.est_membre());
create policy chantiers_ajout on public.chantiers for insert with check (public.est_membre());
create policy chantiers_modif on public.chantiers for update using (public.est_membre()) with check (public.est_membre());
create policy saisies_lecture on public.saisies for select using (public.est_membre());
create policy saisies_ajout on public.saisies for insert with check (public.est_membre());
create policy saisies_modif on public.saisies for update using (public.est_membre()) with check (public.est_membre());

-- Catalogue et réglages : lecture par les membres, écriture par l'admin.
create policy catalogue_lecture on public.catalogue for select using (public.est_membre());
create policy catalogue_admin on public.catalogue for all using (public.est_admin()) with check (public.est_admin());
create policy reglages_lecture on public.reglages for select using (public.est_membre());
create policy reglages_admin on public.reglages for all using (public.est_admin()) with check (public.est_admin());

-- Crée le profil à l'inscription d'un compte (rôle chef par défaut, à passer en admin pour le patron).
create function public.nouveau_compte() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profils (id, nom) values (new.id, coalesce(new.raw_user_meta_data->>'nom', split_part(new.email, '@', 1)));
  return new;
end $$;
create trigger t_nouveau_compte after insert on auth.users for each row execute function public.nouveau_compte();

insert into public.reglages (id, data) values (1, '{
  "depart": {"nom": "Lourdes", "dep": "65", "lat": 43.1075, "lon": -0.077},
  "panier": 14.1, "panierHeure": "14:00", "agences": [],
  "zones": {"1": {"trajet": 2.2, "transport": 3.63}, "2": {"trajet": 4.37, "transport": 7.25},
            "3": {"trajet": 5.72, "transport": 10.86}, "4": {"trajet": 7.49, "transport": 14.49},
            "5": {"trajet": 9.45, "transport": 18.09}}
}'::jsonb);
