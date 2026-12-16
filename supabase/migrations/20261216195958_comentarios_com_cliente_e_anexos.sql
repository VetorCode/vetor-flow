-- Comentários da tarefa: marcar o cliente e anexar arquivos.
--
-- 1) A equipe pode marcar (@) um contato do cliente quando o comentário é numa etapa em que o cliente
--    participa (Aprovação do cliente e Briefing). Só esse comentário (e as respostas) ficam visíveis ao
--    cliente; os demais comentários continuam internos. O cliente marcado responde na conversa da peça.
-- 2) Comentários aceitam arquivos anexos (até 10, de até 50 MB), enviados logo depois do comentário.

alter table public.comentarios
  add column visivel_cliente boolean not null default false,
  add column autor_cliente boolean not null default false,
  add column autor_nome text;

-- Etapas em que o cliente participa: a aprovação dele e o briefing.
create or replace function app.etapa_com_cliente(p_tarefa uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tarefas t
    where t.id = p_tarefa and (t.tipo = 'aprovacao_cliente' or t.titulo ilike '%briefing%')
  );
$$;
revoke execute on function app.etapa_com_cliente(uuid) from public, anon, authenticated;

create or replace function app.cliente_pode_comentar(p_pessoa uuid, p_cliente uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.acessos_cliente a
    join public.membros m on m.agencia_id = a.agencia_id and m.pessoa_id = a.pessoa_id
                         and m.ativo and m.excluido_em is null
    join public.cargos c on c.id = m.cargo_id and c.tipo = 'cliente'
    where a.pessoa_id = p_pessoa and a.cliente_id = p_cliente and a.pode_comentar and a.excluido_em is null
  );
$$;
revoke execute on function app.cliente_pode_comentar(uuid, uuid) from public, anon, authenticated;

create or replace function app.preparar_comentario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_peca public.pecas;
begin
  select * into v_peca from public.pecas where id = new.peca_id and agencia_id = new.agencia_id and excluido_em is null;
  if not found then
    raise exception 'Peça não encontrada.' using errcode = 'P0002';
  end if;
  if new.tarefa_id is not null and not exists (
    select 1 from public.tarefas t where t.id = new.tarefa_id and t.peca_id = new.peca_id
  ) then
    raise exception 'A etapa não é desta peça.' using errcode = 'P0001';
  end if;
  if new.versao_id is not null and not exists (
    select 1 from public.versoes v where v.id = new.versao_id and v.peca_id = new.peca_id
  ) then
    raise exception 'A versão não é desta peça.' using errcode = 'P0001';
  end if;
  new.texto := btrim(new.texto);
  new.cliente_id := v_peca.cliente_id;
  new.autor_nome := (select p.nome from public.pessoas p where p.id = auth.uid());

  if app.sou_equipe() then
    -- equipe marca colegas que enxergam o cliente e, nas etapas do cliente, os contatos dele
    new.mencoes := coalesce(
      (select array_agg(distinct x) from unnest(new.mencoes) x
        where x is distinct from auth.uid()
          and (app.pessoa_ve_cliente(x, v_peca.cliente_id)
               or (new.tarefa_id is not null and app.etapa_com_cliente(new.tarefa_id)
                   and app.cliente_pode_comentar(x, v_peca.cliente_id)))),
      '{}');
    new.visivel_cliente := exists (
      select 1 from unnest(new.mencoes) x
      where app.cliente_pode_comentar(x, v_peca.cliente_id) and not app.pessoa_ve_cliente(x, v_peca.cliente_id));
    new.autor_cliente := false;
  else
    -- o cliente só responde onde a equipe o marcou
    if not app.cliente_pode_comentar(auth.uid(), v_peca.cliente_id) or not exists (
      select 1 from public.comentarios c
      where c.peca_id = new.peca_id and c.excluido_em is null and c.visivel_cliente and auth.uid() = any (c.mencoes)
    ) then
      raise exception 'Você só responde onde a equipe marcou você.' using errcode = '42501';
    end if;
    new.versao_id := null;
    new.mencoes := '{}';
    new.autor_cliente := true;
    new.visivel_cliente := true;
  end if;
  return new;
