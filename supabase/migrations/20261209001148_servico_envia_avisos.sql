-- O servidor manda os e-mails dos avisos com a chave "service role" (só no servidor). Como as tabelas
-- não dão acesso a ninguém por padrão, damos a ela só o mínimo, por coluna:
--   notificacoes: ler os avisos e marcar `email_enviado_em` (nada além disso)
--   pessoas: nome e e-mail do destinatário (sem telefone, foto etc.)
--   pessoas_dados: só a escolha "quero avisos por e-mail" (sem CPF)
revoke all on public.notificacoes, public.pessoas, public.pessoas_dados from service_role;

grant select (id, pessoa_id, tipo, titulo, texto, pedido_id, peca_id, tarefa_id, criado_em, lida_em, excluido_em, email_enviado_em)
  on public.notificacoes to service_role;
grant update (email_enviado_em) on public.notificacoes to service_role;
grant select (id, nome, email) on public.pessoas to service_role;
grant select (pessoa_id, avisos_por_email) on public.pessoas_dados to service_role;
