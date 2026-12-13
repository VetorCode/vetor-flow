-- Botão de Emergência: o cliente avisa a agência de algo urgente fora do fluxo normal de pedidos.
-- Uso raro e consciente: o cliente confirma depois de ler o aviso (pode haver taxa de urgência).
-- Avisa o dono, os gestores e o atendimento (quem tem "pedidos.triar") dentro do sistema e por e-mail.
-- O cliente nunca escreve direto na tabela: só as funções abaixo (acionar_emergencia / atender_emergencia).

-- A cobrança da emergência é definida no contrato do cliente (Clientes > Contratos):
-- cobrada ou não e, se cobrada, quanto.
alter table public.contratos
  add column emergencia_cobrada boolean not null default false,
  add column valor_emergencia numeric(12, 2) check (valor_emergencia >= 0),
  add constraint contrato_emergencia_valor check (not emergencia_cobrada or valor_emergencia is not null);
grant insert (emergencia_cobrada, valor_emergencia) on public.contratos to authenticated;
grant update (emergencia_cobrada, valor_emergencia) on public.contratos to authenticated;

create table public.emergencias (
  id             uuid primary key default gen_random_uuid(),
  agencia_id     uuid not null references public.agencias (id) on delete cascade,
  cliente_id     uuid not null,
  motivo         text not null check (char_length(motivo) between 10 and 1000),
  telefone       text check (telefone is null or char_length(telefone) <= 30),
  -- condição do contrato no momento do acionamento (não muda se o contrato mudar depois)
  cobrada        boolean not null default false,
  valor          numeric(12, 2) check (valor >= 0),
  status         text not null default 'aberta' check (status in ('aberta', 'atendida')),
  atendida_por   uuid,
  atendida_em    timestamptz,
  nota           text check (nota is null or char_length(nota) <= 1000),
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  criado_por     uuid default auth.uid(),
  excluido_em    timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id)
);
create index emergencias_agencia_status on public.emergencias (agencia_id, status, criado_em desc);
create index emergencias_cliente on public.emergencias (agencia_id, cliente_id, criado_em desc);
create trigger emergencias_atualizado_em before update on public.emergencias
  for each row execute function app.tocar_atualizado_em();

alter table public.emergencias enable row level security;
revoke all on public.emergencias from anon, authenticated;
grant select on public.emergencias to authenticated;

-- Equipe vê as emergências dos clientes que atende; o cliente vê as da própria empresa.
create policy emergencias_ver on public.emergencias for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and excluido_em is null
    and (
      ((select app.sou_equipe()) and (select app.posso('pedidos.triar')))
      or cliente_id in (select app.meus_clientes())
    )
  );

-- Novo tipo de aviso.
alter table public.notificacoes drop constraint notificacoes_tipo_check;
alter table public.notificacoes add constraint notificacoes_tipo_check
  check (tipo in ('sua_vez', 'atribuida', 'devolvida', 'comentario', 'triagem', 'versao_enviada',
                  'data_comemorativa', 'relatorio', 'emergencia'));

