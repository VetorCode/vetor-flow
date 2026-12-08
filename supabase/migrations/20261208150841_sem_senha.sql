-- Vetor Flow · A pessoa logada ainda não tem senha?
--
-- Quem entra pelo link do convite (e-mail) não cria senha. O app mostra um
-- aviso para criar uma, para não depender de link a cada acesso.

create or replace function public.preciso_definir_senha()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(u.encrypted_password, '') = ''
  from auth.users u
  where u.id = auth.uid();
$$;

revoke execute on function public.preciso_definir_senha() from public, anon;
grant execute on function public.preciso_definir_senha() to authenticated;
