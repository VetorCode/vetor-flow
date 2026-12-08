-- O que cada etapa entrega: briefing preenchido, conteúdo escrito ou arquivo enviado.
--
-- * formato_tarefas.entrega / tarefas.entrega: nenhuma | briefing | conteudo | arquivo.
--   A etapa só conclui quando entrega o que promete (o banco confere).
-- * peca_briefings: o briefing de cada peça (atendimento) e o conteúdo escrito (redator).
--   Só se grava por salvar_briefing, que confere o cargo.
-- * versoes.tarefa_id: a versão pertence à etapa de arquivo em andamento. Quem devolve
--   a peça invalida a versão devolvida, e a etapa precisa entregar outra.

-- ---------------------------------------------------------------------------
-- 1. Entrega nas etapas
-- ---------------------------------------------------------------------------

alter table public.formato_tarefas
  add column entrega text not null default 'nenhuma'
    check (entrega in ('nenhuma', 'briefing', 'conteudo', 'arquivo'));
alter table public.formato_tarefas
  add constraint formato_tarefas_entrega_so_trabalho check (entrega = 'nenhuma' or tipo = 'trabalho');
alter table public.tarefas
  add column entrega text not null default 'nenhuma'
    check (entrega in ('nenhuma', 'briefing', 'conteudo', 'arquivo'));
alter table public.tarefas
  add constraint tarefas_entrega_so_trabalho check (entrega = 'nenhuma' or tipo = 'trabalho');

grant insert (agencia_id, formato_id, ordem, titulo, cargo_id, dias, tipo, pos_publicacao, entrega)
  on public.formato_tarefas to authenticated;
grant update (ordem, titulo, cargo_id, dias, tipo, pos_publicacao, entrega, excluido_em)
  on public.formato_tarefas to authenticated;

-- Formatos e tarefas que já existem: pelo nome da etapa.
update public.formato_tarefas set entrega = case lower(btrim(titulo))
    when 'briefing' then 'briefing'
    when 'conteúdo' then 'conteudo'
    when 'design' then 'arquivo'
    when 'edição' then 'arquivo'
    when 'animação' then 'arquivo'
  end
where tipo = 'trabalho' and entrega = 'nenhuma' and excluido_em is null
  and lower(btrim(titulo)) in ('briefing', 'conteúdo', 'design', 'edição', 'animação');
update public.tarefas set entrega = case lower(btrim(titulo))
    when 'briefing' then 'briefing'
    when 'conteúdo' then 'conteudo'
    when 'design' then 'arquivo'
    when 'edição' then 'arquivo'
    when 'animação' then 'arquivo'
  end
where tipo = 'trabalho' and entrega = 'nenhuma' and status in ('pendente', 'em_andamento')
  and lower(btrim(titulo)) in ('briefing', 'conteúdo', 'design', 'edição', 'animação');

-- ---------------------------------------------------------------------------
-- 2. Briefing da peça
-- ---------------------------------------------------------------------------

create table public.peca_briefings (
  id                 uuid primary key default gen_random_uuid(),
  agencia_id         uuid not null references public.agencias (id) on delete cascade,
  cliente_id         uuid not null,
  peca_id            uuid not null,
  objetivo           text check (objetivo is null or length(objetivo) <= 3000),
  publico            text check (publico is null or length(publico) <= 3000),
  mensagem_principal text check (mensagem_principal is null or length(mensagem_principal) <= 3000),
  chamada_acao       text check (chamada_acao is null or length(chamada_acao) <= 3000),
  referencias        text check (referencias is null or length(referencias) <= 3000),
  observacoes        text check (observacoes is null or length(observacoes) <= 3000),
  conteudo           text check (conteudo is null or length(conteudo) <= 20000),
  criado_em          timestamptz not null default now(),
  atualizado_em      timestamptz not null default now(),
  criado_por         uuid default auth.uid(),
  excluido_em        timestamptz,
  unique (agencia_id, id),
  unique (peca_id),
  foreign key (agencia_id, peca_id) references public.pecas (agencia_id, id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id)
);

create trigger peca_briefings_atualizado_em before update on public.peca_briefings
  for each row execute function app.tocar_atualizado_em();
create trigger peca_briefings_atividade after insert or update on public.peca_briefings
  for each row execute function app.registrar_atividade();

