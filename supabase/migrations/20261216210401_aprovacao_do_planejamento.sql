-- Aprovação do planejamento editorial pelo cliente.
-- A equipe envia o plano; o cliente (quem pode aprovar) vê o plano e os temas, aprova ou pede ajustes.
-- Plano enviado ou aprovado fica travado para edição: para mudar, a equipe reabre e o cliente aprova de novo.

alter table public.planejamentos_editoriais
  add column situacao text not null default 'rascunho'
    check (situacao in ('rascunho', 'enviado', 'ajustes', 'aprovado')),
  add column enviado_em timestamptz,
  add column enviado_por uuid,
  add column decidido_em timestamptz,
  add column decidido_por uuid,
  add column decidido_por_nome text,
  add column comentario_cliente text check (comentario_cliente is null or char_length(comentario_cliente) <= 2000);

-- Planos que já existiam seguem como rascunho (nada foi enviado ao cliente).

-- ---------------------------------------------------------------------------
-- Trava: plano enviado ou aprovado não muda título, diretriz nem período; temas também não.
-- ---------------------------------------------------------------------------
create or replace function app.travar_plano_enviado()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.situacao in ('enviado', 'aprovado')
     and (new.titulo, new.diretriz, new.nivel, new.inicio, new.fim, new.pai_id)
         is distinct from (old.titulo, old.diretriz, old.nivel, old.inicio, old.fim, old.pai_id) then
    raise exception 'Este plano está com o cliente. Reabra o plano para editar.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function app.travar_plano_enviado() from public, anon, authenticated;
create trigger planejamentos_editoriais_travar before update on public.planejamentos_editoriais
  for each row execute function app.travar_plano_enviado();

create or replace function app.travar_temas_do_plano_enviado()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sit text;
begin
  select p.situacao into v_sit from public.planejamentos_editoriais p
   where p.id = coalesce(new.planejamento_id, old.planejamento_id);
  if v_sit in ('enviado', 'aprovado') then
    raise exception 'Este plano está com o cliente. Reabra o plano para editar os temas.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function app.travar_temas_do_plano_enviado() from public, anon, authenticated;
create trigger temas_editoriais_travar before insert or update on public.temas_editoriais
  for each row execute function app.travar_temas_do_plano_enviado();

-- ---------------------------------------------------------------------------
-- O cliente lê só o que foi enviado a ele
-- ---------------------------------------------------------------------------
create policy planejamentos_editoriais_ver_cliente on public.planejamentos_editoriais for select to authenticated
  using (agencia_id = (select app.agencia_ativa()) and not (select app.sou_equipe())
         and excluido_em is null and situacao <> 'rascunho'
         and cliente_id in (select app.meus_clientes()));
create policy temas_editoriais_ver_cliente on public.temas_editoriais for select to authenticated
  using (agencia_id = (select app.agencia_ativa()) and not (select app.sou_equipe())
         and excluido_em is null
         and cliente_id in (select app.meus_clientes())
         and exists (select 1 from public.planejamentos_editoriais p
                      where p.id = planejamento_id and p.situacao <> 'rascunho' and p.excluido_em is null));

-- ---------------------------------------------------------------------------
-- Avisos
-- ---------------------------------------------------------------------------
alter table public.notificacoes drop constraint notificacoes_tipo_check;
alter table public.notificacoes add constraint notificacoes_tipo_check
  check (tipo in ('sua_vez', 'atribuida', 'devolvida', 'comentario', 'triagem', 'versao_enviada',
                  'data_comemorativa', 'relatorio', 'emergencia', 'diaria', 'reuniao', 'contrato', 'passagem',
                  'prazo', 'mencao', 'planejamento'));

