-- Memoriza a qual imóvel corresponde cada anúncio do CSV do Airbnb
-- (/admin/relatorios/importar-airbnb). Migration só aditiva.
-- RLS ligado sem policies: só o servidor (service-role) acessa.

create table if not exists public.airbnb_listing_links (
  listing_name text primary key,
  property_id text not null
    references public.property_catalog(id) on delete cascade,
  updated_at timestamptz not null default now()
);

alter table public.airbnb_listing_links enable row level security;
