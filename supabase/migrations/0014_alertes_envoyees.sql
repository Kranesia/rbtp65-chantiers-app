-- Trace des alertes déjà envoyées par le rappel (dérapages de budget) : chacune n'est notifiée qu'une fois.
create table if not exists public.alertes_envoyees (
  cle text primary key,            -- chantier:type d'alerte
  message text,
  envoye_le timestamptz not null default now()
);
alter table public.alertes_envoyees enable row level security;  -- aucune règle : réservé au serveur
revoke all on public.alertes_envoyees from anon, authenticated;
grant select, insert, update, delete on public.alertes_envoyees to service_role;