end;
$$;
revoke execute on function app.preparar_comentario() from public, anon, authenticated;

drop policy comentarios_ver on public.comentarios;
create policy comentarios_ver on public.comentarios for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (
      ((select app.sou_equipe()) and cliente_id in (select app.clientes_da_equipe()))
      or (visivel_cliente and not (select app.sou_equipe()) and cliente_id in (select app.meus_clientes()))
    )
  );
drop policy comentarios_criar on public.comentarios;
create policy comentarios_criar on public.comentarios for insert to authenticated
  with check (
    agencia_id = (select app.agencia_ativa())
    and (
      ((select app.sou_equipe()) and cliente_id in (select app.clientes_da_equipe()))
      or (not (select app.sou_equipe()) and cliente_id in (select app.meus_clientes()))
    )
  );

-- Avisos: a equipe avisa quem foi marcado; o cliente que responde avisa quem o marcou e o dono da etapa.
create or replace function app.notificar_comentario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_titulo text;
  v_pedido uuid;
  v_quem   uuid;
begin
  select p.titulo, p.pedido_id into v_titulo, v_pedido from public.pecas p where p.id = new.peca_id;
  if new.autor_cliente then
    for v_quem in
      select c.criado_por from public.comentarios c
       where c.peca_id = new.peca_id and c.excluido_em is null and c.visivel_cliente
         and c.criado_por is not null and new.criado_por = any (c.mencoes)
      union
      select t.pessoa_id from public.tarefas t where t.id = new.tarefa_id and t.pessoa_id is not null
    loop
      perform app.notificar(new.agencia_id, v_quem, 'comentario', 'O cliente respondeu em ' || v_titulo, left(new.texto, 140),
                            v_pedido, new.peca_id, new.tarefa_id);
    end loop;
    return new;
  end if;
  foreach v_quem in array new.mencoes loop
    perform app.notificar(new.agencia_id, v_quem, 'mencao', 'Você foi mencionado em ' || v_titulo, left(new.texto, 140),
                          v_pedido, new.peca_id, new.tarefa_id);
  end loop;
  for v_quem in
    select distinct t.pessoa_id from public.tarefas t
    where t.peca_id = new.peca_id and t.pessoa_id is not null and t.status <> 'cancelada' and t.excluido_em is null
      and t.pessoa_id <> all (new.mencoes)
  loop
    perform app.notificar(new.agencia_id, v_quem, 'comentario', 'Novo comentário em ' || v_titulo, left(new.texto, 140),
                          v_pedido, new.peca_id, new.tarefa_id);
  end loop;
  return new;
end;
$$;
revoke execute on function app.notificar_comentario() from public, anon, authenticated;

-- A conversa da peça, para o cliente que foi marcado: título da peça e a etapa.
create or replace function public.conversa_da_peca(p_peca uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_res jsonb;
begin
  if auth.uid() is null or app.sou_equipe() then
    return null;
  end if;
  select jsonb_build_object('titulo', pc.titulo, 'cliente_id', pc.cliente_id,
                            'pode_responder', app.cliente_pode_comentar(auth.uid(), pc.cliente_id))
    into v_res
  from public.pecas pc
  where pc.id = p_peca and pc.agencia_id = app.agencia_ativa() and pc.excluido_em is null
    and pc.cliente_id in (select app.meus_clientes())
    and exists (select 1 from public.comentarios c
                where c.peca_id = pc.id and c.visivel_cliente and c.excluido_em is null);
  return v_res;
end;
$$;
revoke execute on function public.conversa_da_peca(uuid) from public, anon;
grant execute on function public.conversa_da_peca(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Anexos do comentário
-- ---------------------------------------------------------------------------

create table public.comentario_anexos (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  cliente_id    uuid not null,
  comentario_id uuid not null,
  nome          text not null check (char_length(nome) between 1 and 200),
  caminho       text not null,
  tamanho       bigint not null check (tamanho between 0 and 52428800),
  tipo_mime     text check (tipo_mime is null or char_length(tipo_mime) <= 120),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id),
  foreign key (agencia_id, comentario_id) references public.comentarios (agencia_id, id)
);
create index comentario_anexos_comentario on public.comentario_anexos (comentario_id) where excluido_em is null;
create trigger comentario_anexos_atualizado_em before update on public.comentario_anexos
  for each row execute function app.tocar_atualizado_em();

alter table public.comentario_anexos enable row level security;
revoke all on public.comentario_anexos from anon, authenticated;
grant select on public.comentario_anexos to authenticated;
-- quem enxerga o comentário (RLS dele) enxerga os anexos
create policy comentario_anexos_ver on public.comentario_anexos for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and excluido_em is null
    and exists (select 1 from public.comentarios c where c.id = comentario_id and c.excluido_em is null)
  );

