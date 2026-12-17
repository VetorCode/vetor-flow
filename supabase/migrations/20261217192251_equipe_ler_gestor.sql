-- A leitura de membros é liberada coluna por coluna (custo_hora fica de fora). A coluna nova
-- gestor_id não entrou na lista e a tela Equipe voltava vazia: libera a leitura dela.
grant select (gestor_id) on public.membros to authenticated;
