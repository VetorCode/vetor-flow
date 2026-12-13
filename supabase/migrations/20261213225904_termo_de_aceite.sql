-- Vetor Flow · Termo de aceite das diretrizes do sistema
--
-- No primeiro acesso, cada pessoa lê e aceita o termo de uso e a política de privacidade. Esta tabela
-- guarda quem aceitou, qual versão do termo e quando. Quando o texto mudar, a versão no código muda
-- e todos são chamados a aceitar de novo (a verificação é "aceitou a versão atual?").
--
-- O aceite é da PESSOA (o mesmo e-mail pode estar em mais de uma agência), por isso a tabela não tem
-- agencia_id, como `pessoas_dados`. Cada pessoa lê e grava só os próprios aceites; ninguém altera nem
-- apaga um aceite (é um registro de prova, sem política de UPDATE nem de DELETE).

create table public.aceites_termos (
  id         uuid primary key default gen_random_uuid(),
  pessoa_id  uuid not null references public.pessoas (id) on delete cascade,
  versao     text not null check (length(versao) between 1 and 40),
  criado_em  timestamptz not null default now(),
  unique (pessoa_id, versao)
);

alter table public.aceites_termos enable row level security;
revoke all on public.aceites_termos from anon, authenticated;
grant select on public.aceites_termos to authenticated;
grant insert (pessoa_id, versao) on public.aceites_termos to authenticated;

create policy aceites_termos_ver on public.aceites_termos for select to authenticated
  using (pessoa_id = (select auth.uid()));
create policy aceites_termos_criar on public.aceites_termos for insert to authenticated
  with check (pessoa_id = (select auth.uid()));
