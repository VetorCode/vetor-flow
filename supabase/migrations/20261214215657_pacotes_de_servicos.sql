-- Pacotes de serviços (recorrência pronta). Gestor e dono montam o pacote nas configurações
-- (nome, descrição e os serviços com quantidade, cobrança e valor); o comercial escolhe o pacote
-- na proposta e todos os itens entram de uma vez, ainda editáveis naquela proposta.

create table public.pacotes_servicos (
  id             uuid primary key default gen_random_uuid(),
  agencia_id     uuid not null references public.agencias (id) on delete cascade,
  nome           text not null check (char_length(btrim(nome)) between 2 and 80),
  descricao      text check (descricao is null or char_length(descricao) <= 1000),
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  criado_por     uuid default auth.uid(),
  excluido_em    timestamptz,
  unique (agencia_id, id)
);
create unique index pacotes_servicos_nome on public.pacotes_servicos (agencia_id, lower(nome))
  where excluido_em is null;
create trigger pacotes_servicos_atualizado_em before update on public.pacotes_servicos
  for each row execute function app.tocar_atualizado_em();

create table public.pacote_itens (
  id              uuid primary key default gen_random_uuid(),
  agencia_id      uuid not null references public.agencias (id) on delete cascade,
  pacote_id       uuid not null,
  ordem           integer not null default 0,
  servico_id      uuid,
  titulo          text not null check (char_length(btrim(titulo)) between 2 and 160),
  descricao       text check (descricao is null or char_length(descricao) <= 2000),
  inclui          text[] not null default '{}'::text[] check (cardinality(inclui) <= 30),
  quantidade      integer not null default 1 check (quantidade between 1 and 100000),
  periodicidade   text not null default 'mensal' check (periodicidade in ('mensal', 'vigencia', 'avulso')),
  valor_unitario  numeric(12, 2) not null default 0 check (valor_unitario >= 0),
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),
  criado_por      uuid default auth.uid(),
  excluido_em     timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, pacote_id) references public.pacotes_servicos (agencia_id, id),
  foreign key (agencia_id, servico_id) references public.servicos (agencia_id, id)
);
create index pacote_itens_pacote on public.pacote_itens (agencia_id, pacote_id);
create trigger pacote_itens_atualizado_em before update on public.pacote_itens
  for each row execute function app.tocar_atualizado_em();

alter table public.pacotes_servicos enable row level security;
alter table public.pacote_itens enable row level security;
revoke all on public.pacotes_servicos, public.pacote_itens from anon, authenticated;
grant select on public.pacotes_servicos, public.pacote_itens to authenticated;

create policy pacotes_ver on public.pacotes_servicos for select to authenticated
  using (agencia_id = (select app.agencia_ativa()) and excluido_em is null and (select app.sou_equipe())
    and ((select app.posso('propostas.editar')) or (select app.posso('configuracoes.editar'))));
create policy pacote_itens_ver on public.pacote_itens for select to authenticated
  using (agencia_id = (select app.agencia_ativa()) and excluido_em is null and (select app.sou_equipe())
    and ((select app.posso('propostas.editar')) or (select app.posso('configuracoes.editar'))));

-- Cria ou edita o pacote; os itens são substituídos (os antigos saem por exclusão lógica).
create or replace function public.salvar_pacote(p_id uuid, p_nome text, p_descricao text, p_itens jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_id      uuid := p_id;
  v_nome    text := btrim(coalesce(p_nome, ''));
  v_item    jsonb;
  v_ordem   integer := 0;
  v_titulo  text;
  v_inclui  text[];
  v_servico uuid;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() or not app.posso('configuracoes.editar') then
    raise exception 'Só o gestor ou o dono monta pacotes.' using errcode = '42501';
  end if;
  if char_length(v_nome) not between 2 and 80 then
    raise exception 'Dê um nome ao pacote (de 2 a 80 letras).' using errcode = '22023';
  end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) not between 1 and 40 then
    raise exception 'O pacote precisa de 1 a 40 serviços.' using errcode = '22023';
  end if;
  if length(coalesce(p_descricao, '')) > 1000 then
    raise exception 'Descrição longa demais.' using errcode = '22023';
  end if;
  if exists (select 1 from public.pacotes_servicos x
             where x.agencia_id = v_agencia and lower(x.nome) = lower(v_nome) and x.excluido_em is null
               and x.id is distinct from p_id) then
    raise exception 'Já existe um pacote com esse nome.' using errcode = 'P0001';
  end if;

  if v_id is null then
    insert into public.pacotes_servicos (agencia_id, nome, descricao)
    values (v_agencia, v_nome, nullif(btrim(coalesce(p_descricao, '')), ''))
    returning id into v_id;
  else
    update public.pacotes_servicos
       set nome = v_nome, descricao = nullif(btrim(coalesce(p_descricao, '')), '')
     where id = v_id and agencia_id = v_agencia and excluido_em is null;
    if not found then
      raise exception 'Pacote não encontrado.' using errcode = 'P0001';
    end if;
    update public.pacote_itens set excluido_em = now()
     where pacote_id = v_id and agencia_id = v_agencia and excluido_em is null;
  end if;

  for v_item in select * from jsonb_array_elements(p_itens) loop
    v_titulo := btrim(coalesce(v_item ->> 'titulo', ''));
    if char_length(v_titulo) not between 2 and 160 then
      raise exception 'Cada serviço do pacote precisa de um nome (de 2 a 160 letras).' using errcode = '22023';
    end if;
    v_servico := nullif(v_item ->> 'servico_id', '')::uuid;
    if v_servico is not null and not exists (
      select 1 from public.servicos s where s.agencia_id = v_agencia and s.id = v_servico and s.excluido_em is null
    ) then
      raise exception 'Serviço do catálogo não encontrado.' using errcode = 'P0001';
    end if;
    select coalesce(array_agg(left(btrim(x), 200)) filter (where btrim(x) <> ''), '{}'::text[])
      into v_inclui
    from jsonb_array_elements_text(coalesce(v_item -> 'inclui', '[]'::jsonb)) x;
    insert into public.pacote_itens (agencia_id, pacote_id, ordem, servico_id, titulo, descricao, inclui,
      quantidade, periodicidade, valor_unitario)
    values (v_agencia, v_id, v_ordem, v_servico, v_titulo,
      nullif(btrim(coalesce(v_item ->> 'descricao', '')), ''), v_inclui,
      coalesce(nullif(v_item ->> 'quantidade', '')::integer, 1),
      coalesce(nullif(v_item ->> 'periodicidade', ''), 'mensal'),
      coalesce(nullif(v_item ->> 'valor_unitario', '')::numeric, 0));
    v_ordem := v_ordem + 1;
  end loop;
  return v_id;
end;
$$;

create or replace function public.excluir_pacote(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() or not app.posso('configuracoes.editar') then
    raise exception 'Só o gestor ou o dono exclui pacotes.' using errcode = '42501';
  end if;
  update public.pacotes_servicos set excluido_em = now()
   where id = p_id and agencia_id = v_agencia and excluido_em is null;
  if not found then
    raise exception 'Pacote não encontrado.' using errcode = 'P0001';
  end if;
  update public.pacote_itens set excluido_em = now()
   where pacote_id = p_id and agencia_id = v_agencia and excluido_em is null;
end;
$$;

revoke execute on function public.salvar_pacote(uuid, text, text, jsonb) from public, anon;
grant execute on function public.salvar_pacote(uuid, text, text, jsonb) to authenticated;
revoke execute on function public.excluir_pacote(uuid) from public, anon;
grant execute on function public.excluir_pacote(uuid) to authenticated;
