-- Remove o cliente de teste "TESTE · Horizonte Nutrição" (criado só para ver o sistema cheio).
-- Exclusão lógica: o cliente e tudo o que aponta para ele ganham excluido_em e somem das telas;
-- os dados continuam no banco e dá para restaurar zerando excluido_em. Em banco sem esse
-- cliente (testes, agência nova) não faz nada.
do $$
declare
  v_cliente uuid;
  v_tabela  text;
begin
  for v_cliente in
    select id from public.clientes where codigo = 'TESTE' and nome like 'TESTE · %' and excluido_em is null
  loop
    for v_tabela in
      select c.table_name
      from information_schema.columns c
      join information_schema.tables x
        on x.table_schema = c.table_schema and x.table_name = c.table_name and x.table_type = 'BASE TABLE'
      where c.table_schema = 'public' and c.column_name = 'cliente_id'
        and exists (
          select 1 from information_schema.columns e
          where e.table_schema = 'public' and e.table_name = c.table_name and e.column_name = 'excluido_em'
        )
      order by c.table_name
    loop
      execute format(
        'update public.%I set excluido_em = now() where cliente_id = $1 and excluido_em is null', v_tabela
      ) using v_cliente;
    end loop;
    update public.clientes set excluido_em = now() where id = v_cliente;
  end loop;
end
$$;
