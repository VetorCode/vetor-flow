-- Vetor Flow · Agência nova já nasce completa
--
-- Antes: uma agência nova recebia 4 serviços antigos (Social media, Design, Tráfego pago, Motion),
-- sem ícone nem cor, enquanto a agência da Vetor já tinha 7 serviços reorganizados. Agora o cadastro
-- inicial é o mesmo catálogo: Marketing estratégico, Branding, Design, Marketing digital, Inbound
-- marketing, Audiovisual e Site, cada um com medida, ícone e cor, e os formatos com suas tarefas.
-- Agências que já existem não mudam.

create or replace function app.padrao_agencia()
returns jsonb
language sql
immutable
set search_path = ''
as $j$ select $p$[
 {"servico": "Marketing estratégico", "medida": "hora", "icone": "compass", "cor": "#0e7c74", "formatos": [{"nome": "Pesquisa", "tarefas": []}, {"nome": "Estratégia", "tarefas": []}, {"nome": "Campanha", "tarefas": []}]},
 {"servico": "Branding", "medida": "peca", "icone": "badge-check", "cor": "#7c3aed", "formatos": [{"nome": "Entrega de branding", "tarefas": []}]},
 {"servico": "Design", "medida": "peca", "icone": "palette", "cor": "#a855f7", "formatos": [{"nome": "Peça de design", "tarefas": [["Briefing", "atendimento", 1, "trabalho", false, "briefing"], ["Conteúdo", "redator", 1, "trabalho", false, "conteudo"], ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"], ["Design", "designer", 3, "trabalho", false, "arquivo"], ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"], ["Aprovação do cliente", null, 2, "aprovacao_cliente", false, "nenhuma"], ["Fechamento de arquivo", "designer", 1, "trabalho", false, "nenhuma"]]}]},
 {"servico": "Marketing digital", "medida": "peca", "icone": "smartphone", "cor": "#ec4899", "formatos": [{"nome": "Post de feed", "tarefas": [["Briefing", "atendimento", 1, "trabalho", false, "briefing"], ["Conteúdo", "redator", 1, "trabalho", false, "conteudo"], ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"], ["Design", "designer", 2, "trabalho", false, "arquivo"], ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"], ["Aprovação do cliente", null, 2, "aprovacao_cliente", false, "nenhuma"], ["Agendamento", "social_media", 1, "trabalho", false, "nenhuma"]]}, {"nome": "Carrossel", "tarefas": [["Briefing", "atendimento", 1, "trabalho", false, "briefing"], ["Conteúdo", "redator", 1, "trabalho", false, "conteudo"], ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"], ["Design", "designer", 3, "trabalho", false, "arquivo"], ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"], ["Aprovação do cliente", null, 2, "aprovacao_cliente", false, "nenhuma"], ["Agendamento", "social_media", 1, "trabalho", false, "nenhuma"]]}, {"nome": "Stories", "tarefas": [["Briefing", "atendimento", 1, "trabalho", false, "briefing"], ["Conteúdo", "redator", 1, "trabalho", false, "conteudo"], ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"], ["Design", "designer", 1, "trabalho", false, "arquivo"], ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"], ["Aprovação do cliente", null, 1, "aprovacao_cliente", false, "nenhuma"], ["Agendamento", "social_media", 1, "trabalho", false, "nenhuma"]]}, {"nome": "Reels", "tarefas": [["Briefing", "atendimento", 1, "trabalho", false, "briefing"], ["Conteúdo", "redator", 2, "trabalho", false, "conteudo"], ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"], ["Edição", "editor", 3, "trabalho", false, "arquivo"], ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"], ["Aprovação do cliente", null, 2, "aprovacao_cliente", false, "nenhuma"], ["Publicação", "social_media", 1, "trabalho", false, "nenhuma"]]}]},
 {"servico": "Inbound marketing", "medida": "peca", "icone": "magnet", "cor": "#16a34a", "formatos": [{"nome": "Criativo de anúncio", "tarefas": [["Briefing", "atendimento", 1, "trabalho", false, "briefing"], ["Conteúdo", "redator", 1, "trabalho", false, "conteudo"], ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"], ["Design", "designer", 2, "trabalho", false, "arquivo"], ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"], ["Aprovação do cliente", null, 2, "aprovacao_cliente", false, "nenhuma"], ["Subir campanha", "trafego", 1, "trabalho", false, "nenhuma"], ["Relatório de resultados", "trafego", 7, "trabalho", true, "nenhuma"]]}, {"nome": "Conteúdo de inbound", "tarefas": []}]},
 {"servico": "Audiovisual", "medida": "diaria", "icone": "video", "cor": "#dc2626", "formatos": [{"nome": "Motion", "tarefas": [["Briefing", "atendimento", 1, "trabalho", false, "briefing"], ["Conteúdo", "redator", 2, "trabalho", false, "conteudo"], ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"], ["Design", "designer", 2, "trabalho", false, "arquivo"], ["Animação", "editor", 5, "trabalho", false, "arquivo"], ["Aprovação interna", "atendimento", 1, "aprovacao_interna", false, "nenhuma"], ["Aprovação do cliente", null, 2, "aprovacao_cliente", false, "nenhuma"], ["Finalização", "editor", 1, "trabalho", false, "nenhuma"]]}, {"nome": "Produção audiovisual", "tarefas": []}]},
 {"servico": "Site", "medida": "peca", "icone": "globe", "cor": "#0891b2", "formatos": [{"nome": "Página de site", "tarefas": []}]}
]$p$::jsonb $j$;
revoke execute on function app.padrao_agencia() from public, anon, authenticated;

create or replace function app.criar_padroes(p_agencia uuid, p_pessoa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_unidade uuid;
  v_servico uuid;
  v_formato uuid;
  s jsonb; f jsonb; t jsonb;
  i int; j int; k int;
begin
  perform set_config('app.sistema', 'on', true);

  insert into public.unidades (agencia_id, nome, cor, criado_por)
  values (p_agencia, 'Agência', '#0E7C74', p_pessoa)
  on conflict (agencia_id, nome) do update set nome = excluded.nome
  returning id into v_unidade;

  i := 0;
  for s in select * from jsonb_array_elements(app.padrao_agencia()) loop
    i := i + 1;
    insert into public.servicos (agencia_id, unidade_id, nome, medida, ordem, icone, cor, criado_por)
    values (
      p_agencia, v_unidade, s ->> 'servico', coalesce(s ->> 'medida', 'peca'), i,
      s ->> 'icone', s ->> 'cor', p_pessoa)
    returning id into v_servico;

    j := 0;
    for f in select * from jsonb_array_elements(s -> 'formatos') loop
      j := j + 1;
      insert into public.formatos (agencia_id, servico_id, nome, ordem, criado_por)
      values (p_agencia, v_servico, f ->> 'nome', j, p_pessoa)
      returning id into v_formato;

      k := 0;
      for t in select * from jsonb_array_elements(f -> 'tarefas') loop
        k := k + 1;
        insert into public.formato_tarefas
          (agencia_id, formato_id, ordem, titulo, cargo_id, dias, tipo, pos_publicacao, entrega, criado_por)
        values (
          p_agencia, v_formato, k, t ->> 0,
          (select id from public.cargos where agencia_id = p_agencia and chave = t ->> 1),
          (t ->> 2)::int, t ->> 3, (t ->> 4)::boolean, coalesce(t ->> 5, 'nenhuma'), p_pessoa);
      end loop;
    end loop;
  end loop;

  perform set_config('app.sistema', '', true);
end;
$$;
revoke execute on function app.criar_padroes(uuid, uuid) from public, anon, authenticated;
