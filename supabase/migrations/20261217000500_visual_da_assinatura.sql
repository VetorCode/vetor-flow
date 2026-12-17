alter table public.assinaturas_email
  add column layout_modelo text not null default 'editorial'
    check (layout_modelo in ('editorial', 'cartao', 'faixa', 'minimo')),
  -- Vazio: acompanha a cor principal do kit de marca.
  add column cor_destaque text not null default ''
    check (cor_destaque ~ '^(#[0-9a-f]{6})?$');

grant insert (layout_modelo, cor_destaque), update (layout_modelo, cor_destaque)
  on public.assinaturas_email to authenticated;

create function public.salvar_visual_assinatura_email(
  p_cliente uuid, p_site text, p_logo_url text, p_rodape text, p_habilitada boolean,
  p_fundo_modelo text, p_textura_modelo text, p_layout_modelo text, p_cor_destaque text
) returns void
language sql security invoker set search_path = ''
as $$
  insert into public.assinaturas_email as a (
    agencia_id, cliente_id, site, logo_url, rodape, habilitada,
    fundo_modelo, textura_modelo, layout_modelo, cor_destaque
  ) values (
    (select app.agencia_ativa()), p_cliente, p_site, p_logo_url, p_rodape,
    coalesce(p_habilitada, false), p_fundo_modelo, p_textura_modelo, p_layout_modelo, p_cor_destaque
  )
  on conflict (agencia_id, cliente_id) do update set
    site = excluded.site, logo_url = excluded.logo_url, rodape = excluded.rodape,
    habilitada = coalesce(p_habilitada, a.habilitada),
    fundo_modelo = excluded.fundo_modelo, textura_modelo = excluded.textura_modelo,
    layout_modelo = excluded.layout_modelo, cor_destaque = excluded.cor_destaque
$$;
revoke execute on function public.salvar_visual_assinatura_email(uuid, text, text, text, boolean, text, text, text, text) from public, anon;
grant execute on function public.salvar_visual_assinatura_email(uuid, text, text, text, boolean, text, text, text, text) to authenticated;
