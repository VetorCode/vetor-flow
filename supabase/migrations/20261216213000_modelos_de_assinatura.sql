alter table public.assinaturas_email
  add column fundo_modelo text not null default '#ffffff'
    check (fundo_modelo ~ '^#[0-9a-f]{6}$'),
  add column textura_modelo text not null default 'nenhuma'
    check (textura_modelo in ('nenhuma', 'contorno', 'padrao'));

grant insert (fundo_modelo, textura_modelo), update (fundo_modelo, textura_modelo)
  on public.assinaturas_email to authenticated;

create function public.salvar_modelo_assinatura_email(
  p_cliente uuid, p_site text, p_logo_url text, p_rodape text, p_habilitada boolean,
  p_fundo_modelo text, p_textura_modelo text
) returns void
language sql security invoker set search_path = ''
as $$
  insert into public.assinaturas_email as a (
    agencia_id, cliente_id, site, logo_url, rodape, habilitada, fundo_modelo, textura_modelo
  ) values (
    (select app.agencia_ativa()), p_cliente, p_site, p_logo_url, p_rodape,
    coalesce(p_habilitada, false), p_fundo_modelo, p_textura_modelo
  )
  on conflict (agencia_id, cliente_id) do update set
    site = excluded.site, logo_url = excluded.logo_url, rodape = excluded.rodape,
    habilitada = coalesce(p_habilitada, a.habilitada),
    fundo_modelo = excluded.fundo_modelo, textura_modelo = excluded.textura_modelo
$$;
revoke execute on function public.salvar_modelo_assinatura_email(uuid, text, text, text, boolean, text, text) from public, anon;
grant execute on function public.salvar_modelo_assinatura_email(uuid, text, text, text, boolean, text, text) to authenticated;
