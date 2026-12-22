-- Rôle « conducteur » : accès à la flotte seulement (voir le parc, remplir le carnet de bord, photos de la flotte).
-- Les membres « complets » (chantiers, saisies, devis…) restent les responsables et les chefs de chantier.
alter table public.profils drop constraint if exists profils_role_check;
alter table public.profils add constraint profils_role_check check (role in ('admin', 'chef', 'conducteur'));

create or replace function public.est_membre() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profils where id = auth.uid() and actif and role in ('admin', 'chef'))
$$;
create or replace function public.acces_flotte() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profils where id = auth.uid() and actif)
$$;
revoke execute on function public.acces_flotte() from public, anon;
grant execute on function public.acces_flotte() to authenticated;

drop policy if exists flotte_lecture on public.flotte;
create policy flotte_lecture on public.flotte for select using (public.acces_flotte());
drop policy if exists flotte_journal_lecture on public.flotte_journal;
drop policy if exists flotte_journal_ajout on public.flotte_journal;
drop policy if exists flotte_journal_modif on public.flotte_journal;
create policy flotte_journal_lecture on public.flotte_journal for select using (public.acces_flotte());
create policy flotte_journal_ajout on public.flotte_journal for insert with check (public.acces_flotte());
create policy flotte_journal_modif on public.flotte_journal for update using (public.acces_flotte()) with check (public.acces_flotte());

-- Photos : un conducteur ne lit et n'ajoute que celles du dossier flotte/.
drop policy if exists photos_lecture on storage.objects;
drop policy if exists photos_ajout on storage.objects;
drop policy if exists photos_modif on storage.objects;
create policy photos_lecture on storage.objects for select to authenticated using (bucket_id = 'photos' and (public.est_membre() or (public.acces_flotte() and name like 'flotte/%')));
create policy photos_ajout on storage.objects for insert to authenticated with check (bucket_id = 'photos' and (public.est_membre() or (public.acces_flotte() and name like 'flotte/%')));
create policy photos_modif on storage.objects for update to authenticated using (bucket_id = 'photos' and (public.est_membre() or (public.acces_flotte() and name like 'flotte/%')));
