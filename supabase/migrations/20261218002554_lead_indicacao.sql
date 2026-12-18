-- Lead que veio por indicação: nome e telefone de quem indicou e uma observação sobre a comissão
-- (se foi combinada ou não) passam a ser obrigatórios. Leads antigos continuam como estão até serem editados.

alter table public.leads
  add column indicado_por_nome     text check (indicado_por_nome is null or char_length(indicado_por_nome) <= 120),
  add column indicado_por_telefone text check (indicado_por_telefone is null or char_length(indicado_por_telefone) <= 30),
  add column indicacao_comissao    text check (indicacao_comissao is null or char_length(indicacao_comissao) <= 500);

drop function public.salvar_lead(uuid, text, text, text, text, text, uuid, numeric, text, date, text);

create or replace function public.salvar_lead(
  p_id uuid, p_empresa text, p_contato_nome text, p_contato_email text, p_contato_telefone text,
  p_origem text, p_responsavel uuid, p_valor numeric, p_proxima_acao text, p_proxima_acao_em date,
  p_observacoes text,
  p_indicado_nome text default null, p_indicado_telefone text default null, p_indicacao_comissao text default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.acesso_comercial();
  v_id      uuid := p_id;
  v_resp    uuid := p_responsavel;
  v_empresa text := btrim(coalesce(p_empresa, ''));
  v_origem  text := coalesce(p_origem, 'outro');
  v_ind_nome text := nullif(btrim(coalesce(p_indicado_nome, '')), '');
  v_ind_tel  text := nullif(btrim(coalesce(p_indicado_telefone, '')), '');
  v_ind_com  text := nullif(btrim(coalesce(p_indicacao_comissao, '')), '');
begin
  if char_length(v_empresa) not between 2 and 120 then
    raise exception 'Informe o nome da empresa (de 2 a 120 letras).' using errcode = '22023';
  end if;
  if v_origem not in ('indicacao', 'site', 'instagram', 'linkedin', 'evento', 'trafego',
                      'prospeccao_ativa', 'cliente', 'outro') then
    raise exception 'Origem inválida.' using errcode = '22023';
  end if;
  if v_origem = 'indicacao' then
    if v_ind_nome is null or char_length(v_ind_nome) < 2 then
      raise exception 'Informe o nome de quem indicou.' using errcode = '22023';
    end if;
    if v_ind_tel is null or char_length(regexp_replace(v_ind_tel, '\D', '', 'g')) < 8 then
      raise exception 'Informe o telefone de quem indicou (com DDD).' using errcode = '22023';
    end if;
    if v_ind_com is null or char_length(v_ind_com) < 3 then
      raise exception 'Diga se foi combinada comissão com quem indicou (ex.: "sem comissão" ou "10%% do 1º mês").' using errcode = '22023';
    end if;
  else
    v_ind_nome := null; v_ind_tel := null; v_ind_com := null;
  end if;
  if p_valor is not null and p_valor < 0 then
    raise exception 'O valor estimado não pode ser negativo.' using errcode = '22023';
  end if;
  if v_resp is null then
    select m.id into v_resp from public.membros m
     where m.agencia_id = v_agencia and m.pessoa_id = auth.uid() and m.ativo and m.excluido_em is null;
  elsif not exists (select 1 from public.membros m
                    where m.agencia_id = v_agencia and m.id = v_resp and m.ativo and m.excluido_em is null) then
    raise exception 'Responsável não encontrado.' using errcode = 'P0001';
  end if;

  if v_id is null then
    insert into public.leads (agencia_id, empresa, contato_nome, contato_email, contato_telefone, origem,
      responsavel_id, valor_estimado, proxima_acao, proxima_acao_em, observacoes,
      indicado_por_nome, indicado_por_telefone, indicacao_comissao)
    values (v_agencia, v_empresa, nullif(btrim(coalesce(p_contato_nome, '')), ''),
      nullif(btrim(coalesce(p_contato_email, '')), ''), nullif(btrim(coalesce(p_contato_telefone, '')), ''),
      v_origem, v_resp, p_valor, nullif(btrim(coalesce(p_proxima_acao, '')), ''),
      p_proxima_acao_em, nullif(btrim(coalesce(p_observacoes, '')), ''),
      v_ind_nome, v_ind_tel, v_ind_com)
    returning id into v_id;
  else
    update public.leads
       set empresa = v_empresa, contato_nome = nullif(btrim(coalesce(p_contato_nome, '')), ''),
           contato_email = nullif(btrim(coalesce(p_contato_email, '')), ''),
           contato_telefone = nullif(btrim(coalesce(p_contato_telefone, '')), ''),
           origem = v_origem, responsavel_id = v_resp, valor_estimado = p_valor,
           proxima_acao = nullif(btrim(coalesce(p_proxima_acao, '')), ''), proxima_acao_em = p_proxima_acao_em,
           observacoes = nullif(btrim(coalesce(p_observacoes, '')), ''),
           indicado_por_nome = v_ind_nome, indicado_por_telefone = v_ind_tel, indicacao_comissao = v_ind_com
     where id = v_id and agencia_id = v_agencia and excluido_em is null;
    if not found then
      raise exception 'Lead não encontrado.' using errcode = 'P0001';
    end if;
  end if;
  return v_id;
end;
$$;
revoke execute on function public.salvar_lead(uuid, text, text, text, text, text, uuid, numeric, text, date, text, text, text, text) from public, anon;
grant execute on function public.salvar_lead(uuid, text, text, text, text, text, uuid, numeric, text, date, text, text, text, text) to authenticated;
