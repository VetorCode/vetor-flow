-- Vetor Flow · Aprovação por link, sem login
--
-- A equipe (cargo com "enviar versão para o cliente") gera um link para uma peça que está aguardando
-- o cliente. Quem abre o link vê as versões enviadas e pode aprovar ou pedir ajuste, informando o nome.
--
-- Segurança:
-- * O link guarda só o HASH do código (sha256); o código em si aparece uma única vez, na hora de gerar.
-- * O código tem 64 caracteres aleatórios e vale 30 dias (ou até a equipe revogar).
-- * A pessoa sem login não toca em nenhuma tabela: só chama duas funções (ver e decidir), que validam
--   o código e só enxergam a peça do link.
-- * A decisão por link usa a mesma regra da decisão pelo portal (app.aplicar_decisao_versao) e
--   fica marcada na versão: decidida_via_link e o nome informado.

alter table public.versoes
  add column decidida_via_link boolean not null default false,
  add column decidida_por_nome text check (decidida_por_nome is null or length(decidida_por_nome) between 2 and 120);

-- ---------------------------------------------------------------------------
-- 1. Regra de decisão compartilhada
-- ---------------------------------------------------------------------------

create or replace function app.aplicar_decisao_versao(
  p_versao      uuid,
  p_decisao     text,
  p_comentario  text,
  p_por         uuid,
  p_equipe      boolean,
  p_via_link    boolean,
  p_nome        text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_v    public.versoes;
  v_t    public.tarefas;
  v_prox uuid;
begin
  select * into v_v from public.versoes where id = p_versao and excluido_em is null for update;
  if not found then
    raise exception 'Versão não encontrada.' using errcode = 'P0002';
  end if;
  if v_v.estado <> 'enviada' then
    raise exception 'Esta versão não está aguardando decisão.' using errcode = 'P0001';
  end if;

  select * into v_t from public.tarefas
  where peca_id = v_v.peca_id and tipo = 'aprovacao_cliente' and status = 'em_andamento'
  for update;
  if not found then
    raise exception 'A peça não está na etapa de aprovação do cliente.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.pecas where id = v_v.peca_id and status = 'cancelada') then
    raise exception 'A peça foi cancelada.' using errcode = 'P0001';
  end if;

  update public.versoes
  set estado = case when p_decisao = 'aprovar' then 'aprovada' else 'ajuste' end,
      comentario_decisao = p_comentario, decidida_por = p_por, decidida_em = now(),
      decidida_pela_equipe = p_equipe, decidida_via_link = p_via_link, decidida_por_nome = p_nome
  where id = v_v.id;

  if p_decisao = 'aprovar' then
    update public.tarefas set status = 'concluida', concluida_em = now(), motivo_devolucao = null
    where id = v_t.id;
    select x.id into v_prox from public.tarefas x
    where x.peca_id = v_t.peca_id and x.status = 'pendente' order by x.ordem limit 1;
    if v_prox is not null then
      update public.tarefas n
      set status = 'em_andamento', iniciada_em = now(),
          pessoa_id = coalesce(n.pessoa_id, app.responsavel_padrao(n.cliente_id, n.cargo_id))
      where n.id = v_prox;
    end if;
    perform app.recalcular_peca(v_t.peca_id);
  else
    update public.pecas set status = 'em_ajuste', rodadas_ajuste_usadas = rodadas_ajuste_usadas + 1
    where id = v_t.peca_id;
    perform app.devolver_ao_trabalho(v_t, 'Ajuste pedido pelo cliente: ' || p_comentario);
  end if;
end;
$$;
revoke execute on function app.aplicar_decisao_versao(uuid, text, text, uuid, boolean, boolean, text)
  from public, anon, authenticated;

-- A decisão pelo portal passa a usar a regra compartilhada (mesmos testes de antes).
create or replace function public.decidir_versao(p_versao uuid, p_decisao text, p_comentario text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia    uuid := app.agencia_ativa();
  v_v          public.versoes;
  v_comentario text := nullif(btrim(coalesce(p_comentario, '')), '');
  v_equipe     boolean;
begin
  if auth.uid() is null or v_agencia is null then
    raise exception 'Sem permissão para decidir sobre a versão.' using errcode = '42501';
  end if;
  if p_decisao not in ('aprovar', 'ajuste') then
    raise exception 'Decisão inválida.' using errcode = '22023';
  end if;
  if v_comentario is not null and length(v_comentario) > 1000 then
    raise exception 'O comentário pode ter até 1000 caracteres.' using errcode = '22023';
  end if;
  if p_decisao = 'ajuste' and (v_comentario is null or length(v_comentario) < 3) then
    raise exception 'Explique o que precisa ser ajustado.' using errcode = '22023';
  end if;

  select * into v_v from public.versoes
  where id = p_versao and agencia_id = v_agencia and excluido_em is null
  for update;
  if not found then
    raise exception 'Versão não encontrada.' using errcode = 'P0002';
  end if;

  -- quem decide: o contato do cliente com permissão de aprovar, ou a gestão em nome dele
  if app.sou_equipe() then
    if not app.posso('tarefas.concluir_qualquer') or v_v.cliente_id not in (select app.clientes_da_equipe()) then
      raise exception 'Só o cliente ou a gestão decide sobre a versão enviada.' using errcode = '42501';
    end if;
    v_equipe := true;
  else
    if not exists (
      select 1 from public.acessos_cliente ac
      where ac.pessoa_id = auth.uid() and ac.agencia_id = v_agencia and ac.cliente_id = v_v.cliente_id
        and ac.excluido_em is null and ac.pode_aprovar
    ) or not app.sou_membro() then
      raise exception 'Você não tem permissão para aprovar peças deste cliente.' using errcode = '42501';
    end if;
    v_equipe := false;
  end if;

  perform app.aplicar_decisao_versao(p_versao, p_decisao, v_comentario, auth.uid(), v_equipe, false, null);
end;
$$;
revoke execute on function public.decidir_versao(uuid, text, text) from public, anon;
grant execute on function public.decidir_versao(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Links
-- ---------------------------------------------------------------------------

create table public.links_aprovacao (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  peca_id       uuid not null,
  cliente_id    uuid not null,
  token_hash    text not null unique,
  expira_em     timestamptz not null,
  revogado_em   timestamptz,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, peca_id) references public.pecas (agencia_id, id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id)
);
create index links_aprovacao_peca on public.links_aprovacao (peca_id);

create trigger links_aprovacao_atualizado_em before update on public.links_aprovacao
  for each row execute function app.tocar_atualizado_em();
create trigger links_aprovacao_atividade after insert or update on public.links_aprovacao
  for each row execute function app.registrar_atividade();

alter table public.links_aprovacao enable row level security;
revoke all on public.links_aprovacao from anon, authenticated;
grant select (id, agencia_id, peca_id, cliente_id, expira_em, revogado_em, criado_em, criado_por)
  on public.links_aprovacao to authenticated;
grant update (revogado_em) on public.links_aprovacao to authenticated;

create policy links_aprovacao_ver on public.links_aprovacao for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and (select app.posso('versoes.enviar_cliente'))
    and cliente_id in (select app.clientes_da_equipe())
  );
-- a equipe só revoga: a coluna é a única editável e o valor precisa ficar preenchido
create policy links_aprovacao_revogar on public.links_aprovacao for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and (select app.posso('versoes.enviar_cliente'))
    and cliente_id in (select app.clientes_da_equipe())
  )
  with check (
    agencia_id = (select app.agencia_ativa())
    and revogado_em is not null
  );

