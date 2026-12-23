-- O mesmo remetente continua na operação nos demais grupos sem cliente.
-- Os UUIDs identificam os registros verificados, sem gravar telefones no Git.
do $$
declare
  grupo constant uuid := 'afb3e7ea-d075-4e74-95e7-f4618a4bf17a';
  cliente constant uuid := '07240cb1-18dd-40fd-8875-60a95e94eaa2';
  marcos constant uuid := 'ea857c9a-0483-4a3b-8abf-a540adeed52f';
  agencia uuid;
begin
  select agencia_id into agencia from public.pulse_grupos
    where id=grupo and cliente_id is null and excluido_em is null for update;
  if not found then return; end if;

  if not exists (select 1 from public.clientes where id=cliente and agencia_id=agencia and excluido_em is null)
    or not exists (select 1 from public.pulse_mensagens where grupo_id=grupo and participante_id=marcos)
    or exists (select 1 from public.pulse_mensagens where grupo_id=grupo and estado in ('fila','processando')) then
    raise exception 'Verifique o cliente, o participante e a fila da Lukre';
  end if;

  insert into public.pulse_participantes(agencia_id,cliente_id,remetente,nome,papel,excluido_em)
    select agencia,cliente,p.remetente,p.nome,case when p.id=marcos then 'stakeholder' else p.papel end,p.excluido_em
    from public.pulse_participantes p
    where p.agencia_id=agencia and exists (
      select 1 from public.pulse_mensagens m where m.grupo_id=grupo and m.participante_id=p.id);

  -- Trocar todos os escopos na mesma instrução mantém as FKs ativas.
  with vinculo as (
    update public.pulse_grupos set cliente_id=cliente where id=grupo returning id
  ), mensagens as (
    update public.pulse_mensagens m set cliente_id=cliente,participante_id=novo.id
    from vinculo v, public.pulse_participantes anterior
    join public.pulse_participantes novo on novo.agencia_id=anterior.agencia_id
      and novo.cliente_id=cliente and novo.remetente=anterior.remetente
    where m.grupo_id=v.id and m.participante_id=anterior.id returning m.id
  ), eventos as (
    update public.pulse_eventos e set cliente_id=cliente from mensagens m where e.mensagem_id=m.id
  )
  update public.pulse_agent_runs r set cliente_id=cliente from mensagens m where r.mensagem_id=m.id;
end $$;
