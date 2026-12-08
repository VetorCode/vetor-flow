-- Pedido vira tarefa do atendimento; referências (links e arquivos) no pedido e na peça.
--
-- * pedidos.triagem_responsavel_id / prazo_triagem: ao abrir um pedido, o atendimento do cliente
--   recebe a tarefa "Triar pedido" (1 dia útil). Ela some sozinha quando o pedido é triado.
-- * A etapa "Atendimento" deixa de ser a primeira de cada peça: a triagem a substitui e a peça
--   começa direto no Briefing.
-- * referencias: links e arquivos anexados ao pedido (solicitação) ou a uma peça (briefing).

-- ---------------------------------------------------------------------------
-- 1. Triagem do pedido como tarefa
-- ---------------------------------------------------------------------------

alter table public.pedidos
  add column triagem_responsavel_id uuid,
  add column prazo_triagem date;

create or replace function app.preparar_triagem()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cargo uuid;
begin
  select c.id into v_cargo from public.cargos c
  where c.agencia_id = new.agencia_id and c.chave = 'atendimento' and c.excluido_em is null
  limit 1;
  new.triagem_responsavel_id := app.responsavel_padrao(new.cliente_id, v_cargo);
  new.prazo_triagem := app.somar_dias_uteis(app.hoje(), 1);
  return new;
end;
$$;
revoke execute on function app.preparar_triagem() from public, anon, authenticated;

create trigger pedidos_triagem before insert on public.pedidos
  for each row execute function app.preparar_triagem();

-- Pedidos que já esperam triagem também ganham dono e prazo.
update public.pedidos p set
  triagem_responsavel_id = app.responsavel_padrao(
    p.cliente_id, (select c.id from public.cargos c where c.agencia_id = p.agencia_id and c.chave = 'atendimento' and c.excluido_em is null limit 1)),
  prazo_triagem = app.somar_dias_uteis(app.hoje(), 1)
where p.estado = 'triagem' and p.excluido_em is null;

create index pedidos_triagem_responsavel on public.pedidos (triagem_responsavel_id)
  where estado = 'triagem' and excluido_em is null;

-- ---------------------------------------------------------------------------
-- 2. Sem a etapa "Atendimento" no começo das peças
-- ---------------------------------------------------------------------------

update public.formato_tarefas ft set excluido_em = now()
where ft.excluido_em is null and ft.tipo = 'trabalho' and ft.entrega = 'nenhuma'
  and lower(btrim(ft.titulo)) = 'atendimento'
  and ft.ordem = (select min(x.ordem) from public.formato_tarefas x where x.formato_id = ft.formato_id and x.excluido_em is null);

