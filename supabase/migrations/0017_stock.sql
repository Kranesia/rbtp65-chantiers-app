-- Gestion des stocks du dépôt : articles et mouvements (entrées, sorties vers chantier, retours, inventaire).
-- Responsable et chefs de chantier (pas les conducteurs).
create table if not exists public.stock_articles (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  supprime boolean not null default false,
  created_by uuid default auth.uid() references auth.users,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.stock_mouvements (
  id text primary key,
  article_id text not null,
  date date not null,
  data jsonb not null default '{}'::jsonb,
  supprime boolean not null default false,
  created_by uuid default auth.uid() references auth.users,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists stock_articles_maj_idx on public.stock_articles (updated_at);
create index if not exists stock_mouvements_maj_idx on public.stock_mouvements (updated_at);
drop trigger if exists t_stock_articles on public.stock_articles;
create trigger t_stock_articles before insert or update on public.stock_articles for each row execute function public.touch_updated_at();
drop trigger if exists t_stock_mouvements on public.stock_mouvements;
create trigger t_stock_mouvements before insert or update on public.stock_mouvements for each row execute function public.touch_updated_at();
alter table public.stock_articles enable row level security;
alter table public.stock_mouvements enable row level security;
do $$ declare t text; begin
  foreach t in array array['stock_articles', 'stock_mouvements'] loop
    execute format('drop policy if exists %I on public.%I', t || '_lecture', t);
    execute format('drop policy if exists %I on public.%I', t || '_ajout', t);
    execute format('drop policy if exists %I on public.%I', t || '_modif', t);
    execute format('create policy %I on public.%I for select using (public.est_membre())', t || '_lecture', t);
    execute format('create policy %I on public.%I for insert with check (public.est_membre())', t || '_ajout', t);
    execute format('create policy %I on public.%I for update using (public.est_membre()) with check (public.est_membre())', t || '_modif', t);
  end loop;
end $$;
grant select, insert, update on public.stock_articles, public.stock_mouvements to authenticated;
grant select, insert, update, delete on public.stock_articles, public.stock_mouvements to service_role;
