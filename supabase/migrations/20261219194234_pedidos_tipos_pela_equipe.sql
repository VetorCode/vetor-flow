-- A equipe também informa o tipo de peça ao criar o pedido (antes só o cliente, pelo portal).
grant insert (tipos_solicitados, tipo_outro) on public.pedidos to authenticated;
grant update (tipos_solicitados, tipo_outro) on public.pedidos to authenticated;
