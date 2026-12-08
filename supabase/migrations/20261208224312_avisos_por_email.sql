-- Avisos por e-mail e aviso ao cliente.
--
-- * `notificacoes.email_enviado_em`: o servidor envia o e-mail de cada aviso uma vez só e marca aqui.
-- * `pessoas_dados.avisos_por_email`: cada pessoa pode desligar os e-mails (os avisos dentro do sistema ficam).
-- * Tipo novo `versao_enviada`: quando a agência envia uma versão ao cliente, quem aprova pelo
--   cliente é avisado (a notificação aparece no portal e sai por e-mail).

alter table public.notificacoes add column email_enviado_em timestamptz;
create index notificacoes_email_pendente on public.notificacoes (criado_em) where email_enviado_em is null and excluido_em is null;

alter table public.notificacoes drop constraint notificacoes_tipo_check;
alter table public.notificacoes
  add constraint notificacoes_tipo_check
  check (tipo in ('sua_vez', 'atribuida', 'devolvida', 'comentario', 'triagem', 'versao_enviada'));

alter table public.pessoas_dados add column avisos_por_email boolean not null default true;
grant insert (avisos_por_email) on public.pessoas_dados to authenticated;
grant update (avisos_por_email) on public.pessoas_dados to authenticated;

create or replace function app.notificar_versao_enviada()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_peca public.pecas;
  v_quem uuid;
begin
  if new.estado <> 'enviada' or old.estado = 'enviada' then
    return new;
  end if;
  select * into v_peca from public.pecas where id = new.peca_id;
  for v_quem in
    select a.pessoa_id from public.acessos_cliente a
    where a.cliente_id = new.cliente_id and a.pode_aprovar and a.excluido_em is null
  loop
    perform app.notificar(
      new.agencia_id, v_quem, 'versao_enviada',
      'Peça para aprovar: ' || v_peca.titulo,
      'A agência enviou a versão V' || new.numero || '. Abra para aprovar ou pedir ajustes.',
      v_peca.pedido_id, new.peca_id, null
    );
  end loop;
  return new;
end;
$$;
revoke execute on function app.notificar_versao_enviada() from public, anon, authenticated;

create trigger versoes_notificar_cliente after update of estado on public.versoes
  for each row execute function app.notificar_versao_enviada();
