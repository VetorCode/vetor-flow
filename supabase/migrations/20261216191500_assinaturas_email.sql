create table public.assinaturas_email (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null references public.agencias (id),
  cliente_id uuid not null,
  habilitada boolean not null default false,
  site text not null default '' check (
    site = '' or (length(site) <= 500 and site ~ '^https://([a-z0-9-]+\.)+[a-z]{2,63}/[^[:space:]]*$')
  ),
  logo_url text not null default '' check (
    logo_url = '' or (
      length(logo_url) <= 500
      and logo_url ~* '^https://([a-z0-9-]+\.)+[a-z]{2,63}/[^?#[:space:]]+\.(png|jpe?g)$'
      and lower(logo_url) not like '%/storage/v1/%'
      and site <> ''
      and (
        lower(split_part(logo_url, '/', 3)) = regexp_replace(split_part(site, '/', 3), '^www\.', '')
        or lower(split_part(logo_url, '/', 3)) like '%.' || regexp_replace(split_part(site, '/', 3), '^www\.', '')
      )
    )
  ),
  localizacao text not null default '' check (length(localizacao) <= 120),
  rodape text not null default '' check (length(rodape) <= 500),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por uuid default auth.uid(),
  excluido_em timestamptz,
  unique (agencia_id, cliente_id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id)
);

create trigger assinaturas_email_atualizado_em
before update on public.assinaturas_email
for each row execute function app.tocar_atualizado_em();

alter table public.assinaturas_email enable row level security;
revoke all on public.assinaturas_email from anon, authenticated;
grant select on public.assinaturas_email to authenticated;
grant insert (agencia_id, cliente_id, habilitada, site, logo_url, localizacao, rodape)
  on public.assinaturas_email to authenticated;
grant update (habilitada, site, logo_url, localizacao, rodape)
  on public.assinaturas_email to authenticated;

create function public.pode_configurar_assinatura_email(p_cliente uuid)
returns boolean
language sql stable security invoker set search_path = ''
as $$
  select (select app.sou_equipe()) and (select app.posso('clientes.editar'))
    and p_cliente in (select app.clientes_da_equipe())
    and exists (
      select 1 from public.clientes c
      where c.agencia_id = (select app.agencia_ativa())
        and c.id = p_cliente and c.excluido_em is null
    )
$$;
revoke execute on function public.pode_configurar_assinatura_email(uuid) from public, anon;
grant execute on function public.pode_configurar_assinatura_email(uuid) to authenticated;

create policy assinaturas_email_ver on public.assinaturas_email
for select to authenticated using (
  agencia_id = (select app.agencia_ativa())
  and excluido_em is null
  and exists (
    select 1 from public.clientes c
    where c.agencia_id = assinaturas_email.agencia_id
      and c.id = assinaturas_email.cliente_id and c.excluido_em is null
      and (
        ((select app.sou_equipe()) and (select app.posso('clientes.editar'))
          and c.id in (select app.clientes_da_equipe()))
        or (not (select app.sou_equipe()) and assinaturas_email.habilitada
          and c.status = 'ativo' and c.id in (select app.meus_clientes()))
      )
  )
);

create policy assinaturas_email_criar on public.assinaturas_email
for insert to authenticated with check (
  agencia_id = (select app.agencia_ativa()) and (select app.sou_equipe())
  and (select app.posso('clientes.editar'))
  and cliente_id in (select app.clientes_da_equipe())
  and exists (
    select 1 from public.clientes c
    where c.agencia_id = assinaturas_email.agencia_id
      and c.id = assinaturas_email.cliente_id and c.excluido_em is null
      and (not assinaturas_email.habilitada or c.status = 'ativo')
  )
);

create policy assinaturas_email_editar on public.assinaturas_email
for update to authenticated using (
  agencia_id = (select app.agencia_ativa()) and (select app.sou_equipe())
  and (select app.posso('clientes.editar'))
  and cliente_id in (select app.clientes_da_equipe())
  and excluido_em is null
) with check (
  agencia_id = (select app.agencia_ativa())
  and exists (
    select 1 from public.clientes c
    where c.agencia_id = assinaturas_email.agencia_id
      and c.id = assinaturas_email.cliente_id and c.excluido_em is null
      and (not assinaturas_email.habilitada or c.status = 'ativo')
  )
);

-- Atomicidade do primeiro salvamento e das edições sem mudar a publicação.
create function public.salvar_assinatura_email(
  p_cliente uuid, p_site text, p_logo_url text, p_localizacao text, p_rodape text,
  p_habilitada boolean
) returns void
language sql security invoker set search_path = ''
as $$
  insert into public.assinaturas_email as a (agencia_id, cliente_id, site, logo_url, localizacao, rodape, habilitada)
  values ((select app.agencia_ativa()), p_cliente, p_site, p_logo_url, p_localizacao, p_rodape, coalesce(p_habilitada, false))
  on conflict (agencia_id, cliente_id) do update set
    site = excluded.site, logo_url = excluded.logo_url, localizacao = excluded.localizacao,
    rodape = excluded.rodape, habilitada = coalesce(p_habilitada, a.habilitada)
$$;
revoke execute on function public.salvar_assinatura_email(uuid, text, text, text, text, boolean) from public, anon;
grant execute on function public.salvar_assinatura_email(uuid, text, text, text, text, boolean) to authenticated;

-- O histórico contém a identidade da operação e o estado de publicação.
create function app.registrar_atividade_assinatura_email()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and (to_jsonb(old) - 'atualizado_em') = (to_jsonb(new) - 'atualizado_em') then
    return new;
  end if;
  insert into public.atividades (agencia_id, ator_id, acao, tabela, registro_id, antes, depois, origem)
  values (
    new.agencia_id, auth.uid(), case when tg_op = 'INSERT' then 'criar' else 'alterar' end,
    tg_table_name, new.id,
    case when tg_op = 'UPDATE' then jsonb_build_object('cliente_id', old.cliente_id, 'habilitada', old.habilitada) end,
    jsonb_build_object('cliente_id', new.cliente_id, 'habilitada', new.habilitada),
    case when auth.uid() is null then 'sistema' else 'app' end
  );
  return new;
end;
$$;
revoke execute on function app.registrar_atividade_assinatura_email() from public, anon, authenticated;

create trigger assinaturas_email_atividade
after insert or update on public.assinaturas_email
for each row execute function app.registrar_atividade_assinatura_email();
