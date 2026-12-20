-- Droits d'accès des utilisateurs connectés aux tables.
-- Les projets Supabase récents ne donnent plus ces droits automatiquement aux tables créées en SQL.
-- La sécurité reste assurée par les règles RLS de 0001_init.sql (membre actif, admin).
-- Les visiteurs non connectés (anon) n'ont toujours aucun accès.
grant usage on schema public to authenticated;
grant select, insert, update on public.chantiers, public.saisies to authenticated;
grant select, insert, update, delete on public.catalogue, public.reglages, public.profils to authenticated;
grant execute on function public.est_membre(), public.est_admin() to authenticated;
