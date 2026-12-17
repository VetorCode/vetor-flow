-- Fila de assinaturas prontas: uma por pessoa, com os dados e o visual do momento da publicação.
create table public.assinaturas_publicadas (
  id uuid primary key default gen_random_uuid(),
  agencia_id uuid not null references public.agencias (id),
  cliente_id uuid not null,
  nome text not null check (length(nome) between 1 and 120),
  email text not null check (length(email) between 3 and 254),
  cargo text not null default '' check (length(cargo) <= 100),
  departamento text not null default '' check (length(departamento) <= 100),
  telefone text not null default '' check (length(telefone) <= 40),
  conteudo jsonb not null check (jsonb_typeof(conteudo) = 'object' and pg_column_size(conteudo) <= 16384),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por uuid default auth.uid(),
  excluido_em timestamptz,
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id)
);

create index assinaturas_publicadas_fila
  on public.assinaturas_publicadas (agencia_id, cliente_id, criado_em desc) where excluido_em is null;

create trigger assinaturas_publicadas_atualizado_em
before update on public.assinaturas_publicadas
for each row execute function app.tocar_atualizado_em();

alter table public.assinaturas_publicadas enable row level security;
revoke all on public.assinaturas_publicadas from anon, authenticated;
grant select on public.assinaturas_publicadas to authenticated;
grant insert (id, agencia_id, cliente_id, nome, email, cargo, departamento, telefone, conteudo)
  on public.assinaturas_publicadas to authenticated;
-- O conteúdo publicado não muda: só sai da fila.
grant update (excluido_em) on public.assinaturas_publicadas to authenticated;

create policy assinaturas_publicadas_ver on public.assinaturas_publicadas
for select to authenticated using (
  agencia_id = (select app.agencia_ativa()) and (select app.sou_equipe())
  and (select app.posso('clientes.editar'))
  and cliente_id in (select app.clientes_da_equipe())
);

create policy assinaturas_publicadas_criar on public.assinaturas_publicadas
for insert to authenticated with check (
  agencia_id = (select app.agencia_ativa()) and (select app.sou_equipe())
  and (select app.posso('clientes.editar'))
  and cliente_id in (select app.clientes_da_equipe())
);

create policy assinaturas_publicadas_retirar on public.assinaturas_publicadas
for update to authenticated using (
  agencia_id = (select app.agencia_ativa()) and (select app.sou_equipe())
  and (select app.posso('clientes.editar'))
  and cliente_id in (select app.clientes_da_equipe())
) with check (
  agencia_id = (select app.agencia_ativa())
  and cliente_id in (select app.clientes_da_equipe())
);

-- O histórico guarda só a operação, sem os dados da pessoa.
create function app.registrar_atividade_assinatura_publicada()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.atividades (agencia_id, ator_id, acao, tabela, registro_id, antes, depois, origem)
  values (
    new.agencia_id, auth.uid(), case when tg_op = 'INSERT' then 'criar' else 'alterar' end,
    tg_table_name, new.id,
    case when tg_op = 'UPDATE' then jsonb_build_object('cliente_id', old.cliente_id, 'na_fila', old.excluido_em is null) end,
    jsonb_build_object('cliente_id', new.cliente_id, 'na_fila', new.excluido_em is null),
    case when auth.uid() is null then 'sistema' else 'app' end
  );
  return new;
end;
$$;
revoke execute on function app.registrar_atividade_assinatura_publicada() from public, anon, authenticated;

create trigger assinaturas_publicadas_atividade
after insert or update on public.assinaturas_publicadas
for each row execute function app.registrar_atividade_assinatura_publicada();

-- Imagens que vão dentro dos e-mails: precisam abrir para quem recebe, sem login.
-- Caminho: <cliente>/<assinatura>/<arquivo>.png. Sem política de leitura (ninguém lista),
-- de troca ou de exclusão: e-mail já enviado continua com as imagens.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('assinaturas', 'assinaturas', true, 1048576, array['image/png'])
on conflict (id) do nothing;

create policy assinaturas_enviar on storage.objects for insert to authenticated
  with check (
    bucket_id = 'assinaturas'
    and (select app.sou_equipe())
    and (select app.posso('clientes.editar'))
    and (storage.foldername(name))[1] in (select c::text from app.clientes_da_equipe() c)
  );