create or replace function app.padrao_agencia()
returns jsonb
language sql
immutable
set search_path = ''
as $j$ select $p$[
 {"servico": "Social media", "formatos": [
  {"nome": "Post de feed", "tarefas": [
   ["Briefing", "atendimento", 1, "trabalho", false, "briefing"],
   ["Conteúdo", "redator", 1, "trabalho", false, "conteudo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Design", "designer", 2, "trabalho", false, "arquivo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Aprovação do cliente", null, 2, "aprovacao_cliente", false, "nenhuma"],
   ["Agendamento", "social_media", 1, "trabalho", false, "nenhuma"]]},
  {"nome": "Carrossel", "tarefas": [
   ["Briefing", "atendimento", 1, "trabalho", false, "briefing"],
   ["Conteúdo", "redator", 1, "trabalho", false, "conteudo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Design", "designer", 3, "trabalho", false, "arquivo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Aprovação do cliente", null, 2, "aprovacao_cliente", false, "nenhuma"],
   ["Agendamento", "social_media", 1, "trabalho", false, "nenhuma"]]},
  {"nome": "Stories", "tarefas": [
   ["Briefing", "atendimento", 1, "trabalho", false, "briefing"],
   ["Conteúdo", "redator", 1, "trabalho", false, "conteudo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Design", "designer", 1, "trabalho", false, "arquivo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Aprovação do cliente", null, 1, "aprovacao_cliente", false, "nenhuma"],
   ["Agendamento", "social_media", 1, "trabalho", false, "nenhuma"]]},
  {"nome": "Reels", "tarefas": [
   ["Briefing", "atendimento", 1, "trabalho", false, "briefing"],
   ["Conteúdo", "redator", 2, "trabalho", false, "conteudo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Edição", "editor", 3, "trabalho", false, "arquivo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Aprovação do cliente", null, 2, "aprovacao_cliente", false, "nenhuma"],
   ["Publicação", "social_media", 1, "trabalho", false, "nenhuma"]]}]},
 {"servico": "Design", "formatos": [
  {"nome": "Peça de design", "tarefas": [
   ["Briefing", "atendimento", 1, "trabalho", false, "briefing"],
   ["Conteúdo", "redator", 1, "trabalho", false, "conteudo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Design", "designer", 3, "trabalho", false, "arquivo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Aprovação do cliente", null, 2, "aprovacao_cliente", false, "nenhuma"],
   ["Fechamento de arquivo", "designer", 1, "trabalho", false, "nenhuma"]]}]},
 {"servico": "Tráfego pago", "formatos": [
  {"nome": "Criativo de anúncio", "tarefas": [
   ["Briefing", "atendimento", 1, "trabalho", false, "briefing"],
   ["Conteúdo", "redator", 1, "trabalho", false, "conteudo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Design", "designer", 2, "trabalho", false, "arquivo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Aprovação do cliente", null, 2, "aprovacao_cliente", false, "nenhuma"],
   ["Subir campanha", "trafego", 1, "trabalho", false, "nenhuma"],
   ["Relatório de resultados", "trafego", 7, "trabalho", true, "nenhuma"]]}]},
 {"servico": "Motion", "formatos": [
  {"nome": "Motion", "tarefas": [
   ["Briefing", "atendimento", 1, "trabalho", false, "briefing"],
   ["Conteúdo", "redator", 2, "trabalho", false, "conteudo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Design", "designer", 2, "trabalho", false, "arquivo"],
   ["Animação", "editor", 5, "trabalho", false, "arquivo"],
   ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"],
   ["Aprovação do cliente", null, 2, "aprovacao_cliente", false, "nenhuma"],
   ["Finalização", "editor", 1, "trabalho", false, "nenhuma"]]}]}
]$p$::jsonb; $j$;
revoke execute on function app.padrao_agencia() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Referências: links e arquivos
-- ---------------------------------------------------------------------------

create table public.referencias (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  cliente_id    uuid not null,
  pedido_id     uuid not null,
  peca_id       uuid,
  tipo          text not null check (tipo in ('link', 'arquivo')),
  titulo        text not null check (length(btrim(titulo)) between 1 and 200),
  url           text check (url is null or (length(url) <= 2000 and url ~* '^https?://[^[:space:]]+$')),
  caminho       text unique,
  tamanho       bigint check (tamanho is null or tamanho >= 0),
  tipo_mime     text check (tipo_mime is null or length(tipo_mime) <= 120),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  unique (agencia_id, id),
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id),
  foreign key (agencia_id, pedido_id) references public.pedidos (agencia_id, id),
  foreign key (agencia_id, peca_id) references public.pecas (agencia_id, id),
  check ((tipo = 'link' and url is not null and caminho is null)
      or (tipo = 'arquivo' and caminho is not null and url is null))
);
create index referencias_pedido on public.referencias (pedido_id) where excluido_em is null;
create index referencias_peca on public.referencias (peca_id) where excluido_em is null and peca_id is not null;

