-- Gestion de la flotte : véhicules, camions, engins, remorques (fiches gérées par le responsable)
-- et carnet de bord rempli par les équipes (pleins, relevés de compteur, entretiens, pannes).
create table if not exists public.flotte (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  supprime boolean not null default false,
  created_by uuid default auth.uid() references auth.users,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.flotte_journal (
  id text primary key,
  vehicule_id text not null,
  date date not null,
  data jsonb not null default '{}'::jsonb,
  supprime boolean not null default false,
  created_by uuid default auth.uid() references auth.users,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists flotte_maj_idx on public.flotte (updated_at);
create index if not exists flotte_journal_maj_idx on public.flotte_journal (updated_at);
drop trigger if exists t_flotte on public.flotte;
create trigger t_flotte before insert or update on public.flotte for each row execute function public.touch_updated_at();
drop trigger if exists t_flotte_journal on public.flotte_journal;
create trigger t_flotte_journal before insert or update on public.flotte_journal for each row execute function public.touch_updated_at();

alter table public.flotte enable row level security;
alter table public.flotte_journal enable row level security;
drop policy if exists flotte_lecture on public.flotte;
drop policy if exists flotte_ajout on public.flotte;
drop policy if exists flotte_modif on public.flotte;
create policy flotte_lecture on public.flotte for select using (public.est_membre());
create policy flotte_ajout on public.flotte for insert with check (public.est_admin());
create policy flotte_modif on public.flotte for update using (public.est_admin()) with check (public.est_admin());
drop policy if exists flotte_journal_lecture on public.flotte_journal;
drop policy if exists flotte_journal_ajout on public.flotte_journal;
drop policy if exists flotte_journal_modif on public.flotte_journal;
create policy flotte_journal_lecture on public.flotte_journal for select using (public.est_membre());
create policy flotte_journal_ajout on public.flotte_journal for insert with check (public.est_membre());
create policy flotte_journal_modif on public.flotte_journal for update using (public.est_membre()) with check (public.est_membre());

grant select, insert, update on public.flotte, public.flotte_journal to authenticated;
grant select, insert, update, delete on public.flotte, public.flotte_journal to service_role;
