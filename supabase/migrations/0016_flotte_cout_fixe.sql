-- Coût fixe annuel des véhicules et engins (assurance, crédit-bail, amortissement), réservé comme le coût par jour.
alter table public.flotte_couts add column if not exists cout_fixe_an numeric;
