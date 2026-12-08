-- Perfil da pessoa: CPF, WhatsApp e foto, perguntados no primeiro acesso.
--
-- * CPF fica em `pessoas_dados`, tabela à parte que só a própria pessoa lê e grava: `pessoas`
--   é visível para a equipe da agência, e o CPF não deve ser.
-- * `perfil_completo_em` marca que a pessoa já foi perguntada (preencheu ou escolheu deixar para depois).
-- * WhatsApp (`pessoas.telefone`) fica só com dígitos, com DDD (e DDI opcional).
-- * A foto vai para o bucket privado "avatares", numa pasta com o id da pessoa; `pessoas.avatar_url`
--   guarda o caminho dentro do bucket. A equipe da agência ativa vê as fotos da própria equipe.

create or replace function app.cpf_valido(p text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  d int[];
  s int;
  i int;
begin
  if p is null or p !~ '^[0-9]{11}$' or p ~ '^(.)\1{10}$' then
    return false;
  end if;
  d := array(select substr(p, n, 1)::int from generate_series(1, 11) n);
  s := 0;
  for i in 1..9 loop s := s + d[i] * (11 - i); end loop;
  s := (s * 10) % 11;
  if s = 10 then s := 0; end if;
  if s <> d[10] then return false; end if;
  s := 0;
  for i in 1..10 loop s := s + d[i] * (12 - i); end loop;
  s := (s * 10) % 11;
  if s = 10 then s := 0; end if;
  return s = d[11];
end;
$$;

alter table public.pessoas
  add constraint pessoas_telefone_formato check (telefone is null or telefone ~ '^[0-9]{10,13}$') not valid,
  add constraint pessoas_avatar_da_pessoa check (avatar_url is null or avatar_url like id::text || '/%') not valid;

create table public.pessoas_dados (
  pessoa_id          uuid primary key references public.pessoas (id) on delete cascade,
  cpf                text unique check (cpf is null or app.cpf_valido(cpf)),
  perfil_completo_em timestamptz,
  criado_em          timestamptz not null default now(),
  atualizado_em      timestamptz not null default now()
);
create trigger pessoas_dados_atualizado_em before update on public.pessoas_dados
  for each row execute function app.tocar_atualizado_em();

alter table public.pessoas_dados enable row level security;
revoke all on public.pessoas_dados from anon, authenticated;
grant select on public.pessoas_dados to authenticated;
grant insert (pessoa_id, cpf, perfil_completo_em) on public.pessoas_dados to authenticated;
grant update (cpf, perfil_completo_em) on public.pessoas_dados to authenticated;

create policy pessoas_dados_ver on public.pessoas_dados for select to authenticated
  using (pessoa_id = (select auth.uid()));
create policy pessoas_dados_criar on public.pessoas_dados for insert to authenticated
  with check (pessoa_id = (select auth.uid()));
create policy pessoas_dados_editar on public.pessoas_dados for update to authenticated
  using (pessoa_id = (select auth.uid()))
  with check (pessoa_id = (select auth.uid()));

-- Fotos de perfil
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatares', 'avatares', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy avatares_ler on storage.objects for select to authenticated
  using (
    bucket_id = 'avatares'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (storage.foldername(name))[1] in (select p::text from app.pessoas_visiveis() p)
    )
  );
create policy avatares_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatares_trocar on storage.objects for update to authenticated
  using (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text);
