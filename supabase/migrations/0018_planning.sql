-- Planning des équipes et des engins : une ligne par chantier et par jour (affectation).
-- Responsable et chefs de chantier.
create table if not exists public.planning (
  id text primary key,
  date date not null,
  chantier_id text,
  data jsonb not null default '{}'::jsonb,
  supprime boolean not null default false,
  created_by uuid default auth.uid() references auth.users,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists planning_maj_idx on public.planning (updated_at);
create index if not exists planning_date_idx on public.planning (date);
drop trigger if exists t_planning on public.planning;
create trigger t_planning before insert or update on public.planning for each row execute function public.touch_updated_at();
alter table public.planning enable row level security;
drop policy if exists planning_lecture on public.planning;
drop policy if exists planning_ajout on public.planning;
drop policy if exists planning_modif on public.planning;
create policy planning_lecture on public.planning for select using (public.est_membre());
create policy planning_ajout on public.planning for insert with check (public.est_membre());
create policy planning_modif on public.planning for update using (public.est_membre()) with check (public.est_membre());
grant select, insert, update on public.planning to authenticated;
grant select, insert, update, delete on public.planning to service_role;
