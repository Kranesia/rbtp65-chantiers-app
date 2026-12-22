-- Sécurité : TRUNCATE (vider une table) contourne les règles d'accès (RLS).
-- Les comptes de l'application n'en ont jamais besoin : on le retire partout, ainsi que REFERENCES et TRIGGER,
-- et pour les tables créées plus tard.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke truncate, references, trigger on tables from anon, authenticated;
