-- Preço fixo de sexta e sábado, configurado por imóvel no novo
-- calendário de preços editável (/admin/precos/[propertyId]).
-- Mudança aditiva: o código atual continua funcionando antes e
-- depois desta migration (a coluna é opcional, nula por padrão).

alter table public.property_pricing
  add column if not exists weekend_price numeric(10,2)
    check (weekend_price is null or weekend_price > 0);