-- ---------------------------------------------------------------------------
-- Enviar, decidir e reabrir (só por estas funções a situação muda)
-- ---------------------------------------------------------------------------
create or replace function public.enviar_planejamento(p_plano uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.planejamentos_editoriais;
  v_cliente text;
begin
  select * into v_p from public.planejamentos_editoriais
   where id = p_plano and agencia_id = app.agencia_ativa() and excluido_em is null;
  if not found or not app.posso('pedidos.triar') or v_p.cliente_id not in (select app.clientes_da_equipe()) then
    raise exception 'Plano não encontrado.' using errcode = 'P0001';
  end if;
  if v_p.situacao in ('enviado', 'aprovado') then
    raise exception 'Este plano já foi enviado ao cliente.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.temas_editoriais t where t.planejamento_id = p_plano and t.excluido_em is null) then
    raise exception 'Cadastre ao menos um tema antes de enviar.' using errcode = 'P0001';
  end if;
  update public.planejamentos_editoriais
     set situacao = 'enviado', enviado_em = now(), enviado_por = auth.uid(),
         decidido_em = null, decidido_por = null, decidido_por_nome = null, comentario_cliente = null
   where id = p_plano;
  select nome into v_cliente from public.clientes where id = v_p.cliente_id;
  insert into public.notificacoes (agencia_id, pessoa_id, tipo, titulo, texto, cliente_id, criado_por)
  select v_p.agencia_id, a.pessoa_id, 'planejamento', 'Planejamento para aprovar: ' || v_p.titulo,
         'A equipe enviou o planejamento para a sua aprovação.', v_p.cliente_id, auth.uid()
    from public.acessos_cliente a
   where a.cliente_id = v_p.cliente_id and a.pode_aprovar and a.excluido_em is null
     and a.pessoa_id is distinct from auth.uid();
end;
$$;
revoke execute on function public.enviar_planejamento(uuid) from public, anon;
grant execute on function public.enviar_planejamento(uuid) to authenticated;

create or replace function public.decidir_planejamento(p_plano uuid, p_aprovar boolean, p_comentario text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.planejamentos_editoriais;
  v_txt text := nullif(btrim(coalesce(p_comentario, '')), '');
begin
  select * into v_p from public.planejamentos_editoriais
   where id = p_plano and agencia_id = app.agencia_ativa() and excluido_em is null;
  if not found or app.sou_equipe() or not exists (
       select 1 from public.acessos_cliente a
        where a.pessoa_id = auth.uid() and a.cliente_id = v_p.cliente_id and a.pode_aprovar and a.excluido_em is null) then
    raise exception 'Você não pode decidir este planejamento.' using errcode = '42501';
  end if;
  if v_p.situacao <> 'enviado' then
    raise exception 'Este planejamento não está aguardando a sua decisão.' using errcode = 'P0001';
  end if;
  if not p_aprovar and v_txt is null then
    raise exception 'Conte o que precisa mudar.' using errcode = 'P0001';
  end if;
  if length(coalesce(v_txt, '')) > 2000 then
    raise exception 'Comentário longo demais (máximo 2.000 letras).' using errcode = 'P0001';
  end if;
  update public.planejamentos_editoriais
     set situacao = case when p_aprovar then 'aprovado' else 'ajustes' end,
         decidido_em = now(), decidido_por = auth.uid(),
         decidido_por_nome = (select p.nome from public.pessoas p where p.id = auth.uid()),
         comentario_cliente = v_txt
   where id = p_plano;
  insert into public.notificacoes (agencia_id, pessoa_id, tipo, titulo, texto, cliente_id, criado_por)
  select v_p.agencia_id, x.pessoa_id, 'planejamento',
         case when p_aprovar then 'Planejamento aprovado: ' else 'Ajustes no planejamento: ' end || v_p.titulo,
         case when p_aprovar then 'O cliente aprovou o planejamento.' else coalesce(left(v_txt, 300), '') end,
         v_p.cliente_id, auth.uid()
    from (select v_p.enviado_por as pessoa_id
          union
          select ce.pessoa_id from public.cliente_equipe ce
           where ce.cliente_id = v_p.cliente_id and ce.excluido_em is null) x
   where x.pessoa_id is not null and x.pessoa_id is distinct from auth.uid();
end;
$$;
revoke execute on function public.decidir_planejamento(uuid, boolean, text) from public, anon;
grant execute on function public.decidir_planejamento(uuid, boolean, text) to authenticated;

create or replace function public.reabrir_planejamento(p_plano uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.planejamentos_editoriais;
begin
  select * into v_p from public.planejamentos_editoriais
   where id = p_plano and agencia_id = app.agencia_ativa() and excluido_em is null;
  if not found or not app.posso('pedidos.triar') or v_p.cliente_id not in (select app.clientes_da_equipe()) then
    raise exception 'Plano não encontrado.' using errcode = 'P0001';
  end if;
  update public.planejamentos_editoriais
     set situacao = 'rascunho', decidido_em = null, decidido_por = null, decidido_por_nome = null
   where id = p_plano;
end;
$$;
revoke execute on function public.reabrir_planejamento(uuid) from public, anon;
grant execute on function public.reabrir_planejamento(uuid) to authenticated;

-- A equipe só lê a situação (as colunas novas não entram em nenhum grant de escrita).
