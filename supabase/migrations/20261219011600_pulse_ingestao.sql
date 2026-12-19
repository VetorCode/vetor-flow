-- Papel exclusivo para a conexão direta do worker. O administrador define a senha fora da migração.
create role vetor_pulse_worker nologin noinherit;
grant usage on schema public to vetor_pulse_worker;
grant select on public.pulse_grupos,public.pulse_mensagens,public.pulse_participantes,
  public.pulse_agent_runs to vetor_pulse_worker;
grant update(atualizado_em) on public.pulse_grupos to vetor_pulse_worker;
grant insert on public.pulse_participantes, public.pulse_mensagens, public.pulse_eventos,
  public.pulse_agent_runs to vetor_pulse_worker;
grant update(estado,proxima_em,tentativas) on public.pulse_mensagens to vetor_pulse_worker;
grant update(resultado,fim) on public.pulse_agent_runs to vetor_pulse_worker;

create policy pulse_ingestao_grupos on public.pulse_grupos for select to vetor_pulse_worker
  using (ativo and excluido_em is null);
create policy pulse_ingestao_travar on public.pulse_grupos for update to vetor_pulse_worker
  using (ativo and excluido_em is null) with check (false);
create policy pulse_ingestao_participantes on public.pulse_participantes for select to vetor_pulse_worker
  using (excluido_em is null and exists(select 1 from public.pulse_grupos g
    where g.agencia_id=pulse_participantes.agencia_id and g.cliente_id=pulse_participantes.cliente_id));
create policy pulse_criar_participante on public.pulse_participantes for insert to vetor_pulse_worker
  with check (papel='desconhecido' and exists(select 1 from public.pulse_grupos g
    where g.agencia_id=pulse_participantes.agencia_id and g.cliente_id=pulse_participantes.cliente_id));
create policy pulse_ingestao_mensagens on public.pulse_mensagens for all to vetor_pulse_worker
  using (excluido_em is null and exists(select 1 from public.pulse_grupos g
    where g.id=grupo_id and enviada_em>=g.inicio))
  with check (excluido_em is null and exists(select 1 from public.pulse_grupos g
    where g.id=grupo_id and enviada_em>=g.inicio));
create policy pulse_ingestao_execucoes on public.pulse_agent_runs for all to vetor_pulse_worker
  using (exists(select 1 from public.pulse_mensagens m where m.id=mensagem_id))
  with check (exists(select 1 from public.pulse_mensagens m where m.id=mensagem_id));
create policy pulse_extrair on public.pulse_eventos for insert to vetor_pulse_worker
  with check (estado='pendente' and responsavel_id is null and resolvido_em is null
    and exists(select 1 from public.pulse_mensagens m where m.id=mensagem_id
      and strpos(m.texto,evidencia)>0));
