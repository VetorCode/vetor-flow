-- O cliente anexa arquivos de referência ao pedido que acabou de fazer pelo portal. Ele não escreve direto
-- em referencias nem no Storage: o servidor reserva o caminho (com a chave de serviço, depois de conferir que
-- o pedido é dele) e esta função registra o arquivo. Só vale para o autor do pedido, enquanto ele está em
-- triagem, e só para arquivo que realmente subiu para a pasta do pedido.
create or replace function public.anexar_arquivo_pedido_portal(
  p_pedido uuid,
  p_caminho text,
  p_nome text,
  p_tamanho bigint,
  p_tipo_mime text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ped public.pedidos;
  v_nome text := btrim(coalesce(p_nome, ''));
begin
  if auth.uid() is null or app.agencia_ativa() is null or app.sou_equipe() then
    raise exception 'Só o cliente anexa arquivos pelo portal.' using errcode = '42501';
  end if;
  select * into v_ped from public.pedidos
   where id = p_pedido and agencia_id = app.agencia_ativa() and excluido_em is null
     and origem = 'portal' and criado_por = auth.uid();
  if not found then
    raise exception 'Pedido não encontrado.' using errcode = 'P0001';
  end if;
  if v_ped.estado <> 'triagem' then
    raise exception 'Este pedido já está em andamento. Fale com o atendimento para enviar mais arquivos.'
      using errcode = 'P0001';
  end if;
  if length(v_nome) < 1 or length(v_nome) > 200 then
    raise exception 'Nome de arquivo inválido.' using errcode = '22023';
  end if;
  if p_tamanho is null or p_tamanho < 0 or p_tamanho > 50 * 1024 * 1024 then
    raise exception 'Arquivo maior que 50 MB.' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'arquivos' and o.name = p_caminho) then
    raise exception 'O arquivo não foi enviado.' using errcode = 'P0001';
  end if;

  insert into public.referencias (agencia_id, pedido_id, tipo, titulo, caminho, tamanho, tipo_mime)
  values (v_ped.agencia_id, v_ped.id, 'arquivo', v_nome, p_caminho, p_tamanho, left(p_tipo_mime, 120));
end;
$$;
revoke execute on function public.anexar_arquivo_pedido_portal(uuid, text, text, bigint, text) from public, anon;
grant execute on function public.anexar_arquivo_pedido_portal(uuid, text, text, bigint, text) to authenticated;
