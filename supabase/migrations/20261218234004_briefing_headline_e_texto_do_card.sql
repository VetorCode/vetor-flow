-- Briefing da peça ganha a headline e o texto do card (abaixo da headline). A chamada para ação
-- já existia e segue opcional.
alter table public.peca_briefings
  add column headline text check (headline is null or length(headline) <= 3000),
  add column texto_card text check (texto_card is null or length(texto_card) <= 3000);

create or replace function public.salvar_briefing(p_peca uuid, p_campos jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_peca    public.pecas;
  v_gestao  boolean;
  v_pode_b  boolean;
  v_pode_c  boolean;
  k         text;
  v_max     integer;
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe() then
    raise exception 'Sem permissão para editar o briefing.' using errcode = '42501';
  end if;
  if p_campos is null or jsonb_typeof(p_campos) <> 'object' then
    raise exception 'Dados do briefing inválidos.' using errcode = '22023';
  end if;

  select * into v_peca from public.pecas
  where id = p_peca and agencia_id = v_agencia and excluido_em is null
    and cliente_id in (select app.clientes_da_equipe());
  if not found then
    raise exception 'Peça não encontrada.' using errcode = 'P0002';
  end if;
  if v_peca.status in ('cancelada', 'concluida') then
    raise exception 'Esta peça já está encerrada.' using errcode = 'P0001';
  end if;

  v_gestao := app.posso('tarefas.concluir_qualquer');
  v_pode_b := v_gestao or app.posso('pedidos.triar') or exists (
    select 1 from public.tarefas t
    where t.peca_id = p_peca and t.entrega = 'briefing' and t.cargo_id in (select app.meus_cargos()));
  v_pode_c := v_gestao or exists (
    select 1 from public.tarefas t
    where t.peca_id = p_peca and t.entrega = 'conteudo' and t.cargo_id in (select app.meus_cargos()));

  for k in select jsonb_object_keys(p_campos) loop
    if k not in ('objetivo', 'publico', 'mensagem_principal', 'chamada_acao', 'headline', 'texto_card', 'referencias', 'observacoes', 'conteudo') then
      raise exception 'Campo desconhecido: %.', k using errcode = '22023';
    end if;
    if k = 'conteudo' and not v_pode_c then
      raise exception 'O conteúdo é escrito por quem tem a etapa de conteúdo (ou a gestão).' using errcode = '42501';
    end if;
    if k <> 'conteudo' and not v_pode_b then
      raise exception 'O briefing é preenchido pelo atendimento (ou pela gestão).' using errcode = '42501';
    end if;
    v_max := case when k = 'conteudo' then 20000 else 3000 end;
    if length(coalesce(p_campos ->> k, '')) > v_max then
      raise exception 'Texto longo demais em "%".', k using errcode = '22023';
    end if;
  end loop;

  insert into public.peca_briefings (agencia_id, cliente_id, peca_id)
  values (v_agencia, v_peca.cliente_id, p_peca)
  on conflict (peca_id) do nothing;

  update public.peca_briefings set
    objetivo           = case when p_campos ? 'objetivo' then nullif(btrim(p_campos ->> 'objetivo'), '') else objetivo end,
    publico            = case when p_campos ? 'publico' then nullif(btrim(p_campos ->> 'publico'), '') else publico end,
    mensagem_principal = case when p_campos ? 'mensagem_principal' then nullif(btrim(p_campos ->> 'mensagem_principal'), '') else mensagem_principal end,
    chamada_acao       = case when p_campos ? 'chamada_acao' then nullif(btrim(p_campos ->> 'chamada_acao'), '') else chamada_acao end,
    headline           = case when p_campos ? 'headline' then nullif(btrim(p_campos ->> 'headline'), '') else headline end,
    texto_card         = case when p_campos ? 'texto_card' then nullif(btrim(p_campos ->> 'texto_card'), '') else texto_card end,
    referencias        = case when p_campos ? 'referencias' then nullif(btrim(p_campos ->> 'referencias'), '') else referencias end,
    observacoes        = case when p_campos ? 'observacoes' then nullif(btrim(p_campos ->> 'observacoes'), '') else observacoes end,
    conteudo           = case when p_campos ? 'conteudo' then nullif(btrim(p_campos ->> 'conteudo'), '') else conteudo end
  where peca_id = p_peca;
end;
$$;
revoke execute on function public.salvar_briefing(uuid, jsonb) from public, anon;
grant execute on function public.salvar_briefing(uuid, jsonb) to authenticated;
