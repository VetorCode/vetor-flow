-- Vetor Flow · Auditoria de último acesso
--
-- Dono e gestão (quem gerencia membros ou edita configurações) veem quando cada pessoa da agência ativa
-- entrou no sistema pela última vez: equipe e contatos de clientes. Só devolve a data do último login,
-- e só de quem é membro da agência ativa; nunca de pessoas de outras agências.

create or replace function public.ultimo_acesso_membros()
returns table (pessoa_id uuid, ultimo_acesso timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or app.agencia_ativa() is null or not app.sou_equipe()
     or not (app.posso('membros.gerenciar') or app.posso('configuracoes.editar')) then
    raise exception 'Sem permissão para ver os acessos.' using errcode = '42501';
  end if;
  return query
  select m.pessoa_id, u.last_sign_in_at
  from public.membros m
  join auth.users u on u.id = m.pessoa_id
  where m.agencia_id = app.agencia_ativa() and m.excluido_em is null;
end;
$$;
revoke execute on function public.ultimo_acesso_membros() from public, anon;
grant execute on function public.ultimo_acesso_membros() to authenticated;
