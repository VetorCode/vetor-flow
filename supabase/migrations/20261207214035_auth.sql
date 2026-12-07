-- Vetor Flow · Fase 0 · Login, agência ativa e convites
--
-- * Toda conta nova em auth.users ganha uma linha em pessoas.
-- * criar_agencia(): cria a agência, os cargos padrão e torna quem criou o dono.
-- * trocar_agencia(): muda a agência ativa (o app renova o token em seguida).
-- * aceitar_convite(): transforma um convite em vínculo.
-- * custom_access_token_hook: grava a agência ativa no claim `agencia_id`.

-- ---------------------------------------------------------------------------
-- Espelho de auth.users em pessoas
-- ---------------------------------------------------------------------------

create or replace function app.sincronizar_pessoa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.pessoas (id, email, nome)
    values (
      new.id,
      lower(new.email),
      coalesce(nullif(btrim(new.raw_user_meta_data ->> 'nome'), ''), split_part(new.email, '@', 1))
    )
    on conflict (id) do nothing;
  elsif new.email is distinct from old.email then
    update public.pessoas set email = lower(new.email) where id = new.id;
  end if;
  return new;
end;
$$;
revoke execute on function app.sincronizar_pessoa() from public, anon, authenticated;

create trigger vetor_flow_nova_pessoa after insert on auth.users
  for each row execute function app.sincronizar_pessoa();
create trigger vetor_flow_email_pessoa after update of email on auth.users
  for each row execute function app.sincronizar_pessoa();

-- ---------------------------------------------------------------------------
-- Criação de agência com cargos padrão
-- ---------------------------------------------------------------------------

