-- Vetor Flow · Nome de quem entra com Google
--
-- Quem cria a conta pelo formulário manda o nome em `nome`. O Google manda `full_name` (e às vezes
-- `name`). A conta nova passa a usar, nesta ordem: nome, full_name, name e, por último, o começo do e-mail.

create or replace function app.sincronizar_pessoa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.pessoas (id, email, nome)
    values (
      new.id,
      lower(new.email),
      left(
        coalesce(
          nullif(btrim(new.raw_user_meta_data ->> 'nome'), ''),
          nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
          nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
          split_part(new.email, '@', 1)
        ),
        120
      )
    )
    on conflict (id) do nothing;
  elsif new.email is distinct from old.email then
    update public.pessoas set email = lower(new.email) where id = new.id;
  end if;
  return new;
end;
$$;
revoke execute on function app.sincronizar_pessoa() from public, anon, authenticated;
