-- Vetor Flow · Fase 1 · Configurações: serviços, formatos e tarefas do formato
--
-- O formato de peça é o coração dos prazos: cada peça nasce com as tarefas do
-- seu formato (quem faz, quantos dias úteis, que tipo de etapa). Tudo cadastro,
-- nada fixo no código. A agência recebe um conjunto padrão ao ser criada.

-- Registro de atividade com a hora exata de cada mudança (não a do início da
-- transação), para a ordem do histórico valer mesmo dentro de uma operação.
alter table public.atividades alter column criado_em set default clock_timestamp();

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

create table public.servicos (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  unidade_id    uuid,
  nome          text not null check (length(btrim(nome)) between 2 and 80),
  medida        text not null default 'peca' check (medida in ('peca', 'hora', 'diaria')),
  ordem         integer not null default 0,
  ativo         boolean not null default true,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, unidade_id) references public.unidades (agencia_id, id)
);
create unique index servicos_nome_unico on public.servicos (agencia_id, lower(nome)) where excluido_em is null;

create table public.formatos (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  servico_id    uuid not null,
  nome          text not null check (length(btrim(nome)) between 2 and 80),
  descricao     text,
  ordem         integer not null default 0,
  ativo         boolean not null default true,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, servico_id) references public.servicos (agencia_id, id)
);
create unique index formatos_nome_unico on public.formatos (agencia_id, lower(nome)) where excluido_em is null;
create index formatos_servico on public.formatos (servico_id);

create table public.formato_tarefas (
  id             uuid primary key default gen_random_uuid(),
  agencia_id     uuid not null references public.agencias (id) on delete cascade,
  formato_id     uuid not null,
  ordem          integer not null default 0,
  titulo         text not null check (length(btrim(titulo)) between 2 and 80),
  -- cargo que executa. Nulo só na aprovação do cliente (vai para os contatos que aprovam).
  cargo_id       uuid,
  dias           integer not null default 1 check (dias between 0 and 60),
  tipo           text not null default 'trabalho'
                 check (tipo in ('trabalho', 'aprovacao_interna', 'aprovacao_cliente')),
  -- depois da publicação (resultado, relatório): conta a partir da data de publicação.
  pos_publicacao boolean not null default false,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  criado_por     uuid default auth.uid(),
  excluido_em    timestamptz,
  foreign key (agencia_id, formato_id) references public.formatos (agencia_id, id),
  foreign key (agencia_id, cargo_id) references public.cargos (agencia_id, id),
  constraint formato_tarefa_cargo check (
    (tipo = 'aprovacao_cliente' and cargo_id is null)
    or (tipo <> 'aprovacao_cliente' and cargo_id is not null)
  ),
  constraint formato_tarefa_aprovacao_antes check (not (tipo = 'aprovacao_cliente' and pos_publicacao))
);
create index formato_tarefas_formato on public.formato_tarefas (formato_id, ordem);

create trigger servicos_atualizado_em before update on public.servicos
  for each row execute function app.tocar_atualizado_em();
create trigger formatos_atualizado_em before update on public.formatos
  for each row execute function app.tocar_atualizado_em();
create trigger formato_tarefas_atualizado_em before update on public.formato_tarefas
  for each row execute function app.tocar_atualizado_em();

-- Tarefa de trabalho/aprovação interna só para cargo de equipe.
create or replace function app.valida_formato_tarefa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.cargo_id is not null and not exists (
    select 1 from public.cargos where id = new.cargo_id and tipo = 'equipe'
  ) then
    raise exception 'A tarefa precisa de um cargo da equipe' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function app.valida_formato_tarefa() from public, anon, authenticated;

create trigger formato_tarefas_validacao before insert or update on public.formato_tarefas
  for each row execute function app.valida_formato_tarefa();

-- Rastro das mudanças de configuração
create trigger servicos_atividade after insert or update or delete on public.servicos
  for each row execute function app.registrar_atividade();
create trigger formatos_atividade after insert or update or delete on public.formatos
  for each row execute function app.registrar_atividade();
create trigger formato_tarefas_atividade after insert or update or delete on public.formato_tarefas
  for each row execute function app.registrar_atividade();
create trigger unidades_atividade after insert or update or delete on public.unidades
  for each row execute function app.registrar_atividade();

-- ---------------------------------------------------------------------------
-- RLS: equipe vê; quem tem configuracoes.editar muda. Cliente não vê.
-- ---------------------------------------------------------------------------

alter table public.servicos        enable row level security;
alter table public.formatos        enable row level security;
alter table public.formato_tarefas enable row level security;

revoke all on public.servicos, public.formatos, public.formato_tarefas from anon, authenticated;

