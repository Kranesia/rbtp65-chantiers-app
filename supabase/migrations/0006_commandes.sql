-- Bons de commande fournisseurs créés dans l'application, et fournisseurs repris de Costructor.

create table if not exists public.costructor_fournisseurs (
  id text primary key,
  nom text not null,
  email text,
  telephone text,
  rue text,
  complement text,
  cp text,
  ville text,
  siret text,
  supprime boolean not null default false,
  updated_at timestamptz not null default now()
);
drop trigger if exists t_costructor_fournisseurs on public.costructor_fournisseurs;
create trigger t_costructor_fournisseurs before insert or update on public.costructor_fournisseurs for each row execute function public.touch_updated_at();
alter table public.costructor_fournisseurs enable row level security;
drop policy if exists fournisseurs_lecture on public.costructor_fournisseurs;
create policy fournisseurs_lecture on public.costructor_fournisseurs for select using (public.est_membre());

create table if not exists public.commandes (
  id text primary key,
  numero text not null,
  chantier_id text references public.chantiers on delete set null,
  date date not null,
  data jsonb not null default '{}'::jsonb,  -- fournisseur, livraison, lignes, notes, statut…
  supprime boolean not null default false,
  created_by uuid default auth.uid() references auth.users,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists commandes_maj_idx on public.commandes (updated_at);
drop trigger if exists t_commandes on public.commandes;
create trigger t_commandes before insert or update on public.commandes for each row execute function public.touch_updated_at();
alter table public.commandes enable row level security;
drop policy if exists commandes_lecture on public.commandes;
drop policy if exists commandes_ajout on public.commandes;
drop policy if exists commandes_modif on public.commandes;
create policy commandes_lecture on public.commandes for select using (public.est_membre());
create policy commandes_ajout on public.commandes for insert with check (public.est_membre());
create policy commandes_modif on public.commandes for update using (public.est_membre()) with check (public.est_membre());

grant select on public.costructor_fournisseurs to authenticated;
grant select, insert, update on public.commandes to authenticated;
grant select, insert, update, delete on public.costructor_fournisseurs, public.commandes to service_role;
