-- Factures fournisseurs reprises de Costructor (en-têtes seulement), pour le contrôle face aux commandes et livraisons.
-- Données financières : lisibles par le responsable uniquement.
create table if not exists public.costructor_factures (
  id text primary key,
  fournisseur_id text,
  fournisseur text not null default '',
  numero text,
  date date not null,
  echeance date,
  ht numeric not null default 0,
  ttc numeric,
  statut text,
  type text,
  projets jsonb not null default '[]'::jsonb,
  doublon boolean not null default false,
  url text,
  supprime boolean not null default false,
  updated_at timestamptz not null default now()
);
create index if not exists costructor_factures_maj_idx on public.costructor_factures (updated_at);
drop trigger if exists t_costructor_factures on public.costructor_factures;
create trigger t_costructor_factures before insert or update on public.costructor_factures for each row execute function public.touch_updated_at();
alter table public.costructor_factures enable row level security;
drop policy if exists factures_lecture on public.costructor_factures;
create policy factures_lecture on public.costructor_factures for select using (public.est_admin());
grant select on public.costructor_factures to authenticated;
grant select, insert, update, delete on public.costructor_factures to service_role;
