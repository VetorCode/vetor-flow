-- A página do link de aprovação recebe a legenda do post, para a prévia "como postado".
create or replace function public.link_aprovacao_ver(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_l public.links_aprovacao;
  r   jsonb;
begin
  if p_token is null or length(p_token) < 32 or length(p_token) > 200 then
    return null;
  end if;
  v_l := app.link_valido(p_token);
  if v_l.id is null then
    return null;
  end if;

  select jsonb_build_object(
    'agencia_id', a.id,
    'agencia', a.nome,
    'cliente', c.nome,
    'peca', jsonb_build_object(
      'titulo', pe.titulo, 'plataforma', pe.plataforma, 'legenda', pe.legenda, 'data_publicacao', pe.data_publicacao,
      'status', pe.status, 'rodadas_usadas', pe.rodadas_ajuste_usadas, 'rodadas_limite', c.rodadas_ajuste
    ),
    'pedido', jsonb_build_object('numero', pd.numero, 'titulo', pd.titulo),
    'pode_decidir', exists (
      select 1 from public.versoes v where v.peca_id = pe.id and v.estado = 'enviada' and v.excluido_em is null
    ) and pe.status <> 'cancelada',
    'versoes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.id, 'numero', v.numero, 'nome', v.nome, 'tipo_mime', v.tipo_mime, 'caminho', v.caminho,
        'observacao', v.observacao, 'estado', v.estado, 'comentario_decisao', v.comentario_decisao,
        'decidida_em', v.decidida_em, 'decidida_por_nome', v.decidida_por_nome,
        'arquivos', coalesce((
          select jsonb_agg(jsonb_build_object('id', x.id, 'nome', x.nome, 'tipo_mime', x.tipo_mime, 'caminho', x.caminho)
                           order by x.ordem)
          from public.versao_arquivos x where x.versao_id = v.id and x.excluido_em is null
        ), '[]'::jsonb)
      ) order by v.numero desc)
      from public.versoes v
      where v.peca_id = pe.id and v.excluido_em is null and v.estado in ('enviada', 'aprovada', 'ajuste')
    ), '[]'::jsonb)
  ) into r
  from public.pecas pe
  join public.pedidos pd on pd.id = pe.pedido_id
  join public.clientes c on c.id = pe.cliente_id
  join public.agencias a on a.id = pe.agencia_id
  where pe.id = v_l.peca_id and pe.agencia_id = v_l.agencia_id;
  return r;
end;
$$;
revoke execute on function public.link_aprovacao_ver(text) from public;
grant execute on function public.link_aprovacao_ver(text) to anon, authenticated;