-- Gera o link e devolve o código (única vez em que ele aparece).
create or replace function public.criar_link_aprovacao(p_peca uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_peca    public.pecas;
  v_cliente uuid;
  v_token   text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() or not app.posso('versoes.enviar_cliente') then
    raise exception 'Sem permissão para gerar o link de aprovação.' using errcode = '42501';
  end if;
  select * into v_peca from public.pecas where id = p_peca and agencia_id = v_agencia and excluido_em is null;
  if not found then
    raise exception 'Peça não encontrada.' using errcode = 'P0002';
  end if;
  select p.cliente_id into v_cliente from public.pedidos p where p.id = v_peca.pedido_id;
  if v_cliente not in (select app.clientes_da_equipe()) then
    raise exception 'Peça não encontrada.' using errcode = 'P0002';
  end if;
  if v_peca.status = 'cancelada' then
    raise exception 'A peça foi cancelada.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.versoes where peca_id = p_peca and estado = 'enviada' and excluido_em is null) then
    raise exception 'Envie a peça para a aprovação do cliente antes de gerar o link.' using errcode = 'P0001';
  end if;

  insert into public.links_aprovacao (agencia_id, peca_id, cliente_id, token_hash, expira_em)
  values (v_agencia, p_peca, v_cliente, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), now() + interval '30 days');
  return v_token;
