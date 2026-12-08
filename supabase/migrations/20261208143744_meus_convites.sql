-- Vetor Flow · Convites pendentes da pessoa logada
--
-- Quem entra sem agência pode ter sido convidado: em vez de cair em "criar
-- agência", o app procura os convites válidos para o e-mail da conta.

create or replace function public.meus_convites()
returns table (id uuid, agencia text, cargo text, cliente text, expira_em timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select cv.id, a.nome, cg.nome, cl.nome, cv.expira_em
  from public.convites cv
  join public.agencias a on a.id = cv.agencia_id
  join public.cargos cg on cg.id = cv.cargo_id
  left join public.clientes cl on cl.id = cv.cliente_id
  where cv.email = (select lower(u.email) from auth.users u where u.id = auth.uid())
    and cv.aceito_em is null
    and cv.excluido_em is null
    and cv.expira_em > now()
    and a.status = 'ativa' and a.excluido_em is null
    and not exists (
      select 1 from public.membros m
      where m.agencia_id = cv.agencia_id and m.pessoa_id = auth.uid()
    )
  order by cv.criado_em;
$$;

revoke execute on function public.meus_convites() from public, anon;
grant execute on function public.meus_convites() to authenticated;
