-- Diárias · Etapa 2: equipe, checklist, B-roll e roteiro de cada diária (paridade com o Officina Schedules).
--
-- Quatro tabelas por diária. Só a equipe da agência com acesso ao cliente lê (o cliente não vê o
-- preparo interno); só quem tria pedidos escreve, e sempre pelas funções abaixo (sem escrita direta,
-- sem DELETE: a exclusão é lógica). Diária recusada ou cancelada não recebe mais preparo.

create table public.diaria_equipe (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  diaria_id     uuid not null,
  funcao        text not null check (char_length(btrim(funcao)) between 2 and 80),
  nome          text check (nome is null or char_length(nome) <= 120),
  contato       text check (contato is null or char_length(contato) <= 120),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, diaria_id) references public.diarias (agencia_id, id)
);

create table public.diaria_checklist (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  diaria_id     uuid not null,
  item          text not null check (char_length(btrim(item)) between 2 and 200),
  categoria     text not null default 'equipamento'
                check (categoria in ('equipamento', 'documentos', 'logistica', 'pos')),
  feito         boolean not null default false,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, diaria_id) references public.diarias (agencia_id, id)
);

create table public.diaria_broll (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  diaria_id     uuid not null,
  descricao     text not null check (char_length(btrim(descricao)) between 2 and 300),
  categoria     text not null default 'detalhe'
                check (categoria in ('drone', 'detalhe', 'wide', 'entrevista', 'timelapse', 'natureza', 'maquina')),
  prioridade    text not null default 'media' check (prioridade in ('alta', 'media', 'baixa')),
  gravado       boolean not null default false,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, diaria_id) references public.diarias (agencia_id, id)
);

create table public.diaria_roteiros (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  diaria_id     uuid not null,
  titulo        text not null check (char_length(btrim(titulo)) between 2 and 160),
  conteudo      text check (conteudo is null or char_length(conteudo) <= 20000),
  ordem         integer not null default 0,
  gravado       boolean not null default false,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, diaria_id) references public.diarias (agencia_id, id)
);

create index diaria_equipe_diaria on public.diaria_equipe (agencia_id, diaria_id);
create index diaria_checklist_diaria on public.diaria_checklist (agencia_id, diaria_id);
create index diaria_broll_diaria on public.diaria_broll (agencia_id, diaria_id);
create index diaria_roteiros_diaria on public.diaria_roteiros (agencia_id, diaria_id, ordem);

create trigger diaria_equipe_atualizado_em before update on public.diaria_equipe
  for each row execute function app.tocar_atualizado_em();
create trigger diaria_checklist_atualizado_em before update on public.diaria_checklist
  for each row execute function app.tocar_atualizado_em();
create trigger diaria_broll_atualizado_em before update on public.diaria_broll
  for each row execute function app.tocar_atualizado_em();
create trigger diaria_roteiros_atualizado_em before update on public.diaria_roteiros
  for each row execute function app.tocar_atualizado_em();

alter table public.diaria_equipe enable row level security;
alter table public.diaria_checklist enable row level security;
alter table public.diaria_broll enable row level security;
alter table public.diaria_roteiros enable row level security;
revoke all on public.diaria_equipe, public.diaria_checklist, public.diaria_broll, public.diaria_roteiros
  from anon, authenticated;
grant select on public.diaria_equipe, public.diaria_checklist, public.diaria_broll, public.diaria_roteiros
  to authenticated;

create policy diaria_equipe_ver on public.diaria_equipe for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and excluido_em is null and (select app.sou_equipe())
    and diaria_id in (select d.id from public.diarias d)
  );
create policy diaria_checklist_ver on public.diaria_checklist for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and excluido_em is null and (select app.sou_equipe())
    and diaria_id in (select d.id from public.diarias d)
  );
create policy diaria_broll_ver on public.diaria_broll for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and excluido_em is null and (select app.sou_equipe())
    and diaria_id in (select d.id from public.diarias d)
  );
create policy diaria_roteiros_ver on public.diaria_roteiros for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa()) and excluido_em is null and (select app.sou_equipe())
    and diaria_id in (select d.id from public.diarias d)
  );

-- Confere que quem escreve é da equipe, tria pedidos e atende o cliente da diária.
create or replace function app.diaria_para_preparo(p_diaria uuid)
returns public.diarias
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_d       public.diarias;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() or not app.posso('pedidos.triar') then
    raise exception 'Sem permissão para preparar diárias.' using errcode = '42501';
  end if;
  select * into v_d from public.diarias
    where id = p_diaria and agencia_id = v_agencia and excluido_em is null;
  if not found or v_d.cliente_id not in (select app.clientes_da_equipe()) then
    raise exception 'Diária não encontrada.' using errcode = 'P0001';
  end if;
  if v_d.status in ('recusada', 'cancelada') then
    raise exception 'Esta diária foi % e não pode mais ser preparada.', case v_d.status when 'recusada' then 'recusada' else 'cancelada' end using errcode = 'P0001';
  end if;
  return v_d;
