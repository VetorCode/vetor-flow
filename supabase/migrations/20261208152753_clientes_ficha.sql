-- Vetor Flow · Fase 1 · Ficha do cliente: marca, arquivos e histórico
--
-- * cliente_marca: briefing de marca (1 por cliente, criada junto com o cliente).
-- * arquivos_cliente: logo, manual, fotos. O arquivo fica no Storage, no bucket
--   privado "arquivos", em <agencia_id>/clientes/<cliente_id>/...; a tabela guarda
--   o registro. Download só por link assinado de curta duração.
-- * Contatos e marca passam a deixar rastro em atividades.

-- ---------------------------------------------------------------------------
-- Marca do cliente
-- ---------------------------------------------------------------------------

-- Lista de cores no formato #RRGGBB (check constraints não aceitam subconsulta).
create or replace function app.cores_validas(p_cores text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(bool_and(c ~ '^#[0-9A-Fa-f]{6}$'), true) from unnest(p_cores) c;
$$;

create table public.cliente_marca (
  id              uuid primary key default gen_random_uuid(),
  agencia_id      uuid not null references public.agencias (id) on delete cascade,
  cliente_id      uuid not null,
  briefing        text,
  tom_de_voz      text,
  missao          text,
  visao           text,
  valores         text,
  padroes_visuais text,
  cores           text[] not null default '{}' check (app.cores_validas(cores)),
  fontes          text,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),
  criado_por      uuid default auth.uid(),
  excluido_em     timestamptz,
  unique (cliente_id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id)
);

create trigger cliente_marca_atualizado_em before update on public.cliente_marca
  for each row execute function app.tocar_atualizado_em();

-- Todo cliente nasce com a sua ficha de marca (vazia).
create or replace function app.criar_marca_cliente()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.cliente_marca (agencia_id, cliente_id, criado_por)
  values (new.agencia_id, new.id, new.criado_por)
  on conflict (cliente_id) do nothing;
  return new;
end;
$$;
revoke execute on function app.criar_marca_cliente() from public, anon, authenticated;

create trigger clientes_cria_marca after insert on public.clientes
  for each row execute function app.criar_marca_cliente();

insert into public.cliente_marca (agencia_id, cliente_id, criado_por)
select c.agencia_id, c.id, c.criado_por from public.clientes c
on conflict (cliente_id) do nothing;

-- ---------------------------------------------------------------------------
-- Arquivos do cliente
-- ---------------------------------------------------------------------------

create table public.arquivos_cliente (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  cliente_id    uuid not null,
  categoria     text not null default 'outros' check (categoria in ('logo', 'manual', 'fotos', 'outros')),
  nome          text not null check (length(btrim(nome)) between 1 and 200),
  caminho       text not null unique,
  tamanho       bigint check (tamanho >= 0),
  tipo_mime     text,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id),
  -- o arquivo precisa estar na pasta da própria agência e do próprio cliente
  constraint arquivo_na_pasta_do_cliente
    check (caminho like agencia_id::text || '/clientes/' || cliente_id::text || '/%')
);
create index arquivos_cliente_cliente on public.arquivos_cliente (cliente_id);

create trigger arquivos_cliente_atualizado_em before update on public.arquivos_cliente
  for each row execute function app.tocar_atualizado_em();

-- ---------------------------------------------------------------------------
-- Rastro
-- ---------------------------------------------------------------------------

create trigger contatos_atividade after insert or update or delete on public.contatos
  for each row execute function app.registrar_atividade();
create trigger cliente_marca_atividade after update on public.cliente_marca
  for each row execute function app.registrar_atividade();
create trigger arquivos_cliente_atividade after insert or update or delete on public.arquivos_cliente
  for each row execute function app.registrar_atividade();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.cliente_marca    enable row level security;
alter table public.arquivos_cliente enable row level security;
revoke all on public.cliente_marca, public.arquivos_cliente from anon, authenticated;

-- marca: equipe e os contatos do próprio cliente leem; clientes.editar altera.
grant select on public.cliente_marca to authenticated;
grant update (briefing, tom_de_voz, missao, visao, valores, padroes_visuais, cores, fontes)
  on public.cliente_marca to authenticated;

create policy cliente_marca_ver on public.cliente_marca for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and ((select app.sou_equipe()) or cliente_id in (select app.meus_clientes()))
  );
create policy cliente_marca_editar on public.cliente_marca for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar')))
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar')));

-- arquivos: equipe e contatos do cliente leem; clientes.editar inclui e remove (lógico).
grant select on public.arquivos_cliente to authenticated;
grant insert (agencia_id, cliente_id, categoria, nome, caminho, tamanho, tipo_mime)
  on public.arquivos_cliente to authenticated;
grant update (categoria, nome, excluido_em) on public.arquivos_cliente to authenticated;

create policy arquivos_cliente_ver on public.arquivos_cliente for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and ((select app.sou_equipe()) or cliente_id in (select app.meus_clientes()))
  );
create policy arquivos_cliente_criar on public.arquivos_cliente for insert to authenticated
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar')));
create policy arquivos_cliente_editar on public.arquivos_cliente for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar')))
  with check (agencia_id = (select app.agencia_ativa()) and (select app.posso('clientes.editar')));

-- ---------------------------------------------------------------------------
-- Storage: bucket privado "arquivos", uma pasta por agência
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit)
values ('arquivos', 'arquivos', false, 52428800) -- 50 MB por arquivo
on conflict (id) do nothing;

-- Pasta 1 = agência ativa. Pasta clientes/<id>: equipe lê; contatos leem só a do
-- próprio cliente; quem tem clientes.editar envia. Nada é apagado pela API.
create policy arquivos_ler on storage.objects for select to authenticated
  using (
    bucket_id = 'arquivos'
    and (storage.foldername(name))[1] = (select app.agencia_ativa())::text
    and (
      (select app.sou_equipe())
      or ((storage.foldername(name))[2] = 'clientes'
          and (storage.foldername(name))[3] in (select c::text from app.meus_clientes() c))
    )
  );

create policy arquivos_enviar on storage.objects for insert to authenticated
  with check (
    bucket_id = 'arquivos'
    and (storage.foldername(name))[1] = (select app.agencia_ativa())::text
    and (select app.sou_equipe())
    and ((storage.foldername(name))[2] <> 'clientes' or (select app.posso('clientes.editar')))
  );
