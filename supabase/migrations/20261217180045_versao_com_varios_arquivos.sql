-- Uma versão com vários arquivos (carrossel, sequência de stories): o primeiro arquivo continua na versão;
-- os demais ficam em versao_arquivos, na ordem do envio. Estado, aprovação e substituição seguem sendo da versão.
-- Os comentários na arte passam a indicar em qual arquivo foi feita a marcação.

create table public.versao_arquivos (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  cliente_id    uuid not null,
  peca_id       uuid not null,
  versao_id     uuid not null,
  ordem         integer not null check (ordem between 2 and 30),
  nome          text not null check (length(btrim(nome)) between 1 and 200),
  caminho       text not null unique,
  tamanho       bigint check (tamanho >= 0),
  tipo_mime     text check (tipo_mime is null or char_length(tipo_mime) <= 120),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, id),
  unique (versao_id, ordem),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id),
  foreign key (agencia_id, peca_id) references public.pecas (agencia_id, id),
  foreign key (agencia_id, versao_id) references public.versoes (agencia_id, id),
  constraint versao_arquivo_na_pasta_da_peca
    check (caminho like agencia_id::text || '/pecas/' || cliente_id::text || '/' || peca_id::text || '/%')
);
create index versao_arquivos_versao on public.versao_arquivos (versao_id, ordem);
create trigger versao_arquivos_atualizado_em before update on public.versao_arquivos
  for each row execute function app.tocar_atualizado_em();

alter table public.versao_arquivos enable row level security;
revoke all on public.versao_arquivos from anon, authenticated;
grant select on public.versao_arquivos to authenticated;
-- quem enxerga a versão (RLS dela) enxerga os arquivos dela; sem política de escrita: só pela função abaixo
create policy versao_arquivos_ver on public.versao_arquivos for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and exists (select 1 from public.versoes v where v.id = versao_id)
    and (
      excluido_em is null
      or ((select app.sou_equipe()) and cliente_id in (select app.clientes_da_equipe()))
    )
  );

create or replace function public.anexar_arquivo_versao(
  p_versao uuid,
  p_caminho text,
  p_nome text,
  p_tamanho bigint,
  p_tipo_mime text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_v public.versoes;
  v_nome text := btrim(coalesce(p_nome, ''));
  v_ordem integer;
begin
  select * into v_v from public.versoes
   where id = p_versao and agencia_id = app.agencia_ativa() and excluido_em is null;
  if not found or not app.sou_equipe() or v_v.cliente_id not in (select app.clientes_da_equipe()) then
    raise exception 'Versão não encontrada.' using errcode = 'P0001';
  end if;
  if v_v.estado <> 'interna' or v_v.criado_por is distinct from auth.uid() or v_v.criado_em < now() - interval '1 hour' then
    raise exception 'Só dá para acrescentar arquivos a uma versão que você acabou de enviar.' using errcode = 'P0001';
  end if;
  if length(v_nome) < 1 or length(v_nome) > 200 then
    raise exception 'Nome de arquivo inválido.' using errcode = '22023';
  end if;
  if p_tamanho is null or p_tamanho < 0 or p_tamanho > 50 * 1024 * 1024 then
    raise exception 'Arquivo maior que 50 MB.' using errcode = '22023';
  end if;
  if p_caminho is null or p_caminho not like (v_v.agencia_id::text || '/pecas/' || v_v.cliente_id::text || '/' || v_v.peca_id::text || '/%') then
    raise exception 'Caminho de arquivo inválido.' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'arquivos' and o.name = p_caminho) then
    raise exception 'O arquivo não foi enviado.' using errcode = 'P0001';
  end if;
  select coalesce(max(ordem), 1) + 1 into v_ordem from public.versao_arquivos where versao_id = p_versao;
  if v_ordem > 30 then
    raise exception 'No máximo 30 arquivos por versão.' using errcode = 'P0001';
  end if;
  insert into public.versao_arquivos (agencia_id, cliente_id, peca_id, versao_id, ordem, nome, caminho, tamanho, tipo_mime)
  values (v_v.agencia_id, v_v.cliente_id, v_v.peca_id, v_v.id, v_ordem, v_nome, p_caminho, p_tamanho, left(p_tipo_mime, 120));
