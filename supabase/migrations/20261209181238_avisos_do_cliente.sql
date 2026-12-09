-- Avisos do cliente com data limite (só avisam, não bloqueiam) e o aprovador final na ficha.
-- Ex.: "Posicionamento ainda não validado (até 12/03). Evite mudar identidade."

alter table public.clientes add column aprovador_final text check (char_length(aprovador_final) <= 200);
grant update (aprovador_final) on public.clientes to authenticated;

create table public.cliente_avisos (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  cliente_id    uuid not null,
  titulo        text not null check (char_length(btrim(titulo)) between 1 and 120),
  texto         text check (char_length(texto) <= 600),
  ate           date,
  encerrado_em  timestamptz,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id)
);
create index cliente_avisos_cliente on public.cliente_avisos (agencia_id, cliente_id) where excluido_em is null;
create trigger cliente_avisos_atualizado_em before update on public.cliente_avisos
  for each row execute function app.tocar_atualizado_em();

alter table public.cliente_avisos enable row level security;
revoke all on public.cliente_avisos from anon, authenticated;
grant select on public.cliente_avisos to authenticated;
grant insert (agencia_id, cliente_id, titulo, texto, ate) on public.cliente_avisos to authenticated;
grant update (titulo, texto, ate, encerrado_em, excluido_em) on public.cliente_avisos to authenticated;

-- só a equipe do cliente vê os avisos (são orientações internas)
create policy cliente_avisos_ver on public.cliente_avisos for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and cliente_id in (select app.clientes_da_equipe())
  );
create policy cliente_avisos_criar on public.cliente_avisos for insert to authenticated
  with check (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and (select app.posso('clientes.editar'))
    and cliente_id in (select app.clientes_da_equipe())
  );
create policy cliente_avisos_editar on public.cliente_avisos for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and (select app.posso('clientes.editar'))
    and cliente_id in (select app.clientes_da_equipe())
  )
  with check (agencia_id = (select app.agencia_ativa()));