end;
$$;
revoke execute on function app.diaria_para_preparo(uuid) from public, anon, authenticated;

create or replace function public.salvar_equipe_diaria(
  p_diaria uuid, p_id uuid, p_funcao text, p_nome text, p_contato text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d      public.diarias := app.diaria_para_preparo(p_diaria);
  v_funcao text := btrim(coalesce(p_funcao, ''));
  v_nome   text := nullif(btrim(coalesce(p_nome, '')), '');
  v_cont   text := nullif(btrim(coalesce(p_contato, '')), '');
  v_id     uuid;
begin
  if char_length(v_funcao) < 2 or char_length(v_funcao) > 80 then
    raise exception 'Informe a função (de 2 a 80 letras).' using errcode = '22023';
  end if;
  if char_length(coalesce(v_nome, '')) > 120 or char_length(coalesce(v_cont, '')) > 120 then
    raise exception 'Nome e contato aceitam até 120 letras.' using errcode = '22023';
  end if;
  if p_id is null then
    if (select count(*) from public.diaria_equipe
        where agencia_id = v_d.agencia_id and diaria_id = v_d.id and excluido_em is null) >= 60 then
      raise exception 'A equipe desta diária chegou ao limite de 60 pessoas.' using errcode = 'P0001';
    end if;
    insert into public.diaria_equipe (agencia_id, diaria_id, funcao, nome, contato)
    values (v_d.agencia_id, v_d.id, v_funcao, v_nome, v_cont) returning id into v_id;
  else
    update public.diaria_equipe set funcao = v_funcao, nome = v_nome, contato = v_cont
      where id = p_id and agencia_id = v_d.agencia_id and diaria_id = v_d.id and excluido_em is null
      returning id into v_id;
    if v_id is null then raise exception 'Pessoa não encontrada.' using errcode = 'P0001'; end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.salvar_checklist_diaria(
  p_diaria uuid, p_id uuid, p_item text, p_categoria text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d    public.diarias := app.diaria_para_preparo(p_diaria);
  v_item text := btrim(coalesce(p_item, ''));
  v_id   uuid;
begin
  if char_length(v_item) < 2 or char_length(v_item) > 200 then
    raise exception 'Descreva o item (de 2 a 200 letras).' using errcode = '22023';
  end if;
  if p_categoria not in ('equipamento', 'documentos', 'logistica', 'pos') then
    raise exception 'Categoria inválida.' using errcode = '22023';
  end if;
  if p_id is null then
    if (select count(*) from public.diaria_checklist
        where agencia_id = v_d.agencia_id and diaria_id = v_d.id and excluido_em is null) >= 150 then
      raise exception 'O checklist desta diária chegou ao limite de 150 itens.' using errcode = 'P0001';
    end if;
    insert into public.diaria_checklist (agencia_id, diaria_id, item, categoria)
    values (v_d.agencia_id, v_d.id, v_item, p_categoria) returning id into v_id;
  else
    update public.diaria_checklist set item = v_item, categoria = p_categoria
      where id = p_id and agencia_id = v_d.agencia_id and diaria_id = v_d.id and excluido_em is null
      returning id into v_id;
    if v_id is null then raise exception 'Item não encontrado.' using errcode = 'P0001'; end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.salvar_broll_diaria(
  p_diaria uuid, p_id uuid, p_descricao text, p_categoria text, p_prioridade text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d    public.diarias := app.diaria_para_preparo(p_diaria);
  v_desc text := btrim(coalesce(p_descricao, ''));
  v_id   uuid;
begin
  if char_length(v_desc) < 2 or char_length(v_desc) > 300 then
    raise exception 'Descreva a cena (de 2 a 300 letras).' using errcode = '22023';
  end if;
  if p_categoria not in ('drone', 'detalhe', 'wide', 'entrevista', 'timelapse', 'natureza', 'maquina') then
    raise exception 'Tipo de cena inválido.' using errcode = '22023';
  end if;
  if p_prioridade not in ('alta', 'media', 'baixa') then
    raise exception 'Prioridade inválida.' using errcode = '22023';
  end if;
  if p_id is null then
    if (select count(*) from public.diaria_broll
        where agencia_id = v_d.agencia_id and diaria_id = v_d.id and excluido_em is null) >= 150 then
      raise exception 'A lista de B-roll desta diária chegou ao limite de 150 cenas.' using errcode = 'P0001';
    end if;
    insert into public.diaria_broll (agencia_id, diaria_id, descricao, categoria, prioridade)
    values (v_d.agencia_id, v_d.id, v_desc, p_categoria, p_prioridade) returning id into v_id;
  else
    update public.diaria_broll set descricao = v_desc, categoria = p_categoria, prioridade = p_prioridade
      where id = p_id and agencia_id = v_d.agencia_id and diaria_id = v_d.id and excluido_em is null
      returning id into v_id;
    if v_id is null then raise exception 'Cena não encontrada.' using errcode = 'P0001'; end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.salvar_roteiro_diaria(
  p_diaria uuid, p_id uuid, p_titulo text, p_conteudo text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d      public.diarias := app.diaria_para_preparo(p_diaria);
  v_titulo text := btrim(coalesce(p_titulo, ''));
  v_texto  text := nullif(btrim(coalesce(p_conteudo, '')), '');
  v_id     uuid;
begin
  if char_length(v_titulo) < 2 or char_length(v_titulo) > 160 then
    raise exception 'Dê um título ao roteiro (de 2 a 160 letras).' using errcode = '22023';
  end if;
  if char_length(coalesce(v_texto, '')) > 20000 then
    raise exception 'O roteiro passa de 20.000 letras.' using errcode = '22023';
  end if;
  if p_id is null then
    if (select count(*) from public.diaria_roteiros
        where agencia_id = v_d.agencia_id and diaria_id = v_d.id and excluido_em is null) >= 60 then
      raise exception 'Esta diária chegou ao limite de 60 roteiros.' using errcode = 'P0001';
    end if;
    insert into public.diaria_roteiros (agencia_id, diaria_id, titulo, conteudo, ordem)
    values (v_d.agencia_id, v_d.id, v_titulo, v_texto,
            coalesce((select max(ordem) + 1 from public.diaria_roteiros
                      where agencia_id = v_d.agencia_id and diaria_id = v_d.id), 0))
    returning id into v_id;
  else
    update public.diaria_roteiros set titulo = v_titulo, conteudo = v_texto
      where id = p_id and agencia_id = v_d.agencia_id and diaria_id = v_d.id and excluido_em is null
      returning id into v_id;
    if v_id is null then raise exception 'Roteiro não encontrado.' using errcode = 'P0001'; end if;
  end if;
  return v_id;
end;
$$;

-- Marca como feito (checklist) ou gravado (B-roll e roteiro).
create or replace function public.marcar_item_diaria(p_tipo text, p_id uuid, p_feito boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_diaria  uuid;
begin
  if p_tipo not in ('checklist', 'broll', 'roteiro') then
    raise exception 'Tipo inválido.' using errcode = '22023';
  end if;
  if p_tipo = 'checklist' then
    select diaria_id into v_diaria from public.diaria_checklist
      where id = p_id and agencia_id = v_agencia and excluido_em is null;
  elsif p_tipo = 'broll' then
    select diaria_id into v_diaria from public.diaria_broll
      where id = p_id and agencia_id = v_agencia and excluido_em is null;
  else
    select diaria_id into v_diaria from public.diaria_roteiros
      where id = p_id and agencia_id = v_agencia and excluido_em is null;
  end if;
  if v_diaria is null then raise exception 'Item não encontrado.' using errcode = 'P0001'; end if;
  perform app.diaria_para_preparo(v_diaria);
  if p_tipo = 'checklist' then
    update public.diaria_checklist set feito = coalesce(p_feito, false) where id = p_id and agencia_id = v_agencia;
  elsif p_tipo = 'broll' then
    update public.diaria_broll set gravado = coalesce(p_feito, false) where id = p_id and agencia_id = v_agencia;
  else
    update public.diaria_roteiros set gravado = coalesce(p_feito, false) where id = p_id and agencia_id = v_agencia;
  end if;
end;
$$;

create or replace function public.excluir_item_diaria(p_tipo text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_diaria  uuid;
begin
  if p_tipo not in ('equipe', 'checklist', 'broll', 'roteiro') then
    raise exception 'Tipo inválido.' using errcode = '22023';
  end if;
  if p_tipo = 'equipe' then
    select diaria_id into v_diaria from public.diaria_equipe
      where id = p_id and agencia_id = v_agencia and excluido_em is null;
  elsif p_tipo = 'checklist' then
    select diaria_id into v_diaria from public.diaria_checklist
      where id = p_id and agencia_id = v_agencia and excluido_em is null;
  elsif p_tipo = 'broll' then
    select diaria_id into v_diaria from public.diaria_broll
      where id = p_id and agencia_id = v_agencia and excluido_em is null;
  else
    select diaria_id into v_diaria from public.diaria_roteiros
      where id = p_id and agencia_id = v_agencia and excluido_em is null;
  end if;
  if v_diaria is null then raise exception 'Item não encontrado.' using errcode = 'P0001'; end if;
  perform app.diaria_para_preparo(v_diaria);
  if p_tipo = 'equipe' then
    update public.diaria_equipe set excluido_em = now() where id = p_id and agencia_id = v_agencia;
  elsif p_tipo = 'checklist' then
    update public.diaria_checklist set excluido_em = now() where id = p_id and agencia_id = v_agencia;
  elsif p_tipo = 'broll' then
    update public.diaria_broll set excluido_em = now() where id = p_id and agencia_id = v_agencia;
  else
    update public.diaria_roteiros set excluido_em = now() where id = p_id and agencia_id = v_agencia;
  end if;
end;
$$;

-- Checklist padrão (sugestão que a equipe edita): só entra se a diária ainda não tem checklist.
create or replace function public.checklist_padrao_diaria(p_diaria uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_d public.diarias := app.diaria_para_preparo(p_diaria);
begin
  if exists (select 1 from public.diaria_checklist
             where agencia_id = v_d.agencia_id and diaria_id = v_d.id and excluido_em is null) then
    raise exception 'Esta diária já tem checklist.' using errcode = 'P0001';
  end if;
  insert into public.diaria_checklist (agencia_id, diaria_id, item, categoria)
  select v_d.agencia_id, v_d.id, x.item, x.categoria
  from (values
    ('Câmeras com baterias carregadas', 'equipamento'),
    ('Cartões de memória formatados', 'equipamento'),
    ('Lentes, filtros e limpeza', 'equipamento'),
    ('Tripés, estabilizador e slider', 'equipamento'),
    ('Microfones e áudio', 'equipamento'),
    ('Drone e baterias', 'equipamento'),
    ('Iluminação e extensões', 'equipamento'),
    ('Autorização de uso de imagem', 'documentos'),
    ('Roteiro e ordem do dia impressos', 'documentos'),
    ('Autorização de voo do drone', 'documentos'),
    ('Confirmar horário e local com o cliente', 'logistica'),
    ('Veículo, combustível e rota', 'logistica'),
    ('Alimentação e água para a equipe', 'logistica'),
    ('Conferir os cartões antes de sair', 'pos'),
    ('Backup do material no mesmo dia', 'pos'),
    ('Enviar os arquivos para a edição', 'pos')
  ) as x(item, categoria);
  return 16;
end;
$$;

-- Copia a equipe de outra diária (do mesmo cliente) para esta; quem já está na lista não se repete.
create or replace function public.copiar_equipe_diaria(p_origem uuid, p_destino uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_o public.diarias := app.diaria_para_preparo(p_origem);
  v_d public.diarias := app.diaria_para_preparo(p_destino);
  v_n integer;
begin
  if v_o.id = v_d.id or v_o.cliente_id <> v_d.cliente_id then
    raise exception 'Escolha outra diária do mesmo cliente.' using errcode = 'P0001';
  end if;
  insert into public.diaria_equipe (agencia_id, diaria_id, funcao, nome, contato)
  select v_d.agencia_id, v_d.id, e.funcao, e.nome, e.contato
  from public.diaria_equipe e
  where e.agencia_id = v_o.agencia_id and e.diaria_id = v_o.id and e.excluido_em is null
    and not exists (
      select 1 from public.diaria_equipe x
      where x.agencia_id = v_d.agencia_id and x.diaria_id = v_d.id and x.excluido_em is null
        and x.funcao = e.funcao and coalesce(x.nome, '') = coalesce(e.nome, '')
    );
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

revoke execute on function
  public.salvar_equipe_diaria(uuid, uuid, text, text, text),
  public.salvar_checklist_diaria(uuid, uuid, text, text),
  public.salvar_broll_diaria(uuid, uuid, text, text, text),
  public.salvar_roteiro_diaria(uuid, uuid, text, text),
  public.marcar_item_diaria(text, uuid, boolean),
  public.excluir_item_diaria(text, uuid),
  public.checklist_padrao_diaria(uuid),
  public.copiar_equipe_diaria(uuid, uuid)
  from public, anon;
grant execute on function
  public.salvar_equipe_diaria(uuid, uuid, text, text, text),
  public.salvar_checklist_diaria(uuid, uuid, text, text),
  public.salvar_broll_diaria(uuid, uuid, text, text, text),
  public.salvar_roteiro_diaria(uuid, uuid, text, text),
  public.marcar_item_diaria(text, uuid, boolean),
  public.excluir_item_diaria(text, uuid),
  public.checklist_padrao_diaria(uuid),
  public.copiar_equipe_diaria(uuid, uuid)
  to authenticated;
