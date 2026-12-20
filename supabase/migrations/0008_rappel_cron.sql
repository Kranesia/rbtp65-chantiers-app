-- Rappel de 16 h 30 : pg_cron appelle la fonction « rappel » en semaine.
-- 14 h 30 et 15 h 30 UTC couvrent 16 h 30 à Paris en hiver comme en été ; la fonction ne garde que 16 h (heure de Paris).
-- Remplacer <RAPPEL_SECRET> par le secret enregistré dans les secrets des fonctions (déjà fait sur le projet en production).
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('rappel-1630', '30 14,15 * * 1-5', $$
  select net.http_post(
    url := 'https://pfxaslhjaxwyyzvsurmi.supabase.co/functions/v1/rappel',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-rappel', '<RAPPEL_SECRET>'),
    body := '{}'::jsonb)
$$);
