-- Cada pessoa pode limpar os próprios avisos (exclusão lógica; a política de UPDATE já limita ao dono).
grant update (excluido_em) on public.notificacoes to authenticated;