alter table public.peca_briefings enable row level security;
revoke all on public.peca_briefings from anon, authenticated;
grant select on public.peca_briefings to authenticated;

create policy peca_briefings_ver on public.peca_briefings for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and cliente_id in (select app.clientes_da_equipe())
  );

-- Grava só os campos enviados. Briefing: atendimento (ou quem tria/gerencia). Conteúdo: o cargo
-- da etapa de conteúdo (ou a gestão).
create or replace function public.salvar_briefing(p_peca uuid, p_campos jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_peca    public.pecas;
  v_cargo   uuid;
  v_gestao  boolean;
  v_pode_b  boolean;
  v_pode_c  boolean;
  k         text;
  v_max     integer;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() then
    raise exception 'Sem permissão para editar o briefing.' using errcode = '42501';
  end if;
  if p_campos is null or jsonb_typeof(p_campos) <> 'object' then
    raise exception 'Dados do briefing inválidos.' using errcode = '22023';
  end if;

  select * into v_peca from public.pecas
  where id = p_peca and agencia_id = v_agencia and excluido_em is null
    and cliente_id in (select app.clientes_da_equipe());
  if not found then
    raise exception 'Peça não encontrada.' using errcode = 'P0002';
  end if;
  if v_peca.status in ('cancelada', 'concluida') then
    raise exception 'Esta peça já está encerrada.' using errcode = 'P0001';
  end if;

  select m.cargo_id into v_cargo from app.membro_atual() m;
  v_gestao := app.posso('tarefas.concluir_qualquer');
  v_pode_b := v_gestao or app.posso('pedidos.triar') or exists (
    select 1 from public.tarefas t where t.peca_id = p_peca and t.entrega = 'briefing' and t.cargo_id = v_cargo);
  v_pode_c := v_gestao or exists (
    select 1 from public.tarefas t where t.peca_id = p_peca and t.entrega = 'conteudo' and t.cargo_id = v_cargo);

  for k in select jsonb_object_keys(p_campos) loop
    if k not in ('objetivo', 'publico', 'mensagem_principal', 'chamada_acao', 'referencias', 'observacoes', 'conteudo') then
      raise exception 'Campo desconhecido: %.', k using errcode = '22023';
    end if;
    if k = 'conteudo' and not v_pode_c then
      raise exception 'O conteúdo é escrito por quem tem a etapa de conteúdo (ou a gestão).' using errcode = '42501';
    end if;
    if k <> 'conteudo' and not v_pode_b then
      raise exception 'O briefing é preenchido pelo atendimento (ou pela gestão).' using errcode = '42501';
    end if;
    v_max := case when k = 'conteudo' then 20000 else 3000 end;
    if length(coalesce(p_campos ->> k, '')) > v_max then
      raise exception 'Texto longo demais em "%".', k using errcode = '22023';
    end if;
  end loop;

  insert into public.peca_briefings (agencia_id, cliente_id, peca_id)
  values (v_agencia, v_peca.cliente_id, p_peca)
  on conflict (peca_id) do nothing;

  update public.peca_briefings set
    objetivo           = case when p_campos ? 'objetivo' then nullif(btrim(p_campos ->> 'objetivo'), '') else objetivo end,
    publico            = case when p_campos ? 'publico' then nullif(btrim(p_campos ->> 'publico'), '') else publico end,
    mensagem_principal = case when p_campos ? 'mensagem_principal' then nullif(btrim(p_campos ->> 'mensagem_principal'), '') else mensagem_principal end,
    chamada_acao       = case when p_campos ? 'chamada_acao' then nullif(btrim(p_campos ->> 'chamada_acao'), '') else chamada_acao end,
    referencias        = case when p_campos ? 'referencias' then nullif(btrim(p_campos ->> 'referencias'), '') else referencias end,
    observacoes        = case when p_campos ? 'observacoes' then nullif(btrim(p_campos ->> 'observacoes'), '') else observacoes end,
    conteudo           = case when p_campos ? 'conteudo' then nullif(btrim(p_campos ->> 'conteudo'), '') else conteudo end
  where peca_id = p_peca;
end;
$$;
revoke execute on function public.salvar_briefing(uuid, jsonb) from public, anon;
grant execute on function public.salvar_briefing(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Versão pertence a uma etapa de arquivo
-- ---------------------------------------------------------------------------

alter table public.versoes add column tarefa_id uuid;
alter table public.versoes
  add foreign key (agencia_id, tarefa_id) references public.tarefas (agencia_id, id);
create index versoes_tarefa on public.versoes (tarefa_id) where tarefa_id is not null;

create or replace function app.preparar_versao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_peca public.pecas;
  v_cliente uuid;
  v_tarefa  uuid;
begin
  select * into v_peca from public.pecas where id = new.peca_id and agencia_id = new.agencia_id;
  if not found then
    raise exception 'Peça não encontrada.' using errcode = 'P0002';
  end if;
  if v_peca.status in ('cancelada', 'concluida') then
    raise exception 'Esta peça não recebe novas versões.' using errcode = 'P0001';
  end if;
  -- a versão pertence à etapa de arquivo em andamento (Design, Edição…). Se o formato
  -- não tem nenhuma etapa de arquivo, qualquer momento serve.
  select t.id into v_tarefa from public.tarefas t
  where t.peca_id = new.peca_id and t.entrega = 'arquivo' and t.status = 'em_andamento'
  order by t.ordem limit 1;
  if v_tarefa is null and exists (
    select 1 from public.tarefas t where t.peca_id = new.peca_id and t.entrega = 'arquivo' and t.status <> 'cancelada'
  ) then
    raise exception 'A versão é enviada na etapa de arquivo (Design, Edição…) quando ela estiver em andamento.' using errcode = 'P0001';
  end if;
  new.tarefa_id := v_tarefa;
  select p.cliente_id into v_cliente from public.pedidos p where p.id = v_peca.pedido_id;
  new.cliente_id := v_cliente;
  new.estado := 'interna';
  new.comentario_decisao := null;
  new.decidida_por := null;
  new.decidida_em := null;
  new.decidida_pela_equipe := false;
  perform pg_advisory_xact_lock(hashtextextended(new.peca_id::text, 11));
  select coalesce(max(numero), 0) + 1 into new.numero from public.versoes where peca_id = new.peca_id;
  return new;
end;
$$;
revoke execute on function app.preparar_versao() from public, anon, authenticated;

create or replace function app.devolver_ao_trabalho(p_tarefa public.tarefas, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alvo public.tarefas;
begin
  select * into v_alvo from public.tarefas
  where peca_id = p_tarefa.peca_id and ordem < p_tarefa.ordem and tipo = 'trabalho' and not pos_publicacao
  order by ordem desc limit 1;
  if not found then
    raise exception 'Não há etapa anterior para devolver.' using errcode = 'P0001';
  end if;

  update public.tarefas
  set status = 'pendente', concluida_em = null, iniciada_em = null
  where peca_id = p_tarefa.peca_id and ordem > v_alvo.ordem and ordem <= p_tarefa.ordem;

  update public.tarefas
  set status = 'em_andamento', concluida_em = null, iniciada_em = now(),
      motivo_devolucao = p_motivo, devolucoes = devolucoes + 1,
      pessoa_id = coalesce(pessoa_id, app.responsavel_padrao(cliente_id, cargo_id))
  where id = v_alvo.id;

  -- a versão devolvida deixa de valer: a etapa de trabalho entrega outra
  update public.versoes set estado = 'substituida'
  where peca_id = p_tarefa.peca_id and estado = 'interna' and excluido_em is null;

  perform app.recalcular_peca(p_tarefa.peca_id);
end;
$$;
revoke execute on function app.devolver_ao_trabalho(public.tarefas, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Concluir: confere a entrega da etapa
-- ---------------------------------------------------------------------------

create or replace function public.concluir_tarefa(p_tarefa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_t       public.tarefas;
  v_prox    public.tarefas;
  v_status  text;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() then
    raise exception 'Sem permissão para concluir tarefas.' using errcode = '42501';
  end if;

  select * into v_t from public.tarefas
  where id = p_tarefa and agencia_id = v_agencia and cliente_id in (select app.clientes_da_equipe())
  for update;
  if not found then
    raise exception 'Tarefa não encontrada.' using errcode = 'P0002';
  end if;
  select status into v_status from public.pecas where id = v_t.peca_id;
  if v_status = 'cancelada' then
    raise exception 'A peça foi cancelada.' using errcode = 'P0001';
  end if;
  if v_t.status = 'concluida' then
    raise exception 'Esta tarefa já foi concluída.' using errcode = 'P0001';
  end if;
  if v_t.status <> 'em_andamento' then
    raise exception 'Esta tarefa ainda não começou: conclua as anteriores primeiro.' using errcode = 'P0001';
  end if;

  if v_t.tipo = 'aprovacao_cliente' then
    -- com versão enviada, quem decide é o cliente (ou a gestão por ele) em decidir_versao;
    -- sem nenhuma (peça anterior às versões), só a gestão conclui a etapa
    if exists (select 1 from public.versoes where peca_id = v_t.peca_id and estado = 'enviada' and excluido_em is null) then
      raise exception 'Há uma versão aguardando o cliente: aprove ou peça ajuste nela.' using errcode = 'P0001';
    end if;
    if not app.posso('tarefas.concluir_qualquer') then
      raise exception 'A aprovação do cliente é feita pelo cliente, no portal.' using errcode = '42501';
    end if;
  end if;
  if not app.pode_agir_na_tarefa(v_t) then
    if v_t.pessoa_id is not null then
      raise exception 'Esta tarefa está com outra pessoa.' using errcode = '42501';
    end if;
    raise exception 'Só quem tem o cargo desta tarefa (ou a gestão) pode concluí-la.' using errcode = '42501';
  end if;

  -- o que a etapa precisa entregar antes de ser concluída
  if v_t.entrega = 'briefing' and not exists (
    select 1 from public.peca_briefings b
    where b.peca_id = v_t.peca_id
      and length(btrim(coalesce(b.objetivo, ''))) >= 3 and length(btrim(coalesce(b.mensagem_principal, ''))) >= 3
  ) then
    raise exception 'Preencha o briefing (objetivo e mensagem principal) antes de concluir.' using errcode = 'P0001';
  end if;
  if v_t.entrega = 'conteudo' and not exists (
    select 1 from public.peca_briefings b
    where b.peca_id = v_t.peca_id and length(btrim(coalesce(b.conteudo, ''))) >= 3
  ) then
    raise exception 'Escreva o conteúdo da peça antes de concluir.' using errcode = 'P0001';
  end if;
  if v_t.entrega = 'arquivo' and not exists (
    select 1 from public.versoes v
    where v.tarefa_id = v_t.id and v.estado = 'interna' and v.excluido_em is null
  ) then
    raise exception 'Envie a versão da peça (o arquivo) antes de concluir esta etapa.' using errcode = 'P0001';
  end if;

  select * into v_prox from public.tarefas
  where peca_id = v_t.peca_id and status = 'pendente' order by ordem limit 1;

  if v_prox.tipo = 'aprovacao_cliente' then
    -- a última versão interna vai para o cliente; as outras ficam como substituídas
    update public.versoes set estado = 'substituida'
    where peca_id = v_t.peca_id and estado = 'interna' and excluido_em is null
      and id <> (select x.id from public.versoes x
                 where x.peca_id = v_t.peca_id and x.estado = 'interna' and x.excluido_em is null
                 order by x.numero desc limit 1);
    update public.versoes set estado = 'enviada'
    where peca_id = v_t.peca_id and estado = 'interna' and excluido_em is null;
    if not found then
      raise exception 'Envie uma versão da peça antes de passar para a aprovação do cliente.' using errcode = 'P0001';
    end if;
  end if;

  update public.tarefas
  set status = 'concluida', concluida_em = now(), motivo_devolucao = null
  where id = v_t.id;

  -- a próxima etapa começa; sem responsável, pega a pessoa da equipe do cliente com o cargo
  update public.tarefas n
  set status = 'em_andamento', iniciada_em = now(),
      pessoa_id = coalesce(n.pessoa_id,
                           case when n.tipo = 'aprovacao_cliente' then null
                                else app.responsavel_padrao(n.cliente_id, n.cargo_id) end)
  where n.id = v_prox.id;
  perform app.recalcular_peca(v_t.peca_id);
end;
$$;
revoke execute on function public.concluir_tarefa(uuid) from public, anon;
grant execute on function public.concluir_tarefa(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Tarefas novas herdam a entrega do formato; padrão da agência
-- ---------------------------------------------------------------------------

create or replace function app.criar_tarefas_da_peca(p_peca uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_peca    public.pecas;
  v_titulos text[];
  v_tipos   text[];
  v_cargos  uuid[];
  v_pos     boolean[];
  v_dias    integer[];
  v_entregas text[];
  v_prazos  date[];
  n         integer;
  i         integer;
  v_d       date;
begin
  select * into v_peca from public.pecas where id = p_peca;

  select array_agg(s.titulo order by s.o), array_agg(s.tipo order by s.o), array_agg(s.cargo_id order by s.o),
         array_agg(s.pos_publicacao order by s.o), array_agg(s.dias order by s.o),
         array_agg(s.entrega order by s.o)
    into v_titulos, v_tipos, v_cargos, v_pos, v_dias, v_entregas
  from (
    select row_number() over (order by ft.pos_publicacao, ft.ordem, ft.criado_em, ft.id) as o,
           ft.titulo, ft.tipo, ft.cargo_id, ft.pos_publicacao, ft.dias, ft.entrega
    from public.formato_tarefas ft
    where ft.formato_id = v_peca.formato_id and ft.agencia_id = v_peca.agencia_id and ft.excluido_em is null
  ) s;

  n := coalesce(cardinality(v_titulos), 0);
  if n = 0 then
    return;
  end if;
  v_prazos := array_fill(null::date, array[n]);

  if v_peca.data_publicacao is not null then
    v_d := v_peca.data_publicacao;
    for i in reverse n..1 loop
      if not v_pos[i] then
        v_prazos[i] := v_d;
        v_d := app.somar_dias_uteis(v_d, -v_dias[i]);
      end if;
    end loop;
    v_d := v_peca.data_publicacao;
  else
    v_d := app.hoje();
    for i in 1..n loop
      if not v_pos[i] then
        v_d := app.somar_dias_uteis(v_d, v_dias[i]);
        v_prazos[i] := v_d;
      end if;
    end loop;
  end if;
  for i in 1..n loop
    if v_pos[i] then
      v_d := app.somar_dias_uteis(v_d, v_dias[i]);
      v_prazos[i] := v_d;
    end if;
  end loop;

  for i in 1..n loop
    insert into public.tarefas
      (agencia_id, cliente_id, peca_id, ordem, titulo, tipo, entrega, cargo_id, pessoa_id, pos_publicacao, prazo, status, iniciada_em)
    values (v_peca.agencia_id, v_peca.cliente_id, v_peca.id, i, v_titulos[i], v_tipos[i], v_entregas[i], v_cargos[i],
            case when v_tipos[i] = 'aprovacao_cliente' then null else app.responsavel_padrao(v_peca.cliente_id, v_cargos[i]) end,
            v_pos[i], v_prazos[i],
            case when i = 1 then 'em_andamento' else 'pendente' end,
            case when i = 1 then now() end);
  end loop;
end;
$$;
revoke execute on function app.criar_tarefas_da_peca(uuid) from public, anon, authenticated;

-- tarefa: [titulo, chave do cargo (ou null), dias, tipo, pos_publicacao, entrega]
create or replace function app.padrao_agencia()
returns jsonb
language sql
immutable
set search_path = ''
as $j$ select $p$[
 {"servico": "Social media", "formatos": [
  {"nome": "Post de feed", "tarefas": [
   ["Atendimento", "atendimento", 1, "trabalho", false, "nenhuma"],
   ["Briefing", "atendimento", 1, "trabalho", false, "briefing"],
   ["Conteúdo", "redator", 1, "trabalho", false, "conteudo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Design", "designer", 2, "trabalho", false, "arquivo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Aprovação do cliente", null, 2, "aprovacao_cliente", false, "nenhuma"],
   ["Agendamento", "social_media", 1, "trabalho", false, "nenhuma"]]},
  {"nome": "Carrossel", "tarefas": [
   ["Atendimento", "atendimento", 1, "trabalho", false, "nenhuma"],
   ["Briefing", "atendimento", 1, "trabalho", false, "briefing"],
   ["Conteúdo", "redator", 1, "trabalho", false, "conteudo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Design", "designer", 3, "trabalho", false, "arquivo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Aprovação do cliente", null, 2, "aprovacao_cliente", false, "nenhuma"],
   ["Agendamento", "social_media", 1, "trabalho", false, "nenhuma"]]},
  {"nome": "Stories", "tarefas": [
   ["Atendimento", "atendimento", 1, "trabalho", false, "nenhuma"],
   ["Briefing", "atendimento", 1, "trabalho", false, "briefing"],
   ["Conteúdo", "redator", 1, "trabalho", false, "conteudo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Design", "designer", 1, "trabalho", false, "arquivo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Aprovação do cliente", null, 1, "aprovacao_cliente", false, "nenhuma"],
   ["Agendamento", "social_media", 1, "trabalho", false, "nenhuma"]]},
  {"nome": "Reels", "tarefas": [
   ["Atendimento", "atendimento", 1, "trabalho", false, "nenhuma"],
   ["Briefing", "atendimento", 1, "trabalho", false, "briefing"],
   ["Conteúdo", "redator", 2, "trabalho", false, "conteudo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Edição", "editor", 3, "trabalho", false, "arquivo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Aprovação do cliente", null, 2, "aprovacao_cliente", false, "nenhuma"],
   ["Publicação", "social_media", 1, "trabalho", false, "nenhuma"]]}]},
 {"servico": "Design", "formatos": [
  {"nome": "Peça de design", "tarefas": [
   ["Atendimento", "atendimento", 1, "trabalho", false, "nenhuma"],
   ["Briefing", "atendimento", 1, "trabalho", false, "briefing"],
   ["Conteúdo", "redator", 1, "trabalho", false, "conteudo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Design", "designer", 3, "trabalho", false, "arquivo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Aprovação do cliente", null, 2, "aprovacao_cliente", false, "nenhuma"],
   ["Fechamento de arquivo", "designer", 1, "trabalho", false, "nenhuma"]]}]},
 {"servico": "Tráfego pago", "formatos": [
  {"nome": "Criativo de anúncio", "tarefas": [
   ["Atendimento", "atendimento", 1, "trabalho", false, "nenhuma"],
   ["Briefing", "atendimento", 1, "trabalho", false, "briefing"],
   ["Conteúdo", "redator", 1, "trabalho", false, "conteudo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Design", "designer", 2, "trabalho", false, "arquivo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Aprovação do cliente", null, 2, "aprovacao_cliente", false, "nenhuma"],
   ["Subir campanha", "trafego", 1, "trabalho", false, "nenhuma"],
   ["Relatório de resultados", "trafego", 7, "trabalho", true, "nenhuma"]]}]},
 {"servico": "Motion", "formatos": [
  {"nome": "Motion", "tarefas": [
   ["Atendimento", "atendimento", 1, "trabalho", false, "nenhuma"],
   ["Briefing", "atendimento", 1, "trabalho", false, "briefing"],
   ["Conteúdo", "redator", 2, "trabalho", false, "conteudo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Design", "designer", 2, "trabalho", false, "arquivo"],
   ["Animação", "editor", 5, "trabalho", false, "arquivo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Aprovação do cliente", null, 2, "aprovacao_cliente", false, "nenhuma"],
   ["Finalização", "editor", 1, "trabalho", false, "nenhuma"]]}]}
]$p$::jsonb; $j$;
revoke execute on function app.padrao_agencia() from public, anon, authenticated;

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
  s jsonb; f jsonb; t jsonb;
  i int; j int; k int;
begin
  perform set_config('app.sistema', 'on', true);

  insert into public.unidades (agencia_id, nome, cor, criado_por)
  values (p_agencia, 'Agência', '#0E7C74', p_pessoa)
  on conflict (agencia_id, nome) do update set nome = excluded.nome
  returning id into v_unidade;

  i := 0;
  for s in select * from jsonb_array_elements(app.padrao_agencia()) loop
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
          (agencia_id, formato_id, ordem, titulo, cargo_id, dias, tipo, pos_publicacao, entrega, criado_por)
        values (
          p_agencia, v_formato, k, t ->> 0,
          (select id from public.cargos where agencia_id = p_agencia and chave = t ->> 1),
          (t ->> 2)::int, t ->> 3, (t ->> 4)::boolean, coalesce(t ->> 5, 'nenhuma'), p_pessoa);
      end loop;
    end loop;
  end loop;

  perform set_config('app.sistema', '', true);
end;
$$;
revoke execute on function app.criar_padroes(uuid, uuid) from public, anon, authenticated;
