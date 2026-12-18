-- Reabrir peça: o cliente aprovou por engano (ou a aprovação precisa ser desfeita). A gestão e o
-- atendimento escolhem a etapa de trabalho para onde a peça volta; a versão aprovada fica
-- substituída e as etapas seguintes voltam a aguardar. Não conta como rodada de ajuste.
-- Peça já publicada ou concluída não reabre.
create or replace function public.reabrir_peca(p_peca uuid, p_tarefa uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agencia uuid := app.agencia_ativa();
  v_peca    public.pecas;
  v_destino public.tarefas;
  v_aprov   public.tarefas;
  v_motivo  text := btrim(coalesce(p_motivo, ''));
begin
  if auth.uid() is null or v_agencia is null or not app.sou_equipe()
     or not (app.posso('pedidos.triar') or app.posso('tarefas.concluir_qualquer')) then
    raise exception 'Só a gestão e o atendimento reabrem uma peça.' using errcode = '42501';
  end if;
  if length(v_motivo) < 3 or length(v_motivo) > 500 then
    raise exception 'Explique o que precisa mudar (de 3 a 500 caracteres).' using errcode = '22023';
  end if;

  select * into v_peca from public.pecas
   where id = p_peca and agencia_id = v_agencia and cliente_id in (select app.clientes_da_equipe())
   for update;
  if not found then
    raise exception 'Peça não encontrada.' using errcode = 'P0002';
  end if;
  if v_peca.status in ('cancelada', 'concluida', 'publicada') then
    raise exception 'Peça cancelada, publicada ou concluída não pode ser reaberta.' using errcode = 'P0001';
  end if;

  select * into v_aprov from public.tarefas
   where peca_id = p_peca and tipo = 'aprovacao_cliente' and status = 'concluida'
   order by ordem desc limit 1;
  if not found then
    raise exception 'A peça ainda não foi aprovada pelo cliente.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.tarefas where peca_id = p_peca and pos_publicacao and status = 'concluida') then
    raise exception 'A peça já passou da publicação e não pode ser reaberta.' using errcode = 'P0001';
  end if;

  select * into v_destino from public.tarefas
   where id = p_tarefa and peca_id = p_peca and tipo = 'trabalho' and not pos_publicacao
     and ordem < v_aprov.ordem;
  if not found then
    raise exception 'Escolha uma etapa de trabalho anterior à aprovação do cliente.' using errcode = 'P0001';
  end if;

  -- a versão aprovada deixa de valer
  update public.versoes set estado = 'substituida'
   where peca_id = p_peca and estado = 'aprovada' and excluido_em is null;

  -- da etapa escolhida em diante, tudo volta a aguardar
  update public.tarefas
     set status = 'pendente', concluida_em = null, iniciada_em = null
   where peca_id = p_peca and ordem > v_destino.ordem and status <> 'cancelada';

  update public.tarefas
     set status = 'em_andamento', concluida_em = null, iniciada_em = now(),
         motivo_devolucao = 'Aprovação reaberta: ' || v_motivo, devolucoes = devolucoes + 1,
         pessoa_id = coalesce(pessoa_id, app.responsavel_padrao(cliente_id, cargo_id))
   where id = v_destino.id;

  perform app.recalcular_peca(p_peca);
end;
$$;
revoke execute on function public.reabrir_peca(uuid, uuid, text) from public, anon;
grant execute on function public.reabrir_peca(uuid, uuid, text) to authenticated;