grant select on public.servicos, public.formatos, public.formato_tarefas to authenticated;
grant insert (agencia_id, unidade_id, nome, medida, ordem, ativo) on public.servicos to authenticated;
grant update (unidade_id, nome, medida, ordem, ativo, excluido_em) on public.servicos to authenticated;
grant insert (agencia_id, servico_id, nome, descricao, ordem, ativo) on public.formatos to authenticated;
grant update (servico_id, nome, descricao, ordem, ativo, excluido_em) on public.formatos to authenticated;
grant insert (agencia_id, formato_id, ordem, titulo, cargo_id, dias, tipo, pos_publicacao)
  on public.formato_tarefas to authenticated;
grant update (ordem, titulo, cargo_id, dias, tipo, pos_publicacao, excluido_em)
  on public.formato_tarefas to authenticated;

create policy servicos_ver on public.servicos for select to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.sou_equipe()));
create policy servicos_criar on public.servicos for insert to authenticated
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('configuracoes.editar')));
create policy servicos_editar on public.servicos for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.posso('configuracoes.editar')))
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('configuracoes.editar')));

create policy formatos_ver on public.formatos for select to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.sou_equipe()));
create policy formatos_criar on public.formatos for insert to authenticated
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('configuracoes.editar')));
create policy formatos_editar on public.formatos for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.posso('configuracoes.editar')))
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('configuracoes.editar')));

create policy formato_tarefas_ver on public.formato_tarefas for select to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.sou_equipe()));
create policy formato_tarefas_criar on public.formato_tarefas for insert to authenticated
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('configuracoes.editar')));
create policy formato_tarefas_editar on public.formato_tarefas for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.posso('configuracoes.editar')))
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('configuracoes.editar')));

-- ---------------------------------------------------------------------------
-- Padrões de uma agência nova (unidade, serviços, formatos e tarefas)
-- ---------------------------------------------------------------------------

