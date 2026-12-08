-- Versões e aprovação.
--
-- * versoes: cada arquivo que a equipe entrega para uma peça (V1, V2…). O arquivo fica no
--   bucket privado "arquivos", em <agencia>/pecas/<cliente>/<peca>/<arquivo>.
--   Estados: interna (rascunho da equipe) → enviada (aguardando o cliente) → aprovada
--   ou ajuste (o cliente pediu mudanças). Uma versão nova substitui as internas antigas.
-- * Passar da aprovação interna para a do cliente exige ao menos uma versão interna; ela
--   passa a "enviada" e fica visível para o cliente.
-- * decidir_versao: o cliente (contato com "pode aprovar") aprova ou pede ajuste. A gestão
--   (tarefas.concluir_qualquer) pode decidir em nome do cliente, e isso fica registrado.
--   Pedir ajuste soma uma rodada na peça e devolve a peça à etapa de trabalho anterior.
-- * app.devolver_ao_trabalho: lógica de devolução compartilhada com devolver_tarefa.

-- ---------------------------------------------------------------------------
-- 1. Tabela
-- ---------------------------------------------------------------------------

create table public.versoes (
  id                    uuid primary key default gen_random_uuid(),
  agencia_id            uuid not null references public.agencias (id) on delete cascade,
  peca_id               uuid not null,
  cliente_id            uuid not null,
  numero                integer not null,
  nome                  text not null check (length(btrim(nome)) between 1 and 200),
  caminho               text not null unique,
  tamanho               bigint check (tamanho >= 0),
  tipo_mime             text,
  observacao            text check (observacao is null or length(observacao) <= 1000),
  estado                text not null default 'interna'
                        check (estado in ('interna', 'enviada', 'aprovada', 'ajuste', 'substituida')),
  comentario_decisao    text check (comentario_decisao is null or length(comentario_decisao) <= 1000),
  decidida_por          uuid,
  decidida_em           timestamptz,
  decidida_pela_equipe  boolean not null default false,
  criado_em             timestamptz not null default now(),
  atualizado_em         timestamptz not null default now(),
  criado_por            uuid default auth.uid(),
  excluido_em           timestamptz,
  unique (agencia_id, id),
  unique (peca_id, numero),
  foreign key (agencia_id, peca_id) references public.pecas (agencia_id, id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id),
  -- o arquivo precisa estar na pasta da própria agência, cliente e peça
  constraint versao_na_pasta_da_peca
    check (caminho like agencia_id::text || '/pecas/' || cliente_id::text || '/' || peca_id::text || '/%')
);
create index versoes_peca on public.versoes (peca_id, numero);
create index versoes_cliente on public.versoes (cliente_id);

create trigger versoes_atualizado_em before update on public.versoes
  for each row execute function app.tocar_atualizado_em();
create trigger versoes_atividade after insert or update on public.versoes
  for each row execute function app.registrar_atividade();

-- Antes de gravar: o cliente vem da peça, o número é sequencial por peça e o estado
-- sempre começa interno. Só se envia versão para peça em andamento.
create or replace function app.preparar_versao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_peca public.pecas;
  v_cliente uuid;
begin
  select * into v_peca from public.pecas where id = new.peca_id and agencia_id = new.agencia_id;
  if not found then
    raise exception 'Peça não encontrada.' using errcode = 'P0002';
  end if;
  if v_peca.status in ('cancelada', 'concluida') then
    raise exception 'Esta peça não recebe novas versões.' using errcode = 'P0001';
  end if;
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
create trigger versoes_preparar before insert on public.versoes
  for each row execute function app.preparar_versao();

-- Versão nova: as internas anteriores deixam de valer.
create or replace function app.substituir_versoes_internas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.versoes
  set estado = 'substituida'
  where peca_id = new.peca_id and estado = 'interna' and id <> new.id;
  return null;
end;
$$;
revoke execute on function app.substituir_versoes_internas() from public, anon, authenticated;
create trigger versoes_substituir after insert on public.versoes
  for each row execute function app.substituir_versoes_internas();

-- ---------------------------------------------------------------------------
-- 2. RLS e grants
-- ---------------------------------------------------------------------------

alter table public.versoes enable row level security;
revoke all on public.versoes from anon, authenticated;
grant select on public.versoes to authenticated;
grant insert (agencia_id, peca_id, nome, caminho, tamanho, tipo_mime, observacao) on public.versoes to authenticated;
grant update (excluido_em) on public.versoes to authenticated;

