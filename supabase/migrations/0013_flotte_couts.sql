-- Coût interne par jour des véhicules et engins : sorti de la fiche (lisible par les conducteurs)
-- pour n'être lu que par les responsables et chefs de chantier, et modifié que par le responsable.
create table if not exists public.flotte_couts (
  id text primary key,                 -- identifiant du véhicule (flotte.id)
  cout_jour numeric,
  supprime boolean not null default false,
  updated_at timestamptz not null default now()
);
create index if not exists flotte_couts_maj_idx on public.flotte_couts (updated_at);
drop trigger if exists t_flotte_couts on public.flotte_couts;
create trigger t_flotte_couts before insert or update on public.flotte_couts for each row execute function public.touch_updated_at();
alter table public.flotte_couts enable row level security;
drop policy if exists flotte_couts_lecture on public.flotte_couts;
drop policy if exists flotte_couts_ajout on public.flotte_couts;
drop policy if exists flotte_couts_modif on public.flotte_couts;
create policy flotte_couts_lecture on public.flotte_couts for select using (public.est_membre());
create policy flotte_couts_ajout on public.flotte_couts for insert with check (public.est_admin());
create policy flotte_couts_modif on public.flotte_couts for update using (public.est_admin()) with check (public.est_admin());
grant select, insert, update on public.flotte_couts to authenticated;
grant select, insert, update, delete on public.flotte_couts to service_role;

-- Reprise des coûts déjà saisis, puis retrait de la fiche.
insert into public.flotte_couts (id, cout_jour)
  select id, (data->>'coutJour')::numeric from public.flotte where data ? 'coutJour'
  on conflict (id) do update set cout_jour = excluded.cout_jour;
update public.flotte set data = data - 'coutJour' where data ? 'coutJour';
