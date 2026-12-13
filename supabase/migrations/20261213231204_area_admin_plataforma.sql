-- Vetor Flow · Área Admin da Plataforma
--
-- Gestão das agências (tenants) por quem opera o Vetor Flow. Um "administrador da plataforma" é uma
-- pessoa listada em `administradores_plataforma`; ser dono de uma agência NÃO dá esse poder.
--
-- * A tabela não tem política nem permissão para ninguém de fora: só as funções abaixo a consultam.
-- * As funções admin_* recusam quem não é administrador e devolvem só números e nomes de cadastro
--   (nenhum conteúdo de cliente, pedido ou arquivo).
-- * Suspender uma agência bloqueia o acesso de todos os membros na hora (app.membro_atual já exige
--   status 'ativa'). A agência "interno" (a própria Vetor Digital) não pode ser suspensa por aqui.
-- * O primeiro administrador é o dono da agência mais antiga (a da Vetor Digital).

create table public.administradores_plataforma (
  pessoa_id uuid primary key references public.pessoas (id) on delete cascade,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid()
);
alter table public.administradores_plataforma enable row level security;
revoke all on public.administradores_plataforma from anon, authenticated;

insert into public.administradores_plataforma (pessoa_id)
select m.pessoa_id
from public.membros m
join public.cargos c on c.id = m.cargo_id and c.chave = 'dono'
where m.agencia_id = (select id from public.agencias where excluido_em is null order by criado_em limit 1)
  and m.ativo and m.excluido_em is null
on conflict do nothing;

create or replace function public.sou_admin_plataforma()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.administradores_plataforma a where a.pessoa_id = auth.uid());
$$;
revoke execute on function public.sou_admin_plataforma() from public, anon;
grant execute on function public.sou_admin_plataforma() to authenticated;

create or replace function public.admin_listar_agencias()
returns table (
  id              uuid,
  nome            text,
  slug            text,
  plano           text,
  status          text,
  criado_em       timestamptz,
  membros_equipe  bigint,
  clientes        bigint,
  pedidos         bigint,
  dono_nome       text,
  dono_email      text,
  ultimo_acesso   timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.sou_admin_plataforma() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  return query
  select
    a.id, a.nome, a.slug, a.plano, a.status, a.criado_em,
    (select count(*) from public.membros m join public.cargos c on c.id = m.cargo_id
       where m.agencia_id = a.id and m.ativo and m.excluido_em is null and c.tipo = 'equipe'),
    (select count(*) from public.clientes cl where cl.agencia_id = a.id and cl.excluido_em is null),
    (select count(*) from public.pedidos p where p.agencia_id = a.id and p.excluido_em is null),
    (select pe.nome from public.membros m join public.cargos c on c.id = m.cargo_id and c.chave = 'dono'
       join public.pessoas pe on pe.id = m.pessoa_id
       where m.agencia_id = a.id and m.ativo and m.excluido_em is null order by m.criado_em limit 1),
    (select pe.email from public.membros m join public.cargos c on c.id = m.cargo_id and c.chave = 'dono'
       join public.pessoas pe on pe.id = m.pessoa_id
       where m.agencia_id = a.id and m.ativo and m.excluido_em is null order by m.criado_em limit 1),
    (select max(u.last_sign_in_at) from public.membros m join auth.users u on u.id = m.pessoa_id
       where m.agencia_id = a.id and m.ativo and m.excluido_em is null)
  from public.agencias a
  where a.excluido_em is null
  order by a.criado_em;
end;
$$;
revoke execute on function public.admin_listar_agencias() from public, anon;
grant execute on function public.admin_listar_agencias() to authenticated;

create or replace function public.admin_definir_status_agencia(p_agencia uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plano text;
begin
  if auth.uid() is null or not public.sou_admin_plataforma() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if p_status not in ('ativa', 'suspensa') then
    raise exception 'Estado inválido.' using errcode = '22023';
  end if;
  select plano into v_plano from public.agencias where id = p_agencia and excluido_em is null for update;
  if not found then
    raise exception 'Agência não encontrada.' using errcode = 'P0002';
  end if;
  if p_status = 'suspensa' and v_plano = 'interno' then
    raise exception 'A agência interna não pode ser suspensa.' using errcode = 'P0001';
  end if;
  update public.agencias set status = p_status where id = p_agencia;
end;
$$;
revoke execute on function public.admin_definir_status_agencia(uuid, text) from public, anon;
grant execute on function public.admin_definir_status_agencia(uuid, text) to authenticated;

create or replace function public.admin_definir_plano_agencia(p_agencia uuid, p_plano text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.sou_admin_plataforma() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if p_plano not in ('interno', 'teste', 'essencial', 'profissional') then
    raise exception 'Plano inválido.' using errcode = '22023';
  end if;
  update public.agencias set plano = p_plano where id = p_agencia and excluido_em is null;
  if not found then
    raise exception 'Agência não encontrada.' using errcode = 'P0002';
  end if;
end;
$$;
revoke execute on function public.admin_definir_plano_agencia(uuid, text) from public, anon;
grant execute on function public.admin_definir_plano_agencia(uuid, text) to authenticated;