create or replace function app.criar_agencia_para(p_pessoa uuid, p_nome text, p_slug text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid;
  v_dono    uuid;
  v_todas   text[] := app.chaves_permissao();
begin
  if not exists (select 1 from public.pessoas where id = p_pessoa) then
    raise exception 'Pessoa não encontrada' using errcode = 'P0002';
  end if;

  perform set_config('app.sistema', 'on', true);

  insert into public.agencias (nome, slug, criado_por)
  values (btrim(p_nome), lower(btrim(p_slug)), p_pessoa)
  returning id into v_agencia;

  insert into public.cargos (agencia_id, nome, tipo, chave, permissoes, criado_por) values
    (v_agencia, 'Dono da agência', 'equipe', 'dono', v_todas, p_pessoa),
    (v_agencia, 'Gestor', 'equipe', 'gestor',
       array['pedidos.criar', 'pedidos.triar', 'pecas.mover_status', 'tarefas.concluir_qualquer',
             'versoes.enviar_cliente', 'clientes.editar', 'contratos.ver', 'contratos.editar',
             'excedente.autorizar', 'propostas.editar', 'faturas.ver', 'configuracoes.editar',
             'relatorios.ver'], p_pessoa),
    (v_agencia, 'Atendimento', 'equipe', 'atendimento',
       array['pedidos.criar', 'pedidos.triar', 'versoes.enviar_cliente', 'clientes.editar',
             'contratos.ver'], p_pessoa),
    (v_agencia, 'Designer', 'equipe', 'designer', '{}', p_pessoa),
    (v_agencia, 'Editor', 'equipe', 'editor', '{}', p_pessoa),
    (v_agencia, 'Redator', 'equipe', 'redator', '{}', p_pessoa),
    (v_agencia, 'Social Media', 'equipe', 'social_media', '{}', p_pessoa),
    (v_agencia, 'Web', 'equipe', 'web', '{}', p_pessoa),
    (v_agencia, 'Tráfego', 'equipe', 'trafego', '{}', p_pessoa),
    (v_agencia, 'Financeiro', 'equipe', 'financeiro', array['contratos.ver', 'faturas.ver'], p_pessoa),
    (v_agencia, 'Somente leitura', 'equipe', 'somente_leitura', '{}', p_pessoa),
    (v_agencia, 'Cliente', 'cliente', 'cliente', '{}', p_pessoa);

  select id into v_dono from public.cargos where agencia_id = v_agencia and chave = 'dono';

  insert into public.membros (agencia_id, pessoa_id, cargo_id, criado_por)
  values (v_agencia, p_pessoa, v_dono, p_pessoa);

  perform set_config('app.sistema', '', true);
  return v_agencia;
end;
$$;
revoke execute on function app.criar_agencia_para(uuid, text, text) from public, anon, authenticated;

create or replace function public.criar_agencia(p_nome text, p_slug text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid;
begin
  if auth.uid() is null then
    raise exception 'Login necessário' using errcode = '42501';
  end if;
  v_agencia := app.criar_agencia_para(auth.uid(), p_nome, p_slug);
  update public.pessoas set agencia_ativa_id = v_agencia where id = auth.uid();
  return v_agencia;
end;
$$;

-- ---------------------------------------------------------------------------
-- Troca de agência ativa
-- ---------------------------------------------------------------------------

create or replace function public.trocar_agencia(p_agencia uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Login necessário' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.membros m join public.agencias a on a.id = m.agencia_id
    where m.pessoa_id = auth.uid() and m.agencia_id = p_agencia
      and m.ativo and m.excluido_em is null
      and a.status = 'ativa' and a.excluido_em is null
  ) then
    raise exception 'Você não tem acesso a essa agência' using errcode = '42501';
  end if;
  update public.pessoas set agencia_ativa_id = p_agencia where id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------------
-- Aceite de convite
-- ---------------------------------------------------------------------------

create or replace function public.aceitar_convite(p_convite uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_convite public.convites%rowtype;
  v_email   text;
begin
  if auth.uid() is null then
    raise exception 'Login necessário' using errcode = '42501';
  end if;

  select * into v_convite from public.convites where id = p_convite for update;
  if not found or v_convite.excluido_em is not null then
    raise exception 'Convite não encontrado' using errcode = 'P0002';
  end if;
  if v_convite.aceito_em is not null then
    raise exception 'Convite já aceito' using errcode = '22023';
  end if;
  if v_convite.expira_em < now() then
    raise exception 'Convite expirado' using errcode = '22023';
  end if;

  select lower(email) into v_email from auth.users where id = auth.uid();
  if v_email is distinct from v_convite.email then
    raise exception 'Este convite é para outro e-mail' using errcode = '42501';
  end if;

  if exists (select 1 from public.membros
             where agencia_id = v_convite.agencia_id and pessoa_id = auth.uid()) then
    raise exception 'Você já faz parte desta agência' using errcode = '23505';
  end if;

  perform set_config('app.sistema', 'on', true);

  insert into public.membros (agencia_id, pessoa_id, cargo_id, criado_por)
  values (v_convite.agencia_id, auth.uid(), v_convite.cargo_id, v_convite.criado_por);

  if v_convite.cliente_id is not null then
    insert into public.acessos_cliente (
      agencia_id, pessoa_id, cliente_id, pode_solicitar, pode_comentar, pode_aprovar,
      pode_ver_contrato, pode_ver_resultados, criado_por)
    values (
      v_convite.agencia_id, auth.uid(), v_convite.cliente_id,
      coalesce((v_convite.acesso ->> 'pode_solicitar')::boolean, true),
      coalesce((v_convite.acesso ->> 'pode_comentar')::boolean, true),
      coalesce((v_convite.acesso ->> 'pode_aprovar')::boolean, false),
      coalesce((v_convite.acesso ->> 'pode_ver_contrato')::boolean, false),
      coalesce((v_convite.acesso ->> 'pode_ver_resultados')::boolean, false),
      v_convite.criado_por);
  end if;

  update public.convites set aceito_em = now(), aceito_por = auth.uid() where id = p_convite;
  update public.pessoas set agencia_ativa_id = coalesce(agencia_ativa_id, v_convite.agencia_id)
  where id = auth.uid();

  perform set_config('app.sistema', '', true);
  return v_convite.agencia_id;
end;
$$;

revoke execute on function public.criar_agencia(text, text), public.trocar_agencia(uuid),
  public.aceitar_convite(uuid) from public, anon;
grant execute on function public.criar_agencia(text, text), public.trocar_agencia(uuid),
  public.aceitar_convite(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Hook do token: claim agencia_id
-- Ativar em Authentication > Hooks > Customize Access Token (projeto na nuvem)
-- ou em supabase/config.toml (local).
-- ---------------------------------------------------------------------------

create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_pessoa  uuid := (event ->> 'user_id')::uuid;
  v_agencia uuid;
  v_claims  jsonb := coalesce(event -> 'claims', '{}'::jsonb);
begin
  -- agência ativa escolhida, se o vínculo ainda vale
  select p.agencia_ativa_id into v_agencia
  from public.pessoas p
  join public.membros m on m.agencia_id = p.agencia_ativa_id and m.pessoa_id = p.id
  join public.agencias a on a.id = m.agencia_id
  where p.id = v_pessoa and m.ativo and m.excluido_em is null
    and a.status = 'ativa' and a.excluido_em is null;

  -- senão, o vínculo ativo mais antigo
  if v_agencia is null then
    select m.agencia_id into v_agencia
    from public.membros m join public.agencias a on a.id = m.agencia_id
    where m.pessoa_id = v_pessoa and m.ativo and m.excluido_em is null
      and a.status = 'ativa' and a.excluido_em is null
    order by m.criado_em
    limit 1;
  end if;

  if v_agencia is null then
    v_claims := v_claims - 'agencia_id';
  else
    v_claims := jsonb_set(v_claims, '{agencia_id}', to_jsonb(v_agencia::text));
  end if;

  return jsonb_set(event, '{claims}', v_claims);
end;
$$;

revoke execute on function public.custom_access_token_hook(jsonb) from public, anon, authenticated;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;
