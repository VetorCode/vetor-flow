-- Contrato de projeto (ex.: estratégia, site): entregáveis com datas, histórico de atrasos do
-- cliente e o botão "Cliente atrasou", que desloca os prazos pendentes e o fim da vigência.

alter table public.contratos
  add column tipo text not null default 'recorrente' check (tipo in ('recorrente', 'projeto'));
grant insert (tipo) on public.contratos to authenticated;
grant update (tipo) on public.contratos to authenticated;

create table public.contrato_entregaveis (
  id               uuid primary key default gen_random_uuid(),
  agencia_id       uuid not null references public.agencias (id) on delete cascade,
  contrato_id      uuid not null,
  titulo           text not null check (char_length(btrim(titulo)) between 1 and 160),
  descricao        text check (char_length(descricao) <= 1000),
  dias_apos_inicio integer check (dias_apos_inicio between 0 and 3650),
  prazo            date,
  estado           text not null default 'pendente' check (estado in ('pendente', 'entregue')),
  entregue_em      timestamptz,
  ordem            integer not null default 0,
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  criado_por       uuid default auth.uid(),
  excluido_em      timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, contrato_id) references public.contratos (agencia_id, id)
);
create index contrato_entregaveis_contrato on public.contrato_entregaveis (contrato_id) where excluido_em is null;
create trigger contrato_entregaveis_atualizado_em before update on public.contrato_entregaveis
  for each row execute function app.tocar_atualizado_em();

create table public.contrato_atrasos (
  id          uuid primary key default gen_random_uuid(),
  agencia_id  uuid not null references public.agencias (id) on delete cascade,
  contrato_id uuid not null,
  dias        integer not null check (dias between 1 and 365),
  motivo      text not null check (char_length(btrim(motivo)) between 3 and 500),
  criado_em   timestamptz not null default now(),
  criado_por  uuid default auth.uid(),
  foreign key (agencia_id, contrato_id) references public.contratos (agencia_id, id)
);
create index contrato_atrasos_contrato on public.contrato_atrasos (contrato_id);

alter table public.contrato_entregaveis enable row level security;
alter table public.contrato_atrasos enable row level security;
revoke all on public.contrato_entregaveis, public.contrato_atrasos from anon, authenticated;
grant select on public.contrato_entregaveis, public.contrato_atrasos to authenticated;
grant insert (agencia_id, contrato_id, titulo, descricao, dias_apos_inicio, prazo, ordem)
  on public.contrato_entregaveis to authenticated;
grant update (titulo, descricao, dias_apos_inicio, prazo, estado, entregue_em, ordem, excluido_em)
  on public.contrato_entregaveis to authenticated;

create policy contrato_entregaveis_ver on public.contrato_entregaveis for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (
      ((select app.sou_equipe()) and (select app.posso('contratos.ver'))
        and contrato_id in (select c.id from public.contratos c where c.cliente_id in (select app.clientes_da_equipe())))
      or contrato_id in (select c.id from public.contratos c where c.cliente_id in (select app.meus_clientes_contrato()))
    )
  );
create policy contrato_entregaveis_criar on public.contrato_entregaveis for insert to authenticated
  with check (
    agencia_id = (select app.agencia_ativa()) and (select app.posso('contratos.editar'))
    and contrato_id in (select c.id from public.contratos c where c.cliente_id in (select app.clientes_da_equipe()))
  );
create policy contrato_entregaveis_editar on public.contrato_entregaveis for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and (select app.posso('contratos.editar'))
    and contrato_id in (select c.id from public.contratos c where c.cliente_id in (select app.clientes_da_equipe()))
  )
  with check (agencia_id = (select app.agencia_ativa()));

create policy contrato_atrasos_ver on public.contrato_atrasos for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe()) and (select app.posso('contratos.ver'))
    and contrato_id in (select c.id from public.contratos c where c.cliente_id in (select app.clientes_da_equipe()))
  );

-- "Cliente atrasou": registra o atraso e empurra os prazos que ainda estão pendentes
-- (e o fim da vigência) pelos mesmos dias. Devolve quantos entregáveis foram deslocados.
create function public.cliente_atrasou(p_contrato uuid, p_dias integer, p_motivo text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_c       public.contratos;
  v_n       integer;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() or not app.posso('contratos.editar') then
    raise exception 'Sem permissão para registrar o atraso do cliente.' using errcode = '42501';
  end if;
  if p_dias is null or p_dias not between 1 and 365 then
    raise exception 'Informe de 1 a 365 dias de atraso.' using errcode = '22023';
  end if;
  if p_motivo is null or char_length(btrim(p_motivo)) < 3 then
    raise exception 'Diga o motivo do atraso (por exemplo: material não enviado).' using errcode = '22023';
  end if;

  select * into v_c from public.contratos
  where id = p_contrato and agencia_id = v_agencia and excluido_em is null
    and cliente_id in (select app.clientes_da_equipe())
  for update;
  if not found then
    raise exception 'Contrato não encontrado.' using errcode = 'P0002';
  end if;
  if v_c.tipo <> 'projeto' then
    raise exception 'Só contratos de projeto têm prazos que se deslocam.' using errcode = 'P0001';
  end if;

  update public.contrato_entregaveis
  set prazo = prazo + p_dias
  where contrato_id = v_c.id and agencia_id = v_agencia and excluido_em is null
    and estado = 'pendente' and prazo is not null;
  get diagnostics v_n = row_count;

  if v_c.vigencia_fim is not null then
    update public.contratos set vigencia_fim = vigencia_fim + p_dias where id = v_c.id;
  end if;

  insert into public.contrato_atrasos (agencia_id, contrato_id, dias, motivo)
  values (v_agencia, v_c.id, p_dias, btrim(p_motivo));
  return v_n;
end;
$$;
revoke execute on function public.cliente_atrasou(uuid, integer, text) from public, anon;
grant execute on function public.cliente_atrasou(uuid, integer, text) to authenticated;
