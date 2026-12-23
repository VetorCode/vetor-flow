-- Reavaliação única da fila original da Lukre. A equipe confirmou a entrega
-- dos arquivos e a execução das alterações no próprio diálogo. Mantemos para
-- revisão o pedido de envio para os status, sem comprovação de atendimento.
-- O trigger pulse_auditar guarda o antes/depois de cada descarte no histórico.
do $$
declare
  grupo constant uuid := 'afb3e7ea-d075-4e74-95e7-f4618a4bf17a';
  manter constant uuid := '1a79b120-8e83-43a0-ae30-4cf463606b5f';
  descartados int;
begin
  if not exists (select 1 from public.pulse_grupos where id=grupo) then return; end if;

  if not exists (
    select 1 from public.pulse_eventos e join public.pulse_mensagens m on m.id=e.mensagem_id
    where m.grupo_id=grupo and e.id=manter
  ) then raise exception 'Fila da Lukre diferente da revisada'; end if;

  update public.pulse_eventos e set estado='descartado', versao=e.versao+1
  from public.pulse_mensagens m join public.pulse_grupos g on g.id=m.grupo_id
  where e.mensagem_id=m.id and g.id=grupo and g.agencia_id=public.pulse_agencia_origem()
    and e.id<>manter and e.estado='pendente' and e.versao=1 and e.responsavel_id is null
    and e.criado_em between '2026-12-21 19:26:41.936117+00' and '2026-12-23 16:00:56.888867+00'
    and e.excluido_em is null and m.excluido_em is null and m.alteracao is null;
  get diagnostics descartados = row_count;
  if descartados>50 then raise exception 'Quantidade inesperada na revisão da Lukre'; end if;
end $$;
