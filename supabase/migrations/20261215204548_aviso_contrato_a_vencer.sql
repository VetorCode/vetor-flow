-- Aviso automático de contrato a vencer: todo dia, o banco avisa quem cuida do contrato quando o fim
-- da vigência chega a 90, 75, 60 e 30 dias (e quando vence). Cada marco avisa uma vez por vigência;
-- se o fim da vigência mudar (renovação), os marcos valem de novo.
-- Quem recebe: o responsável do cliente e a equipe cujo cargo edita contratos ou propostas
-- (o comercial e a administração).

alter table public.notificacoes drop constraint notificacoes_tipo_check;
alter table public.notificacoes add constraint notificacoes_tipo_check
  check (tipo in ('sua_vez', 'atribuida', 'devolvida', 'comentario', 'triagem', 'versao_enviada',
                  'data_comemorativa', 'relatorio', 'emergencia', 'diaria', 'reuniao', 'contrato'));

create table public.contrato_avisos (
  contrato_id  uuid not null references public.contratos (id) on delete cascade,
  vigencia_fim date not null,
  marco        integer not null check (marco in (90, 75, 60, 30, 0)),
  agencia_id   uuid not null references public.agencias (id) on delete cascade,
  criado_em    timestamptz not null default now(),
  primary key (contrato_id, vigencia_fim, marco)
);
alter table public.contrato_avisos enable row level security;
revoke all on public.contrato_avisos from anon, authenticated;

create or replace function app.gerar_avisos_contratos(p_hoje date default app.hoje())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r       record;
  v_dias  integer;
  v_marco integer;
  v_n     integer := 0;
begin
  for r in
    select c.id, c.agencia_id, c.cliente_id, c.titulo, c.vigencia_fim, cl.nome as cliente
    from public.contratos c
    join public.clientes cl on cl.agencia_id = c.agencia_id and cl.id = c.cliente_id
    where c.status = 'ativo' and c.excluido_em is null and cl.excluido_em is null
      and c.vigencia_fim is not null and c.vigencia_fim - p_hoje <= 90 and c.vigencia_fim - p_hoje >= -7
  loop
    v_dias := r.vigencia_fim - p_hoje;
    -- o marco da vez é o menor que já foi alcançado (vencido = 0)
    v_marco := case when v_dias <= 0 then 0 when v_dias <= 30 then 30 when v_dias <= 60 then 60
                    when v_dias <= 75 then 75 else 90 end;
    insert into public.contrato_avisos (contrato_id, vigencia_fim, marco, agencia_id)
    values (r.id, r.vigencia_fim, v_marco, r.agencia_id)
    on conflict do nothing;
    continue when not found;

    insert into public.notificacoes (agencia_id, pessoa_id, tipo, titulo, texto, cliente_id)
    select r.agencia_id, x.pessoa_id, 'contrato',
           left(case when v_dias < 0 then 'Contrato vencido: ' when v_dias = 0 then 'Contrato vence hoje: '
                     else 'Contrato a vencer: ' end || r.titulo || ' (' || r.cliente || ')', 200),
           left(case when v_dias < 0 then 'A vigência terminou em ' || to_char(r.vigencia_fim, 'DD/MM/YYYY') || '.'
                     when v_dias = 0 then 'A vigência termina hoje.'
                     else 'A vigência termina em ' || to_char(r.vigencia_fim, 'DD/MM/YYYY') || ' (faltam ' || v_dias || ' dias).' end
                || ' Combine a renovação com o cliente.', 500),
           r.cliente_id
    from (
      select m.pessoa_id from public.clientes cl
      join public.membros m on m.agencia_id = cl.agencia_id and m.id = cl.responsavel_id
      where cl.agencia_id = r.agencia_id and cl.id = r.cliente_id
      union
      select m.pessoa_id from public.membros m
      where m.agencia_id = r.agencia_id
        and (exists (select 1 from public.cargos ca where ca.id = m.cargo_id and ca.tipo = 'equipe'
                       and ca.permissoes && array['contratos.editar', 'propostas.editar'])
             or exists (select 1 from public.membros_cargos mc
                          join public.cargos ca on ca.id = mc.cargo_id
                         where mc.membro_id = m.id and mc.excluido_em is null and ca.tipo = 'equipe'
                           and ca.permissoes && array['contratos.editar', 'propostas.editar']))
    ) x
    join public.membros mm on mm.agencia_id = r.agencia_id and mm.pessoa_id = x.pessoa_id
      and mm.ativo and mm.excluido_em is null
    join public.cargos c2 on c2.id = mm.cargo_id and c2.tipo = 'equipe';
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke execute on function app.gerar_avisos_contratos(date) from public, anon, authenticated;

-- Roda todo dia às 06:10 (horário de Brasília), onde o pg_cron existir (no Supabase, sim).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('avisos-contratos-a-vencer', '10 9 * * *', 'select app.gerar_avisos_contratos()');
  end if;
end
$$;
