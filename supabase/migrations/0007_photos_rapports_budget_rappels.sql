-- Photos (bons de livraison, rapports), rapports journaliers, devis Costructor (budget), abonnements aux rappels.

-- 1. Photos : stockage privé, accessible aux membres actifs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists photos_lecture on storage.objects;
drop policy if exists photos_ajout on storage.objects;
drop policy if exists photos_modif on storage.objects;
create policy photos_lecture on storage.objects for select to authenticated using (bucket_id = 'photos' and public.est_membre());
create policy photos_ajout on storage.objects for insert to authenticated with check (bucket_id = 'photos' and public.est_membre());
create policy photos_modif on storage.objects for update to authenticated using (bucket_id = 'photos' and public.est_membre());

-- 2. Rapports de chantier journaliers.
create table if not exists public.rapports (
  id text primary key,
  chantier_id text references public.chantiers on delete cascade,
  date date not null,
  data jsonb not null default '{}'::jsonb, -- météo, intempéries, travaux, problèmes, photos, auteur…
  supprime boolean not null default false,
  created_by uuid default auth.uid() references auth.users,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rapports_maj_idx on public.rapports (updated_at);
drop trigger if exists t_rapports on public.rapports;
create trigger t_rapports before insert or update on public.rapports for each row execute function public.touch_updated_at();
alter table public.rapports enable row level security;
drop policy if exists rapports_lecture on public.rapports;
drop policy if exists rapports_ajout on public.rapports;
drop policy if exists rapports_modif on public.rapports;
create policy rapports_lecture on public.rapports for select using (public.est_membre());
create policy rapports_ajout on public.rapports for insert with check (public.est_membre());
create policy rapports_modif on public.rapports for update using (public.est_membre()) with check (public.est_membre());
grant select, insert, update on public.rapports to authenticated;

-- 3. Devis Costructor (liste et budget calculé), et devis choisi pour chaque chantier.
create table if not exists public.costructor_devis (
  id text primary key,
  numero text,
  client text,
  objet text,
  montant_ht numeric,
  statut text,
  emis_le date,
  budget jsonb,           -- postes prévus (fournitures, engins, main-d'œuvre, sous-traitance)
  budget_maj timestamptz,
  supprime boolean not null default false,
  updated_at timestamptz not null default now()
);
drop trigger if exists t_costructor_devis on public.costructor_devis;
create trigger t_costructor_devis before insert or update on public.costructor_devis for each row execute function public.touch_updated_at();
alter table public.costructor_devis enable row level security;
drop policy if exists devis_lecture on public.costructor_devis;
create policy devis_lecture on public.costructor_devis for select using (public.est_membre());
grant select on public.costructor_devis to authenticated;
alter table public.chantiers add column if not exists devis_id text;

-- 4. Abonnements aux rappels (notifications Web Push du site installé).
create table if not exists public.push_abonnements (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  abonnement jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.push_abonnements enable row level security;
drop policy if exists push_soi on public.push_abonnements;
create policy push_soi on public.push_abonnements for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.push_abonnements to authenticated;

grant select, insert, update, delete on public.rapports, public.costructor_devis, public.push_abonnements to service_role;

-- Publication du rapport sur le fil du chantier Costructor (posée par la synchro de nuit, jamais effacée par un téléphone).
alter table public.rapports add column if not exists costructor_post text;
create or replace function public.garder_post_costructor() returns trigger language plpgsql as $$
begin
  if new.costructor_post is null and old.costructor_post is not null then new.costructor_post := old.costructor_post; end if;
  return new;
end $$;
drop trigger if exists t_rapports_post on public.rapports;
create trigger t_rapports_post before update on public.rapports for each row execute function public.garder_post_costructor();
-- Même protection pour le devis choisi sur un chantier.
create or replace function public.garder_liaison_costructor() returns trigger language plpgsql as $$
begin
  if new.costructor_id is null and old.costructor_id is not null then new.costructor_id := old.costructor_id; end if;
  return new;
end $$;
