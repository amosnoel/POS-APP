-- Speeds up partial IMEI search (ILIKE '%...%') used by Historiku i Produktit.
-- Run once in the Supabase SQL Editor.
create extension if not exists pg_trgm with schema extensions;

create index if not exists products_imei_trgm        on public.products        using gin ("IMEI" gin_trgm_ops);
create index if not exists order_item_imei_trgm      on public.order_item      using gin ("IMEI" gin_trgm_ops);
create index if not exists service_imei_trgm         on public.service         using gin ("IMEI" gin_trgm_ops);
create index if not exists supply_products_imei_trgm on public.supply_products using gin ("IMEI" gin_trgm_ops);
create index if not exists client_service_imei_trgm  on public.client_service  using gin ("IMEI" gin_trgm_ops);