create or replace function app.preparar_referencia()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pedido public.pedidos;
begin
  select * into v_pedido from public.pedidos
  where id = new.pedido_id and agencia_id = new.agencia_id and excluido_em is null;
  if not found then
    raise exception 'Pedido não encontrado.' using errcode = 'P0002';
  end if;
  if v_pedido.estado in ('concluido', 'cancelado') then
    raise exception 'Este pedido está encerrado.' using errcode = 'P0001';
  end if;
  if new.peca_id is not null and not exists (
    select 1 from public.pecas p where p.id = new.peca_id and p.pedido_id = new.pedido_id and p.agencia_id = new.agencia_id
  ) then
    raise exception 'A peça não é deste pedido.' using errcode = 'P0001';
  end if;
  if new.tipo = 'arquivo'
     and new.caminho not like new.agencia_id::text || '/pedidos/' || v_pedido.cliente_id::text || '/' || new.pedido_id::text || '/%' then
    raise exception 'O arquivo precisa estar na pasta deste pedido.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.referencias r where r.pedido_id = new.pedido_id and r.excluido_em is null) >= 100 then
    raise exception 'Este pedido já tem 100 referências.' using errcode = 'P0001';
  end if;
  new.cliente_id := v_pedido.cliente_id;
  return new;
end;
$$;
revoke execute on function app.preparar_referencia() from public, anon, authenticated;

create trigger referencias_preparar before insert on public.referencias
  for each row execute function app.preparar_referencia();
create trigger referencias_atualizado_em before update on public.referencias
  for each row execute function app.tocar_atualizado_em();
create trigger referencias_atividade after insert or update on public.referencias
  for each row execute function app.registrar_atividade();

alter table public.referencias enable row level security;
revoke all on public.referencias from anon, authenticated;
grant select on public.referencias to authenticated;
grant insert (agencia_id, pedido_id, peca_id, tipo, titulo, url, caminho, tamanho, tipo_mime) on public.referencias to authenticated;
grant update (excluido_em) on public.referencias to authenticated;

create policy referencias_ver on public.referencias for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and cliente_id in (select app.clientes_da_equipe())
  );
create policy referencias_criar on public.referencias for insert to authenticated
  with check (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and cliente_id in (select app.clientes_da_equipe())
  );
-- quem anexou (ou a gestão e a triagem) pode tirar; a exclusão é lógica
create policy referencias_descartar on public.referencias for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and cliente_id in (select app.clientes_da_equipe())
    and (criado_por = (select auth.uid()) or (select app.posso('tarefas.concluir_qualquer')) or (select app.posso('pedidos.triar')))
  )
  with check (
    agencia_id = (select app.agencia_ativa())
    and (select app.sou_equipe())
    and cliente_id in (select app.clientes_da_equipe())
  );

-- Arquivos do pedido: pasta pedidos/<cliente>/<pedido>/, só para a equipe daquele cliente.
drop policy arquivos_ler on storage.objects;
create policy arquivos_ler on storage.objects for select to authenticated
  using (
    bucket_id = 'arquivos'
    and (storage.foldername(name))[1] = (select app.agencia_ativa())::text
    and (
      ((select app.sou_equipe())
        and ((storage.foldername(name))[2] not in ('clientes', 'pecas', 'pedidos')
             or (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c)))
      or ((storage.foldername(name))[2] = 'clientes'
          and (storage.foldername(name))[3] in (select c::text from app.meus_clientes() c))
      or ((storage.foldername(name))[2] = 'pecas'
          and (storage.foldername(name))[3] in (select c::text from app.meus_clientes() c)
          and exists (select 1 from public.versoes v where v.caminho = name))
    )
  );

drop policy arquivos_enviar on storage.objects;
create policy arquivos_enviar on storage.objects for insert to authenticated
  with check (
    bucket_id = 'arquivos'
    and (storage.foldername(name))[1] = (select app.agencia_ativa())::text
    and (select app.sou_equipe())
    and (
      (storage.foldername(name))[2] not in ('clientes', 'pecas', 'pedidos')
      or ((storage.foldername(name))[2] = 'clientes'
          and (select app.posso('clientes.editar'))
          and (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c))
      or ((storage.foldername(name))[2] in ('pecas', 'pedidos')
          and (storage.foldername(name))[3] in (select c::text from app.clientes_da_equipe() c))
    )
  );