-- Condição da emergência para o cliente: vem do contrato ativo mais recente (cobrada? quanto?).
create or replace function app.condicao_emergencia(p_agencia uuid, p_cliente uuid)
returns table (cobrada boolean, valor numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select c.emergencia_cobrada, c.valor_emergencia
  from public.contratos c
  where c.agencia_id = p_agencia and c.cliente_id = p_cliente
    and c.status = 'ativo' and c.excluido_em is null
    and c.vigencia_inicio <= app.hoje() and coalesce(c.vigencia_fim, 'infinity'::date) >= app.hoje()
  order by c.emergencia_cobrada desc, c.vigencia_inicio desc
  limit 1;
$$;
revoke execute on function app.condicao_emergencia(uuid, uuid) from public, anon, authenticated;

-- A tela mostra a condição antes de o cliente confirmar.
create or replace function public.condicao_da_emergencia(p_cliente uuid)
returns table (cobrada boolean, valor numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
begin
  if auth.uid() is null or v_agencia is null or not app.sou_membro() then
    raise exception 'Sem acesso.' using errcode = '42501';
  end if;
  if not (p_cliente in (select app.meus_clientes())
          or (app.sou_equipe() and p_cliente in (select app.clientes_da_equipe()))) then
    raise exception 'Sem acesso a este cliente.' using errcode = '42501';
  end if;
  return query select coalesce(x.cobrada, false), x.valor from (select 1) u
    left join app.condicao_emergencia(v_agencia, p_cliente) x on true;
end;
$$;
revoke execute on function public.condicao_da_emergencia(uuid) from public, anon;
grant execute on function public.condicao_da_emergencia(uuid) to authenticated;

-- O cliente aciona a emergência.
create or replace function public.acionar_emergencia(p_cliente uuid, p_motivo text, p_telefone text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_motivo  text := btrim(coalesce(p_motivo, ''));
  v_tel     text := nullif(btrim(coalesce(p_telefone, '')), '');
  v_nome    text;
  v_id      uuid;
  v_quem    uuid;
  v_cobrada boolean;
  v_valor   numeric;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_membro() or app.sou_equipe() then
    raise exception 'Só o cliente aciona a emergência pelo portal.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.acessos_cliente a
    where a.pessoa_id = auth.uid() and a.cliente_id = p_cliente and a.agencia_id = v_agencia
      and a.pode_solicitar and a.excluido_em is null
  ) then
    raise exception 'Você não tem permissão para acionar a emergência.' using errcode = '42501';
  end if;
  if char_length(v_motivo) < 10 or char_length(v_motivo) > 1000 then
    raise exception 'Explique a emergência (de 10 a 1.000 letras).' using errcode = '22023';
  end if;
  if v_tel is not null and char_length(v_tel) > 30 then
    raise exception 'O telefone ficou longo demais.' using errcode = '22023';
  end if;
  -- uso raro: uma emergência aberta por vez e no máximo 3 por dia por empresa
  if exists (select 1 from public.emergencias
             where agencia_id = v_agencia and cliente_id = p_cliente and status = 'aberta' and excluido_em is null) then
    raise exception 'Já existe uma emergência aberta para esta empresa. A agência já foi avisada.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.emergencias
      where agencia_id = v_agencia and cliente_id = p_cliente and criado_em > now() - interval '1 day') >= 3 then
    raise exception 'Muitas emergências hoje. Ligue para a agência.' using errcode = 'P0001';
  end if;

  select c.nome into v_nome from public.clientes c where c.agencia_id = v_agencia and c.id = p_cliente;

  select coalesce(x.cobrada, false), x.valor into v_cobrada, v_valor
  from (select 1) u left join app.condicao_emergencia(v_agencia, p_cliente) x on true;

  insert into public.emergencias (agencia_id, cliente_id, motivo, telefone, cobrada, valor)
  values (v_agencia, p_cliente, v_motivo, v_tel, v_cobrada, case when v_cobrada then v_valor end)
  returning id into v_id;

  -- avisa dono, gestores e atendimento (quem tria pedidos)
  for v_quem in
    select m.pessoa_id
    from public.membros m
    join public.cargos ca on ca.id = m.cargo_id
    where m.agencia_id = v_agencia and m.ativo and m.excluido_em is null
      and ca.tipo = 'equipe'
      and (ca.chave = 'dono' or 'pedidos.triar' = any (ca.permissoes))
  loop
    insert into public.notificacoes (agencia_id, pessoa_id, tipo, titulo, texto, cliente_id, criado_por)
    values (v_agencia, v_quem, 'emergencia', 'EMERGÊNCIA: ' || coalesce(v_nome, 'cliente'), left(case when v_cobrada then '[COBRADA' || coalesce(' R$ ' || to_char(v_valor, 'FM999G999G990D00'), '') || '] ' else '' end || v_motivo, 500), p_cliente, auth.uid());
  end loop;

  return v_id;
end;
$$;
revoke execute on function public.acionar_emergencia(uuid, text, text) from public, anon;
grant execute on function public.acionar_emergencia(uuid, text, text) to authenticated;

-- A agência registra que a emergência foi atendida.
create or replace function public.atender_emergencia(p_id uuid, p_nota text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_nota    text := nullif(btrim(coalesce(p_nota, '')), '');
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() or not app.posso('pedidos.triar') then
    raise exception 'Sem permissão para atender emergências.' using errcode = '42501';
  end if;
  if v_nota is not null and char_length(v_nota) > 1000 then
    raise exception 'A anotação ficou longa demais.' using errcode = '22023';
  end if;
  update public.emergencias
     set status = 'atendida', atendida_por = auth.uid(), atendida_em = now(), nota = v_nota
   where id = p_id and agencia_id = v_agencia and status = 'aberta' and excluido_em is null;
  if not found then
    raise exception 'Esta emergência não está aberta.' using errcode = 'P0001';
  end if;
end;
$$;
revoke execute on function public.atender_emergencia(uuid, text) from public, anon;
grant execute on function public.atender_emergencia(uuid, text) to authenticated;
