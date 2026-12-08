-- Comentários em cima da imagem: quem revisa clica num ponto da arte (x e y em %, de 0 a 100)
-- e escreve o comentário; o ponto aparece numerado e a lista fica ao lado.
--
-- A equipe do cliente comenta qualquer versão em uso (interna ou enviada). O contato do
-- cliente só vê e comenta a versão que a agência enviou a ele, e só se o acesso dele permitir
-- comentar. Quem vê o quê segue o RLS das versões. O texto não se edita; quem escreveu (ou a
-- gestão) remove (exclusão lógica); só a equipe marca como resolvido.

create table public.anotacoes (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  cliente_id    uuid not null,
  peca_id       uuid not null,
  versao_id     uuid not null,
  x             numeric(5, 2) not null check (x between 0 and 100),
  y             numeric(5, 2) not null check (y between 0 and 100),
  texto         text not null check (length(btrim(texto)) between 1 and 2000),
  origem        text not null default 'equipe' check (origem in ('equipe', 'cliente')),
  resolvida_em  timestamptz,
  resolvida_por uuid,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id),
  foreign key (agencia_id, peca_id) references public.pecas (agencia_id, id),
  foreign key (agencia_id, versao_id) references public.versoes (agencia_id, id)
);
create index anotacoes_versao on public.anotacoes (versao_id, criado_em) where excluido_em is null;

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

create or replace function app.guardar_anotacao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.excluido_em is distinct from old.excluido_em
     and not (old.criado_por is not distinct from auth.uid() or app.posso('tarefas.concluir_qualquer')) then
    raise exception 'Só quem escreveu (ou a gestão) pode remover o comentário.' using errcode = '42501';
  end if;
  if new.resolvida_em is distinct from old.resolvida_em then
    if not app.sou_equipe() then
      raise exception 'Só a equipe marca o comentário como resolvido.' using errcode = '42501';
    end if;
    new.resolvida_por := case when new.resolvida_em is null then null else auth.uid() end;
  end if;
  return new;
end;
$$;
revoke execute on function app.guardar_anotacao() from public, anon, authenticated;

-- Avisa quem tem etapa na peça (menos quem comentou).
create or replace function app.notificar_anotacao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_peca   public.pecas;
  v_quem   uuid;
begin
  select * into v_peca from public.pecas where id = new.peca_id;
  for v_quem in
    select distinct t.pessoa_id from public.tarefas t
    where t.peca_id = new.peca_id and t.pessoa_id is not null and t.status <> 'cancelada' and t.excluido_em is null
  loop
    perform app.notificar(
      new.agencia_id, v_quem, 'comentario',
      case when new.origem = 'cliente' then 'O cliente comentou na arte de ' else 'Comentário na arte de ' end || v_peca.titulo,
      left(new.texto, 140), v_peca.pedido_id, new.peca_id, null
    );
  end loop;
  return new;
end;
$$;
revoke execute on function app.notificar_anotacao() from public, anon, authenticated;

create trigger anotacoes_preparar before insert on public.anotacoes
  for each row execute function app.preparar_anotacao();
create trigger anotacoes_guardar before update on public.anotacoes
  for each row execute function app.guardar_anotacao();
create trigger anotacoes_atualizado_em before update on public.anotacoes
  for each row execute function app.tocar_atualizado_em();
create trigger anotacoes_atividade after insert or update on public.anotacoes
  for each row execute function app.registrar_atividade();
create trigger anotacoes_notificar after insert on public.anotacoes
  for each row execute function app.notificar_anotacao();

alter table public.anotacoes enable row level security;
revoke all on public.anotacoes from anon, authenticated;
grant select on public.anotacoes to authenticated;
grant insert (agencia_id, versao_id, x, y, texto) on public.anotacoes to authenticated;
grant update (resolvida_em, excluido_em) on public.anotacoes to authenticated;

-- ver: quem enxerga a versão (o RLS de versoes decide: equipe do cliente, ou o cliente só nas enviadas)
create policy anotacoes_ver on public.anotacoes for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and exists (select 1 from public.versoes v where v.id = anotacoes.versao_id and v.agencia_id = anotacoes.agencia_id)
  );
create policy anotacoes_criar on public.anotacoes for insert to authenticated
  with check (
    agencia_id = (select app.agencia_ativa())
    and exists (select 1 from public.versoes v where v.id = anotacoes.versao_id and v.agencia_id = anotacoes.agencia_id)
    and (
      (select app.sou_equipe())
      or exists (
        select 1 from public.acessos_cliente a
        where a.pessoa_id = (select auth.uid()) and a.cliente_id = anotacoes.cliente_id
          and a.agencia_id = anotacoes.agencia_id and a.pode_comentar and a.excluido_em is null
      )
    )
  );
create policy anotacoes_atualizar on public.anotacoes for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and exists (select 1 from public.versoes v where v.id = anotacoes.versao_id and v.agencia_id = anotacoes.agencia_id)
    and (criado_por = (select auth.uid()) or (select app.sou_equipe()))
  )
  with check (agencia_id = (select app.agencia_ativa()));
