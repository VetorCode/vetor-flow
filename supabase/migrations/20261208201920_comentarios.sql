-- Comentários da equipe em cada peça (ao lado da etapa, como no ClickUp).
--
-- Só a equipe do cliente vê e escreve. Um comentário pode apontar para uma etapa e/ou uma versão
-- da mesma peça. Não se edita o texto; quem escreveu (ou a gestão) pode remover (exclusão lógica).

create table public.comentarios (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  cliente_id    uuid not null,
  peca_id       uuid not null,
  tarefa_id     uuid,
  versao_id     uuid,
  texto         text not null check (length(btrim(texto)) between 1 and 4000),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id),
  foreign key (agencia_id, peca_id) references public.pecas (agencia_id, id),
  foreign key (agencia_id, tarefa_id) references public.tarefas (agencia_id, id),
  foreign key (agencia_id, versao_id) references public.versoes (agencia_id, id)
);
create index comentarios_peca on public.comentarios (peca_id, criado_em) where excluido_em is null;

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
  return new;
end;
$$;
revoke execute on function app.preparar_comentario() from public, anon, authenticated;

create trigger comentarios_preparar before insert on public.comentarios
  for each row execute function app.preparar_comentario();
create trigger comentarios_atualizado_em before update on public.comentarios
  for each row execute function app.tocar_atualizado_em();
create trigger comentarios_atividade after insert or update on public.comentarios
  for each row execute function app.registrar_atividade();

alter table public.comentarios enable row level security;
revoke all on public.comentarios from anon, authenticated;
grant select on public.comentarios to authenticated;
grant insert (agencia_id, peca_id, tarefa_id, versao_id, texto) on public.comentarios to authenticated;
grant update (excluido_em) on public.comentarios to authenticated;

create policy comentarios_ver on public.comentarios for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and cliente_id in (select app.clientes_da_equipe())
  );
create policy comentarios_criar on public.comentarios for insert to authenticated
  with check (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and cliente_id in (select app.clientes_da_equipe())
  );
create policy comentarios_remover on public.comentarios for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and cliente_id in (select app.clientes_da_equipe())
    and (criado_por = (select auth.uid()) or (select app.posso('tarefas.concluir_qualquer')))
  )
  with check (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and cliente_id in (select app.clientes_da_equipe())
  );
