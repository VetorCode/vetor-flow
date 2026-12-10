-- Vetor Flow · Tour de primeiros passos
--
-- Quem cria uma agência (o dono) vê, no primeiro acesso, um pop-up perguntando se quer fazer o tour.
-- Esta tabela guarda a resposta de cada pessoa em cada agência: 'pendente' (ainda vai ver o pop-up),
-- 'visto' (fez o tour) ou 'dispensado' (disse "agora não"). Cada pessoa lê e muda só a própria linha.
-- Quem já era dono antes desta migração não ganha linha, então não vê o pop-up de repente; qualquer
-- pessoa da equipe pode abrir o tour quando quiser, pela Central de ajuda.

create table public.tours_guiados (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  pessoa_id     uuid not null,
  estado        text not null default 'pendente' check (estado in ('pendente', 'visto', 'dispensado')),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, pessoa_id),
  foreign key (agencia_id, pessoa_id) references public.membros (agencia_id, pessoa_id)
);

create trigger tours_guiados_atualizado_em before update on public.tours_guiados
  for each row execute function app.tocar_atualizado_em();

alter table public.tours_guiados enable row level security;
revoke all on public.tours_guiados from anon, authenticated;
grant select on public.tours_guiados to authenticated;
grant insert (agencia_id, pessoa_id, estado) on public.tours_guiados to authenticated;
grant update (estado) on public.tours_guiados to authenticated;

create policy tours_guiados_ver on public.tours_guiados for select to authenticated
  using (agencia_id = (select app.agencia_ativa()) and pessoa_id = (select auth.uid()));
create policy tours_guiados_criar on public.tours_guiados for insert to authenticated
  with check (agencia_id = (select app.agencia_ativa()) and pessoa_id = (select auth.uid()));
create policy tours_guiados_responder on public.tours_guiados for update to authenticated
  using (agencia_id = (select app.agencia_ativa()) and pessoa_id = (select auth.uid()))
  with check (agencia_id = (select app.agencia_ativa()) and pessoa_id = (select auth.uid()));

-- Dono novo (agência recém-criada) começa com o tour pendente.
create or replace function app.abrir_tour_do_dono()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.cargos c where c.id = new.cargo_id and c.chave = 'dono'
  ) then
    insert into public.tours_guiados (agencia_id, pessoa_id, estado, criado_por)
    values (new.agencia_id, new.pessoa_id, 'pendente', new.pessoa_id)
    on conflict (agencia_id, pessoa_id) do nothing;
  end if;
  return new;
end;
$$;
revoke execute on function app.abrir_tour_do_dono() from public, anon, authenticated;

create trigger membros_abrir_tour after insert on public.membros
  for each row execute function app.abrir_tour_do_dono();
