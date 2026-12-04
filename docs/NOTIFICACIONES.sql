-- ROGUE GARAGE · Notificaciones en tiempo real
-- Ejecutar UNA vez en Supabase > SQL Editor. Se puede repetir sin problema.

-- 1) Activar Realtime para pedidos (aviso al admin) y productos (novedades al cliente)
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders') then
    alter publication supabase_realtime add table public.orders;
  end if;

  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'products') then
    alter publication supabase_realtime add table public.products;
  end if;
end $$;

-- 2) El admin puede leer todos los pedidos y sus productos
--    (si ya podía, estas políticas no estorban: se suman a las existentes)
drop policy if exists "admin ve pedidos" on public.orders;
create policy "admin ve pedidos" on public.orders
  for select using (public.is_admin());

drop policy if exists "admin ve items de pedidos" on public.order_items;
create policy "admin ve items de pedidos" on public.order_items
  for select using (public.is_admin());