create or replace function app.criar_padroes(p_agencia uuid, p_pessoa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_unidade uuid;
  v_servico uuid;
  v_formato uuid;
  c         jsonb;
  -- tarefa: [titulo, chave do cargo (ou null), dias, tipo, pos_publicacao]
  v_padrao  jsonb := $j$[
    {"servico": "Social media", "formatos": [
      {"nome": "Post de feed", "tarefas": [
        ["Texto", "redator", 1, "trabalho", false],
        ["Arte", "designer", 2, "trabalho", false],
        ["Revisão interna", "atendimento", 1, "aprovacao_interna", false],
        ["Aprovação do cliente", null, 2, "aprovacao_cliente", false],
        ["Agendamento", "social_media", 1, "trabalho", false]]},
      {"nome": "Carrossel", "tarefas": [
        ["Texto", "redator", 1, "trabalho", false],
        ["Arte dos cards", "designer", 3, "trabalho", false],
        ["Revisão interna", "atendimento", 1, "aprovacao_interna", false],
        ["Aprovação do cliente", null, 2, "aprovacao_cliente", false],
        ["Agendamento", "social_media", 1, "trabalho", false]]},
      {"nome": "Stories", "tarefas": [
        ["Texto", "redator", 1, "trabalho", false],
        ["Arte", "designer", 1, "trabalho", false],
        ["Revisão interna", "atendimento", 1, "aprovacao_interna", false],
        ["Aprovação do cliente", null, 1, "aprovacao_cliente", false],
        ["Agendamento", "social_media", 1, "trabalho", false]]},
      {"nome": "Reels", "tarefas": [
        ["Roteiro", "redator", 2, "trabalho", false],
        ["Edição", "editor", 3, "trabalho", false],
        ["Revisão interna", "atendimento", 1, "aprovacao_interna", false],
        ["Aprovação do cliente", null, 2, "aprovacao_cliente", false],
        ["Publicação", "social_media", 1, "trabalho", false]]}]},
    {"servico": "Design", "formatos": [
      {"nome": "Peça de design", "tarefas": [
        ["Briefing interno", "atendimento", 1, "trabalho", false],
        ["Arte", "designer", 3, "trabalho", false],
        ["Revisão interna", "atendimento", 1, "aprovacao_interna", false],
        ["Aprovação do cliente", null, 2, "aprovacao_cliente", false],
        ["Fechamento de arquivo", "designer", 1, "trabalho", false]]}]},
    {"servico": "Tráfego pago", "formatos": [
      {"nome": "Criativo de anúncio", "tarefas": [
        ["Texto", "redator", 1, "trabalho", false],
        ["Criativo", "designer", 2, "trabalho", false],
        ["Revisão interna", "atendimento", 1, "aprovacao_interna", false],
        ["Aprovação do cliente", null, 2, "aprovacao_cliente", false],
        ["Subir campanha", "trafego", 1, "trabalho", false],
        ["Relatório de resultados", "trafego", 7, "trabalho", true]]}]},
    {"servico": "Motion", "formatos": [
      {"nome": "Motion", "tarefas": [
        ["Roteiro", "redator", 2, "trabalho", false],
        ["Storyboard", "designer", 2, "trabalho", false],
        ["Animação", "editor", 5, "trabalho", false],
        ["Revisão interna", "atendimento", 1, "aprovacao_interna", false],
        ["Aprovação do cliente", null, 2, "aprovacao_cliente", false],
        ["Finalização", "editor", 1, "trabalho", false]]}]}
  ]$j$::jsonb;
  s jsonb; f jsonb; t jsonb;
  i int; j int; k int;
begin
  perform set_config('app.sistema', 'on', true);

  insert into public.unidades (agencia_id, nome, cor, criado_por)
  values (p_agencia, 'Agência', '#0E7C74', p_pessoa)
  on conflict (agencia_id, nome) do update set nome = excluded.nome
  returning id into v_unidade;

  i := 0;
  for s in select * from jsonb_array_elements(v_padrao) loop
    i := i + 1;
    insert into public.servicos (agencia_id, unidade_id, nome, medida, ordem, criado_por)
    values (p_agencia, v_unidade, s ->> 'servico', 'peca', i, p_pessoa)
    returning id into v_servico;

    j := 0;
    for f in select * from jsonb_array_elements(s -> 'formatos') loop
      j := j + 1;
      insert into public.formatos (agencia_id, servico_id, nome, ordem, criado_por)
      values (p_agencia, v_servico, f ->> 'nome', j, p_pessoa)
      returning id into v_formato;

      k := 0;
      for t in select * from jsonb_array_elements(f -> 'tarefas') loop
        k := k + 1;
        insert into public.formato_tarefas
          (agencia_id, formato_id, ordem, titulo, cargo_id, dias, tipo, pos_publicacao, criado_por)
        values (
          p_agencia, v_formato, k, t ->> 0,
          (select id from public.cargos where agencia_id = p_agencia and chave = t ->> 1),
          (t ->> 2)::int, t ->> 3, (t ->> 4)::boolean, p_pessoa);
      end loop;
    end loop;
  end loop;

  perform set_config('app.sistema', '', true);
end;
$$;
revoke execute on function app.criar_padroes(uuid, uuid) from public, anon, authenticated;

-- criar_agencia_para passa a criar os padrões também.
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

  perform app.criar_padroes(v_agencia, p_pessoa);

  perform set_config('app.sistema', '', true);
  return v_agencia;
end;
$$;
revoke execute on function app.criar_agencia_para(uuid, text, text) from public, anon, authenticated;

-- Agências que já existem e ainda não têm serviços recebem os padrões.
select app.criar_padroes(a.id, a.criado_por)
from public.agencias a
where not exists (select 1 from public.servicos s where s.agencia_id = a.id);

-- ---------------------------------------------------------------------------
-- Convite por link: quem abre o link (logado) vê para que agência é o convite
-- ---------------------------------------------------------------------------

create or replace function public.ver_convite(p_convite uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v       record;
  v_email text;
  v_status text;
begin
  if auth.uid() is null then
    raise exception 'Login necessário' using errcode = '42501';
  end if;

  select cv.email, cv.expira_em, cv.aceito_em, cv.excluido_em,
         a.nome as agencia, cg.nome as cargo, cg.tipo, cl.nome as cliente
    into v
  from public.convites cv
  join public.agencias a on a.id = cv.agencia_id
  join public.cargos cg on cg.id = cv.cargo_id
  left join public.clientes cl on cl.id = cv.cliente_id
  where cv.id = p_convite;

  if not found or v.excluido_em is not null then
    return jsonb_build_object('status', 'nao_encontrado');
  end if;

  select lower(email) into v_email from auth.users where id = auth.uid();

  v_status := case
    when v.aceito_em is not null then 'aceito'
    when v.expira_em < now() then 'expirado'
    when v_email is distinct from v.email then 'outro_email'
    else 'valido'
  end;

  -- Para outro e-mail, mostra só o endereço mascarado (sem agência nem cargo).
  if v_status = 'outro_email' then
    return jsonb_build_object(
      'status', v_status,
      'email', left(v.email, 2) || '***@' || split_part(v.email, '@', 2));
  end if;

  return jsonb_build_object(
    'status', v_status, 'email', v.email, 'agencia', v.agencia,
    'cargo', v.cargo, 'tipo', v.tipo, 'cliente', v.cliente);
end;
$$;
revoke execute on function public.ver_convite(uuid) from public, anon;
grant execute on function public.ver_convite(uuid) to authenticated;
