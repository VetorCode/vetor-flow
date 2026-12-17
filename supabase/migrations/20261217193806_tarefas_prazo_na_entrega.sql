-- Tarefas de uma peça cuja entrega é hoje ou em poucos dias apareciam como atrasadas no dia seguinte ao
-- cadastro, com a entrega ainda em dia. Agora as tarefas que cairiam no passado vencem na data da entrega
-- (e as seguintes também, para manter a ordem). Também corrige as tarefas abertas que já estão assim.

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
    -- Entrega perto: as tarefas que cairiam no passado vencem na data da entrega (e as seguintes também),
    -- para não nascerem atrasadas nem virarem "atrasadas" no dia seguinte com a entrega ainda em dia.
    if v_peca.data_publicacao >= app.hoje() then
      v_d := null;
      for i in 1..n loop
        if not v_pos[i] then
          if v_d is not null or v_prazos[i] < app.hoje() then
            v_prazos[i] := v_peca.data_publicacao;
            v_d := v_peca.data_publicacao;
          end if;
        end if;
      end loop;
    end if;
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

update public.tarefas t
   set prazo = pc.data_publicacao
  from public.pecas pc
 where pc.id = t.peca_id
   and t.excluido_em is null
   and not t.pos_publicacao
   and t.status in ('pendente', 'em_andamento')
   and pc.data_publicacao is not null
   and pc.data_publicacao >= app.hoje()
   and t.prazo < pc.data_publicacao
   and t.ordem >= (
     select min(x.ordem) from public.tarefas x
      where x.peca_id = t.peca_id and x.excluido_em is null and not x.pos_publicacao
        and x.status in ('pendente', 'em_andamento')
        and x.prazo = (x.criado_em at time zone 'America/Sao_Paulo')::date
        and x.prazo < pc.data_publicacao
   );
