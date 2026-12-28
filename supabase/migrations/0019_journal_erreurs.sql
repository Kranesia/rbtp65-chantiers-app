-- Journal des erreurs de l'application (écran qui plante, erreur inattendue) : pour corriger sans attendre une capture.
create table if not exists public.journal_erreurs (
  id bigserial primary key,
  cree timestamptz not null default now(),
  user_id uuid default auth.uid(),
  ecran text,
  message text,
  pile text,
  plateforme text,
  version text
);
create index if not exists journal_erreurs_cree_idx on public.journal_erreurs (cree desc);
alter table public.journal_erreurs enable row level security;
drop policy if exists erreurs_ajout on public.journal_erreurs;
drop policy if exists erreurs_lecture on public.journal_erreurs;
-- Chaque compte connecté peut signaler une erreur (à son nom) ; seul le responsable les lit.
create policy erreurs_ajout on public.journal_erreurs for insert to authenticated with check (user_id = auth.uid());
create policy erreurs_lecture on public.journal_erreurs for select using (public.est_admin());
grant insert, select on public.journal_erreurs to authenticated;
grant usage, select on sequence public.journal_erreurs_id_seq to authenticated;
grant select, insert, update, delete on public.journal_erreurs to service_role;
