-- Contatos do lead: várias pessoas da empresa prospectada (decisor, financeiro etc.), além do
-- contato principal que já fica no próprio lead. Podem ser criadas na hora de marcar a reunião.
-- Acesso: equipe com "propostas.editar" (o comercial).

create table public.lead_pessoas (
  id             uuid primary key default gen_random_uuid(),
  agencia_id     uuid not null references public.agencias (id) on delete cascade,
  lead_id        uuid not null,
  nome           text not null check (char_length(btrim(nome)) between 2 and 120),
  cargo          text check (cargo is null or char_length(cargo) <= 80),
  email          text check (email is null or char_length(email) <= 160),
  telefone       text check (telefone is null or char_length(telefone) <= 30),
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  criado_por     uuid default auth.uid(),
  excluido_em    timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, lead_id) references public.leads (agencia_id, id)
);
create index lead_pessoas_lead on public.lead_pessoas (lead_id) where excluido_em is null;
create trigger lead_pessoas_atualizado_em before update on public.lead_pessoas
  for each row execute function app.tocar_atualizado_em();

alter table public.lead_pessoas enable row level security;
revoke all on public.lead_pessoas from anon, authenticated;
grant select on public.lead_pessoas to authenticated;
create policy lead_pessoas_ver on public.lead_pessoas for select to authenticated
  using (agencia_id = (select app.agencia_ativa()) and excluido_em is null and (select app.sou_equipe())
    and (select app.posso('propostas.editar')));

create or replace function public.adicionar_pessoa_lead(
  p_lead uuid, p_nome text, p_cargo text, p_email text, p_telefone text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.acesso_comercial();
  v_id      uuid;
begin
  if not exists (select 1 from public.leads where id = p_lead and agencia_id = v_agencia and excluido_em is null) then
    raise exception 'Lead não encontrado.' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_nome, ''))) not between 2 and 120 then
    raise exception 'Informe o nome do contato (de 2 a 120 letras).' using errcode = '22023';
  end if;
  insert into public.lead_pessoas (agencia_id, lead_id, nome, cargo, email, telefone)
  values (v_agencia, p_lead, btrim(p_nome), nullif(btrim(coalesce(p_cargo, '')), ''),
          nullif(btrim(coalesce(p_email, '')), ''), nullif(btrim(coalesce(p_telefone, '')), ''))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.remover_pessoa_lead(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.acesso_comercial();
begin
  update public.lead_pessoas set excluido_em = now()
   where id = p_id and agencia_id = v_agencia and excluido_em is null;
  if not found then
    raise exception 'Contato não encontrado.' using errcode = 'P0001';
  end if;
end;
$$;

revoke execute on function public.adicionar_pessoa_lead(uuid, text, text, text, text) from public, anon;
grant execute on function public.adicionar_pessoa_lead(uuid, text, text, text, text) to authenticated;
revoke execute on function public.remover_pessoa_lead(uuid) from public, anon;
grant execute on function public.remover_pessoa_lead(uuid) to authenticated;
