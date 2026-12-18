-- A agência decide, empresa por empresa, se o cliente cria e publica as próprias assinaturas de e-mail
-- (modelo, fila, planilha) sem depender da equipe. Desligado por padrão.
alter table public.assinaturas_email
  add column cliente_opera boolean not null default false;

-- Cliente com acesso à empresa, assinatura habilitada e operação liberada pela agência.
create function app.cliente_opera_assinatura(p_cliente uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select not (select app.sou_equipe())
    and p_cliente in (select app.meus_clientes())
    and exists (
      select 1
      from public.assinaturas_email a
      join public.clientes c on c.agencia_id = a.agencia_id and c.id = a.cliente_id
      where a.agencia_id = (select app.agencia_ativa())
        and a.cliente_id = p_cliente
        and a.habilitada and a.cliente_opera and a.excluido_em is null
        and c.excluido_em is null and c.status = 'ativo'
    )
$$;
revoke execute on function app.cliente_opera_assinatura(uuid) from public, anon;
grant execute on function app.cliente_opera_assinatura(uuid) to authenticated;

-- A agência liga e desliga a operação pelo cliente.
create function public.definir_cliente_opera_assinatura(p_cliente uuid, p_valor boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.pode_configurar_assinatura_email(p_cliente) then
    raise exception 'Você não tem permissão para configurar a assinatura desta empresa.' using errcode = '42501';
  end if;
  update public.assinaturas_email
     set cliente_opera = coalesce(p_valor, false)
   where agencia_id = (select app.agencia_ativa()) and cliente_id = p_cliente and excluido_em is null;
  if not found then
    raise exception 'Salve e habilite o modelo da assinatura antes de liberar para o cliente.' using errcode = 'P0002';
  end if;
end;
$$;
revoke execute on function public.definir_cliente_opera_assinatura(uuid, boolean) from public, anon;
grant execute on function public.definir_cliente_opera_assinatura(uuid, boolean) to authenticated;

-- O cliente salva o visual (sem mexer em habilitação, site ou liberação).
create function public.salvar_visual_assinatura_cliente(
  p_cliente uuid, p_logo_url text, p_rodape text, p_fundo_modelo text, p_textura_modelo text,
  p_layout_modelo text, p_cor_destaque text
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not app.cliente_opera_assinatura(p_cliente) then
    raise exception 'A agência ainda não liberou a edição da assinatura para a sua empresa.' using errcode = '42501';
  end if;
  update public.assinaturas_email
     set logo_url = p_logo_url, rodape = p_rodape, fundo_modelo = p_fundo_modelo,
         textura_modelo = p_textura_modelo, layout_modelo = p_layout_modelo, cor_destaque = p_cor_destaque
   where agencia_id = (select app.agencia_ativa()) and cliente_id = p_cliente and excluido_em is null;
end;
$$;
revoke execute on function public.salvar_visual_assinatura_cliente(uuid, text, text, text, text, text, text) from public, anon;
grant execute on function public.salvar_visual_assinatura_cliente(uuid, text, text, text, text, text, text) to authenticated;

-- Fila de assinaturas: o cliente liberado vê, publica e retira as da própria empresa.
create policy assinaturas_publicadas_ver_cliente on public.assinaturas_publicadas
for select to authenticated using (
  agencia_id = (select app.agencia_ativa()) and (select app.cliente_opera_assinatura(cliente_id))
);
create policy assinaturas_publicadas_criar_cliente on public.assinaturas_publicadas
for insert to authenticated with check (
  agencia_id = (select app.agencia_ativa()) and (select app.cliente_opera_assinatura(cliente_id))
);
create policy assinaturas_publicadas_retirar_cliente on public.assinaturas_publicadas
for update to authenticated using (
  agencia_id = (select app.agencia_ativa()) and (select app.cliente_opera_assinatura(cliente_id))
) with check (
  agencia_id = (select app.agencia_ativa()) and (select app.cliente_opera_assinatura(cliente_id))
);

-- Imagens que vão dentro dos e-mails: o cliente liberado envia só para a pasta da própria empresa.
create policy assinaturas_enviar_cliente on storage.objects for insert to authenticated
  with check (
    bucket_id = 'assinaturas'
    and case
      when (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then (select app.cliente_opera_assinatura(((storage.foldername(name))[1])::uuid))
      else false
    end
  );
