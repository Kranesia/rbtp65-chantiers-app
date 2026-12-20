-- La fonction serveur « comptes » utilise le rôle service_role : les projets Supabase récents
-- ne lui donnent plus de droits automatiques sur les tables créées en SQL.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
