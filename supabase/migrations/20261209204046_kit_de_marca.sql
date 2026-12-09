-- Kit de marca: um padrão de arquivos de identidade visual, igual para a agência e para cada cliente.
-- Oito posições fixas: logo principal, variação vertical, variação horizontal, ícone, logo negativo,
-- logo positivo, logo em vetor (AI/Corel…) e manual da marca (PDF ou link).
-- Cada posição guarda um arquivo ativo; trocar é substituir (o antigo fica com excluido_em).
-- cliente_id nulo = kit da própria agência. O arquivo fica no bucket privado "arquivos":
--   agência: <agencia>/agencia/<arquivo>      cliente: <agencia>/clientes/<cliente>/<arquivo>

create table public.marca_arquivos (
  id            uuid primary key default gen_random_uuid(),
  agencia_id    uuid not null references public.agencias (id) on delete cascade,
  cliente_id    uuid,
  slot          text not null check (slot in
                  ('principal', 'vertical', 'horizontal', 'icone', 'negativo', 'positivo', 'vetor', 'manual')),
  nome          text not null check (length(btrim(nome)) between 1 and 200),
  caminho       text,
  link          text check (link is null or (link ~ '^https?://' and length(link) <= 500)),
  tamanho       bigint check (tamanho >= 0),
  tipo_mime     text,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por    uuid default auth.uid(),
  excluido_em   timestamptz,
  foreign key (agencia_id, cliente_id) references public.clientes (agencia_id, id),
  -- ou é um arquivo ou é um link, e link só existe no manual
  constraint marca_arquivo_ou_link check ((caminho is not null) <> (link is not null)),
  constraint marca_link_so_no_manual check (link is null or slot = 'manual'),
  -- o arquivo precisa estar na pasta da própria agência (ou do próprio cliente)
  constraint marca_arquivo_na_pasta check (
    caminho is null
    or case when cliente_id is null
         then caminho like agencia_id::text || '/agencia/%'
         else caminho like agencia_id::text || '/clientes/' || cliente_id::text || '/%'
       end
  )
);

-- uma posição ativa por dono (agência ou cliente)
create unique index marca_arquivos_posicao on public.marca_arquivos
  (agencia_id, coalesce(cliente_id, '00000000-0000-0000-0000-000000000000'::uuid), slot)
  where excluido_em is null;
create index marca_arquivos_cliente on public.marca_arquivos (agencia_id, cliente_id) where excluido_em is null;

create trigger marca_arquivos_atualizado_em before update on public.marca_arquivos
  for each row execute function app.tocar_atualizado_em();
create trigger marca_arquivos_atividade after insert or update on public.marca_arquivos
  for each row execute function app.registrar_atividade();

alter table public.marca_arquivos enable row level security;
revoke all on public.marca_arquivos from anon, authenticated;

grant select on public.marca_arquivos to authenticated;
grant insert (agencia_id, cliente_id, slot, nome, caminho, link, tamanho, tipo_mime)
  on public.marca_arquivos to authenticated;
grant update (nome, caminho, link, tamanho, tipo_mime, excluido_em) on public.marca_arquivos to authenticated;

-- A equipe lê tudo; o contato do cliente lê só o kit do próprio cliente (nunca o da agência).
create policy marca_arquivos_ver on public.marca_arquivos for select to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (
      (select app.sou_equipe())
      or (cliente_id is not null and cliente_id in (select app.meus_clientes()))
    )
  );

-- Kit da agência: quem edita configurações. Kit do cliente: quem edita clientes e atende o cliente.
create policy marca_arquivos_criar on public.marca_arquivos for insert to authenticated
  with check (
    agencia_id = (select app.agencia_ativa())
    and (
      (cliente_id is null and (select app.posso('configuracoes.editar')))
      or (cliente_id is not null and (select app.posso('clientes.editar'))
          and cliente_id in (select app.clientes_da_equipe()))
    )
  );
create policy marca_arquivos_editar on public.marca_arquivos for update to authenticated
  using (
    agencia_id = (select app.agencia_ativa())
    and (
      (cliente_id is null and (select app.posso('configuracoes.editar')))
      or (cliente_id is not null and (select app.posso('clientes.editar'))
          and cliente_id in (select app.clientes_da_equipe()))
    )
  )
  with check (
    agencia_id = (select app.agencia_ativa())
    and (
      (cliente_id is null and (select app.posso('configuracoes.editar')))
      or (cliente_id is not null and (select app.posso('clientes.editar'))
          and cliente_id in (select app.clientes_da_equipe()))
    )
  );

-- ---------------------------------------------------------------------------
-- Dados que já existiam entram no kit (os antigos continuam onde estão)
-- ---------------------------------------------------------------------------

-- logo mais recente de cada cliente (categoria "logo" da aba Arquivos) -> logo principal
insert into public.marca_arquivos (agencia_id, cliente_id, slot, nome, caminho, tamanho, tipo_mime)
select distinct on (a.cliente_id)
       a.agencia_id, a.cliente_id, 'principal', a.nome, a.caminho, a.tamanho, a.tipo_mime
from public.arquivos_cliente a
where a.categoria = 'logo' and a.excluido_em is null
  and a.tipo_mime in ('image/png', 'image/jpeg')
order by a.cliente_id, a.criado_em desc
on conflict do nothing;

-- logos da agência (lista nova, ou o logo único antigo) -> logo principal; ícone -> ícone
insert into public.marca_arquivos (agencia_id, cliente_id, slot, nome, caminho, tipo_mime)
select a.id, null, 'principal', 'Logo principal', x.caminho,
       case when x.caminho ~* '\.png$' then 'image/png' else 'image/jpeg' end
from public.agencias a
cross join lateral (
  select coalesce(
    (select l ->> 'caminho'
       from jsonb_array_elements(coalesce(a.marca -> 'logos', '[]'::jsonb)) l
      where l ->> 'id' = a.marca ->> 'logo_principal'
      limit 1),
    (select l ->> 'caminho' from jsonb_array_elements(coalesce(a.marca -> 'logos', '[]'::jsonb)) l limit 1),
    a.marca ->> 'logo_caminho'
  ) as caminho
) x
where x.caminho is not null and x.caminho like a.id::text || '/agencia/%'
on conflict do nothing;

insert into public.marca_arquivos (agencia_id, cliente_id, slot, nome, caminho, tipo_mime)
select a.id, null, 'icone', 'Ícone', a.marca ->> 'icone_caminho',
       case when a.marca ->> 'icone_caminho' ~* '\.png$' then 'image/png' else 'image/jpeg' end
from public.agencias a
where a.marca ->> 'icone_caminho' like a.id::text || '/agencia/%'
on conflict do nothing;