end;
$$;
revoke execute on function public.anexar_arquivo_versao(uuid, text, text, bigint, text) from public, anon;
grant execute on function public.anexar_arquivo_versao(uuid, text, text, bigint, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Comentário na arte: em qual arquivo da versão (vazio = o primeiro)
-- ---------------------------------------------------------------------------
alter table public.anotacoes add column arquivo_id uuid;
alter table public.anotacoes
  add constraint anotacoes_arquivo_fk foreign key (agencia_id, arquivo_id) references public.versao_arquivos (agencia_id, id);
grant insert (arquivo_id) on public.anotacoes to authenticated;

create or replace function app.preparar_anotacao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_versao public.versoes;
begin
  select * into v_versao from public.versoes
  where id = new.versao_id and agencia_id = new.agencia_id and excluido_em is null;
  if not found then
    raise exception 'Versão não encontrada.' using errcode = 'P0002';
  end if;
  if v_versao.estado = 'substituida' then
    raise exception 'Esta versão foi substituída. Comente na mais recente.' using errcode = 'P0001';
  end if;
  if new.arquivo_id is not null and not exists (
    select 1 from public.versao_arquivos a
     where a.id = new.arquivo_id and a.versao_id = new.versao_id and a.excluido_em is null
  ) then
    raise exception 'O arquivo não é desta versão.' using errcode = 'P0001';
  end if;
  new.origem := case when app.sou_equipe() then 'equipe' else 'cliente' end;
  if new.origem = 'cliente' and v_versao.estado <> 'enviada' then
    raise exception 'Você só pode comentar a versão enviada para você.' using errcode = 'P0001';
  end if;
  new.cliente_id := v_versao.cliente_id;
  new.peca_id := v_versao.peca_id;
  new.texto := btrim(new.texto);
  return new;
end;
$$;
revoke execute on function app.preparar_anotacao() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage: o cliente lê também os arquivos extras de versões que enxerga (mantém diárias e comentários)
-- ---------------------------------------------------------------------------
drop policy arquivos_ler on storage.objects;
create policy arquivos_ler on storage.objects for select to authenticated
  using (
    bucket_id = 'arquivos'
    and (storage.foldername(name))[1] = (select app.agencia_ativa())::text
    and (
      ((select app.sou_equipe())
        and (
          (storage.foldername(name))[2] not in ('clientes', 'pecas', 'pedidos', 'diarias', 'comentarios')
          or ((storage.foldername(name))[2] in ('clientes', 'pecas', 'pedidos', 'comentarios')
              and (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c))
          or ((storage.foldername(name))[2] = 'diarias'
              and (select app.posso('contratos.ver'))
              and (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c))
        ))
      or ((storage.foldername(name))[2] = 'clientes'
          and (storage.foldername(name))[3] in (select c::text from app.meus_clientes() c))
      or ((storage.foldername(name))[2] = 'pecas'
          and (storage.foldername(name))[3] in (select c::text from app.meus_clientes() c)
          and (exists (select 1 from public.versoes v where v.caminho = name)
               or exists (select 1 from public.versao_arquivos a where a.caminho = name)))
    )
  );

-- A página do link de aprovação também recebe os arquivos extras de cada versão.
create or replace function public.link_aprovacao_ver(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_l public.links_aprovacao;
  r   jsonb;
begin
  if p_token is null or length(p_token) < 32 or length(p_token) > 200 then
    return null;
  end if;
  v_l := app.link_valido(p_token);
  if v_l.id is null then
    return null;
  end if;

  select jsonb_build_object(
    'agencia_id', a.id,
    'agencia', a.nome,
    'cliente', c.nome,
    'peca', jsonb_build_object(
      'titulo', pe.titulo, 'plataforma', pe.plataforma, 'data_publicacao', pe.data_publicacao,
      'status', pe.status, 'rodadas_usadas', pe.rodadas_ajuste_usadas, 'rodadas_limite', c.rodadas_ajuste
    ),
    'pedido', jsonb_build_object('numero', pd.numero, 'titulo', pd.titulo),
    'pode_decidir', exists (
      select 1 from public.versoes v where v.peca_id = pe.id and v.estado = 'enviada' and v.excluido_em is null
    ) and pe.status <> 'cancelada',
    'versoes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.id, 'numero', v.numero, 'nome', v.nome, 'tipo_mime', v.tipo_mime, 'caminho', v.caminho,
        'observacao', v.observacao, 'estado', v.estado, 'comentario_decisao', v.comentario_decisao,
        'decidida_em', v.decidida_em, 'decidida_por_nome', v.decidida_por_nome,
        'arquivos', coalesce((
          select jsonb_agg(jsonb_build_object('id', x.id, 'nome', x.nome, 'tipo_mime', x.tipo_mime, 'caminho', x.caminho)
                           order by x.ordem)
          from public.versao_arquivos x where x.versao_id = v.id and x.excluido_em is null
        ), '[]'::jsonb)
      ) order by v.numero desc)
      from public.versoes v
      where v.peca_id = pe.id and v.excluido_em is null and v.estado in ('enviada', 'aprovada', 'ajuste')
    ), '[]'::jsonb)
  ) into r
  from public.pecas pe
  join public.pedidos pd on pd.id = pe.pedido_id
  join public.clientes c on c.id = pe.cliente_id
  join public.agencias a on a.id = pe.agencia_id
  where pe.id = v_l.peca_id and pe.agencia_id = v_l.agencia_id;
  return r;
end;
$$;
revoke execute on function public.link_aprovacao_ver(text) from public;
grant execute on function public.link_aprovacao_ver(text) to anon, authenticated;

