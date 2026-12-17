alter table public.clientes
  add column localizacao text
  constraint clientes_localizacao_tamanho check (char_length(localizacao) <= 300);

grant update (localizacao) on public.clientes to authenticated;

-- A ficha da Lukre já existe no projeto de produção.
update public.clientes
set localizacao = E'Ed. Lourenço Office\nAv. T‑7, Nº 371, Qd‑34, Llt 1E, Sala 02‑A\nSt. Oeste, Goiânia - GO'
where id = '07240cb1-18dd-40fd-8875-60a95e94eaa2'
  and nome = 'Lukre'
  and codigo = '002'
  and excluido_em is null
  and localizacao is null;

-- Algumas instalações já guardavam o endereço nas configurações de assinatura.
do $$
begin
  if to_regclass('public.assinaturas_email') is not null then
    update public.clientes as cliente
    set localizacao = btrim(assinatura.localizacao)
    from public.assinaturas_email as assinatura
    where assinatura.cliente_id = cliente.id
      and assinatura.agencia_id = cliente.agencia_id
      and assinatura.excluido_em is null
      and cliente.excluido_em is null
      and cliente.localizacao is null
      and btrim(assinatura.localizacao) <> '';
  end if;
end $$;