end;
$$;
revoke execute on function public.criar_link_aprovacao(uuid) from public, anon;
grant execute on function public.criar_link_aprovacao(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. O que a pessoa sem login faz: ver e decidir
-- ---------------------------------------------------------------------------

create or replace function app.link_valido(p_token text)
returns public.links_aprovacao
language sql
stable
security definer
set search_path = ''
as $$
  select l.* from public.links_aprovacao l
  where l.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
    and l.revogado_em is null and l.excluido_em is null and l.expira_em > now()
$$;
revoke execute on function app.link_valido(text) from public, anon, authenticated;

create or replace function public.link_aprovacao_ver(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_l public.links_aprovacao;
  r   jsonb;
begin
  if p_token is null or length(p_token) < 32 or length(p_token) > 200 then
    return null;
  end if;
  v_l := app.link_valido(p_token);
  if v_l.id is null then
    return null;
  end if;

  select jsonb_build_object(
    'agencia', a.nome,
    'cliente', c.nome,
    'peca', jsonb_build_object(
      'titulo', pe.titulo, 'plataforma', pe.plataforma, 'data_publicacao', pe.data_publicacao,
      'status', pe.status, 'rodadas_usadas', pe.rodadas_ajuste_usadas, 'rodadas_limite', c.rodadas_ajuste
    ),
    'pedido', jsonb_build_object('numero', pd.numero, 'titulo', pd.titulo),
    'pode_decidir', exists (
      select 1 from public.versoes v where v.peca_id = pe.id and v.estado = 'enviada' and v.excluido_em is null
    ) and pe.status <> 'cancelada',
    'versoes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.id, 'numero', v.numero, 'nome', v.nome, 'tipo_mime', v.tipo_mime, 'caminho', v.caminho,
        'observacao', v.observacao, 'estado', v.estado, 'comentario_decisao', v.comentario_decisao,
        'decidida_em', v.decidida_em, 'decidida_por_nome', v.decidida_por_nome
      ) order by v.numero desc)
      from public.versoes v
      where v.peca_id = pe.id and v.excluido_em is null and v.estado in ('enviada', 'aprovada', 'ajuste')
    ), '[]'::jsonb)
  ) into r
  from public.pecas pe
  join public.pedidos pd on pd.id = pe.pedido_id
  join public.clientes c on c.id = pe.cliente_id
  join public.agencias a on a.id = pe.agencia_id
  where pe.id = v_l.peca_id and pe.agencia_id = v_l.agencia_id;
  return r;
end;
$$;
revoke execute on function public.link_aprovacao_ver(text) from public;
grant execute on function public.link_aprovacao_ver(text) to anon, authenticated;

create or replace function public.link_aprovacao_decidir(
  p_token      text,
  p_versao     uuid,
  p_decisao    text,
  p_comentario text,
  p_nome       text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_l          public.links_aprovacao;
  v_nome       text := btrim(coalesce(p_nome, ''));
  v_comentario text := nullif(btrim(coalesce(p_comentario, '')), '');
begin
  if p_token is null or length(p_token) < 32 or length(p_token) > 200 then
    raise exception 'Este link não é válido ou já expirou.' using errcode = 'P0002';
  end if;
  v_l := app.link_valido(p_token);
  if v_l.id is null then
    raise exception 'Este link não é válido ou já expirou.' using errcode = 'P0002';
  end if;
  if p_decisao not in ('aprovar', 'ajuste') then
    raise exception 'Decisão inválida.' using errcode = '22023';
  end if;
  if length(v_nome) < 2 or length(v_nome) > 120 then
    raise exception 'Informe seu nome para registrar a decisão.' using errcode = '22023';
  end if;
  if v_comentario is not null and length(v_comentario) > 1000 then
    raise exception 'O comentário pode ter até 1000 caracteres.' using errcode = '22023';
  end if;
  if p_decisao = 'ajuste' and (v_comentario is null or length(v_comentario) < 3) then
    raise exception 'Explique o que precisa ser ajustado.' using errcode = '22023';
  end if;
  -- a versão precisa ser da peça do link
  if not exists (select 1 from public.versoes where id = p_versao and peca_id = v_l.peca_id) then
    raise exception 'Versão não encontrada.' using errcode = 'P0002';
  end if;

  perform app.aplicar_decisao_versao(p_versao, p_decisao, v_comentario, null, false, true, v_nome);
end;
$$;
revoke execute on function public.link_aprovacao_decidir(text, uuid, text, text, text) from public;
grant execute on function public.link_aprovacao_decidir(text, uuid, text, text, text) to anon, authenticated;
