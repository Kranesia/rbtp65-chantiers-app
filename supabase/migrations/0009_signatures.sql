-- Signatures des relevés d'heures (intérimaires), tracées au doigt dans l'application.
create table if not exists public.signatures (
  id text primary key,            -- semaine|agence|intérimaire
  data jsonb not null default '{}'::jsonb,
  supprime boolean not null default false,
  created_by uuid default auth.uid() references auth.users,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists signatures_maj_idx on public.signatures (updated_at);
drop trigger if exists t_signatures on public.signatures;
create trigger t_signatures before insert or update on public.signatures for each row execute function public.touch_updated_at();
alter table public.signatures enable row level security;
drop policy if exists signatures_lecture on public.signatures;
drop policy if exists signatures_ajout on public.signatures;
drop policy if exists signatures_modif on public.signatures;
create policy signatures_lecture on public.signatures for select using (public.est_membre());
create policy signatures_ajout on public.signatures for insert with check (public.est_membre());
create policy signatures_modif on public.signatures for update using (public.est_membre()) with check (public.est_membre());
grant select, insert, update on public.signatures to authenticated;
grant select, insert, update, delete on public.signatures to service_role;
