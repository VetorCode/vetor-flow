-- Corrige as regras de arquivos: mantém a pasta de diárias (que a migração anterior tinha omitido)
-- e acrescenta a pasta de comentários.
drop policy arquivos_ler on storage.objects;
create policy arquivos_ler on storage.objects for select to authenticated
  using (
    bucket_id = 'arquivos'
    and (storage.foldername(name))[1] = (select app.agencia_ativa())::text
    and (
      ((select app.sou_equipe())
        and (
          (storage.foldername(name))[2] not in ('clientes', 'pecas', 'pedidos', 'diarias', 'comentarios')
          or ((storage.foldername(name))[2] in ('clientes', 'pecas', 'pedidos', 'comentarios')
              and (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c))
          or ((storage.foldername(name))[2] = 'diarias'
              and (select app.posso('contratos.ver'))
              and (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c))
        ))
      or ((storage.foldername(name))[2] = 'clientes'
          and (storage.foldername(name))[3] in (select c::text from app.meus_clientes() c))
      or ((storage.foldername(name))[2] = 'pecas'
          and (storage.foldername(name))[3] in (select c::text from app.meus_clientes() c)
          and exists (select 1 from public.versoes v where v.caminho = name))
    )
  );

drop policy arquivos_enviar on storage.objects;
create policy arquivos_enviar on storage.objects for insert to authenticated
  with check (
    bucket_id = 'arquivos'
    and (storage.foldername(name))[1] = (select app.agencia_ativa())::text
    and (select app.sou_equipe())
    and (
      (storage.foldername(name))[2] not in ('clientes', 'pecas', 'pedidos', 'diarias', 'comentarios')
      or ((storage.foldername(name))[2] = 'clientes'
          and (select app.posso('clientes.editar'))
          and (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c))
      or ((storage.foldername(name))[2] in ('pecas', 'pedidos', 'comentarios')
          and (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c))
      or ((storage.foldername(name))[2] = 'diarias'
          and (select app.posso('pedidos.triar'))
          and (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c))
    )
  );
