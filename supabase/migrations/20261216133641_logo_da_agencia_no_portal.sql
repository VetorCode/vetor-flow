-- O portal do cliente mostra a logo da agência (marca branca). O servidor lê a logo com a chave de serviço,
-- mas o service_role não tinha leitura em marca_arquivos (o revoke do kit de marca tirou), e a logo nunca
-- aparecia. Leitura só das colunas que a logo precisa; sem escrita.
grant select (agencia_id, cliente_id, slot, caminho, tipo_mime, excluido_em)
  on public.marca_arquivos to service_role;