-- Só quem escreveu o comentário anexa, logo depois de escrevê-lo, e só arquivo que subiu para a pasta dele.
create or replace function public.anexar_arquivo_comentario(
  p_comentario uuid,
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
  v_com  public.comentarios;
  v_nome text := btrim(coalesce(p_nome, ''));
begin
  if auth.uid() is null or app.agencia_ativa() is null then
    raise exception 'Entre para anexar arquivos.' using errcode = '42501';
  end if;
  select * into v_com from public.comentarios
   where id = p_comentario and agencia_id = app.agencia_ativa() and excluido_em is null
     and criado_por = auth.uid() and criado_em > now() - interval '15 minutes';
  if not found then
    raise exception 'Comentário não encontrado.' using errcode = 'P0001';
  end if;
  if length(v_nome) < 1 or length(v_nome) > 200 then
    raise exception 'Nome de arquivo inválido.' using errcode = '22023';
  end if;
  if p_tamanho is null or p_tamanho < 0 or p_tamanho > 50 * 1024 * 1024 then
    raise exception 'Arquivo maior que 50 MB.' using errcode = '22023';
  end if;
  if (select count(*) from public.comentario_anexos a where a.comentario_id = p_comentario and a.excluido_em is null) >= 10 then
    raise exception 'No máximo 10 arquivos por comentário.' using errcode = 'P0001';
  end if;
  if p_caminho is null or p_caminho not like (v_com.agencia_id::text || '/comentarios/' || v_com.cliente_id::text
                                              || '/' || v_com.id::text || '/%') then
    raise exception 'Caminho de arquivo inválido.' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'arquivos' and o.name = p_caminho) then
    raise exception 'O arquivo não foi enviado.' using errcode = 'P0001';
  end if;
  insert into public.comentario_anexos (agencia_id, cliente_id, comentario_id, nome, caminho, tamanho, tipo_mime)
  values (v_com.agencia_id, v_com.cliente_id, v_com.id, v_nome, p_caminho, p_tamanho, left(p_tipo_mime, 120));
end;
$$;
revoke execute on function public.anexar_arquivo_comentario(uuid, text, text, bigint, text) from public, anon;
grant execute on function public.anexar_arquivo_comentario(uuid, text, text, bigint, text) to authenticated;

-- Pasta comentarios/<cliente>/<comentario>/ no Storage: só a equipe daquele cliente lê e envia
-- (o cliente envia pelo link assinado do servidor e lê por link assinado, depois de passar pelo RLS acima).
drop policy arquivos_ler on storage.objects;
create policy arquivos_ler on storage.objects for select to authenticated
  using (
    bucket_id = 'arquivos'
    and (storage.foldername(name))[1] = (select app.agencia_ativa())::text
    and (
      ((select app.sou_equipe())
        and ((storage.foldername(name))[2] not in ('clientes', 'pecas', 'pedidos', 'comentarios')
             or (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c)))
      or ((storage.foldername(name))[2] = 'clientes'
          and (storage.foldername(name))[3] in (select c::text from app.meus_clientes() c))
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
      (storage.foldername(name))[2] not in ('clientes', 'pecas', 'pedidos', 'comentarios')
      or ((storage.foldername(name))[2] = 'clientes'
          and (select app.posso('clientes.editar'))
          and (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c))
      or ((storage.foldername(name))[2] in ('pecas', 'pedidos', 'comentarios')
          and (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c))
    )
  );
