-- O cliente vê e edita as assinaturas de e-mail da própria empresa sem a agência precisar ligar nada.
-- A agência continua podendo bloquear, empresa por empresa, em Clientes → Assinaturas.
alter table public.assinaturas_email alter column cliente_opera set default true;

-- Empresas que já existem (só empresa ativa pode ficar habilitada).
insert into public.assinaturas_email (agencia_id, cliente_id, habilitada, cliente_opera)
select c.agencia_id, c.id, c.status = 'ativo', true
from public.clientes c
where c.excluido_em is null
on conflict (agencia_id, cliente_id) do update
  set habilitada = excluded.habilitada, cliente_opera = true
  where assinaturas_email.excluido_em is null;

-- Empresa nova já nasce liberada; o prospect é liberado quando vira cliente ativo.
create function app.liberar_assinatura_da_empresa()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.assinaturas_email as a (agencia_id, cliente_id, habilitada, cliente_opera)
  values (new.agencia_id, new.id, new.status = 'ativo', true)
  on conflict (agencia_id, cliente_id) do update set habilitada = excluded.habilitada
    where a.excluido_em is null;
  return new;
end;
$$;
revoke execute on function app.liberar_assinatura_da_empresa() from public, anon, authenticated;

create trigger clientes_liberar_assinatura after insert on public.clientes
  for each row execute function app.liberar_assinatura_da_empresa();
create trigger clientes_liberar_assinatura_ao_ativar after update of status on public.clientes
  for each row when (old.status = 'prospect' and new.status = 'ativo')
  execute function app.liberar_assinatura_da_empresa();

-- O site vem da ficha: sem ele, a regra "logo no domínio do site" recusava o salvamento do cliente.
create or replace function public.salvar_visual_assinatura_cliente(
  p_cliente uuid, p_logo_url text, p_rodape text, p_fundo_modelo text, p_textura_modelo text,
  p_layout_modelo text, p_cor_destaque text
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_site text;
begin
  if not app.cliente_opera_assinatura(p_cliente) then
    raise exception 'A agência ainda não liberou a edição da assinatura para a sua empresa.' using errcode = '42501';
  end if;
  select regexp_replace(btrim(coalesce(c.site, '')), '^https?://', '', 'i') into v_site
  from public.clientes c
  where c.agencia_id = (select app.agencia_ativa()) and c.id = p_cliente;
  v_site := 'https://' || lower(split_part(v_site, '/', 1)) || '/';
  if v_site !~ '^https://([a-z0-9-]+\.)+[a-z]{2,63}/$' then
    v_site := null;
  end if;
  update public.assinaturas_email a
     set site = coalesce(v_site, a.site),
         logo_url = p_logo_url, rodape = p_rodape, fundo_modelo = p_fundo_modelo,
         textura_modelo = p_textura_modelo, layout_modelo = p_layout_modelo, cor_destaque = p_cor_destaque
   where a.agencia_id = (select app.agencia_ativa()) and a.cliente_id = p_cliente and a.excluido_em is null;
end;
$$;
