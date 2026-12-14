-- Administradores da plataforma (Área Admin): sócios da Vetor Digital, pedido do dono em 14/12/2026.
-- Só entra quem já tem conta (pessoa cadastrada com o e-mail). Quem ainda não entrou no sistema
-- (financeiro@vetordigital.com.br) é incluído depois, em outra migração, assim que tiver conta.
-- Em banco sem essas contas (testes, outra instalação) não faz nada.
insert into public.administradores_plataforma (pessoa_id)
select u.id
from auth.users u
join public.pessoas p on p.id = u.id
where lower(u.email) in ('raylan@vetordigital.com.br', 'jefferson@vetordigital.com.br')
on conflict do nothing;
