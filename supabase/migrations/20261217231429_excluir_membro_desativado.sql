-- O dono da agência pode excluir (de forma lógica) um usuário que já foi desativado.
-- A pessoa some da lista da equipe; o histórico (tarefas feitas, comentários, versões) permanece.
-- As tarefas abertas dela ficam sem responsável e a equipe de cliente dela é desfeita.
-- Se a pessoa for convidada de novo, o vínculo antigo é reaproveitado.

create or replace function public.excluir_membro(p_membro uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ag uuid := app.agencia_ativa();
  v_m  public.membros;
  v_dono boolean;
begin
  if auth.uid() is null or v_ag is null or not app.sou_dono() then
    raise exception 'Só o dono da agência exclui usuários.' using errcode = '42501';
  end if;
  select * into v_m from public.membros
   where id = p_membro and agencia_id = v_ag and excluido_em is null for update;
  if not found then
    raise exception 'Usuário não encontrado.' using errcode = 'P0002';
  end if;
  if v_m.pessoa_id = auth.uid() then
    raise exception 'Você não pode excluir o seu próprio acesso.' using errcode = '42501';
  end if;
  select c.chave = 'dono' into v_dono from public.cargos c where c.id = v_m.cargo_id;
  if coalesce(v_dono, false) then
    raise exception 'Um dono não pode ser excluído. Troque o cargo antes.' using errcode = '42501';
  end if;
  if v_m.ativo then
    raise exception 'Desative o usuário antes de excluir.' using errcode = '22023';
  end if;

  perform set_config('app.sistema', 'on', true);
  update public.tarefas set pessoa_id = null
   where agencia_id = v_ag and pessoa_id = v_m.pessoa_id and excluido_em is null
     and status in ('pendente', 'em_andamento');
  update public.cliente_equipe set excluido_em = now()
   where agencia_id = v_ag and pessoa_id = v_m.pessoa_id and excluido_em is null;
  update public.clientes set responsavel_id = null where agencia_id = v_ag and responsavel_id = v_m.id;
  update public.membros_cargos set excluido_em = now()
   where agencia_id = v_ag and membro_id = v_m.id and excluido_em is null;
  update public.membros set excluido_em = now() where id = v_m.id;
  perform set_config('app.sistema', '', true);
end;
$$;
revoke execute on function public.excluir_membro(uuid) from public, anon;
grant execute on function public.excluir_membro(uuid) to authenticated;

-- Convite para quem já teve vínculo (desativado ou excluído): reaproveita o vínculo.
create or replace function public.aceitar_convite(p_convite uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_convite public.convites%rowtype;
  v_email   text;
  v_antigo  public.membros;
  v_tinha   boolean;
begin
  if auth.uid() is null then
    raise exception 'Login necessário' using errcode = '42501';
  end if;

  select * into v_convite from public.convites where id = p_convite for update;
  if not found or v_convite.excluido_em is not null then
    raise exception 'Convite não encontrado' using errcode = 'P0002';
  end if;
  if v_convite.aceito_em is not null then
    raise exception 'Convite já aceito' using errcode = '22023';
  end if;
  if v_convite.expira_em < now() then
    raise exception 'Convite expirado' using errcode = '22023';
  end if;

  select lower(email) into v_email from auth.users where id = auth.uid();
  if v_email is distinct from v_convite.email then
    raise exception 'Este convite é para outro e-mail' using errcode = '42501';
  end if;

  select * into v_antigo from public.membros
   where agencia_id = v_convite.agencia_id and pessoa_id = auth.uid();
  v_tinha := found;
  if v_tinha and v_antigo.ativo and v_antigo.excluido_em is null then
    raise exception 'Você já faz parte desta agência' using errcode = '23505';
  end if;

  perform set_config('app.sistema', 'on', true);

  if v_tinha then
    update public.membros
       set ativo = true, excluido_em = null, cargo_id = v_convite.cargo_id
     where id = v_antigo.id;
  else
    insert into public.membros (agencia_id, pessoa_id, cargo_id, criado_por)
    values (v_convite.agencia_id, auth.uid(), v_convite.cargo_id, v_convite.criado_por);
  end if;

  if v_convite.cliente_id is not null then
    insert into public.acessos_cliente (
      agencia_id, pessoa_id, cliente_id, pode_solicitar, pode_comentar, pode_aprovar,
      pode_ver_contrato, pode_ver_resultados, criado_por)
    values (
      v_convite.agencia_id, auth.uid(), v_convite.cliente_id,
      coalesce((v_convite.acesso ->> 'pode_solicitar')::boolean, true),
      coalesce((v_convite.acesso ->> 'pode_comentar')::boolean, true),
      coalesce((v_convite.acesso ->> 'pode_aprovar')::boolean, false),
      coalesce((v_convite.acesso ->> 'pode_ver_contrato')::boolean, false),
      coalesce((v_convite.acesso ->> 'pode_ver_resultados')::boolean, false),
      v_convite.criado_por);
  end if;

  update public.convites set aceito_em = now(), aceito_por = auth.uid() where id = p_convite;
  update public.pessoas set agencia_ativa_id = coalesce(agencia_ativa_id, v_convite.agencia_id)
  where id = auth.uid();

  perform set_config('app.sistema', '', true);
  return v_convite.agencia_id;
end;
$$;
revoke execute on function public.aceitar_convite(uuid) from public, anon;
grant execute on function public.aceitar_convite(uuid) to authenticated;