-- Equipe: só dos clientes que atende. Contatos do cliente: só o que já foi enviado a eles.
create policy versoes_ver on public.versoes for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (
      ((select app.sou_equipe()) and cliente_id in (select app.clientes_da_equipe()))
      or (cliente_id in (select app.meus_clientes())
          and estado in ('enviada', 'aprovada', 'ajuste')
          and excluido_em is null)
    )
  );
create policy versoes_criar on public.versoes for insert to authenticated
  with check (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and peca_id in (
      select p.id from public.pecas p
      join public.pedidos pe on pe.id = p.pedido_id
      where pe.cliente_id in (select app.clientes_da_equipe())
    )
  );
-- a equipe só descarta (exclusão lógica) versão que ainda é interna
create policy versoes_descartar on public.versoes for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and cliente_id in (select app.clientes_da_equipe())
    and estado = 'interna'
  )
  with check (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and cliente_id in (select app.clientes_da_equipe())
  );

-- ---------------------------------------------------------------------------
-- 3. Storage: pasta pecas/<cliente>/<peca>/…
-- ---------------------------------------------------------------------------

drop policy arquivos_ler on storage.objects;
create policy arquivos_ler on storage.objects for select to authenticated
  using (
    bucket_id = 'arquivos'
    and (storage.foldername(name))[1] = (select app.agencia_ativa())::text
    and (
      ((select app.sou_equipe())
        and ((storage.foldername(name))[2] not in ('clientes', 'pecas')
             or (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c)))
      or ((storage.foldername(name))[2] = 'clientes'
          and (storage.foldername(name))[3] in (select c::text from app.meus_clientes() c))
      -- contato do cliente: só o arquivo de versão que já foi enviada a ele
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
      (storage.foldername(name))[2] not in ('clientes', 'pecas')
      or ((storage.foldername(name))[2] = 'clientes'
          and (select app.posso('clientes.editar'))
          and (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c))
      or ((storage.foldername(name))[2] = 'pecas'
          and (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c))
    )
  );

-- ---------------------------------------------------------------------------
-- 4. Devolução compartilhada
-- ---------------------------------------------------------------------------

-- Volta a peça para a etapa de trabalho anterior a p_tarefa; as etapas do meio voltam a aguardar.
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

  perform app.recalcular_peca(p_tarefa.peca_id);
end;
$$;
revoke execute on function app.devolver_ao_trabalho(public.tarefas, text) from public, anon, authenticated;

create or replace function public.devolver_tarefa(p_tarefa uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_t       public.tarefas;
  v_status  text;
  v_motivo  text := btrim(coalesce(p_motivo, ''));
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() then
    raise exception 'Sem permissão para devolver tarefas.' using errcode = '42501';
  end if;
  if length(v_motivo) < 3 or length(v_motivo) > 500 then
    raise exception 'Explique o motivo da devolução (de 3 a 500 caracteres).' using errcode = '22023';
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
  if v_t.tipo <> 'aprovacao_interna' then
    raise exception 'Só uma aprovação interna pode devolver a peça.' using errcode = 'P0001';
  end if;
  if v_t.status <> 'em_andamento' then
    raise exception 'Esta etapa não está em andamento.' using errcode = 'P0001';
  end if;
  if not app.pode_agir_na_tarefa(v_t) then
    raise exception 'Só quem tem o cargo desta etapa (ou a gestão) pode devolver.' using errcode = '42501';
  end if;

  perform app.devolver_ao_trabalho(v_t, v_motivo);
end;
$$;
revoke execute on function public.devolver_tarefa(uuid, text) from public, anon;
grant execute on function public.devolver_tarefa(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Concluir tarefa: a aprovação do cliente só começa com uma versão para ele aprovar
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
-- 6. Decisão sobre a versão enviada
-- ---------------------------------------------------------------------------
-- p_decisao: 'aprovar' ou 'ajuste'. Ajuste pede comentário (3 a 1000 caracteres).

create or replace function public.decidir_versao(p_versao uuid, p_decisao text, p_comentario text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia   uuid := app.agencia_ativa();
  v_v         public.versoes;
  v_t         public.tarefas;
  v_prox      uuid;
  v_comentario text := nullif(btrim(coalesce(p_comentario, '')), '');
  v_equipe    boolean;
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
      comentario_decisao = v_comentario, decidida_por = auth.uid(), decidida_em = now(),
      decidida_pela_equipe = v_equipe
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
    perform app.devolver_ao_trabalho(v_t, 'Ajuste pedido pelo cliente: ' || v_comentario);
  end if;
end;
$$;
revoke execute on function public.decidir_versao(uuid, text, text) from public, anon;
grant execute on function public.decidir_versao(uuid, text, text) to authenticated;
